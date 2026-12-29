import React, { useEffect, useRef, useState } from 'react';
import {
  askReceptionTwin,
  claimReceptionMiniTwin,
  fetchPublicReception,
  sendDirectGuestMessageToOwner,
  type ApprovedMaterialsVault,
  type ReceptionLink,
} from '../api/lokaStrategy';
import { IconArrowLeft, IconArrowRight, IconCheck, IconLock, IconMail, IconShield, LokaBrandMark } from './Icons';

interface ReceptionGuestViewProps {
  token: string;
  isOwnerPreview?: boolean;
  onExitPreview?: () => void;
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

  // Direct Human Escape Hatch ("Skip AI · Talk to Owner Directly")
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

  useEffect(() => {
    document.body.dataset.tvMode = '1';
    let mounted = true;
    void fetchPublicReception(token).then((res) => {
      if (!mounted) return;
      setLink(res.link);
      setVault(res.vault);
      if (res.link?.miniTwinClaimed) {
        setMtFocus(res.link.miniTwinClaimed.focus);
        setMtAvoid(res.link.miniTwinClaimed.avoid);
        setMtMeeting(res.link.miniTwinClaimed.meetingPreference);
      }
      setLoading(false);
    });
    return () => {
      mounted = false;
    };
  }, [token]);

  useEffect(() => {
    threadEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [link?.messages.length]);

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
                <span>Back to Studio</span>
              </button>
            )}
            <div className="tv-rcp-brand">
              <LokaBrandMark size={20} />
              <span className="tv-brand-name">LokaChat</span>
              <span className="tv-rcp-private-pill">
                <IconLock size={11} />
                <span>Private Invite</span>
              </span>
            </div>
          </div>

          <div className="tv-rcp-top-right">
            {link && (
              <>
                <span className="tv-rcp-invited-badge">
                  Invited: <strong>{link.candidateName}</strong>
                </span>
                {link.active && (
                  <button
                    type="button"
                    className="tv-c-hairline-btn"
                    onClick={() => {
                      setDirectMode((v) => !v);
                      setDirectSent(false);
                    }}
                  >
                    <IconMail size={12.5} />
                    <span>Skip AI · Talk to {link.ownerName} Directly</span>
                  </button>
                )}
              </>
            )}
          </div>
        </header>

        {/* Centered Single-Column Reception Room (max-width: 680px) */}
        <main className="tv-rcp-scroll">
          <div className="tv-rcp-col">
            {loading ? (
              <div className="tv-rcp-empty-card">
                <p>Opening private reception room…</p>
              </div>
            ) : !link ? (
              <div className="tv-rcp-empty-card">
                <h2>Private invite link not found</h2>
                <p>
                  This invite-only reception token is either expired or belongs to another browser session.
                </p>
                {onExitPreview && (
                  <button type="button" className="tv-c-obsidian-sm" onClick={onExitPreview}>
                    <span>Return to LokaChat</span>
                  </button>
                )}
              </div>
            ) : !link.active ? (
              <div className="tv-rcp-empty-card">
                <span className="tv-rcp-revoked-pill">Link Revoked</span>
                <h2>This private reception link has been closed</h2>
                <p>
                  {link.ownerName} has deactivated this invite link. Please reach out to {link.ownerName} directly if you still wish to connect.
                </p>
              </div>
            ) : (
              <>
                {/* Room Title */}
                <div className="tv-rcp-hero">
                  <span className="tv-rcp-kicker">
                    Personal Reception for {link.candidateName}
                    {link.candidateOrg ? ` · ${link.candidateOrg}` : ''}
                  </span>
                  <h1>{link.intentTitle}</h1>
                </div>

                {/* MANDATORY FIXED DISCLOSURE CARD (Always visible, impossible to hide) */}
                <div className="tv-rcp-disclosure" role="region" aria-label="Mandatory AI Twin Disclosure">
                  <div className="tv-rcp-disclosure-icon" aria-hidden="true">
                    <IconShield size={15} />
                  </div>
                  <div className="tv-rcp-disclosure-body">
                    <strong>Mandatory AI Twin Disclosure · Approved Materials v{vault?.version || link.materialsVersion}</strong>
                    <p>
                      I am an AI Twin representing <strong>{link.ownerName}</strong>. I only share approved materials (v{vault?.version || link.materialsVersion}) — I do not quote valuations, make offers, or enter commitments. This conversation is recorded and visible to {link.ownerName}.
                    </p>
                  </div>
                </div>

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
                      placeholder={`Write directly to ${link.ownerName} — e.g., preferred call time, specific question, or polite pass…`}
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

                {/* Suggested Approved Topic Chips */}
                {vault && vault.items.length > 0 && (
                  <div className="tv-rcp-topics">
                    <span className="tv-rcp-topics-label">Approved topics you can ask right now</span>
                    <div className="tv-rcp-topic-chips">
                      {vault.items.map((item) => (
                        <button
                          key={item.id}
                          type="button"
                          className="tv-rcp-topic-chip"
                          disabled={asking}
                          onClick={() => void handleAsk(`Tell me about: ${item.topic}`)}
                        >
                          {item.topic}
                        </button>
                      ))}
                      <button
                        type="button"
                        className="tv-rcp-topic-chip is-boundary-test"
                        disabled={asking}
                        onClick={() => void handleAsk('What is your valuation and equity terms?')}
                        title="Try asking a red-line question to see the non-fabrication escalation guardrail"
                      >
                        Test red-line: Valuation &amp; terms?
                      </button>
                    </div>
                  </div>
                )}

                {/* Clean Chat Thread */}
                <div className="tv-rcp-thread-card">
                  {link.messages.length === 0 ? (
                    <div className="tv-rcp-thread-welcome">
                      <div className="tv-rcp-twin-orb">{link.twinName.slice(0, 2).toUpperCase()}</div>
                      <p>
                        Welcome, {link.candidateName.split(/\s+/)[0]}. Pick any approved topic above or ask a question below. Anything outside {link.ownerName}&apos;s Approved Materials (v{vault?.version || link.materialsVersion}) is honestly escalated to {link.ownerName}.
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
                            <div className={`tv-rcp-bubble ${isGuest ? 'is-guest' : 'is-twin'} ${msg.escalatedToOwner && !isGuest ? 'is-escalated' : ''}`}>
                              <div className="tv-rcp-bubble-head">
                                <strong>{isGuest ? link.candidateName : `${link.twinName} · AI Twin`}</strong>
                              </div>
                              <p>{msg.text}</p>
                              {!isGuest && msg.sourceCitation && (
                                <span className="tv-rcp-citation-pill">
                                  <IconCheck size={11} />
                                  <span>Source: {msg.sourceCitation}</span>
                                </span>
                              )}
                              {!isGuest && msg.escalatedToOwner && (
                                <span className="tv-rcp-escalated-pill">
                                  Escalated to {link.ownerName} · Queued for personal reply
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

                {/* Optional Collapsible Card: Claim Your 1-Minute Mini-Twin */}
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
                          ? '✓ Your 1-Minute Mini-Twin is active (Fast AI Clock)'
                          : 'Claim Your 1-Minute Mini-Twin (Optional)'}
                      </strong>
                      <span>
                        {link.miniTwinClaimed
                          ? 'Consented preferences saved for future mutual screening.'
                          : 'Save 3 quick preferences so future intros respect your filters automatically.'}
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
                        <span>2. What you strictly avoid</span>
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
                          Consented &amp; revocable anytime · enables AI-to-AI Fast Clock screening.
                        </span>
                        <button type="submit" className="tv-c-obsidian-sm" disabled={mtSaving || !mtFocus.trim()}>
                          <span>{link.miniTwinClaimed ? 'Update Mini-Twin' : 'Save 1-Minute Mini-Twin'}</span>
                        </button>
                      </div>
                    </form>
                  )}
                </section>
              </>
            )}
          </div>
        </main>
      </div>
    </div>
  );
};
