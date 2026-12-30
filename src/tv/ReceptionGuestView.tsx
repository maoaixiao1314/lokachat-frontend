import React, { useEffect, useRef, useState } from 'react';
import {
  askReceptionTwin,
  buildBoardyCcIntro,
  claimReceptionMiniTwin,
  fetchPublicReception,
  respondToReceptionDecision,
  sendDirectGuestMessageToOwner,
  type ApprovedMaterialsVault,
  type ReceptionLink,
} from '../api/lokaStrategy';
import {
  IconArrowLeft,
  IconArrowRight,
  IconCheck,
  IconCopy,
  IconLock,
  IconMail,
  IconShield,
  LokaBrandMark,
} from './Icons';

interface ReceptionGuestViewProps {
  token: string;
  isOwnerPreview?: boolean;
  onExitPreview?: () => void;
}

function buildNaturalTopicQuestion(topic: string): string {
  const clean = topic.trim();
  if (!clean) return 'Could you share a bit more context?';
  if (clean.endsWith('?')) return clean;
  const lower = clean.toLowerCase();
  if (/thesis|vision|focus|mission|strategy/.test(lower)) {
    return "What's the core thesis?";
  }
  if (/traction|metric|revenue|mrr|arr|growth|milestone/.test(lower)) {
    return 'What traction or milestones stand out so far?';
  }
  if (/background|team|founder|experience|bio/.test(lower)) {
    return "What's the background behind this?";
  }
  if (/timeline|meeting|next step|schedule|format|call/.test(lower)) {
    return 'What does an ideal first conversation look like?';
  }
  if (/product|demo|architecture|tech|how it works/.test(lower)) {
    return 'How does the product work in practice?';
  }
  if (/deal|scope|collaboration|partnership|intro|why/.test(lower)) {
    return 'What kind of collaboration are they looking for?';
  }
  return `What should I know about ${clean.toLowerCase()}?`;
}

export const ReceptionGuestView: React.FC<ReceptionGuestViewProps> = ({
  token,
  isOwnerPreview = false,
  onExitPreview,
}) => {
  const [loading, setLoading] = useState(true);
  const [link, setLink] = useState<ReceptionLink | null>(null);
  const [vault, setVault] = useState<ApprovedMaterialsVault | null>(null);
  const [question, setQuestion] = useState('');
  const [asking, setAsking] = useState(false);

  // Double Opt-In Counterparty Decision state
  const [deciding, setDeciding] = useState(false);
  const [guestEmail, setGuestEmail] = useState('');
  const [copiedCc, setCopiedCc] = useState(false);

  // Direct Human Escape Hatch ("Talk to Owner directly")
  const [directMode, setDirectMode] = useState(false);
  const [directNote, setDirectNote] = useState('');
  const [directSent, setDirectSent] = useState(false);

  // Collapsible 1-Minute Mini-Twin Claim
  const [miniTwinOpen, setMiniTwinOpen] = useState(false);
  const [mtFocus, setMtFocus] = useState('');
  const [mtAvoid, setMtAvoid] = useState('');
  const [mtMeeting, setMtMeeting] = useState('Async 3-bullet memo first, then 20-min call');
  const [mtSaving, setMtSaving] = useState(false);

  const threadEndRef = useRef<HTMLDivElement | null>(null);
  const copiedCcTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (copiedCcTimerRef.current !== null) {
        window.clearTimeout(copiedCcTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    document.body.dataset.tvMode = '1';
    let mounted = true;
    void fetchPublicReception(token)
      .then((res) => {
        if (!mounted) return;
        setLink(res.link);
        setVault(res.vault);
        if (res.link?.candidateEmail) {
          setGuestEmail(res.link.candidateEmail);
        }
        if (res.link?.miniTwinClaimed) {
          setMtFocus(res.link.miniTwinClaimed.focus);
          setMtAvoid(res.link.miniTwinClaimed.avoid);
          setMtMeeting(res.link.miniTwinClaimed.meetingPreference);
        }
        setLoading(false);
      })
      .catch(() => {
        if (!mounted) return;
        setLoading(false);
      });
    return () => {
      mounted = false;
    };
  }, [token]);

  useEffect(() => {
    threadEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [link?.messages?.length]);

  const handleDecision = async (decision: 'accepted' | 'declined') => {
    if (deciding || !link || !link.active) return;
    setDeciding(true);
    try {
      const res = await respondToReceptionDecision(token, {
        decision,
        guestEmail: decision === 'accepted' ? guestEmail.trim() || undefined : undefined,
      });
      if (res.ok && res.link) {
        setLink(res.link);
        if (decision === 'declined') {
          setDirectMode(false);
          setDirectSent(false);
          setMiniTwinOpen(false);
        }
      }
    } finally {
      setDeciding(false);
    }
  };

  const handleReopenCard = () => {
    setLink((prev) =>
      prev
        ? {
            ...prev,
            counterpartyDecision: 'pending',
          }
        : prev,
    );
  };

  const handleAsk = async (rawText: string) => {
    const clean = rawText.trim();
    if (!clean || asking || !link || !link.active) return;
    setAsking(true);
    setQuestion('');
    try {
      const res = await askReceptionTwin(token, clean);
      if (res.ok && res.link) {
        setLink(res.link);
      }
    } finally {
      setAsking(false);
    }
  };

  const handleDirectSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!directNote.trim() || !link) return;
    const res = await sendDirectGuestMessageToOwner(token, directNote);
    if (res.ok && res.link) {
      setLink(res.link);
      setDirectNote('');
      setDirectSent(true);
      setDirectMode(false);
    }
  };

  const handleClaimMiniTwin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!mtFocus.trim() || mtSaving) return;
    setMtSaving(true);
    try {
      const res = await claimReceptionMiniTwin(token, {
        focus: mtFocus,
        avoid: mtAvoid || 'Cold pitches without context',
        meetingPreference: mtMeeting,
      });
      if (res.ok && res.link) {
        setLink(res.link);
      }
    } finally {
      setMtSaving(false);
    }
  };

  const isDeclined = link?.counterpartyDecision === 'declined';

  const ccIntro = link
    ? {
        subject: link.ccIntroSubject || buildBoardyCcIntro(link).subject,
        body: link.ccIntroBody || buildBoardyCcIntro(link).body,
      }
    : null;

  return (
    <div className="tv-root" data-tone="porcelain">
      <div className="tv-chassis tv-rcp-shell">
        {/* Clean Invite-Only Top Bar */}
        <header className="tv-topbar tv-c-topbar tv-rcp-topbar">
          <div className="tv-rcp-top-left">
            {isOwnerPreview && onExitPreview && (
              <button
                type="button"
                className="tv-c-back-link"
                onClick={onExitPreview}
              >
                <IconArrowLeft size={13.5} />
                <span>Back to LokaChat</span>
              </button>
            )}
            <div className="tv-rcp-brand">
              <LokaBrandMark size={20} />
              <span className="tv-brand-name">LokaChat</span>
              <span className="tv-rcp-private-pill">
                <IconLock size={11} />
                <span>Private Double Opt-In</span>
              </span>
            </div>
          </div>

          <div className="tv-rcp-top-right">
            {link && (
              <>
                <span className="tv-rcp-invited-badge">
                  For <strong>{link.candidateName}</strong>
                </span>
                {link.active && !isDeclined && (
                  <button
                    type="button"
                    className="tv-c-hairline-btn"
                    onClick={() => {
                      setDirectMode((v) => !v);
                      setDirectSent(false);
                    }}
                  >
                    <IconMail size={12.5} />
                    <span>Talk to {link.ownerName} directly</span>
                  </button>
                )}
              </>
            )}
          </div>
        </header>

        {/* Centered Single-Column Double Opt-In Decision & AI Twin Page */}
        <main className="tv-rcp-scroll">
          <div className="tv-rcp-col">
            {loading ? (
              <div className="tv-rcp-empty-card">
                <p>Opening private match card…</p>
              </div>
            ) : !link ? (
              <div className="tv-rcp-empty-card">
                <h2>Private invite unavailable</h2>
                <p>This private invite link is no longer active.</p>
                {onExitPreview && (
                  <button type="button" className="tv-c-obsidian-sm" onClick={onExitPreview}>
                    <span>Back to LokaChat</span>
                  </button>
                )}
              </div>
            ) : !link.active ? (
              <div className="tv-rcp-empty-card">
                <span className="tv-rcp-revoked-pill">Link Closed</span>
                <h2>This private invite link is no longer active.</h2>
                <p>
                  {link.ownerName} has closed this invitation. Nothing was shared.
                </p>
              </div>
            ) : (
              <>
                {/* ============================================================
                    PRIMARY MATCH DECISION CARD (Above the fold)
                    ============================================================ */}
                <section
                  className={`tv-rcp-decision-card ${
                    link.counterpartyDecision === 'accepted'
                      ? 'is-accepted'
                      : isDeclined
                        ? 'is-declined'
                        : ''
                  }`}
                  aria-label="Private double opt-in match card"
                >
                  <div className="tv-rcp-decision-head">
                    <span className="tv-rcp-doi-kicker">
                      <IconLock size={11} />
                      <span>Private Double Opt-In · LokaChat</span>
                    </span>
                    {!isDeclined && typeof link.matchScore === 'number' && (
                      <span className="tv-rcp-match-pill">
                        <strong>{link.matchScore}</strong> / 100 Match
                      </span>
                    )}
                  </div>

                  <div className="tv-rcp-decision-title-block">
                    <h1>
                      {link.counterpartyDecision === 'accepted'
                        ? `It's a mutual match with ${link.ownerName}!`
                        : isDeclined
                          ? 'You passed on this intro'
                          : `${link.ownerName} would like to meet you`}
                    </h1>
                    <p className="tv-rcp-decision-context">
                      For {link.candidateName}
                      {link.candidateOrg ? ` · ${link.candidateOrg}` : ''}
                      {link.intentTitle ? ` — ${link.intentTitle}` : ''}
                    </p>
                  </div>

                  {/* Shared Highlights from Twin-to-Twin Screening */}
                  {!isDeclined && link.sharedHighlights && link.sharedHighlights.length > 0 && (
                    <div className="tv-rcp-highlights-box">
                      <span className="tv-rcp-highlights-label">
                        Why your Twins think you should meet
                      </span>
                      <ul className="tv-rcp-highlights-list">
                        {link.sharedHighlights.slice(0, 3).map((hl, idx) => (
                          <li key={idx}>
                            <IconCheck size={12.5} />
                            <span>{hl}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {/* DECISION STATE 1: PENDING (Binary Yes / Pass) */}
                  {link.counterpartyDecision === 'pending' && (
                    <div className="tv-rcp-pending-box">
                      <div className="tv-rcp-pending-copy">
                        <strong>Would you like to meet {link.ownerName}?</strong>
                        <p>
                          If you both say yes, LokaChat sends a warm double opt-in CC email introducing you two. If you pass, nothing is shared.
                        </p>
                      </div>

                      {!link.candidateEmail && (
                        <label className="tv-rcp-guest-email-row">
                          <span>Email for CC intro (optional)</span>
                          <input
                            type="email"
                            placeholder="you@company.com"
                            value={guestEmail}
                            onChange={(e) => setGuestEmail(e.target.value)}
                            disabled={deciding}
                          />
                        </label>
                      )}

                      <div className="tv-rcp-decision-actions">
                        <button
                          type="button"
                          className="tv-c-obsidian-btn"
                          disabled={deciding}
                          onClick={() => void handleDecision('accepted')}
                        >
                          <span>
                            {deciding
                              ? 'Confirming…'
                              : `Yes, I'd like to meet ${link.ownerName}`}
                          </span>
                          <IconArrowRight size={13.5} />
                        </button>
                        <button
                          type="button"
                          className="tv-c-hairline-btn"
                          disabled={deciding}
                          onClick={() => void handleDecision('declined')}
                        >
                          <span>Pass politely</span>
                        </button>
                      </div>
                    </div>
                  )}

                  {/* DECISION STATE 2: ACCEPTED (Dual-CC Warm Intro Confirmed) */}
                  {link.counterpartyDecision === 'accepted' && ccIntro && (
                    <div className="tv-rcp-mutual-box" role="status">
                      <div className="tv-rcp-mutual-banner">
                        <span className="tv-rcp-mutual-pill">
                          <IconCheck size={13} />
                          <span>Mutual Match Confirmed</span>
                        </span>
                        <span className="tv-rcp-mutual-sub">
                          {link.ccIntroStatus === 'sent_via_resend' ||
                          link.ccIntroStatus === 'sent_via_smtp'
                            ? `LokaChat sent the warm double opt-in CC email introducing you and ${link.ownerName}.`
                            : `LokaChat prepared your warm double opt-in CC introduction with ${link.ownerName}.`}
                        </span>
                      </div>

                      <div className="tv-doi-cc-card">
                        <div className="tv-doi-cc-meta">
                          <div>
                            <span className="tv-doi-cc-key">From</span>
                            <strong>LokaChat Matchmaker</strong>
                          </div>
                          <div>
                            <span className="tv-doi-cc-key">To</span>
                            <span>
                              {link.ownerName} &amp; {link.candidateName}
                            </span>
                          </div>
                          <div>
                            <span className="tv-doi-cc-key">Subject</span>
                            <strong>{ccIntro.subject}</strong>
                          </div>
                        </div>
                        <p className="tv-doi-cc-body">{ccIntro.body}</p>
                      </div>

                      <div className="tv-rcp-mutual-actions">
                        {isOwnerPreview && onExitPreview && (
                          <button
                            type="button"
                            className="tv-c-obsidian-btn"
                            onClick={onExitPreview}
                          >
                            <IconArrowLeft size={13} />
                            <span>Return to see unlocked intro</span>
                          </button>
                        )}
                        <button
                          type="button"
                          className="tv-c-hairline-btn"
                          onClick={() => {
                            void navigator.clipboard
                              ?.writeText(`Subject: ${ccIntro.subject}\n\n${ccIntro.body}`)
                              .catch(() => {});
                            setCopiedCc(true);
                            if (copiedCcTimerRef.current !== null) {
                              window.clearTimeout(copiedCcTimerRef.current);
                            }
                            copiedCcTimerRef.current = window.setTimeout(() => {
                              setCopiedCc(false);
                              copiedCcTimerRef.current = null;
                            }, 2200);
                          }}
                        >
                          <IconCopy size={12.5} />
                          <span>{copiedCc ? 'Copied CC intro' : 'Copy CC intro'}</span>
                        </button>
                      </div>
                    </div>
                  )}

                  {/* DECISION STATE 3: DECLINED (Quiet, dignified privacy) */}
                  {isDeclined && (
                    <div className="tv-rcp-declined-box" role="status">
                      <p>
                        Passed politely — nothing was shared with {link.ownerName}.
                      </p>
                      <div className="tv-rcp-declined-actions">
                        {isOwnerPreview && onExitPreview && (
                          <button
                            type="button"
                            className="tv-c-hairline-btn"
                            onClick={onExitPreview}
                          >
                            <IconArrowLeft size={12.5} />
                            <span>Back to LokaChat</span>
                          </button>
                        )}
                        <button
                          type="button"
                          className="tv-link-subtle"
                          onClick={handleReopenCard}
                        >
                          Changed your mind? Reopen match card
                        </button>
                      </div>
                    </div>
                  )}
                </section>

                {/* Hide Direct Escape Hatch, AI Twin Q&A, and Mini-Twin when guest passed politely */}
                {!isDeclined && (
                  <>
                    {/* Direct-to-Owner Human Escape Hatch Drawer */}
                    {directMode && (
                      <form className="tv-rcp-direct-card" onSubmit={handleDirectSubmit}>
                        <div className="tv-rcp-direct-head">
                          <strong>Message {link.ownerName} directly (skips AI Twin)</strong>
                          <span>Delivered verbatim to {link.ownerName}&apos;s Reception Inbox.</span>
                        </div>
                        <textarea
                          className="tv-rcp-direct-textarea"
                          rows={3}
                          placeholder={`Write directly to ${link.ownerName} — e.g., preferred call time, specific question, or polite note…`}
                          value={directNote}
                          onChange={(e) => setDirectNote(e.target.value)}
                          autoFocus
                        />
                        <div className="tv-rcp-direct-actions">
                          <button
                            type="button"
                            className="tv-c-hairline-btn"
                            onClick={() => setDirectMode(false)}
                          >
                            Cancel
                          </button>
                          <button type="submit" className="tv-c-obsidian-sm" disabled={!directNote.trim()}>
                            <span>Send Directly to {link.ownerName}</span>
                            <IconArrowRight size={12.5} />
                          </button>
                        </div>
                      </form>
                    )}

                    {directSent && (
                      <div className="tv-rcp-sent-banner" role="status">
                        <IconCheck size={13} />
                        <span>Your note was delivered directly to {link.ownerName} without AI filtering.</span>
                      </div>
                    )}

                    {/* ============================================================
                        RED-LINE-PROTECTED AI TWIN Q&A ("Ask owner's AI Twin first")
                        ============================================================ */}
                    <div className="tv-rcp-twin-section-head">
                      <h2>Ask {link.ownerName}&apos;s AI Twin first</h2>
                      <span>Optional — ask any background question before deciding.</span>
                    </div>

                    {/* Clear 2-Sentence AI Disclosure Banner */}
                    <div className="tv-rcp-disclosure" role="region" aria-label="AI Twin Disclosure">
                      <div className="tv-rcp-disclosure-icon" aria-hidden="true">
                        <IconShield size={15} />
                      </div>
                      <div className="tv-rcp-disclosure-body">
                        <strong>{link.ownerName}&apos;s AI Twin</strong>
                        <p>
                          I&apos;m {link.ownerName}&apos;s AI Twin. I only share pre-approved info — I don&apos;t discuss pricing, terms, or make commitments.
                        </p>
                      </div>
                    </div>

                    {/* Suggested Approved Topic Chips */}
                    {vault && vault.items.length > 0 && (
                      <div className="tv-rcp-topics">
                        <span className="tv-rcp-topics-label">Topics you can ask about</span>
                        <div className="tv-rcp-topic-chips">
                          {vault.items.map((item) => (
                            <button
                              key={item.id}
                              type="button"
                              className="tv-rcp-topic-chip"
                              disabled={asking}
                              onClick={() => void handleAsk(buildNaturalTopicQuestion(item.topic))}
                            >
                              {item.topic}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* Clean Chat Thread */}
                    <div className="tv-rcp-thread-card">
                      {link.messages.length === 0 ? (
                        <div className="tv-rcp-thread-welcome">
                          <div className="tv-rcp-twin-orb">{link.twinName.slice(0, 2).toUpperCase()}</div>
                          <p>
                            Welcome, {link.candidateName.split(/\s+/)[0]}. Pick a topic above or ask a question below. Anything outside what {link.ownerName} pre-approved goes straight to {link.ownerName} for a personal reply.
                          </p>
                        </div>
                      ) : (
                        <div className="tv-rcp-messages">
                          {link.messages.map((msg) => {
                            const isGuest = msg.role === 'guest';
                            return (
                              <div
                                key={msg.id}
                                className={`tv-rcp-msg-row ${isGuest ? 'is-guest' : 'is-twin'}`}
                              >
                                <div
                                  className={`tv-rcp-bubble ${isGuest ? 'is-guest' : 'is-twin'} ${
                                    msg.escalatedToOwner && !isGuest ? 'is-escalated' : ''
                                  }`}
                                >
                                  <div className="tv-rcp-bubble-head">
                                    <strong>{isGuest ? link.candidateName : `${link.twinName} · AI Twin`}</strong>
                                  </div>
                                  <p>{msg.text}</p>
                                  {!isGuest && msg.sourceCitation && (
                                    <span className="tv-rcp-citation-pill" title={msg.sourceCitation}>
                                      <IconCheck size={11} />
                                      <span>From {link.ownerName}&apos;s brief</span>
                                    </span>
                                  )}
                                  {!isGuest && msg.escalatedToOwner && (
                                    <span className="tv-rcp-escalated-pill">
                                      Sent to {link.ownerName} for a personal reply
                                    </span>
                                  )}
                                </div>
                              </div>
                            );
                          })}
                          <div ref={threadEndRef} />
                        </div>
                      )}

                      {/* Bottom Input Bar */}
                      <form
                        className="tv-rcp-input-bar"
                        onSubmit={(e) => {
                          e.preventDefault();
                          void handleAsk(question);
                        }}
                      >
                        <input
                          type="text"
                          className="tv-rcp-input"
                          placeholder={`Ask ${link.twinName} anything about ${link.intentTitle}…`}
                          value={question}
                          onChange={(e) => setQuestion(e.target.value)}
                          disabled={asking}
                        />
                        <button
                          type="submit"
                          className="tv-rcp-send-btn"
                          disabled={asking || !question.trim()}
                          aria-label="Ask Reception Twin"
                        >
                          ↑
                        </button>
                      </form>
                    </div>

                    {/* Optional Collapsible Card: Create your mini-Twin */}
                    <section className="tv-rcp-minitwin-card">
                      <button
                        type="button"
                        className="tv-rcp-minitwin-toggle"
                        aria-expanded={miniTwinOpen}
                        onClick={() => setMiniTwinOpen((o) => !o)}
                      >
                        <div className="tv-rcp-minitwin-head-copy">
                          <strong>
                            {link.miniTwinClaimed
                              ? 'Your mini-Twin is active'
                              : 'Create your mini-Twin (Optional)'}
                          </strong>
                          <span>
                            {link.miniTwinClaimed
                              ? 'Your preferences are saved for future intros.'
                              : 'Save 3 quick preferences so future intros respect your filters.'}
                          </span>
                        </div>
                        <span className="tv-rcp-minitwin-chev">{miniTwinOpen ? 'Hide' : 'Open'}</span>
                      </button>

                      {miniTwinOpen && (
                        <form className="tv-rcp-minitwin-form" onSubmit={handleClaimMiniTwin}>
                          <label className="tv-rcp-field">
                            <span>1. What you focus on</span>
                            <input
                              type="text"
                              placeholder="e.g., B2B AI workflow companies with >$30K MRR"
                              value={mtFocus}
                              onChange={(e) => setMtFocus(e.target.value)}
                              required
                            />
                          </label>
                          <label className="tv-rcp-field">
                            <span>2. What you prefer to skip</span>
                            <input
                              type="text"
                              placeholder="e.g., Unsolicited pitch decks, pre-product agencies"
                              value={mtAvoid}
                              onChange={(e) => setMtAvoid(e.target.value)}
                            />
                          </label>
                          <label className="tv-rcp-field">
                            <span>3. How you prefer to meet</span>
                            <input
                              type="text"
                              placeholder="e.g., Async 3-bullet memo first, then 20-min Zoom"
                              value={mtMeeting}
                              onChange={(e) => setMtMeeting(e.target.value)}
                            />
                          </label>
                          <div className="tv-rcp-minitwin-foot">
                            <span className="tv-rcp-consent-note">
                              Private &amp; editable anytime.
                            </span>
                            <button type="submit" className="tv-c-obsidian-sm" disabled={mtSaving || !mtFocus.trim()}>
                              <span>{link.miniTwinClaimed ? 'Update mini-Twin' : 'Save mini-Twin'}</span>
                            </button>
                          </div>
                        </form>
                      )}
                    </section>
                  </>
                )}
              </>
            )}
          </div>
        </main>
      </div>
    </div>
  );
};
