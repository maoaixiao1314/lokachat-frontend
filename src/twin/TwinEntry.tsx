import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  PrivyProvider,
  useLoginWithEmail,
  useLoginWithOAuth,
  usePrivy,
} from "@privy-io/react-auth";
import { LangSwitch, tr } from "../i18n";
import TwinWorkbench from "../scout/TwinWorkbench";
import ScoutGuestRoom from "../scout/ScoutGuestRoom";
import ScoutOAuthAuthorize from "../scout/ScoutOAuthAuthorize";
import { parseJoinHash } from "../scout/scoutApi";
import "./twin-profile.css";
import "./twin-auth.css";

type AuthConfig =
  | { mode: "demo" }
  | { mode: "privy"; app_id: string; client_id?: string };

function LokaMark() {
  return (
    <span className="tv2-auth-mark" aria-hidden="true">
      <svg width="20" height="20" viewBox="0 0 26 26" fill="none" stroke="#234766" strokeWidth="3">
        <path d="M3 3v10q0 10 10 10h10M10 3v10q0 3 3 3h10M17 3v6h6" />
      </svg>
    </span>
  );
}

function GoogleIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#EA4335"
        d="M12 10.2v3.9h5.5c-.24 1.26-.96 2.33-2.04 3.04l3.3 2.56c1.92-1.77 3.04-4.38 3.04-7.48 0-.72-.06-1.41-.19-2.02H12Z"
      />
      <path
        fill="#34A853"
        d="M12 22c2.7 0 4.96-.9 6.62-2.44l-3.3-2.56c-.91.61-2.07.98-3.32.98-2.56 0-4.73-1.73-5.5-4.05H3.1v2.64A10 10 0 0 0 12 22Z"
      />
      <path
        fill="#4A90E2"
        d="M6.5 13.93A5.99 5.99 0 0 1 6.18 12c0-.67.12-1.32.32-1.93V7.43H3.1A10 10 0 0 0 2 12c0 1.61.39 3.14 1.1 4.57l3.4-2.64Z"
      />
      <path
        fill="#FBBC05"
        d="M12 6.02c1.47 0 2.79.51 3.83 1.5l2.87-2.87C16.95 3.01 14.7 2 12 2A10 10 0 0 0 3.1 7.43l3.4 2.64C7.27 7.75 9.44 6.02 12 6.02Z"
      />
    </svg>
  );
}

function GitHubIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path
        fillRule="evenodd"
        clipRule="evenodd"
        d="M12 2C6.477 2 2 6.484 2 12.017c0 4.425 2.865 8.18 6.839 9.504.5.092.682-.217.682-.483 0-.237-.008-.868-.013-1.703-2.782.605-3.369-1.343-3.369-1.343-.454-1.158-1.11-1.466-1.11-1.466-.908-.62.069-.608.069-.608 1.003.07 1.53 1.032 1.53 1.032.892 1.53 2.341 1.088 2.91.832.092-.647.35-1.088.636-1.338-2.22-.253-4.555-1.113-4.555-4.951 0-1.093.39-1.988 1.029-2.688-.103-.253-.446-1.272.098-2.65 0 0 .84-.27 2.75 1.026A9.564 9.564 0 0 1 12 6.844a9.59 9.59 0 0 1 2.504.337c1.909-1.296 2.747-1.027 2.747-1.027.546 1.379.202 2.398.1 2.651.64.7 1.028 1.595 1.028 2.688 0 3.848-2.339 4.695-4.566 4.943.359.309.678.92.678 1.855 0 1.338-.012 2.419-.012 2.747 0 .268.18.58.688.482A10.02 10.02 0 0 0 22 12.017C22 6.484 17.522 2 12 2Z"
      />
    </svg>
  );
}

function Gate({ children }: { children: React.ReactNode }) {
  return (
    <div className="tv2-auth-shell">
      <header className="tv2-auth-topbar">
        <a className="tv2-auth-brand" href="/twin">
          <LokaMark />
          <span className="tv2-auth-brand-text">
            <strong>LokaChat</strong>
            <span>Scout</span>
          </span>
        </a>
        <LangSwitch />
      </header>
      <main className="tv2-auth-stage">
        <div className="tv2-auth-split">
          <section className="tv2-auth-showcase" aria-hidden="false">
            <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 14 }}>
              <img
                src="/twin-mascot.webp"
                alt="Loka Twin"
                style={{ width: 64, height: 64, borderRadius: 18, background: "#eef4fa", padding: 4 }}
              />
              <span className="tv2-auth-eyebrow" style={{ marginBottom: 0 }}>
                {tr("1:1 数字分身 · 找人与模拟工作台", "1:1 Digital Twin · People & Worlds")}
              </span>
            </div>
            <h2 className="tv2-auth-hero-title">
              {tr("让你的 1:1 分身找到", "Let your 1:1 Twin find people who’ve ")}
              <em>{tr("真正做过这件事的人", "done it before")}</em>
            </h2>
            <p className="tv2-auth-hero-desc">
              {tr(
                "从一个具体问题开始。你的分身会检索公开资料、按真实经历排序推荐人选，并一键发起免注册邀请制双向私信。",
                "Start with a real problem. Your Twin checks public records, ranks people by verified work, and opens private invitation-based two-way chats.",
              )}
            </p>

            <div className="tv2-auth-preview-stack">
              <div className="tv2-auth-preview-card">
                <div className="tv2-auth-preview-top">
                  <div className="tv2-auth-preview-who">
                    <span className="tv2-auth-preview-avatar">DB</span>
                    <div>
                      <strong>Daniel Bartakovics</strong>
                      <small>Founder · Candidately</small>
                    </div>
                  </div>
                  <span className="tv2-auth-preview-rank">01</span>
                </div>
                <p>
                  {tr(
                    "曾联合创立招聘双边市场 Gustav，服务超 5,000 家机构并于 2023 年完成并购。",
                    "Co-founded Gustav, a hiring marketplace reaching 5,000+ staffing firms before its 2023 acquisition.",
                  )}
                </p>
                <div className="tv2-auth-preview-meta">
                  <span className="tv2-auth-preview-tag">{tr("公开档案核验", "Verified public record")}</span>
                  <span className="tv2-auth-preview-warm">{tr("🤝 建议开场白已生成", "🤝 Tailored opener ready")}</span>
                </div>
              </div>

              <div className="tv2-auth-preview-invite">
                <span className="tv2-auth-preview-dot" />
                <div>
                  <strong>{tr("一次性私密邀请链接", "One-time private invitation")}</strong>
                  <small>
                    {tr(
                      "对方无需注册账号，点开链接即可直接查看并双向回复。",
                      "Invited contacts can read and reply directly — no sign-up required.",
                    )}
                  </small>
                </div>
              </div>
            </div>

            <div className="tv2-auth-trust-row">
              <span>✓ {tr("基于公开出处核验", "Checked against public sources")}</span>
              <span>✓ {tr("越聊越懂你", "Learns more as you talk")}</span>
              <span>✓ {tr("隐私独立加密", "Private & encrypted")}</span>
            </div>
          </section>

          <section className="tv2-auth-card">{children}</section>
        </div>
      </main>
    </div>
  );
}

function EmailLogin({ ready }: { ready: boolean }) {
  const { sendCode, loginWithCode } = useLoginWithEmail();
  const { initOAuth } = useLoginWithOAuth();
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [oauthBusy, setOauthBusy] = useState<"google" | "github" | null>(null);
  const [cooldown, setCooldown] = useState(0);
  const [failed, setFailed] = useState<"send" | "verify" | "google" | "github" | null>(null);

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = window.setInterval(() => {
      setCooldown((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [cooldown]);

  const request = async (action: "send" | "verify") => {
    setBusy(true);
    setFailed(null);
    try {
      if (action === "send") {
        await sendCode({ email: email.trim() });
        setSent(true);
        setCode("");
        setCooldown(60);
      } else {
        await loginWithCode({ code: code.trim() });
      }
    } catch {
      setFailed(action);
    } finally {
      setBusy(false);
    }
  };

  const handleOAuth = async (provider: "google" | "github") => {
    setOauthBusy(provider);
    setFailed(null);
    try {
      await initOAuth({ provider });
    } catch {
      setFailed(provider);
    } finally {
      setOauthBusy(null);
    }
  };

  const errorText =
    failed === "send"
      ? tr("暂时发不出验证码，请检查邮箱地址后重试。", "Could not send a code. Check your email address and try again.")
      : failed === "verify"
        ? tr("验证码不正确或已过期，请检查后重试。", "Invalid or expired code. Please check and try again.")
        : failed === "google"
          ? tr("Google 一键登录暂未在后台启用，请先使用下方邮箱验证码登录。", "Google sign-in is not enabled yet. Please use email verification below.")
          : failed === "github"
            ? tr("GitHub 一键登录暂未在后台启用，请先使用下方邮箱验证码登录。", "GitHub sign-in is not enabled yet. Please use email verification below.")
            : null;

  return (
    <Gate>
      <div className="tv2-auth-head">
        <h1>
          {sent
            ? tr("输入邮箱验证码", "Check your inbox")
            : tr("登录 LokaChat", "Sign in to LokaChat")}
        </h1>
        <p>
          {sent
            ? tr(`我们已向 ${email.trim()} 发送了 6 位验证码。`, `We sent a 6-digit verification code to ${email.trim()}.`)
            : tr("使用 Google、GitHub 或邮箱验证码登录，立即开始找人。", "Continue with Google, GitHub, or email to start finding people.")}
        </p>
      </div>

      {!sent && (
        <>
          <div className="tv2-auth-oauth-group">
            <button
              type="button"
              className="tv2-auth-oauth"
              disabled={!ready || busy || Boolean(oauthBusy)}
              onClick={() => void handleOAuth("google")}
            >
              <GoogleIcon />
              <span>
                {oauthBusy === "google"
                  ? tr("正在跳转 Google…", "Connecting to Google…")
                  : tr("使用 Google 账号继续", "Continue with Google")}
              </span>
            </button>
            <button
              type="button"
              className="tv2-auth-oauth"
              disabled={!ready || busy || Boolean(oauthBusy)}
              onClick={() => void handleOAuth("github")}
            >
              <GitHubIcon />
              <span>
                {oauthBusy === "github"
                  ? tr("正在跳转 GitHub…", "Connecting to GitHub…")
                  : tr("使用 GitHub 账号继续", "Continue with GitHub")}
              </span>
            </button>
          </div>

          <div className="tv2-auth-divider">
            <span>{tr("或使用邮箱验证码", "or continue with email")}</span>
          </div>
        </>
      )}

      <form
        className="tv2-auth-form"
        onSubmit={(event) => {
          event.preventDefault();
          void request(sent ? "verify" : "send");
        }}
      >
        {sent ? (
          <label className="tv2-auth-field">
            <span className="tv2-auth-field-head">
              <span>{tr("6 位验证码", "Verification code")}</span>
            </span>
            <input
              className="tv2-auth-input is-code"
              required
              autoFocus
              key="code"
              type="text"
              inputMode="numeric"
              autoComplete="one-time-code"
              placeholder="000000"
              maxLength={8}
              value={code}
              onChange={(event) => setCode(event.target.value)}
            />
          </label>
        ) : (
          <label className="tv2-auth-field">
            <span className="tv2-auth-field-head">
              <span>{tr("邮箱地址", "Email address")}</span>
            </span>
            <input
              className="tv2-auth-input"
              required
              autoFocus
              key="email"
              type="email"
              autoComplete="email"
              placeholder="name@company.com"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
            />
          </label>
        )}

        {errorText && (
          <p className="tv2-auth-alert" role="alert">
            {errorText}
          </p>
        )}

        <button className="tv2-auth-primary" disabled={!ready || busy || Boolean(oauthBusy)}>
          {busy
            ? tr("请稍等…", "Please wait…")
            : sent
              ? tr("验证并进入", "Verify & continue")
              : tr("获取验证码", "Continue with Email")}
        </button>

        {sent && (
          <div className="tv2-auth-subactions">
            <button
              type="button"
              className="tv2-auth-link"
              disabled={busy}
              onClick={() => {
                setSent(false);
                setFailed(null);
                setCooldown(0);
              }}
            >
              {tr("← 更换邮箱", "← Change email")}
            </button>
            <button
              type="button"
              className="tv2-auth-link"
              disabled={busy || cooldown > 0}
              onClick={() => void request("send")}
            >
              {cooldown > 0
                ? tr(`${cooldown}s 后可重发`, `Resend in ${cooldown}s`)
                : tr("重发验证码", "Resend code")}
            </button>
          </div>
        )}
      </form>

      <footer className="tv2-auth-foot">
        {tr(
          "你的分身记忆与授权凭据均采用独立加密存储，仅你本人可访问。",
          "Your twin memory and connected accounts are encrypted and private to you.",
        )}
      </footer>
    </Gate>
  );
}

function VerifiedTwin() {
  const { ready, authenticated, user, getAccessToken, logout } = usePrivy();
  const getToken = useRef(getAccessToken);
  getToken.current = getAccessToken;
  // Keep one identity across renders: TwinWorkbench reloads (and returns to the main chat)
  // whenever this function changes, and a language switch re-renders from the root.
  const stableGetToken = useCallback(() => getToken.current(), []);

  if (!ready) {
    return (
      <Gate>
        <div className="tv2-auth-loading" role="status">
          <span className="tv2-auth-spinner" aria-hidden="true" />
          <span>{tr("正在连接安全登录服务…", "Connecting to sign-in…")}</span>
        </div>
      </Gate>
    );
  }
  if (!authenticated || !user) return <EmailLogin ready={ready} />;
  if (window.location.pathname === "/oauth/authorize") {
    return <ScoutOAuthAuthorize getToken={stableGetToken} />;
  }
  return (
    <TwinWorkbench
      key={user.id}
      getToken={stableGetToken}
      onLogout={() => void logout()}
    />
  );
}

export default function TwinEntry() {
  const [joinParams, setJoinParams] = useState<{ roomId: string; token: string } | null>(() =>
    typeof window !== "undefined" ? parseJoinHash(window.location.hash) : null,
  );
  const [config, setConfig] = useState<AuthConfig | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const onHash = () => setJoinParams(parseJoinHash(window.location.hash));
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);

  useEffect(() => {
    if (joinParams) return;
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
      .catch(() => {
        if (!request.signal.aborted) setFailed(true);
      });
    return () => request.abort();
  }, []);

  if (joinParams) {
    return <ScoutGuestRoom roomId={joinParams.roomId} token={joinParams.token} />;
  }

  if (!config) {
    return (
      <Gate>
        {failed ? (
          <>
            <div className="tv2-auth-head">
              <h1>{tr("暂时无法连接服务", "Service unavailable")}</h1>
              <p role="alert">
                {tr("分身登录服务暂不可用，请稍后重试。", "Twin sign-in is temporarily unavailable.")}
              </p>
            </div>
            <button className="tv2-auth-primary" onClick={() => location.reload()}>
              {tr("重新连接", "Retry")}
            </button>
          </>
        ) : (
          <div className="tv2-auth-loading" role="status">
            <span className="tv2-auth-spinner" aria-hidden="true" />
            <span>{tr("正在唤醒你的 Loka Twin…", "Waking up your Loka Twin…")}</span>
          </div>
        )}
      </Gate>
    );
  }

  if (config.mode === "demo") {
    if (window.location.pathname === "/oauth/authorize") {
      return <ScoutOAuthAuthorize />;
    }
    return <TwinWorkbench />;
  }

  return (
    <PrivyProvider
      appId={config.app_id}
      clientId={config.client_id || undefined}
      config={{
        loginMethods: ["email", "google", "github"],
        appearance: { theme: "light", accentColor: "#2563eb" },
        embeddedWallets: { ethereum: { createOnLogin: "off" } },
      }}
    >
      <VerifiedTwin />
    </PrivyProvider>
  );
}
