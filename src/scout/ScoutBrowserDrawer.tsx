import React, { useEffect, useRef, useState } from "react";
import { tr } from "../i18n";
import { isTakenOver, type ScoutBrowserSession } from "./scoutApi";

export default function ScoutBrowserDrawer({
  open,
  session,
  busy,
  error,
  onNavigate,
  onTakeoverToggle,
  onClose,
}: {
  open: boolean;
  session: ScoutBrowserSession | null;
  busy: boolean;
  error: string;
  onNavigate: (url: string) => Promise<void>;
  onTakeoverToggle: () => Promise<void>;
  onClose: () => void;
}) {
  const [urlInput, setUrlInput] = useState(session?.current_url || "");
  const [expanded, setExpanded] = useState(false);
  const iframeRef = useRef<HTMLIFrameElement | null>(null);

  useEffect(() => {
    if (session?.current_url) {
      setUrlInput(session.current_url);
      if (iframeRef.current?.contentWindow) {
        iframeRef.current.contentWindow.postMessage(
          { type: "navigate", url: session.current_url },
          "*",
        );
      }
    }
  }, [session?.current_url]);

  if (!open) return null;

  const isTakeover = isTakenOver(session);

  const submitUrl = (e: React.FormEvent) => {
    e.preventDefault();
    let target = urlInput.trim();
    if (!target) return;
    if (!/^https?:\/\//i.test(target)) target = `https://${target}`;
    void onNavigate(target);
  };

  return (
    <div className="scout-browser-backdrop" onClick={onClose}>
      <aside
        className={`scout-browser-drawer${expanded ? " expanded" : ""}`}
        aria-label={tr("内置云端浏览器", "Built-in Cloud Browser")}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="scout-browser-head">
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <span className="scout-browser-dot" />
            <strong>{tr("云端浏览器", "Cloud Browser")}</strong>
            {isTakeover && (
              <span className="scout-topic-tag" style={{ margin: 0, background: "#fef3c7", color: "#b45309" }}>
                {tr("人工接管中", "Takeover active")}
              </span>
            )}
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
            <button
              type="button"
              className="scout-pill-btn"
              style={{ padding: "5px 11px", fontSize: 12.5 }}
              disabled={busy || !session}
              onClick={() => void onTakeoverToggle()}
            >
              {isTakeover ? tr("交还分身", "Resume Twin") : tr("接管操作", "Take over")}
            </button>
            <button
              type="button"
              className="scout-pill-btn"
              style={{ padding: "5px 11px", fontSize: 12.5 }}
              onClick={() => setExpanded((v) => !v)}
            >
              {expanded ? tr("⤡ 还原", "⤡ Restore") : tr("⤢ 展开", "⤢ Expand")}
            </button>
            <button
              type="button"
              className="scout-pill-btn ghost"
              style={{ padding: "4px 9px", fontSize: 18 }}
              onClick={onClose}
              aria-label={tr("关闭浏览器", "Close browser")}
            >
              ×
            </button>
          </div>
        </div>

        <form className="scout-browser-urlbar" onSubmit={submitUrl}>
          <input
            value={urlInput}
            onChange={(e) => setUrlInput(e.target.value)}
            placeholder="https://www.linkedin.com/in/..."
          />
          <button type="submit" className="scout-submit" style={{ padding: "6px 14px", fontSize: 13 }} disabled={busy}>
            {busy ? tr("打开中…", "Loading…") : tr("前往", "Go")}
          </button>
        </form>

        <div className="scout-browser-stage">
          {error ? (
            <div style={{ padding: 28, textAlign: "center", color: "#516982" }}>
              <p style={{ marginBottom: 12 }}>{error}</p>
              {urlInput && (
                <a href={urlInput} target="_blank" rel="noreferrer" className="scout-pill-btn">
                  {tr("在新标签页打开原链接 ↗", "Open link in new tab ↗")}
                </a>
              )}
            </div>
          ) : session?.live_view_url ? (
            <iframe
              ref={iframeRef}
              src={session.live_view_url}
              title="LokaChat Cloud Browser"
              className="scout-browser-iframe"
              allow="clipboard-read; clipboard-write"
            />
          ) : (
            <div style={{ padding: 36, display: "flex", alignItems: "center", justifyContent: "center", gap: 10, color: "#516982" }}>
              <span className="scout-spinner" />
              <span>{tr("正在启动云端浏览器会话…", "Starting cloud browser session…")}</span>
            </div>
          )}
        </div>
      </aside>
    </div>
  );
}
