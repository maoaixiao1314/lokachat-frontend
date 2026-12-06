import React, { useMemo, useState } from "react";
import { tr } from "../i18n";
import type { TwinPushController } from "./useTwinPush";

type AutonomyLevel = "l1" | "l2" | "l3";
type DeploymentKind = "loka" | "agent" | "twin";

interface GuardrailNumber {
  kind: "number";
  key: string;
  labelZh: string;
  labelEn: string;
  value: string;
  step?: number;
  unit?: string;
}

interface GuardrailSelect {
  kind: "select";
  key: string;
  labelZh: string;
  labelEn: string;
  value: string;
  options: { value: string; labelZh: string; labelEn: string }[];
}

interface GuardrailToggle {
  kind: "toggle";
  key: string;
  labelZh: string;
  labelEn: string;
  descZh: string;
  descEn: string;
  value: boolean;
}

type Guardrail = GuardrailNumber | GuardrailSelect | GuardrailToggle;

interface Proposal {
  id: string;
  titleZh: string;
  titleEn: string;
  summaryZh: string;
  summaryEn: string;
  basisZh: string;
  basisEn: string;
  basisNodes: string[];
  tag: string;
  atZh: string;
  atEn: string;
  status: "pending" | "approved" | "declined";
}

interface BoundHabit {
  dimZh: string;
  dimEn: string;
  color: string;
  ruleZh: string;
  ruleEn: string;
  nodes: string[];
}

interface ActivityItem {
  id: string;
  atZh: string;
  atEn: string;
  titleZh: string;
  titleEn: string;
  detailZh: string;
  detailEn: string;
}

interface Deployment {
  id: string;
  kind: DeploymentKind;
  name: string;
  subtitleZh: string;
  subtitleEn: string;
  endpoint: string;
  externalUrl?: string;
  protocolZh: string;
  protocolEn: string;
  level: AutonomyLevel;
  paused: boolean;
  lastActiveZh: string;
  lastActiveEn: string;
  lastSummaryZh: string;
  lastSummaryEn: string;
  capabilitiesZh: string[];
  capabilitiesEn: string[];
  guardrails: Guardrail[];
  proposals: Proposal[];
  habits: BoundHabit[];
  activities: ActivityItem[];
}

interface CatalogService {
  id: string;
  name: string;
  endpoint: string;
  externalUrl?: string;
  recommended?: boolean;
  recommendReasonZh?: string;
  recommendReasonEn?: string;
  descZh: string;
  descEn: string;
  capabilitiesZh: string[];
  capabilitiesEn: string[];
  template: () => Deployment;
}

const INITIAL_DEPLOYMENTS: Deployment[] = [
  {
    id: "loka-round-exchange",
    kind: "loka",
    name: "Loka Round Exchange",
    subtitleZh: "管线交易所 · 以「Lin 的分身」身份派驻",
    subtitleEn: "Pipeline Exchange · Acting as Lin's Twin",
    endpoint: "loka-round-exchange.pages.dev",
    externalUrl: "https://loka-round-exchange.pages.dev/",
    protocolZh: "Loka 官方服务",
    protocolEn: "Loka Native",
    level: "l2",
    paused: false,
    lastActiveZh: "12 分钟前",
    lastActiveEn: "12m ago",
    lastSummaryZh: "正在追踪管线 #14 深度变化，已生成 2 条待审批申购与调仓提案",
    lastSummaryEn: "Monitoring Pipeline #14 liquidity; 2 allocation & spread proposals waiting",
    capabilitiesZh: ["读取轮次与深度", "草拟分批申购单", "调优挂单价差", "跳过未审计管线"],
    capabilitiesEn: ["Read rounds & depth", "Draft staged bids", "Rebalance quote spread", "Filter unverified rounds"],
    guardrails: [
      {
        kind: "number",
        key: "max_per_action",
        labelZh: "单笔操作上限 (USDC)",
        labelEn: "Max per action (USDC)",
        value: "500",
        step: 50,
        unit: "USDC",
      },
      {
        kind: "number",
        key: "daily_cap",
        labelZh: "每日累计上限 (USDC)",
        labelEn: "Daily spend cap (USDC)",
        value: "2000",
        step: 100,
        unit: "USDC",
      },
      {
        kind: "toggle",
        key: "verified_only",
        labelZh: "仅限已审计管线",
        labelEn: "Verified pipelines only",
        descZh: "自动拦截未验证或高异常标的",
        descEn: "Auto-skip unverified or opaque rounds",
        value: true,
      },
    ],
    proposals: [
      {
        id: "prop_ex_1",
        titleZh: "管线轮次 #14 · 分批小额申购提案",
        titleEn: "Pipeline Round #14 · Incremental allocation bid",
        summaryZh: "建议以 350 USDC 参与已验证管线 #14 首轮档位，未触及单笔 500 USDC 护栏上限。",
        summaryEn: "Propose a 350 USDC bid on verified Pipeline #14 initial tier — within your 500 USDC cap.",
        basisZh: "依据你的「渐进小步试错」与「优先风控」习惯",
        basisEn: "Based on your incremental sizing & risk-first habits",
        basisNodes: ["n6", "n21", "n22", "n68"],
        tag: "350 USDC",
        atZh: "12 分钟前",
        atEn: "12m ago",
        status: "pending",
      },
      {
        id: "prop_ex_2",
        titleZh: "管线轮次 #11 · 流动性挂单再平衡",
        titleEn: "Pipeline Round #11 · Rebalance quote spread",
        summaryZh: "市场价差收窄至 0.4%，建议微调挂单区间以降低滑点磨损。",
        summaryEn: "Spread narrowed to 0.4% — tighten quote band slightly to reduce slippage.",
        basisZh: "依据你的「先看实时数据再调优」决策风格",
        basisEn: "Based on your verify-live-data decision style",
        basisNodes: ["n16", "n20", "n24"],
        tag: "200 USDC",
        atZh: "1 小时前",
        atEn: "1h ago",
        status: "pending",
      },
    ],
    habits: [
      {
        dimZh: "风险偏好",
        dimEn: "Risk attitude",
        color: "#67d5f5",
        ruleZh: "拒绝一次性全仓高风险操作，按模块与小额分批验证",
        ruleEn: "Avoid all-in high-risk moves; validate incrementally in bounded steps",
        nodes: ["n21", "n22"],
      },
      {
        dimZh: "决策风格",
        dimEn: "Decision style",
        color: "#7cb8ff",
        ruleZh: "先对照真实数据与历史基准，再决定是否加码",
        ruleEn: "Benchmark concrete live data before increasing allocation",
        nodes: ["n16", "n17", "n20"],
      },
      {
        dimZh: "道德底线",
        dimEn: "Principles",
        color: "#f5d07a",
        ruleZh: "无充分依据绝不猜测，跳过未审计或信息不透明的管线",
        ruleEn: "Never guess without evidence; skip unverified or opaque pipelines",
        nodes: ["n1", "n2"],
      },
      {
        dimZh: "现实约束",
        dimEn: "Constraints",
        color: "#e9c88b",
        ruleZh: "在单笔与单日硬限额内运作，保留充足流动备用金",
        ruleEn: "Operate strictly inside per-action and daily budget limits",
        nodes: ["n68", "n69"],
      },
    ],
    activities: [
      {
        id: "act_ex_1",
        atZh: "今天 16:40",
        atEn: "Today 16:40",
        titleZh: "已自动跳过管线 #12（未通过审计校验）",
        titleEn: "Skipped Pipeline #12 — unverified audit status",
        detailZh: "触发你的底线规则「无充分依据不介入」，未生成提案。",
        detailEn: "Matched your evidence-first principle; no proposal created.",
      },
      {
        id: "act_ex_2",
        atZh: "今天 15:10",
        atEn: "Today 15:10",
        titleZh: "持续观察管线 #14 深度与轮次进度",
        titleEn: "Monitoring Pipeline #14 liquidity & round progress",
        detailZh: "已同步 6 笔撮合变化，波动率处于正常区间。",
        detailEn: "Synced 6 order updates; volatility remains within normal bounds.",
      },
    ],
  },
  {
    id: "agent-pr-reviewer",
    kind: "agent",
    name: "DevOps & PR Agent",
    subtitleZh: "外部 Personal Agent · 通过开放 MCP / A2A 协议协同",
    subtitleEn: "External Personal Agent · Connected via open MCP / A2A",
    endpoint: "mcp://agent.dev-review.io/a2a",
    protocolZh: "MCP / A2A 协议",
    protocolEn: "MCP / A2A",
    level: "l2",
    paused: false,
    lastActiveZh: "28 分钟前",
    lastActiveEn: "28m ago",
    lastSummaryZh: "已审查 evmos-precompile PR #418，起草了 1 条按你代码风格的评审意见",
    lastSummaryEn: "Reviewed evmos-precompile PR #418 and drafted 1 review comment in your style",
    capabilitiesZh: ["读取 PR Diff", "草拟代码评审意见", "触发测试流水线", "禁止直接合并主干"],
    capabilitiesEn: ["Inspect PR diffs", "Draft review comments", "Trigger CI test runs", "No direct main merge"],
    guardrails: [
      {
        kind: "number",
        key: "rate_limit",
        labelZh: "每小时最大调用次数",
        labelEn: "Max actions / hour",
        value: "12",
        step: 2,
      },
      {
        kind: "select",
        key: "tool_scope",
        labelZh: "工具权限范围",
        labelEn: "Allowed tool scope",
        value: "comment_only",
        options: [
          { value: "read_only", labelZh: "仅读取与总结", labelEn: "Read & summarize only" },
          { value: "comment_only", labelZh: "读取 + 草拟评审意见", labelEn: "Read + draft comments" },
          { value: "ci_and_comment", labelZh: "评审 + 触发测试", labelEn: "Review + trigger CI" },
        ],
      },
      {
        kind: "toggle",
        key: "block_merge",
        labelZh: "禁止自动合并 PR",
        labelEn: "Block autonomous merges",
        descZh: "所有合并与发版动作必须本人确认",
        descEn: "Merges and releases always require human sign-off",
        value: true,
      },
    ],
    proposals: [
      {
        id: "prop_ag_1",
        titleZh: "PR #418 · 建议先拆出 precompile 补丁再审",
        titleEn: "PR #418 · Suggest splitting precompile patch first",
        summaryZh: "该 PR 同时改动了链升级与 precompile 接口；按你的偏好建议拆分为独立小补丁并先跑基准测试。",
        summaryEn: "PR mixes chain upgrade and precompile changes; propose requesting a modular patch with benchmarks first.",
        basisZh: "依据你的「模块化渐进补丁」技术偏好",
        basisEn: "Based on your modular-patch engineering preference",
        basisNodes: ["n6", "n17", "n31"],
        tag: "PR #418",
        atZh: "28 分钟前",
        atEn: "28m ago",
        status: "pending",
      },
    ],
    habits: [
      {
        dimZh: "工程判断",
        dimEn: "Engineering style",
        color: "#7cb8ff",
        ruleZh: "优先模块化小步补丁，避免在审计完成前做全链路大改",
        ruleEn: "Prefer modular patches over full-chain rewrites before audit closure",
        nodes: ["n6", "n17"],
      },
      {
        dimZh: "表达风格",
        dimEn: "Communication",
        color: "#a5b4fc",
        ruleZh: "评审结论直截了当，先给风险与依据，不写空洞寒暄",
        ruleEn: "Direct, concise review notes backed by concrete risk and evidence",
        nodes: ["n12", "n14"],
      },
    ],
    activities: [
      {
        id: "act_ag_1",
        atZh: "今天 14:22",
        atEn: "Today 14:22",
        titleZh: "向 DevOps Agent 同步了本周架构约束摘要",
        titleEn: "Shared weekly architecture constraints with DevOps Agent",
        detailZh: "仅同步公开仓库技术约束，未共享个人隐私记忆。",
        detailEn: "Shared repo-level engineering constraints only; private memory isolated.",
      },
    ],
  },
  {
    id: "twin-alex",
    kind: "twin",
    name: "Alex's Twin",
    subtitleZh: "他人 AI 分身 · 同事协作网络（Twin-to-Twin）",
    subtitleEn: "Other Person's Twin · Colleague Twin-to-Twin link",
    endpoint: "twin://alex.chen@loka",
    protocolZh: "Twin-to-Twin",
    protocolEn: "Twin-to-Twin",
    level: "l2",
    paused: false,
    lastActiveZh: "45 分钟前",
    lastActiveEn: "45m ago",
    lastSummaryZh: "已与 Alex 的分身对表下周联调窗口，拟定周四 15:00（待你确认）",
    lastSummaryEn: "Coordinated next week's sync with Alex's Twin — proposed Thu 15:00",
    capabilitiesZh: ["对齐空闲日程", "交换项目公开进度", "草拟会前议程", "承诺前必须本人确认"],
    capabilitiesEn: ["Negotiate free time slots", "Exchange public project status", "Draft meeting agenda", "Approve before commitments"],
    guardrails: [
      {
        kind: "select",
        key: "disclosure",
        labelZh: "信息披露边界",
        labelEn: "Memory disclosure boundary",
        value: "schedule_and_project",
        options: [
          { value: "schedule_only", labelZh: "仅日程忙闲（不透详情）", labelEn: "Free/busy slots only" },
          { value: "schedule_and_project", labelZh: "日程 + 公开项目进展", labelEn: "Schedule + public project facts" },
          { value: "trusted_partner", labelZh: "深度合作（仍屏蔽财务与私密）", labelEn: "Trusted partner (no private/finance)" },
        ],
      },
      {
        kind: "number",
        key: "max_meeting_min",
        labelZh: "单次会议时长上限 (分钟)",
        labelEn: "Max meeting length (min)",
        value: "45",
        step: 15,
        unit: "min",
      },
      {
        kind: "toggle",
        key: "approve_commit",
        labelZh: "达成承诺前必须本人审批",
        labelEn: "Approve before commitments",
        descZh: "分身可先谈方案，但不能替你最终拍板",
        descEn: "Twins may negotiate options, never finalize commitments alone",
        value: true,
      },
    ],
    proposals: [
      {
        id: "prop_tw_1",
        titleZh: "确认与 Alex 的周四 15:00 管线接口评审",
        titleEn: "Confirm Thu 15:00 pipeline API sync with Alex",
        summaryZh: "双方分身已避开你上午深度工作时段，敲定 30 分钟精简议程，等待双方主人确认落盘。",
        summaryEn: "Both Twins avoided your morning deep-work block and drafted a tight 30-min agenda.",
        basisZh: "依据你的「上午保留深度编码时间」与「短会优先」习惯",
        basisEn: "Based on your morning deep-work & short-meeting habits",
        basisNodes: ["n40", "n42", "n68"],
        tag: "Thu 15:00 · 30m",
        atZh: "45 分钟前",
        atEn: "45m ago",
        status: "pending",
      },
    ],
    habits: [
      {
        dimZh: "时间节律",
        dimEn: "Focus rhythm",
        color: "#67d5f5",
        ruleZh: "上午 09:30–12:00 保留给深度架构与编码，会议尽量排在下午",
        ruleEn: "Protect 09:30–12:00 for deep focus; batch meetings in the afternoon",
        nodes: ["n40", "n42"],
      },
      {
        dimZh: "隐私底线",
        dimEn: "Privacy boundary",
        color: "#f5d07a",
        ruleZh: "对外分身交互绝不泄露个人资产细节、未公开人事与私密记录",
        ruleEn: "Never disclose personal finance, private notes, or unannounced plans",
        nodes: ["n1", "n2"],
      },
    ],
    activities: [
      {
        id: "act_tw_1",
        atZh: "今天 16:05",
        atEn: "Today 16:05",
        titleZh: "拒绝向对方分身透露未公开预算数字",
        titleEn: "Redacted private budget figures from Twin-to-Twin reply",
        detailZh: "按披露边界仅回复了时间排期与公开里程碑。",
        detailEn: "Shared schedule & public milestone status only per boundary policy.",
      },
    ],
  },
];

const LOKA_CATALOG: CatalogService[] = [
  {
    id: "loka-wallet-guard",
    name: "Loka Wallet Guard",
    endpoint: "wallet-guard.loka.network",
    recommended: true,
    recommendReasonZh: "分身根据你的「风险优先」习惯推荐接入",
    recommendReasonEn: "Recommended by your Twin based on your risk-first habit",
    descZh: "监控异常合约授权与大额异动，第一时间推送预警，绝不代签交易。",
    descEn: "Watches abnormal token approvals and large movements; alerts instantly and never signs.",
    capabilitiesZh: ["监听链上授权", "识别高危合约", "推送撤销建议", "永不接触私钥"],
    capabilitiesEn: ["Watch approvals", "Flag risky contracts", "Draft revoke alerts", "Zero key access"],
    template: () => ({
      id: "loka-wallet-guard",
      kind: "loka",
      name: "Loka Wallet Guard",
      subtitleZh: "资产安全哨兵 · Loka 官方预置服务",
      subtitleEn: "Security Sentinel · Loka Official Service",
      endpoint: "wallet-guard.loka.network",
      protocolZh: "Loka 官方服务",
      protocolEn: "Loka Native",
      level: "l1",
      paused: false,
      lastActiveZh: "刚刚派驻",
      lastActiveEn: "Just deployed",
      lastSummaryZh: "正在监听已绑定地址的授权变更，当前无高危异常",
      lastSummaryEn: "Monitoring bound wallet approvals; no anomalies detected",
      capabilitiesZh: ["监听链上授权", "识别高危合约", "推送撤销建议", "永不接触私钥"],
      capabilitiesEn: ["Watch approvals", "Flag risky contracts", "Draft revoke alerts", "Zero key access"],
      guardrails: [
        {
          kind: "number",
          key: "alert_threshold",
          labelZh: "异动提醒阈值 (USDC)",
          labelEn: "Alert threshold (USDC)",
          value: "1000",
          step: 100,
          unit: "USDC",
        },
        {
          kind: "select",
          key: "notify_channel",
          labelZh: "高危通知级别",
          labelEn: "Critical alert routing",
          value: "all_devices",
          options: [
            { value: "all_devices", labelZh: "全端强推送（App + 桌面 + Web）", labelEn: "All devices push (App + Desktop + Web)" },
            { value: "digest", labelZh: "常规汇总推送", labelEn: "Standard digest" },
          ],
        },
        {
          kind: "toggle",
          key: "never_sign",
          labelZh: "严禁自动签名",
          labelEn: "Never sign autonomously",
          descZh: "仅做风险识别与撤销草案",
          descEn: "Read-only risk detection and revoke drafts only",
          value: true,
        },
      ],
      proposals: [],
      habits: [
        {
          dimZh: "风险偏好",
          dimEn: "Risk attitude",
          color: "#67d5f5",
          ruleZh: "安全优先，对未知授权与异常滑点保持零容忍",
          ruleEn: "Security first; zero tolerance for opaque approvals or unexpected slippage",
          nodes: ["n21", "n22"],
        },
      ],
      activities: [
        {
          id: "act_wg_init",
          atZh: "刚刚",
          atEn: "Just now",
          titleZh: "已按 Loka 官方能力清单完成云端派驻",
          titleEn: "Deployed to cloud runtime via Loka capability manifest",
          detailZh: "当前为 L1 仅观察模式，已开启全端推送。",
          detailEn: "Active in L1 observe-only mode with multi-device push.",
        },
      ],
    }),
  },
  {
    id: "loka-community",
    name: "Loka Community & Social",
    endpoint: "community.loka.network",
    descZh: "按你的表达口吻草拟社区讨论与公开回复，每次发布前由你审批。",
    descEn: "Drafts community discussions and public replies in your voice for your approval.",
    capabilitiesZh: ["追踪关注话题", "按口吻草拟回复", "敏感词与边界检查", "发布前必须确认"],
    capabilitiesEn: ["Track followed topics", "Draft replies in your voice", "Boundary & tone check", "Approval before posting"],
    template: () => ({
      id: "loka-community",
      kind: "loka",
      name: "Loka Community & Social",
      subtitleZh: "社区与内容协作 · Loka 官方预置服务",
      subtitleEn: "Community Hub · Loka Official Service",
      endpoint: "community.loka.network",
      protocolZh: "Loka 官方服务",
      protocolEn: "Loka Native",
      level: "l2",
      paused: false,
      lastActiveZh: "刚刚派驻",
      lastActiveEn: "Just deployed",
      lastSummaryZh: "已开始监听你关注的技术讨论区，有新问题时将起草回复草案",
      lastSummaryEn: "Watching your followed technical threads; will draft replies for review",
      capabilitiesZh: ["追踪关注话题", "按口吻草拟回复", "敏感词与边界检查", "发布前必须确认"],
      capabilitiesEn: ["Track followed topics", "Draft replies in your voice", "Boundary & tone check", "Approval before posting"],
      guardrails: [
        {
          kind: "number",
          key: "daily_posts",
          labelZh: "每日回复上限",
          labelEn: "Max replies / day",
          value: "5",
          step: 1,
        },
        {
          kind: "select",
          key: "tone",
          labelZh: "公开表达风格",
          labelEn: "Public voice mode",
          value: "concise",
          options: [
            { value: "concise", labelZh: "精炼专业（匹配本人习惯）", labelEn: "Concise & technical (your voice)" },
            { value: "friendly", labelZh: "温和友善", labelEn: "Warm & welcoming" },
          ],
        },
        {
          kind: "toggle",
          key: "manual_publish",
          labelZh: "公开发布前必经本人确认",
          labelEn: "Require approval before posting",
          descZh: "分身只生成草稿，点击批准后才发送",
          descEn: "Twin drafts replies only; nothing publishes without approval",
          value: true,
        },
      ],
      proposals: [],
      habits: [
        {
          dimZh: "表达风格",
          dimEn: "Communication",
          color: "#a5b4fc",
          ruleZh: "观点清晰、不夸张承诺，引用事实时给出来源",
          ruleEn: "Clear, grounded voice; avoid hype and cite evidence",
          nodes: ["n12", "n14"],
        },
      ],
      activities: [
        {
          id: "act_cm_init",
          atZh: "刚刚",
          atEn: "Just now",
          titleZh: "已接入 Loka 社区服务",
          titleEn: "Connected to Loka Community service",
          detailZh: "已加载你的表达风格维度与发布审批护栏。",
          detailEn: "Loaded your communication style and approval-before-post guardrail.",
        },
      ],
    }),
  },
];

function KindIcon({ kind }: { kind: DeploymentKind }) {
  if (kind === "loka") {
    return (
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
        <circle cx="12" cy="12" r="9" />
        <path d="M8 14l3-4 3 3 3-5" />
      </svg>
    );
  }
  if (kind === "agent") {
    return (
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
        <rect x="4" y="4" width="16" height="16" rx="3" />
        <path d="M9 9h6v6H9zM9 2v2M15 2v2M9 20v2M15 20v2M2 9h2M2 15h2M20 9h2M20 15h2" />
      </svg>
    );
  }
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="9" cy="9" r="3.5" />
      <circle cx="16.5" cy="15.5" r="3.5" />
      <path d="M12 11.2l1.8 1.8M5 19c.6-2.2 2.4-3.5 4.8-3.5" />
    </svg>
  );
}

function statusMeta(d: Deployment) {
  if (d.paused) return { cls: "paused", text: tr("已暂停", "Paused") };
  if (d.level === "l1") return { cls: "shadow", text: tr("L1 · 仅观察", "L1 · Observe") };
  if (d.level === "l2") return { cls: "approve", text: tr("L2 · 提案审批", "L2 · Approval") };
  return { cls: "auto", text: tr("L3 · 护栏自动", "L3 · Auto") };
}

function kindLabel(kind: DeploymentKind) {
  if (kind === "loka") return tr("Loka 服务", "Loka Service");
  if (kind === "agent") return tr("外部 Agent", "Personal Agent");
  return tr("他人分身", "Other Twin");
}

function guardrailSummaryChips(d: Deployment): string[] {
  return d.guardrails.slice(0, 2).map((g) => {
    if (g.kind === "number") {
      return `${tr(g.labelZh, g.labelEn).replace(/\s*\(.*?\)/, "")}: ${g.value}${g.unit ? ` ${g.unit}` : ""}`;
    }
    if (g.kind === "select") {
      const opt = g.options.find((o) => o.value === g.value);
      return opt ? tr(opt.labelZh, opt.labelEn) : g.value;
    }
    return g.value ? tr(g.labelZh, g.labelEn) : `${tr("未启用", "Off")}: ${tr(g.labelZh, g.labelEn)}`;
  });
}

export default function AppsWorkspace({
  push,
  onInspectMemoryNodes,
}: {
  push?: TwinPushController;
  onInspectMemoryNodes: (nodeIds: string[]) => void;
}) {
  const [deployments, setDeployments] = useState<Deployment[]>(INITIAL_DEPLOYMENTS);
  const [selectedId, setSelectedId] = useState<string | null>(() => {
    const q = new URLSearchParams(location.search).get("app");
    return q && INITIAL_DEPLOYMENTS.some((d) => d.id === q) ? q : null;
  });
  const [filter, setFilter] = useState<"all" | DeploymentKind>("all");
  const [connectOpen, setConnectOpen] = useState(false);
  const [connectTab, setConnectTab] = useState<DeploymentKind>("loka");
  const [feedback, setFeedback] = useState<Record<string, "like" | "unlike">>({});

  // Open connector form state (External Agent / Other Twin)
  const [agentName, setAgentName] = useState("");
  const [agentUrl, setAgentUrl] = useState("mcp://");
  const [agentLevel, setAgentLevel] = useState<AutonomyLevel>("l2");
  const [twinHandle, setTwinHandle] = useState("");
  const [twinRelation, setTwinRelation] = useState("colleague");
  const [twinBoundary, setTwinBoundary] = useState("schedule_and_project");

  const selected = useMemo(
    () => deployments.find((d) => d.id === selectedId) ?? null,
    [deployments, selectedId],
  );

  const totalPending = useMemo(
    () => deployments.reduce((sum, d) => sum + d.proposals.filter((p) => p.status === "pending").length, 0),
    [deployments],
  );
  const activeCount = useMemo(
    () => deployments.filter((d) => !d.paused).length,
    [deployments],
  );

  const filteredDeployments = useMemo(
    () => (filter === "all" ? deployments : deployments.filter((d) => d.kind === filter)),
    [deployments, filter],
  );

  const availableCatalog = useMemo(
    () => LOKA_CATALOG.filter((c) => !deployments.some((d) => d.id === c.id)),
    [deployments],
  );

  const updateDeployment = (id: string, fn: (d: Deployment) => Deployment) => {
    setDeployments((prev) => prev.map((d) => (d.id === id ? fn(d) : d)));
  };

  const deployCatalogService = (svc: CatalogService) => {
    const created = svc.template();
    setDeployments((prev) => [created, ...prev]);
    setConnectOpen(false);
    setSelectedId(created.id);
  };

  const connectExternalAgent = (e: React.FormEvent) => {
    e.preventDefault();
    const name = agentName.trim() || "Custom Personal Agent";
    const endpoint = agentUrl.trim() || "mcp://custom-agent.local/manifest.json";
    const id = `agent-${Date.now()}`;
    const created: Deployment = {
      id,
      kind: "agent",
      name,
      subtitleZh: "外部 Personal Agent · 通过开放协议接入",
      subtitleEn: "External Personal Agent · Connected via open protocol",
      endpoint,
      protocolZh: "MCP / A2A 协议",
      protocolEn: "MCP / A2A",
      level: agentLevel,
      paused: false,
      lastActiveZh: "刚刚接入",
      lastActiveEn: "Just connected",
      lastSummaryZh: "已拉取 Agent 能力清单，等待首次任务协同",
      lastSummaryEn: "Fetched capability manifest; ready for first task handoff",
      capabilitiesZh: ["读取声明能力", "受限工具调用", "操作前提交提案", "隔离隐私记忆"],
      capabilitiesEn: ["Discover manifest tools", "Scoped tool calls", "Propose before write", "Isolated private memory"],
      guardrails: [
        {
          kind: "number",
          key: "rate_limit",
          labelZh: "每小时最大调用次数",
          labelEn: "Max actions / hour",
          value: "10",
          step: 2,
        },
        {
          kind: "select",
          key: "tool_scope",
          labelZh: "工具权限范围",
          labelEn: "Allowed tool scope",
          value: "read_only",
          options: [
            { value: "read_only", labelZh: "仅读取与建议", labelEn: "Read & advise only" },
            { value: "draft", labelZh: "草拟方案（不直接写入）", labelEn: "Draft actions only" },
            { value: "scoped_write", labelZh: "限额内执行", labelEn: "Scoped execution" },
          ],
        },
        {
          kind: "toggle",
          key: "manual_write",
          labelZh: "写入操作前必经本人审批",
          labelEn: "Approve before external writes",
          descZh: "网关拦截未授权写操作",
          descEn: "Cloud gateway blocks unapproved state changes",
          value: true,
        },
      ],
      proposals: [],
      habits: [
        {
          dimZh: "隐私底线",
          dimEn: "Privacy boundary",
          color: "#f5d07a",
          ruleZh: "仅向外部 Agent 暴露当前任务所需的最小上下文",
          ruleEn: "Expose only minimum task context required to external agents",
          nodes: ["n1", "n2"],
        },
      ],
      activities: [
        {
          id: `act_${id}`,
          atZh: "刚刚",
          atEn: "Just now",
          titleZh: `已通过开放协议接入 ${name}`,
          titleEn: `Connected ${name} via open capability manifest`,
          detailZh: `Endpoint: ${endpoint}`,
          detailEn: `Endpoint: ${endpoint}`,
        },
      ],
    };
    setDeployments((prev) => [created, ...prev]);
    setAgentName("");
    setAgentUrl("mcp://");
    setConnectOpen(false);
    setSelectedId(created.id);
  };

  const connectOtherTwin = (e: React.FormEvent) => {
    e.preventDefault();
    const raw = twinHandle.trim() || "maya.lin@loka";
    const display = raw.replace(/^twin:\/\//, "").split("@")[0];
    const prettyName = `${display.charAt(0).toUpperCase()}${display.slice(1)}'s Twin`;
    const endpoint = raw.startsWith("twin://") ? raw : `twin://${raw}`;
    const id = `twin-${Date.now()}`;
    const relLabelZh = twinRelation === "partner" ? "合作伙伴" : twinRelation === "counterparty" ? "外部对手方" : "同事";
    const relLabelEn = twinRelation === "partner" ? "Partner" : twinRelation === "counterparty" ? "Counterparty" : "Colleague";
    const created: Deployment = {
      id,
      kind: "twin",
      name: prettyName,
      subtitleZh: `他人 AI 分身 · ${relLabelZh}协作连接`,
      subtitleEn: `Other Person's Twin · ${relLabelEn} Twin-to-Twin link`,
      endpoint,
      protocolZh: "Twin-to-Twin",
      protocolEn: "Twin-to-Twin",
      level: "l2",
      paused: false,
      lastActiveZh: "刚刚连接",
      lastActiveEn: "Just linked",
      lastSummaryZh: "已建立双向加密分身通道，当前处于安全披露边界内",
      lastSummaryEn: "Encrypted Twin-to-Twin channel ready inside disclosure boundaries",
      capabilitiesZh: ["对齐空闲日程", "交换公开信息", "草拟协作条件", "承诺前必须本人确认"],
      capabilitiesEn: ["Negotiate free slots", "Exchange public context", "Draft proposals", "Approve commitments"],
      guardrails: [
        {
          kind: "select",
          key: "disclosure",
          labelZh: "信息披露边界",
          labelEn: "Memory disclosure boundary",
          value: twinBoundary,
          options: [
            { value: "schedule_only", labelZh: "仅日程忙闲（不透详情）", labelEn: "Free/busy slots only" },
            { value: "schedule_and_project", labelZh: "日程 + 公开项目进展", labelEn: "Schedule + public project facts" },
            { value: "trusted_partner", labelZh: "深度合作（仍屏蔽财务与私密）", labelEn: "Trusted partner (no private/finance)" },
          ],
        },
        {
          kind: "number",
          key: "max_meeting_min",
          labelZh: "单次会议时长上限 (分钟)",
          labelEn: "Max meeting length (min)",
          value: "45",
          step: 15,
          unit: "min",
        },
        {
          kind: "toggle",
          key: "approve_commit",
          labelZh: "达成承诺前必须本人审批",
          labelEn: "Approve before commitments",
          descZh: "分身可先沟通方案，不能替你最终拍板",
          descEn: "Twins may negotiate options, never finalize commitments alone",
          value: true,
        },
      ],
      proposals: [],
      habits: [
        {
          dimZh: "隐私底线",
          dimEn: "Privacy boundary",
          color: "#f5d07a",
          ruleZh: "对外分身交互绝不泄露个人资产与未公开私密记忆",
          ruleEn: "Never disclose personal finance or private notes across Twin links",
          nodes: ["n1", "n2"],
        },
      ],
      activities: [
        {
          id: `act_${id}`,
          atZh: "刚刚",
          atEn: "Just now",
          titleZh: `已与 ${prettyName} 建立 Twin-to-Twin 连接`,
          titleEn: `Linked Twin-to-Twin channel with ${prettyName}`,
          detailZh: `关系角色：${relLabelZh} · 隐私边界已生效`,
          detailEn: `Role: ${relLabelEn} · Disclosure boundary active`,
        },
      ],
    };
    setDeployments((prev) => [created, ...prev]);
    setTwinHandle("");
    setConnectOpen(false);
    setSelectedId(created.id);
  };

  // ── LEVEL 2: Dedicated Per-Deployment Control Page ──
  if (selected) {
    const badge = statusMeta(selected);
    const pendingCount = selected.proposals.filter((p) => p.status === "pending").length;

    const handleProposal = (propId: string, status: "approved" | "declined") => {
      updateDeployment(selected.id, (d) => {
        const target = d.proposals.find((p) => p.id === propId);
        const nextAct: ActivityItem | null = target
          ? {
              id: `act_${Date.now()}`,
              atZh: "刚刚",
              atEn: "Just now",
              titleZh:
                status === "approved"
                  ? `你已批准：${target.titleZh}`
                  : `你已拒绝：${target.titleZh}`,
              titleEn:
                status === "approved"
                  ? `Approved: ${target.titleEn}`
                  : `Declined: ${target.titleEn}`,
              detailZh:
                status === "approved"
                  ? "指令已通过云端护栏网关发出（演示状态）。"
                  : "已拦截操作，并将你的偏好回写至 15 维识海。",
              detailEn:
                status === "approved"
                  ? "Dispatched through cloud guardrail gateway (preview)."
                  : "Blocked action and logged preference back to 15D memory.",
            }
          : null;
        return {
          ...d,
          proposals: d.proposals.map((p) => (p.id === propId ? { ...p, status } : p)),
          activities: nextAct ? [nextAct, ...d.activities] : d.activities,
        };
      });
    };

    const updateGuardrail = (key: string, nextVal: string | boolean) => {
      updateDeployment(selected.id, (d) => ({
        ...d,
        guardrails: d.guardrails.map((g) => {
          if (g.key !== key) return g;
          if (g.kind === "toggle") return { ...g, value: Boolean(nextVal) };
          return { ...g, value: String(nextVal) };
        }),
      }));
    };

    return (
      <div className="tv2-page">
        <div className="tv2-apps-wrap">
          <div className="tv2-breadcrumb-bar">
            <button
              type="button"
              className="tv2-back-btn"
              onClick={() => setSelectedId(null)}
            >
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M15 18l-6-6 6-6" />
              </svg>
              <span>{tr("返回派驻总览", "All deployments")}</span>
            </button>

            <div className="tv2-breadcrumb-right">
              <div className="tv2-quick-switcher" role="tablist" aria-label={tr("快速切换派驻", "Switch deployment")}>
                {deployments.map((d) => (
                  <button
                    key={d.id}
                    type="button"
                    role="tab"
                    aria-selected={d.id === selected.id}
                    className={`tv2-switch-pill${d.id === selected.id ? " on" : ""}`}
                    onClick={() => setSelectedId(d.id)}
                  >
                    {d.name}
                  </button>
                ))}
              </div>
              <span className="tv2-cloud-pill">
                <i />
                {tr("云端运行时在线", "Cloud runtime active")}
              </span>
            </div>
          </div>

          <section className="tv2-card tv2-app-hero">
            <div className="tv2-app-head">
              <div className="tv2-app-identity">
                <div className={`tv2-app-logo kind-${selected.kind}`} aria-hidden="true">
                  <KindIcon kind={selected.kind} />
                </div>
                <div>
                  <div className="tv2-app-title-row">
                    <h2>{selected.name}</h2>
                    <span className={`tv2-kind-pill kind-${selected.kind}`}>
                      {tr(selected.protocolZh, selected.protocolEn)}
                    </span>
                    <span className={`tv2-status-tag ${badge.cls}`}>
                      <i />
                      {badge.text}
                    </span>
                  </div>
                  <p className="t-muted" style={{ margin: "2px 0 0" }}>
                    {selected.endpoint} · {tr(selected.subtitleZh, selected.subtitleEn)}
                  </p>
                </div>
              </div>

              <div className="tv2-head-actions">
                {selected.externalUrl && (
                  <a
                    className="tv2-btn"
                    href={selected.externalUrl}
                    target="_blank"
                    rel="noreferrer"
                  >
                    {tr("打开平台", "Open app")}
                  </a>
                )}
                <button
                  type="button"
                  className={`tv2-btn${selected.paused ? " primary" : " danger"}`}
                  onClick={() =>
                    updateDeployment(selected.id, (d) => ({ ...d, paused: !d.paused }))
                  }
                >
                  {selected.paused ? tr("恢复运行", "Resume Twin") : tr("一键熔断暂停", "Pause Twin")}
                </button>
              </div>
            </div>

            {/* 3-Tier Autonomy Level */}
            <div className="tv2-app-block">
              <div className="tv2-app-block-head">
                <strong>{tr("自主权档位", "Autonomy level")}</strong>
                <small>
                  {selected.level === "l1"
                    ? tr("只观察并给建议，绝不对外发起操作或承诺", "Observes and advises only — never acts externally")
                    : selected.level === "l2"
                      ? tr("拟好具体方案与依据，每次关键动作必须经你确认", "Drafts concrete actions with reasoning — waits for your approval")
                      : tr("在下方硬护栏内自动运行，触发异常自动降级为待审批", "Executes inside hard guardrails — falls back to L2 on anomalies")}
                </small>
              </div>
              <div className="tv2-autonomy-grid" role="radiogroup" aria-label={tr("自主权档位", "Autonomy level")}>
                {(
                  [
                    ["l1", tr("L1 · 仅观察建议", "L1 · Observe & Suggest"), tr("适合初期建立信任", "Best for onboarding")],
                    ["l2", tr("L2 · 提案待确认", "L2 · Draft & Approve"), tr("推荐 · 人类把关", "Recommended")],
                    ["l3", tr("L3 · 护栏内自动", "L3 · Auto in Guardrails"), tr("受限额与熔断保护", "Capped & protected")],
                  ] as [AutonomyLevel, string, string][]
                ).map(([id, title, desc]) => (
                  <button
                    key={id}
                    type="button"
                    role="radio"
                    aria-checked={selected.level === id}
                    className={`tv2-autonomy-opt${selected.level === id ? " on" : ""}`}
                    disabled={selected.paused}
                    onClick={() => updateDeployment(selected.id, (d) => ({ ...d, level: id }))}
                  >
                    <strong>{title}</strong>
                    <span>{desc}</span>
                  </button>
                ))}
              </div>
            </div>

            {/* Context-Adaptive Hard Guardrails */}
            <div className="tv2-app-block">
              <div className="tv2-app-block-head">
                <strong>{tr("硬性安全护栏", "Hard guardrails")}</strong>
                <small>{tr("由云端网关按能力清单强制校验，分身模型无法越权", "Enforced at cloud gateway per capability schema — model cannot bypass")}</small>
              </div>
              <div className="tv2-guard-grid">
                {selected.guardrails.map((g) => {
                  if (g.kind === "number") {
                    return (
                      <label key={g.key} className="tv2-guard-field">
                        <span>{tr(g.labelZh, g.labelEn)}</span>
                        <input
                          type="number"
                          min={0}
                          step={g.step ?? 10}
                          value={g.value}
                          onChange={(e) => updateGuardrail(g.key, e.target.value)}
                        />
                      </label>
                    );
                  }
                  if (g.kind === "select") {
                    return (
                      <label key={g.key} className="tv2-guard-field">
                        <span>{tr(g.labelZh, g.labelEn)}</span>
                        <select
                          value={g.value}
                          onChange={(e) => updateGuardrail(g.key, e.target.value)}
                        >
                          {g.options.map((opt) => (
                            <option key={opt.value} value={opt.value}>
                              {tr(opt.labelZh, opt.labelEn)}
                            </option>
                          ))}
                        </select>
                      </label>
                    );
                  }
                  return (
                    <div key={g.key} className="tv2-guard-toggle">
                      <div>
                        <strong>{tr(g.labelZh, g.labelEn)}</strong>
                        <small>{tr(g.descZh, g.descEn)}</small>
                      </div>
                      <button
                        type="button"
                        role="switch"
                        aria-checked={g.value}
                        className={`tv2-switch${g.value ? " on" : ""}`}
                        onClick={() => updateGuardrail(g.key, !g.value)}
                      >
                        <span />
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          </section>

          <div className="tv2-apps-cols">
            <div className="tv2-apps-col">
              <section className="tv2-card">
                <div className="t-card-head">
                  <h2>
                    {tr("待你确认的提案", "Pending proposals")}
                    {pendingCount > 0 ? ` (${pendingCount})` : ""}
                  </h2>
                  <small>{tr("批准后才对外生效", "Executed only after approval")}</small>
                </div>

                {selected.proposals.length === 0 ? (
                  <p className="t-muted" style={{ marginTop: 8 }}>
                    {tr(
                      "当前暂无待审批提案。分身会在触发关键事件时主动推送给你。",
                      "No pending proposals right now. Your Twin will push one as soon as a relevant event arrives.",
                    )}
                  </p>
                ) : (
                  <div className="tv2-proposal-list">
                    {selected.proposals.map((p) => (
                      <div key={p.id} className={`tv2-proposal-item ${p.status}`}>
                        <div className="tv2-proposal-top">
                          <strong>{tr(p.titleZh, p.titleEn)}</strong>
                          <span className="tv2-amount-pill">{p.tag}</span>
                        </div>
                        <p className="t-muted">{tr(p.summaryZh, p.summaryEn)}</p>
                        <div className="tv2-proposal-meta">
                          <button
                            type="button"
                            className="tv2-inline-link"
                            onClick={() => onInspectMemoryNodes(p.basisNodes)}
                          >
                            {tr(p.basisZh, p.basisEn)} · {tr("在 3D 识海查看", "Inspect in 3D")}
                          </button>
                          <small>{tr(p.atZh, p.atEn)}</small>
                        </div>

                        {p.status === "pending" ? (
                          <div className="tv2-action-row">
                            <button
                              type="button"
                              className="tv2-btn primary"
                              disabled={selected.paused}
                              onClick={() => handleProposal(p.id, "approved")}
                            >
                              {tr("批准执行", "Approve & run")}
                            </button>
                            <button
                              type="button"
                              className="tv2-btn"
                              onClick={() => handleProposal(p.id, "declined")}
                            >
                              {tr("拒绝", "Decline")}
                            </button>
                          </div>
                        ) : (
                          <div className="tv2-action-row">
                            <span className={`t-badge ${p.status}`}>
                              {p.status === "approved"
                                ? tr("已批准（演示状态）", "Approved (preview)")
                                : tr("已拒绝并记录偏好", "Declined · preference noted")}
                            </span>
                            <span style={{ flex: 1 }} />
                            <button
                              type="button"
                              className={`tv2-mini-fb${feedback[p.id] === "like" ? " on" : ""}`}
                              onClick={() => setFeedback((f) => ({ ...f, [p.id]: "like" }))}
                            >
                              {tr("像我的风格", "Like me")}
                            </button>
                            <button
                              type="button"
                              className={`tv2-mini-fb${feedback[p.id] === "unlike" ? " on" : ""}`}
                              onClick={() => setFeedback((f) => ({ ...f, [p.id]: "unlike" }))}
                            >
                              {tr("不像我", "Not like me")}
                            </button>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </section>

              <section className="tv2-card">
                <div className="t-card-head">
                  <h2>{tr("云端活动与拦截审计", "Cloud audit trail")}</h2>
                  <small>{tr("实时追踪", "Live log")}</small>
                </div>
                <div className="t-entry-list">
                  {selected.activities.map((a) => (
                    <div key={a.id} className="t-entry">
                      <div className="t-entry-top">
                        <span className="t-entry-val">{tr(a.titleZh, a.titleEn)}</span>
                        <span className="t-badge">{tr(a.atZh, a.atEn)}</span>
                      </div>
                      <small className="t-quote">{tr(a.detailZh, a.detailEn)}</small>
                    </div>
                  ))}
                </div>
              </section>
            </div>

            <aside className="tv2-apps-col">
              <section className="tv2-card">
                <div className="t-card-head">
                  <h2>{tr("此派驻引用的个人习惯", "Habits guiding this link")}</h2>
                  <small>{tr("直连 15 维识海", "From 15D Memory")}</small>
                </div>
                <p className="t-muted" style={{ marginBottom: 12 }}>
                  {tr(
                    "分身在此处的每次判断都会引用以下维度，点任意卡片可定位到 3D 识海。",
                    "Every decision here draws from these dimensions. Click any card to inspect in 3D.",
                  )}
                </p>
                <div className="tv2-habit-list">
                  {selected.habits.map((h) => (
                    <button
                      key={h.dimEn}
                      type="button"
                      className="tv2-habit-card"
                      onClick={() => onInspectMemoryNodes(h.nodes)}
                    >
                      <div className="tv2-habit-top">
                        <span className="tv2-habit-dim">
                          <i style={{ background: h.color }} />
                          {tr(h.dimZh, h.dimEn)}
                        </span>
                        <small>{tr("查看星点", "View 3D")}</small>
                      </div>
                      <p>{tr(h.ruleZh, h.ruleEn)}</p>
                    </button>
                  ))}
                </div>
              </section>

              <section className="tv2-card">
                <div className="t-card-head">
                  <h2>{tr("已声明能力清单", "Capability manifest")}</h2>
                  <small>{tr(selected.protocolZh, selected.protocolEn)}</small>
                </div>
                <p className="t-muted" style={{ marginBottom: 10 }}>
                  {tr(
                    "基于统一开放协议，分身只可在以下声明范围内行动：",
                    "Under the open capability contract, your Twin may only act within these declared scopes:",
                  )}
                </p>
                <div className="t-chip-row">
                  {selected.capabilitiesEn.map((capEn, idx) => (
                    <span key={capEn} className="t-chip">
                      {tr(selected.capabilitiesZh[idx] ?? capEn, capEn)}
                    </span>
                  ))}
                </div>
              </section>
            </aside>
          </div>
        </div>
      </div>
    );
  }

  // ── LEVEL 1: Open Hub Overview ("Where your Twin is working") ──
  return (
    <div className="tv2-page">
      <div className="tv2-apps-wrap">
        <div className="tv2-page-head">
          <div>
            <h1>{tr("分身派驻", "Connected Apps")}</h1>
            <p className="tv2-page-sub">
              {tr(
                "统一查看你的云端分身正在哪些地方工作——开放支持 Loka 自家服务、外部 Personal Agent 与他人分身",
                "See everywhere your cloud Twin is working — across Loka services, external Personal Agents, and other Twins",
              )}
            </p>
          </div>
          <div className="tv2-head-actions">
            <span className="tv2-cloud-pill">
              <i />
              {push?.wsState === "connected"
                ? tr(`云端 WS 实时在线 · ${activeCount} 处运行中`, `Cloud WS live · ${activeCount} running`)
                : tr(`云端在线 · ${activeCount} 处运行中`, `Cloud active · ${activeCount} running`)}
            </span>
            {push && (
              <>
                <button
                  type="button"
                  className="tv2-btn"
                  disabled={push.busy || push.subscribed}
                  onClick={() => void push.enableOfflinePush()}
                >
                  {push.subscribed
                    ? tr("离屏推送已开启", "Offline push on")
                    : tr("开启离屏通知", "Enable offline push")}
                </button>
                <button
                  type="button"
                  className="tv2-btn"
                  disabled={push.busy}
                  onClick={() => void push.sendTestPush()}
                >
                  {tr("测试推送", "Test push")}
                </button>
              </>
            )}
            <button
              type="button"
              className="tv2-btn primary"
              onClick={() => {
                setConnectTab("loka");
                setConnectOpen(true);
              }}
            >
              {tr("+ 接入新派驻", "+ Connect new")}
            </button>
          </div>
        </div>

        {/* Push status feedback banner */}
        {push?.notice && (
          <div className="tv2-quote-box" role="status" style={{ padding: "8px 13px", fontSize: 12.5 }}>
            {push.notice}
          </div>
        )}

        {/* Category Filter & Global Pending Summary */}
        <div className="tv2-hub-toolbar">
          <div className="tv2-filter-row" role="tablist" aria-label={tr("按类型筛选", "Filter by kind")}>
            {(
              [
                ["all", tr(`全部 (${deployments.length})`, `All (${deployments.length})`)],
                ["loka", tr(`Loka 官方服务 (${deployments.filter((d) => d.kind === "loka").length})`, `Loka Services (${deployments.filter((d) => d.kind === "loka").length})`)],
                ["agent", tr(`外部 Agent (${deployments.filter((d) => d.kind === "agent").length})`, `Personal Agents (${deployments.filter((d) => d.kind === "agent").length})`)],
                ["twin", tr(`他人分身 (${deployments.filter((d) => d.kind === "twin").length})`, `Other Twins (${deployments.filter((d) => d.kind === "twin").length})`)],
              ] as ["all" | DeploymentKind, string][]
            ).map(([k, label]) => (
              <button
                key={k}
                type="button"
                role="tab"
                aria-selected={filter === k}
                className={`tv2-filter-pill${filter === k ? " on" : ""}`}
                onClick={() => setFilter(k)}
              >
                {label}
              </button>
            ))}
          </div>

          {totalPending > 0 && (
            <span className="tv2-pending-summary">
              <i />
              {tr(`共 ${totalPending} 条提案待你审批`, `${totalPending} proposals awaiting approval`)}
            </span>
          )}
        </div>

        {/* Active Deployments Grid */}
        <section className="tv2-deploy-grid" aria-label={tr("当前派驻列表", "Active deployments")}>
          {filteredDeployments.map((d) => {
            const badge = statusMeta(d);
            const pending = d.proposals.filter((p) => p.status === "pending").length;
            const chips = guardrailSummaryChips(d);
            return (
              <article
                key={d.id}
                className={`tv2-deploy-card${d.paused ? " is-paused" : ""}`}
                onClick={() => setSelectedId(d.id)}
              >
                <div className="tv2-deploy-top">
                  <div className="tv2-deploy-id">
                    <div className={`tv2-app-logo kind-${d.kind}`} aria-hidden="true">
                      <KindIcon kind={d.kind} />
                    </div>
                    <div style={{ minWidth: 0 }}>
                      <div className="tv2-deploy-name-row">
                        <h3>{d.name}</h3>
                        <span className={`tv2-kind-pill kind-${d.kind}`}>{kindLabel(d.kind)}</span>
                      </div>
                      <small className="tv2-deploy-endpoint">{d.endpoint}</small>
                    </div>
                  </div>
                  <span className={`tv2-status-tag ${badge.cls}`}>
                    <i />
                    {badge.text}
                  </span>
                </div>

                <p className="tv2-deploy-summary">{tr(d.lastSummaryZh, d.lastSummaryEn)}</p>

                <div className="tv2-deploy-chips">
                  {pending > 0 && (
                    <span className="tv2-pending-chip">
                      {tr(`${pending} 条待审批`, `${pending} pending`)}
                    </span>
                  )}
                  {chips.map((c) => (
                    <span key={c} className="t-chip">{c}</span>
                  ))}
                </div>

                <div className="tv2-deploy-foot">
                  <small>{tr(`最近活动 · ${d.lastActiveZh}`, `Last active · ${d.lastActiveEn}`)}</small>
                  <div className="tv2-deploy-actions">
                    <button
                      type="button"
                      className="tv2-mini-fb"
                      onClick={(e) => {
                        e.stopPropagation();
                        updateDeployment(d.id, (item) => ({ ...item, paused: !item.paused }));
                      }}
                    >
                      {d.paused ? tr("恢复", "Resume") : tr("暂停", "Pause")}
                    </button>
                    <button
                      type="button"
                      className="tv2-deploy-open"
                      onClick={(e) => {
                        e.stopPropagation();
                        setSelectedId(d.id);
                      }}
                    >
                      {tr("进入控制页 →", "Open workspace →")}
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </section>

        {/* Pre-defined Loka Services Catalog + Open Protocol Slots */}
        <section className="tv2-card">
          <div className="t-card-head">
            <div>
              <h2>{tr("可选择的 Loka 官方服务 & 开放接入", "Loka services & open ecosystem")}</h2>
              <p className="t-muted" style={{ margin: "2px 0 0" }}>
                {tr(
                  "自家服务已预先定义好能力清单，分身可根据你的习惯主动推荐；也随时支持开放协议接入外部 Agent 或他人分身。",
                  "Loka services ship with pre-defined capability manifests your Twin can choose from — or plug in any external Agent or Twin.",
                )}
              </p>
            </div>
          </div>

          <div className="tv2-catalog-grid">
            {availableCatalog.map((svc) => (
              <div key={svc.id} className="tv2-catalog-item">
                <div className="tv2-catalog-top">
                  <div>
                    <div className="tv2-deploy-name-row">
                      <strong>{svc.name}</strong>
                      {svc.recommended && (
                        <span className="tv2-rec-pill">
                          {tr("分身推荐", "Twin pick")}
                        </span>
                      )}
                    </div>
                    <small className="tv2-deploy-endpoint">{svc.endpoint}</small>
                  </div>
                  <button
                    type="button"
                    className="tv2-btn primary"
                    onClick={() => deployCatalogService(svc)}
                  >
                    {tr("派驻分身", "Deploy Twin")}
                  </button>
                </div>
                <p className="t-muted" style={{ margin: "6px 0 0" }}>{tr(svc.descZh, svc.descEn)}</p>
                {svc.recommended && svc.recommendReasonEn && (
                  <small className="tv2-rec-note">
                    {tr(svc.recommendReasonZh ?? "", svc.recommendReasonEn)}
                  </small>
                )}
              </div>
            ))}

            <button
              type="button"
              className="tv2-open-slot"
              onClick={() => {
                setConnectTab("agent");
                setConnectOpen(true);
              }}
            >
              <strong>{tr("+ 接入外部 Personal Agent", "+ Connect external Personal Agent")}</strong>
              <span>{tr("支持 MCP / A2A / 标准 Capability Manifest URL，接入后自动生成专属控制页", "Connect via MCP, A2A, or Capability Manifest URL — gets its own control page automatically")}</span>
            </button>

            <button
              type="button"
              className="tv2-open-slot"
              onClick={() => {
                setConnectTab("twin");
                setConnectOpen(true);
              }}
            >
              <strong>{tr("+ 连接他人的 AI 分身", "+ Link another person's Twin")}</strong>
              <span>{tr("输入 Twin ID 建立 Twin-to-Twin 协作，按你的隐私披露边界代为沟通与对表", "Enter a Twin ID for Twin-to-Twin coordination inside your disclosure boundaries")}</span>
            </button>
          </div>
        </section>
      </div>

      {/* Open Connect Drawer */}
      {connectOpen && (
        <div
          className="t-drawer-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label={tr("接入新派驻", "Connect new workspace")}
          onClick={() => setConnectOpen(false)}
        >
          <aside className="t-drawer" onClick={(e) => e.stopPropagation()}>
            <div className="t-drawer-head">
              <div>
                <h2>{tr("接入新的派驻或协作对象", "Connect new deployment")}</h2>
                <small>{tr("每个接入都会生成独立的控制页与硬护栏", "Every connection gets its own dedicated control page & guardrails")}</small>
              </div>
              <button
                type="button"
                className="t-icon-btn"
                aria-label={tr("关闭", "Close")}
                onClick={() => setConnectOpen(false)}
              >
                ×
              </button>
            </div>

            <div className="tv2-seg" role="tablist">
              <button
                type="button"
                role="tab"
                aria-selected={connectTab === "loka"}
                className={connectTab === "loka" ? "active" : ""}
                onClick={() => setConnectTab("loka")}
              >
                {tr("Loka 服务", "Loka")}
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={connectTab === "agent"}
                className={connectTab === "agent" ? "active" : ""}
                onClick={() => setConnectTab("agent")}
              >
                {tr("外部 Agent", "Agent")}
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={connectTab === "twin"}
                className={connectTab === "twin" ? "active" : ""}
                onClick={() => setConnectTab("twin")}
              >
                {tr("他人分身", "Other Twin")}
              </button>
            </div>

            {connectTab === "loka" && (
              <div className="tv2-drawer-stack">
                {availableCatalog.length === 0 ? (
                  <p className="t-muted">
                    {tr("当前所有官方预置服务都已派驻完成。", "All pre-defined Loka services are already deployed.")}
                  </p>
                ) : (
                  availableCatalog.map((svc) => (
                    <div key={svc.id} className="tv2-catalog-item">
                      <div className="tv2-catalog-top">
                        <div>
                          <strong>{svc.name}</strong>
                          <small className="tv2-deploy-endpoint">{svc.endpoint}</small>
                        </div>
                        <button
                          type="button"
                          className="tv2-btn primary"
                          onClick={() => deployCatalogService(svc)}
                        >
                          {tr("派驻", "Deploy")}
                        </button>
                      </div>
                      <p className="t-muted" style={{ margin: "6px 0 0" }}>{tr(svc.descZh, svc.descEn)}</p>
                    </div>
                  ))
                )}
              </div>
            )}

            {connectTab === "agent" && (
              <form className="tv2-drawer-form" onSubmit={connectExternalAgent}>
                <label className="tv2-guard-field">
                  <span>{tr("Agent 名称", "Agent name")}</span>
                  <input
                    type="text"
                    placeholder={tr("例如：研究助手 / 日程 Agent", "e.g. Research Agent / Calendar Bot")}
                    value={agentName}
                    onChange={(e) => setAgentName(e.target.value)}
                  />
                </label>
                <label className="tv2-guard-field">
                  <span>{tr("协议地址 (MCP / A2A / Manifest URL)", "Endpoint (MCP / A2A / Manifest URL)")}</span>
                  <input
                    type="text"
                    placeholder="mcp://agent.example.com/manifest.json"
                    value={agentUrl}
                    onChange={(e) => setAgentUrl(e.target.value)}
                  />
                </label>
                <label className="tv2-guard-field">
                  <span>{tr("初始自主权档位", "Initial autonomy level")}</span>
                  <select
                    value={agentLevel}
                    onChange={(e) => setAgentLevel(e.target.value as AutonomyLevel)}
                  >
                    <option value="l1">{tr("L1 · 仅观察建议", "L1 · Observe & Suggest")}</option>
                    <option value="l2">{tr("L2 · 提案待确认（推荐）", "L2 · Draft & Approve (Recommended)")}</option>
                    <option value="l3">{tr("L3 · 护栏内自动", "L3 · Auto in Guardrails")}</option>
                  </select>
                </label>
                <button type="submit" className="tv2-btn primary">
                  {tr("连接 Agent 并打开控制页", "Connect Agent & open workspace")}
                </button>
              </form>
            )}

            {connectTab === "twin" && (
              <form className="tv2-drawer-form" onSubmit={connectOtherTwin}>
                <label className="tv2-guard-field">
                  <span>{tr("对方 Twin ID / 邀请句柄", "Target Twin ID / handle")}</span>
                  <input
                    type="text"
                    placeholder="twin://maya.lin@loka"
                    value={twinHandle}
                    onChange={(e) => setTwinHandle(e.target.value)}
                  />
                </label>
                <label className="tv2-guard-field">
                  <span>{tr("协作关系角色", "Relationship role")}</span>
                  <select value={twinRelation} onChange={(e) => setTwinRelation(e.target.value)}>
                    <option value="colleague">{tr("同事 / 团队成员", "Colleague / Teammate")}</option>
                    <option value="partner">{tr("合作伙伴", "Partner")}</option>
                    <option value="counterparty">{tr("外部交易对手 / 访客", "External counterparty")}</option>
                  </select>
                </label>
                <label className="tv2-guard-field">
                  <span>{tr("默认信息披露边界", "Default disclosure boundary")}</span>
                  <select value={twinBoundary} onChange={(e) => setTwinBoundary(e.target.value)}>
                    <option value="schedule_only">{tr("仅日程忙闲（最严格）", "Free/busy slots only (strictest)")}</option>
                    <option value="schedule_and_project">{tr("日程 + 公开项目进展", "Schedule + public project facts")}</option>
                    <option value="trusted_partner">{tr("深度合作（仍屏蔽财务与私密）", "Trusted partner (no private/finance)")}</option>
                  </select>
                </label>
                <button type="submit" className="tv2-btn primary">
                  {tr("建立分身连接并打开控制页", "Link Twin & open workspace")}
                </button>
              </form>
            )}
          </aside>
        </div>
      )}
    </div>
  );
}
