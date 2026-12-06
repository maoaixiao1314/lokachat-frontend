import React, { useEffect, useState } from "react";
import type { SeaNode, SeaNodeDetail, TwinProfileData } from "../api/twin";
import { dateLocale, tr } from "../i18n";
import { AvatarSetup, writeAvatar, type Avatar } from "./TwinAvatar";
import { useTwinSession } from "./TwinSession";
import { bandLabel, stageCopy } from "./twinCopy";

const dimensions: [string, string, string, string, string][] = [
  ["mood", "近期情绪", "Recent moods", "还没有情绪记录", "No moods recorded yet"],
  ["habit", "习惯", "Habits", "还没有习惯记录", "No habits recorded yet"],
  ["preference", "偏好", "Preferences", "还没有偏好记录", "No preferences recorded yet"],
  ["decisiontrait", "决策特征", "Decision traits", "还没有决策特征记录", "No decision traits recorded yet"],
  ["value", "价值观", "Values", "还没有价值观记录", "No values recorded yet"],
];

function ProfileEvidence({ twinId, node }: { twinId: string; node: SeaNode }) {
  const { client } = useTwinSession();
  const [open, setOpen] = useState(false);
  const [detail, setDetail] = useState<SeaNodeDetail | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (!open || detail) return;
    const request = new AbortController();
    setFailed(false);
    client.seaNode(twinId, node.node_id, request.signal).then(setDetail)
      .catch(() => { if (!request.signal.aborted) setFailed(true); });
    return () => request.abort();
  }, [client, detail, node.node_id, open, twinId]);
  return <details onToggle={(event) => setOpen(event.currentTarget.open)}>
    <summary>{node.label}<small>{node.state === "candidate"
      ? tr("待确认", "Unconfirmed") : tr(`${node.evidence_count} 条依据`, `${node.evidence_count} sources`)}</small></summary>
    {node.summary && node.summary !== node.label && <p>{node.summary}</p>}
    {failed && <p role="alert">{tr("暂时无法加载依据，收起后可重试。", "Could not load sources. Close and reopen to retry.")}</p>}
    {!detail && !failed && <p>{tr("正在加载依据…", "Loading sources…")}</p>}
    {detail?.evidence.filter((entry) => entry.quote).map((entry, index) =>
      <blockquote key={index}>{entry.quote}</blockquote>)}
    {detail && !detail.evidence.some((entry) => entry.quote) && <p>{tr("暂无原文", "No original quote available")}</p>}
  </details>;
}

export default function TwinProfile({ twinId, avatar, onAvatar }: {
  twinId: string;
  avatar: Avatar | null;
  onAvatar: (avatar: Avatar | null) => void;
}) {
  const { client, subject } = useTwinSession();
  const [profile, setProfile] = useState<TwinProfileData | null>(null);
  const [memory, setMemory] = useState<SeaNode[] | null>(null);
  const [errors, setErrors] = useState({ profile: false, memory: false });
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    const request = new AbortController();
    setErrors({ profile: false, memory: false });
    client.get(twinId, request.signal).then(setProfile)
      .catch(() => { if (!request.signal.aborted) setErrors((previous) => ({ ...previous, profile: true })); });
    client.sea(twinId, false, request.signal).then((sea) => setMemory(sea.nodes))
      .catch(() => { if (!request.signal.aborted) setErrors((previous) => ({ ...previous, memory: true })); });
    return () => request.abort();
  }, [client, retry, twinId]);

  const facts = profile?.profile;
  const fields = [
    [tr("自我介绍", "About me"), facts?.about],
    [tr("现在在做", "Working on now"), facts?.current_thing],
    [tr("背景", "Background"), facts?.background],
    [tr("从业年限", "Years in the field"), facts?.years_in_field && bandLabel(facts.years_in_field)],
    [tr("年龄段", "Age range"), facts?.age_band && bandLabel(facts.age_band, true)],
  ].filter(([, value]) => value);

  return <main className="twin-profile">
    <header className="twin-profile-head">
      <h1>{tr("我的分身", "My twin")}</h1>
      {profile && <div><strong>{profile.display_name}</strong><span>{stageCopy(profile.stage).name}</span></div>}
    </header>
    {(errors.profile || errors.memory) && <p role="alert">{tr("部分画像数据加载失败。", "Some profile data could not be loaded.")}
      {" "}<button onClick={() => setRetry((previous) => previous + 1)}>{tr("重试", "Retry")}</button>
    </p>}
    <div className="twin-profile-layout">
      <AvatarSetup avatar={avatar} onSave={(value) => { writeAvatar(subject, twinId, value); onAvatar(value); }} />
      <section className="twin-profile-card twin-profile-facts">
        <h2>{tr("个人资料", "Personal profile")}</h2>
        {profile
          ? <>
            {fields.length > 0
              ? <dl>{fields.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
              : <p>{tr("还没有填写个人资料。", "No personal details recorded yet.")}</p>}
            <dl><div><dt>{tr("画像复核", "Profile review")}</dt><dd>
              {new Date(profile.ontology_review.at).toLocaleDateString(dateLocale())}
            </dd></div></dl>
          </>
          : !errors.profile && <p role="status">{tr("正在加载个人资料…", "Loading personal profile…")}</p>}
      </section>
      <section className="twin-profile-card twin-profile-insights">
        <h2>{tr("识海画像", "Memory profile")}</h2>
        {memory ? <div className="twin-profile-dimensions">{dimensions.map(([kind, zh, en, emptyZh, emptyEn]) => {
          const nodes = memory.filter((node) => node.kind === kind && (node.state === "active" || node.state === "candidate"))
            .sort((a, b) => (b.last_mentioned_at ?? b.created_at).localeCompare(a.last_mentioned_at ?? a.created_at));
          return <article key={kind}><h3>{tr(zh, en)}</h3>
            {nodes.length > 0 ? nodes.slice(0, 4).map((node) => <ProfileEvidence key={node.node_id} node={node} twinId={twinId} />)
              : <p>{tr(emptyZh, emptyEn)}</p>}
          </article>;
        })}</div> : !errors.memory && <p role="status">{tr("正在加载识海…", "Loading memory…")}</p>}
      </section>
    </div>
  </main>;
}
