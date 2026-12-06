import { useCallback, useEffect, useRef, useState } from "react";

export interface TwinPushEvent {
  id: string;
  source: string;
  event_type: string;
  title: string;
  body: string;
  url?: string;
  urgency?: "low" | "normal" | "high";
  at: string;
}

export interface TwinPushController {
  wsState: "connecting" | "connected" | "offline";
  pushPermission: "unsupported" | NotificationPermission;
  subscribed: boolean;
  busy: boolean;
  notice: string;
  latestEvent: TwinPushEvent | null;
  dismissEvent: () => void;
  enableOfflinePush: () => Promise<void>;
  sendTestPush: () => Promise<void>;
}

function urlBase64ToUint8Array(base64String: string): Uint8Array<ArrayBuffer> {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
  const rawData = atob(base64);
  const buffer = new ArrayBuffer(rawData.length);
  const out = new Uint8Array(buffer);
  for (let i = 0; i < rawData.length; i += 1) {
    out[i] = rawData.charCodeAt(i);
  }
  return out;
}

export function useTwinPush(
  twinId: string | null,
  getToken?: () => Promise<string | null>,
): TwinPushController {
  const [wsState, setWsState] = useState<"connecting" | "connected" | "offline">("offline");
  const [pushPermission, setPushPermission] = useState<"unsupported" | NotificationPermission>(() => {
    if (typeof window === "undefined" || !("Notification" in window) || !("serviceWorker" in navigator)) {
      return "unsupported";
    }
    return Notification.permission;
  });
  const [subscribed, setSubscribed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [latestEvent, setLatestEvent] = useState<TwinPushEvent | null>(null);
  const tokenRef = useRef(getToken);
  tokenRef.current = getToken;

  const authHeaders = useCallback(async (): Promise<Record<string, string>> => {
    const headers: Record<string, string> = { "Content-Type": "application/json" };
    if (tokenRef.current) {
      const tok = await tokenRef.current().catch(() => null);
      if (tok && tok !== "via-proxy") {
        headers.Authorization = `Bearer ${tok}`;
      }
    }
    return headers;
  }, []);

  // Real-time WebSocket push connection with auto-reconnect
  useEffect(() => {
    if (!twinId || typeof window === "undefined") {
      setWsState("offline");
      return;
    }
    let alive = true;
    let ws: WebSocket | null = null;
    let pingTimer: number | null = null;
    let retryTimer: number | null = null;
    let retryMs = 1500;

    const connect = async () => {
      if (!alive) return;
      setWsState("connecting");
      const proto = location.protocol === "https:" ? "wss:" : "ws:";
      let url = `${proto}//${location.host}/api/twin/v1/twins/${encodeURIComponent(twinId)}/ws`;
      if (tokenRef.current) {
        const tok = await tokenRef.current().catch(() => null);
        if (tok && tok !== "via-proxy") {
          url += `?token=${encodeURIComponent(tok)}`;
        }
      }
      if (!alive) return;
      try {
        ws = new WebSocket(url);
      } catch {
        setWsState("offline");
        return;
      }
      ws.onopen = () => {
        if (!alive) return;
        retryMs = 1500;
        setWsState("connected");
        pingTimer = window.setInterval(() => {
          if (ws && ws.readyState === WebSocket.OPEN) {
            ws.send("ping");
          }
        }, 25000);
      };
      ws.onmessage = (ev) => {
        if (!alive) return;
        try {
          const data = JSON.parse(ev.data);
          if (data?.type === "twin_notification") {
            setLatestEvent(data as TwinPushEvent);
            if (document.hidden && "Notification" in window && Notification.permission === "granted") {
              new Notification(data.title || "Loka Twin", { body: data.body || "" });
            }
          }
        } catch {
          /* ignore non-JSON frames */
        }
      };
      ws.onclose = () => {
        if (pingTimer !== null) {
          clearInterval(pingTimer);
          pingTimer = null;
        }
        if (!alive) return;
        setWsState("offline");
        retryTimer = window.setTimeout(() => {
          retryMs = Math.min(retryMs * 1.8, 15000);
          void connect();
        }, retryMs);
      };
      ws.onerror = () => {
        ws?.close();
      };
    };

    void connect();
    return () => {
      alive = false;
      if (pingTimer !== null) clearInterval(pingTimer);
      if (retryTimer !== null) clearTimeout(retryTimer);
      ws?.close();
    };
  }, [twinId]);

  // Check if already subscribed in Service Worker
  useEffect(() => {
    if (typeof window === "undefined" || !("serviceWorker" in navigator) || !("PushManager" in window)) {
      return;
    }
    navigator.serviceWorker
      .getRegistration("/sw.js")
      .then((reg) => reg?.pushManager.getSubscription())
      .then((sub) => {
        if (sub) setSubscribed(true);
      })
      .catch(() => undefined);
  }, []);

  const enableOfflinePush = useCallback(async () => {
    if (!twinId) return;
    if (!("Notification" in window) || !("serviceWorker" in navigator) || !("PushManager" in window)) {
      setPushPermission("unsupported");
      setNotice("This browser does not support Web Push.");
      return;
    }
    setBusy(true);
    setNotice("");
    try {
      const perm = await Notification.requestPermission();
      setPushPermission(perm);
      if (perm !== "granted") {
        setNotice("Notification permission was not granted.");
        return;
      }
      const reg = await navigator.serviceWorker.register("/sw.js");
      await navigator.serviceWorker.ready;
      const keyRes = await fetch("/api/twin/v1/push/vapid-public-key", { cache: "no-store" });
      if (!keyRes.ok) throw new Error("Failed to fetch VAPID public key");
      const { public_key } = (await keyRes.json()) as { public_key: string };
      let sub = await reg.pushManager.getSubscription();
      if (sub) {
        // Re-subscribe cleanly so the subscription matches the current server VAPID key.
        await sub.unsubscribe().catch(() => undefined);
      }
      sub = await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(public_key),
      });
      const json = sub.toJSON();
      const headers = await authHeaders();
      const saveRes = await fetch(`/api/twin/v1/twins/${encodeURIComponent(twinId)}/push/subscribe`, {
        method: "POST",
        headers,
        body: JSON.stringify({
          endpoint: json.endpoint,
          keys: json.keys || {},
          device_label: navigator.userAgent.slice(0, 48),
        }),
      });
      if (!saveRes.ok) throw new Error(`Subscribe failed (HTTP ${saveRes.status})`);
      setSubscribed(true);
      setNotice("Offline push enabled · Service Worker subscribed");
    } catch (err) {
      setNotice(String((err as Error)?.message || err));
    } finally {
      setBusy(false);
    }
  }, [twinId, authHeaders]);

  const sendTestPush = useCallback(async () => {
    if (!twinId) return;
    setBusy(true);
    setNotice("");
    try {
      const headers = await authHeaders();
      const res = await fetch(`/api/twin/v1/twins/${encodeURIComponent(twinId)}/events/webhook`, {
        method: "POST",
        headers,
        body: JSON.stringify({
          source: "loka-round-exchange",
          event_type: "proposal",
          title: "Loka Round Exchange · Pipeline #14",
          summary: "Your cloud Twin drafted a 350 USDC bid inside your 500 USDC guardrail.",
          url: "/twin?section=apps",
          urgency: "normal",
        }),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = (await res.json()) as {
        event?: TwinPushEvent;
        ws_sent?: number;
        push_sent?: number;
        subscriptions?: number;
        push_errors?: string[];
      };
      if (data.event) {
        setLatestEvent(data.event);
      }
      const wsCount = data.ws_sent ?? 0;
      const pushCount = data.push_sent ?? 0;
      const errNote = data.push_errors?.length ? ` (${data.push_errors[0]})` : "";
      setNotice(`Delivered: ${wsCount} live WS · ${pushCount} offline Web Push${errNote}`);
    } catch (err) {
      setNotice(String((err as Error)?.message || err));
    } finally {
      setBusy(false);
    }
  }, [twinId, authHeaders]);

  return {
    wsState,
    pushPermission,
    subscribed,
    busy,
    notice,
    latestEvent,
    dismissEvent: () => setLatestEvent(null),
    enableOfflinePush,
    sendTestPush,
  };
}
