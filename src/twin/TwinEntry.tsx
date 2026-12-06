import React, { useEffect, useMemo, useRef, useState } from "react";
import { PrivyProvider, useLoginWithEmail, usePrivy } from "@privy-io/react-auth";
import { twinClient } from "../api/twin";
import { LangSwitch, tr } from "../i18n";
import TwinScreen from "./TwinScreen";
import { TwinSessionProvider } from "./TwinSession";
import "./twin-profile.css";

type AuthConfig = { mode: "demo" } | { mode: "privy"; app_id: string; client_id?: string };
const demo = { client: twinClient({ getToken: async () => "via-proxy" }), subject: null };

function Gate({ children }: { children: React.ReactNode }) {
  return <div className="twin-root">
    <main className="twin-gate">
      <header><strong>Loka</strong><LangSwitch /></header>
      {children}
    </main>
  </div>;
}

function EmailLogin({ ready }: { ready: boolean }) {
  const { sendCode, loginWithCode } = useLoginWithEmail();
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState<"send" | "verify" | null>(null);

  const request = async (action: "send" | "verify") => {
    setBusy(true);
    setFailed(null);
    try {
      if (action === "send") {
        await sendCode({ email: email.trim() });
        setSent(true);
        setCode("");
      } else {
        await loginWithCode({ code: code.trim() });
      }
    } catch {
      setFailed(action);
    } finally {
      setBusy(false);
    }
  };

  return <Gate>
    <h1>{tr("登录我的分身", "Sign in to my twin")}</h1>
    <p>{sent ? tr(`验证码已发往 ${email.trim()}。`, `A verification code was sent to ${email.trim()}.`)
      : tr("输入邮箱，验证后可打开自己的分身。", "Enter your email to verify access to your own twin.")}</p>
    <form onSubmit={(event) => { event.preventDefault(); void request(sent ? "verify" : "send"); }}>
      {sent
        ? <label>{tr("邮箱验证码", "Email verification code")}
          <input required key="code" type="text" inputMode="numeric" autoComplete="one-time-code"
            value={code} onChange={(event) => setCode(event.target.value)} />
        </label>
        : <label>{tr("邮箱", "Email")}
          <input required key="email" type="email" autoComplete="email" value={email}
            onChange={(event) => setEmail(event.target.value)} />
        </label>}
      {failed && <p role="alert">{failed === "send"
        ? tr("暂时发不出验证码，请检查邮箱后重试。", "Could not send a code. Check your email address and try again.")
        : tr("验证失败，请检查验证码或重新发送。", "Verification failed. Check the code or request a new one.")}</p>}
      <button className="primary" disabled={!ready || busy}>{busy ? tr("请稍等…", "Please wait…")
        : sent ? tr("验证并登录", "Verify and sign in") : tr("发送验证码", "Send verification code")}</button>
      {sent && <div className="twin-gate-actions">
        <button type="button" disabled={busy} onClick={() => { setSent(false); setFailed(null); }}>
          {tr("换邮箱", "Change email")}
        </button>
        <button type="button" disabled={busy} onClick={() => void request("send")}>
          {tr("重发验证码", "Resend code")}
        </button>
      </div>}
    </form>
  </Gate>;
}

function VerifiedTwin() {
  const { ready, authenticated, user, getAccessToken, logout } = usePrivy();
  const getToken = useRef(getAccessToken);
  getToken.current = getAccessToken;
  const client = useMemo(() => twinClient({ getToken: () => getToken.current() }), []);
  if (!ready) return <Gate><p role="status">{tr("正在连接登录服务…", "Connecting to sign-in…")}</p></Gate>;
  if (!authenticated || !user) return <EmailLogin ready={ready} />;
  return <TwinSessionProvider value={{ client, subject: user.id, getToken: () => getToken.current(), logout }}>
    <TwinScreen key={user.id} />
  </TwinSessionProvider>;
}

export default function TwinEntry() {
  const [config, setConfig] = useState<AuthConfig | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    const request = new AbortController();
    fetch("/api/twin/v1/auth/config", { signal: request.signal, cache: "no-store" })
      .then((answer) => {
        if (!answer.ok) throw new Error();
        return answer.json();
      })
      .then((data: AuthConfig) => {
        if (data.mode !== "demo" && (data.mode !== "privy" || !data.app_id)) throw new Error();
        setConfig(data);
      })
      .catch(() => { if (!request.signal.aborted) setFailed(true); });
    return () => request.abort();
  }, []);

  if (!config) return <Gate>
    <p role={failed ? "alert" : "status"}>{failed
      ? tr("分身登录服务暂不可用。", "Twin sign-in is unavailable.")
      : tr("正在连接分身…", "Connecting to your twin…")}</p>
    {failed && <button className="primary" onClick={() => location.reload()}>{tr("重试", "Retry")}</button>}
  </Gate>;
  if (config.mode === "demo") return <TwinSessionProvider value={demo}><TwinScreen /></TwinSessionProvider>;
  return <PrivyProvider appId={config.app_id} clientId={config.client_id || undefined}
    config={{ loginMethods: ["email"], embeddedWallets: { ethereum: { createOnLogin: "off" } } }}>
    <VerifiedTwin />
  </PrivyProvider>;
}
