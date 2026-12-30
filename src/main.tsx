import ExperienceIdentity from "./ExperienceIdentity";
import TwinEntry from "./twin/TwinEntry";
import SingleCanvasApp from "./canvas/SingleCanvasApp";
import { PrivyStudioBridge } from "./tv/PrivyStudioBridge";
import { installTwinDiagnostics, TwinErrorBoundary } from "./twin/TwinDiagnostics";
import Workspace from "./board/Board";
import React, { useEffect, useState, useCallback } from "react";
import { createRoot } from "react-dom/client";
import { PrivyProvider, usePrivy, useCreateWallet } from "@privy-io/react-auth";
import type { Account, Companion } from "./contracts";
import "./style.css";
import { LangRoot, LangSwitch, dateLocale, tr } from "./i18n";
const messageText = (code: string): string | undefined =>
  ({
    USERNAME_TAKEN: tr("这个用户名已被使用，请换一个。", "That username is taken. Please choose another."),
    USERNAME_INVALID: tr("用户名需为 2–24 个字，支持中文、字母、数字和常见分隔符。", "Usernames are 2–24 characters: letters, numbers, Chinese characters and common separators."),
    AI_NAME_INVALID: tr("名字需为 1–24 个字，请勿使用特殊符号。", "Names are 1–24 characters, without special symbols."),
    SESSION_INVALID_OR_EXPIRED: tr("登录已过期，请退出后重新验证邮箱。", "Your session has expired. Sign out and verify your email again."),
    PROFILE_REQUIRED: tr("请先保存个人用户名。", "Save your username first."),
  })[code];
function Character() {
  return <div className="character" role="img" aria-label={tr("银紫色 Loka 角色", "Silver-violet Loka character")} />;
}
function App() {
  const { ready, authenticated, login, logout, getAccessToken } = usePrivy();
  const { createWallet } = useCreateWallet();
  const [me, setMe] = useState<Account | null>(null),
    [ai, setAI] = useState<Companion | null>(null),
    [name, setName] = useState(""),
    [aiName, setAIName] = useState(""),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [status, setStatus] = useState(""),
    [page, setPage] = useState("home"),
    [loaded, setLoaded] = useState(false);
  const api = useCallback(
    async (path: string, method = "GET", body?: unknown) => {
      const token = await getAccessToken();
      if (!token) throw Error("SESSION_INVALID_OR_EXPIRED");
      const r = await fetch(path, {
        method,
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        body: body ? JSON.stringify(body) : undefined,
      });
      const result = await r.json();
      if (!r.ok) throw Error(result.error || tr("暂时无法连接服务，请重试。", "Can't reach the service right now. Please try again."));
      return result;
    },
    [getAccessToken],
  );
  const refresh = useCallback(async () => {
    const account = await api("/api/me");
    setMe(account);
    setName(account.profile?.username || "");
    if (account.profile) {
      const result = await api("/api/companion");
      setAI(result.companion);
      setAIName(result.companion?.name || "");
    }
    setLoaded(true);
  }, [api]);
  useEffect(() => {
    let active = true;
    if (ready && authenticated) {
      refresh().catch((e) => {
        if (active) {
          setError(messageText(e.message) || e.message);
          setLoaded(true);
        }
      });
    } else {
      setMe(null);
      setAI(null);
      setLoaded(false);
    }
    return () => {
      active = false;
    };
  }, [ready, authenticated, refresh]);
  async function run(work: () => Promise<void>) {
    if (busy) return;
    setBusy(true);
    setError("");
    setStatus("");
    try {
      await work();
    } catch (e) {
      setError(messageText((e as Error).message) || (e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  const saveProfile = (e: React.FormEvent) => {
    e.preventDefault();
    void run(async () => {
      await api("/api/me", "PUT", { username: name });
      await refresh();
      setStatus(tr("个人资料已保存。", "Profile saved."));
    });
  };
  const saveAI = (e: React.FormEvent) => {
    e.preventDefault();
    void run(async () => {
      const result = await api("/api/companion", "PUT", { name: aiName });
      setAI(result.companion);
      setPage("home");
      setStatus(tr("名字已保存，AI 身份保持不变。", "Name saved. The AI identity stays the same."));
    });
  };
  const copy = (value: string) =>
    void run(async () => {
      await navigator.clipboard.writeText(value);
      setStatus(tr("已复制。", "Copied."));
    });
  return (
    <main>
      <header>
        <a href="/" className="brand">
          Loka<span>{tr("与你一起成长", "Growing with you")}</span>
        </a>
        <LangSwitch />
        {authenticated && (
          <button
            className="quiet"
            disabled={busy}
            onClick={() =>
              void run(async () => {
                await logout();
                setMe(null);
                setAI(null);
                setPage("home");
              })
            }
          >
            {tr("退出", "Sign out")}
          </button>
        )}
      </header>
      {!ready ? (
        <p role="status">{tr("正在连接登录服务…", "Connecting to sign-in…")}</p>
      ) : !authenticated ? (
        <section>
          <img
            className="brand-symbol"
            src="/brand/loka-mark.svg"
            alt={tr("Loka 品牌标志", "Loka logo")}
          />
          <small>{tr("属于你的个人 AI", "Your personal AI")}</small>
          <h1>
            {tr("从相识开始，", "It starts with getting to know you,")}
            <br />
            {tr("一起形成判断。", "then forming judgments together.")}
          </h1>
          <p>{tr("通过邮箱建立你的账户，再为自己的 Loka 起一个名字。", "Create your account with email, then give your Loka a name.")}</p>
          <button
            className="primary"
            onClick={() => login({ loginMethods: ["email"] })}
          >
            {tr("邮箱注册 / 登录", "Sign up / sign in with email")}
          </button>
          <button
            className="quiet full"
            onClick={() => login({ loginMethods: ["email"] })}
          >
            {tr("已有账户？验证邮箱恢复登录", "Have an account? Verify your email to sign back in")}
          </button>
          <p className="note">{tr("验证码由登录服务发送。已有账户会恢复原有身份。", "The sign-in service sends the code. Existing accounts keep their identity.")}</p>
        </section>
      ) : !loaded ? (
        <p role="status">{tr("正在恢复你的空间…", "Restoring your space…")}</p>
      ) : !me ? (
        <section>
          <h1>{tr("账户连接未完成", "Account not connected yet")}</h1>
          <button onClick={() => void run(refresh)}>{tr("重新连接", "Reconnect")}</button>
        </section>
      ) : !me.profile ? (
        <section>
          <small>{tr("01 / 本人的身份", "01 / Who you are")}</small>
          <h1>{tr("先认识你。", "First, about you.")}</h1>
          <p>{me.email}</p>
          <form onSubmit={saveProfile}>
            <label htmlFor="username">{tr("个人用户名", "Username")}</label>
            <input
              id="username"
              autoComplete="nickname"
              required
              minLength={2}
              maxLength={24}
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
            <p className="note">{tr("用户名可以修改，个人 ID 不会随之改变。", "You can change your username; your personal ID stays the same.")}</p>
            <button className="primary" disabled={busy}>
              {busy ? tr("保存中…", "Saving…") : tr("保存并认识 Loka", "Save and meet Loka")}
            </button>
          </form>
        </section>
      ) : !ai ? (
        <section>
          <small>{tr("02 / 你的 Loka", "02 / Your Loka")}</small>
          <Character />
          <h1>{tr("给它一个名字。", "Give it a name.")}</h1>
          <p>{tr("它已经拥有理解世界的基础能力。属于你的共同经历，从这里开始。", "It already understands the world. The experiences you share start here.")}</p>
          <form onSubmit={saveAI}>
            <label htmlFor="ai-name">{tr("Loka 的名字", "Your Loka's name")}</label>
            <input
              id="ai-name"
              required
              maxLength={24}
              value={aiName}
              onChange={(e) => setAIName(e.target.value)}
            />
            <button className="primary" disabled={busy}>
              {busy ? tr("创建中…", "Creating…") : tr("建立我们的共同身份", "Create our shared identity")}
            </button>
          </form>
        </section>
      ) : (
        <>
          <nav aria-label={tr("主导航", "Main navigation")}>
            {[
              ["home", tr("我的 Loka", "My Loka")],
              ["growth", tr("成长", "Growth")],
              ["space", tr("我的空间", "My space")],
            ].map(([id, label]) => (
              <button
                key={id}
                aria-current={page === id ? "page" : undefined}
                onClick={() => setPage(id)}
              >
                {label}
              </button>
            ))}
          </nav>
          {page === "home" ? (
            <section>
              <small>{tr("共同经历 · 持续成长", "Shared experience · growing together")}</small>
              <Character />
              <h1>{tr(`${ai.name}，在这里。`, `${ai.name} is here.`)}</h1>
              <p>
                {tr(`你好，${me.profile.username}。你的 Loka 身份已保存在账户中，重新登录后会继续保留。`, `Hi, ${me.profile.username}. Your Loka identity is saved to your account and stays when you sign back in.`)}
              </p>
              <article>
                <h2>{tr("从真实资料开始了解", "Learning from real sources")}</h2>
                <p>
                  {tr("资料连接与判断服务尚未接入。接入后，Loka 才能依据获准的经历提出判断。", "Source connections and the judgment service aren't connected yet. Once they are, Loka can form judgments from the experiences you allow.")}
                </p>
                <button className="quiet" onClick={() => setPage("sources")}>
                  {tr("查看资料连接", "View source connections")}
                </button>
              </article>
            </section>
          ) : page === "growth" ? (
            <section>
              <small>{tr("培养与验证", "Training and verification")}</small>
              <h1>{tr("成长，要有依据。", "Growth needs evidence.")}</h1>
              <article>
                <h2>{tr("还没有已验证能力", "No verified skills yet")}</h2>
                <p>
                  {tr("模型与训练接口尚未接入。学习计划、预算确认和能力验证将在服务启用后开放。", "The model and training interfaces aren't connected yet. Learning plans, budget approval and skill verification open once they are.")}
                </p>
                <p className="note">
                  {tr("当前不会产生学习费用，也不会将命名或使用次数计作能力提升。", "No learning costs are incurred now, and naming or usage counts never count as skill gains.")}
                </p>
              </article>
            </section>
          ) : page === "sources" ? (
            <section>
              <button className="quiet" onClick={() => setPage("home")}>
                {tr("返回我的 Loka", "Back to my Loka")}
              </button>
              <h1>{tr("资料与用途", "Sources and uses")}</h1>
              <p>{tr("每个来源单独授权。推理与训练许可分别管理。", "Each source is authorised separately. Inference and training permissions are managed apart.")}</p>
              {[tr("日历与安排", "Calendar and schedule"), tr("文件与笔记", "Files and notes"), tr("健康记录", "Health records")].map((label) => (
                <article key={label}>
                  <h2>{label}</h2>
                  <p>{tr("连接服务未接入 · 尚未读取资料", "Not connected · nothing read yet")}</p>
                </article>
              ))}
            </section>
          ) : (
            <section>
              <h1>{tr("我的空间", "My space")}</h1>
              <article>
                <h2>{tr("个人身份", "Personal identity")}</h2>
                <p>{me.email}</p>
                <p className="address">{me.id}</p>
                <button className="quiet" onClick={() => copy(me.id)}>
                  {tr("复制个人 ID", "Copy personal ID")}
                </button>
                <form onSubmit={saveProfile}>
                  <label htmlFor="profile-name">{tr("个人用户名", "Username")}</label>
                  <input
                    id="profile-name"
                    required
                    minLength={2}
                    maxLength={24}
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                  />
                  <button disabled={busy}>{tr("保存用户名", "Save username")}</button>
                </form>
              </article>
              <article>
                <h2>{tr("Loka 身份卡", "Loka identity card")}</h2>
                <p className="address">{ai.ai_id}</p>
                <p className="note">
                  {tr("诞生于 ", "Born ")}{new Date(ai.created_at).toLocaleDateString(dateLocale())}
                </p>
                <button className="quiet" onClick={() => copy(ai.ai_id)}>
                  {tr("复制 AI ID", "Copy AI ID")}
                </button>
                <form onSubmit={saveAI}>
                  <label htmlFor="rename">{tr("角色名字", "Name")}</label>
                  <input
                    id="rename"
                    value={aiName}
                    required
                    maxLength={24}
                    onChange={(e) => setAIName(e.target.value)}
                  />
                  <button disabled={busy}>{tr("保存名字", "Save name")}</button>
                </form>
              </article>
              <article>
                <h2>{tr("我的钱包", "My wallet")}</h2>
                {me.wallets.length ? (
                  <>
                    <small>{tr("EVM · 公开收款地址", "EVM · public receiving address")}</small>
                    <p className="address">{me.wallets[0].address}</p>
                    <button
                      className="quiet"
                      onClick={() => copy(me.wallets[0].address)}
                    >
                      {tr("复制地址", "Copy address")}
                    </button>
                    <p className="note">
                      {tr("资产、转账及恢复操作界面尚未接入；当前不会发起资产授权。", "Assets, transfers and recovery aren't available yet; no asset approvals are requested.")}
                    </p>
                  </>
                ) : (
                  <>
                    <p>{tr("钱包尚未准备完成。你仍可使用账户与 Loka。", "Your wallet isn't ready yet. You can still use your account and Loka.")}</p>
                    <button
                      disabled={busy}
                      onClick={() =>
                        void run(async () => {
                          await createWallet();
                          await refresh();
                          setStatus(tr("钱包状态已更新。", "Wallet status updated."));
                        })
                      }
                    >
                      {busy ? tr("准备中…", "Preparing…") : tr("准备 / 重试钱包", "Prepare / retry wallet")}
                    </button>
                  </>
                )}
                <p className="note">{tr("请妥善保存钱包的恢复方式。私钥由 Privy 保护，账户 API 不接收私钥。私钥导出与备份入口尚未接入；接入后请在安全环境中完成备份，不要通过聊天、邮件或截图分享私钥。", "Keep your wallet recovery method safe. Privy protects the private key; the account API never receives it. Key export and backup aren't available yet. When they are, back up somewhere secure, and never share a private key by chat, email or screenshot.")}</p>
              </article>
            </section>
          )}
        </>
      )}
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      <p role="status" aria-live="polite">
        {status}
      </p>
    </main>
  );
}
function Bootstrap() {
  const [config, setConfig] = useState<{
      appId: string;
      clientId: string;
      ready: boolean;
    } | null>(null),
    [error, setError] = useState(false);
  useEffect(() => {
    fetch("/api/config")
      .then((r) => {
        if (!r.ok) throw Error();
        return r.json();
      })
      .then(setConfig)
      .catch(() => setError(true));
  }, []);
  if (!config || !config.ready || error)
    return (
      <main>
        <header>
          <span className="brand">
            Loka<span>{tr("你的个人 AI", "Your personal AI")}</span>
          </span>
          <LangSwitch />
        </header>
        <img
          className="brand-symbol"
          src="/brand/loka-mark.svg"
          alt={tr("Loka 品牌标志", "Loka logo")}
        />
        <small>{tr("账户与共同身份", "Account and shared identity")}</small>
        <h1>
          {error ? tr("暂时无法连接", "Can't connect right now") : tr("从相识开始，", "It starts with getting to know you,")}
          <br />
          {error ? tr("请稍后重试。", "Please try again later.") : tr("一起形成判断。", "then forming judgments together.")}
        </h1>
        <p>
          {!config && !error
            ? tr("正在检查登录服务…", "Checking the sign-in service…")
            : tr("邮箱登录服务尚未开通，请待服务配置完成后再注册。", "Email sign-in isn't set up yet. Please sign up once the service is configured.")}
        </p>
        <article>
          <h2>{tr("你的身份会持续保留", "Your identity is kept")}</h2>
          <p>
            {tr("使用邮箱注册或登录，建立个人 ID，为 Loka 命名。账户、AI 身份和钱包地址分别管理。", "Sign up or sign in with email, get a personal ID, and name your Loka. Account, AI identity and wallet address are managed separately.")}
          </p>
        </article>
        <a className="mirror-link" href="/design">
          {tr("查看完整产品流程 →", "See the full product flow →")}
        </a>
        <button className="primary" onClick={() => location.reload()}>
          {tr("重新检查服务", "Check again")}
        </button>
      </main>
    );
  return (
    <PrivyProvider
      appId={config.appId}
      clientId={config.clientId || undefined}
      config={{
        loginMethods: ["email"],
        appearance: { theme: "light", accentColor: "#726286" },
        embeddedWallets: { ethereum: { createOnLogin: "all-users" } },
      }}
    >
      <App />
    </PrivyProvider>
  );
}
const hasJoinHash = typeof location !== "undefined" && location.hash.startsWith("#join=");
const twinPage =
  (["/", "/twin", "/twin/profile", "/oauth/authorize"].includes(location.pathname) || hasJoinHash) &&
  !new URLSearchParams(location.search).has("identity");
if (twinPage) installTwinDiagnostics();

createRoot(document.getElementById("root")!).render(
  <LangRoot>
    {() =>
      new URLSearchParams(location.search).has("identity")
        ? <ExperienceIdentity />
        : location.pathname === "/design"
          ? <div className="h5-phone"><Workspace /></div>
          : location.pathname === "/studio" ||
              location.pathname.startsWith("/studio/") ||
              location.pathname.endsWith("/studio") ||
              location.pathname.endsWith("/studio/")
            ? <TwinErrorBoundary><PrivyStudioBridge><SingleCanvasApp /></PrivyStudioBridge></TwinErrorBoundary>
            : twinPage
              ? <TwinErrorBoundary><TwinEntry /></TwinErrorBoundary>
              : <Bootstrap />
    }
  </LangRoot>,
);
