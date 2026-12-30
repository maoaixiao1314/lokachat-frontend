import React, { useEffect, useState } from 'react';
import { ringtoneEngine } from '../tv/ringtone';

interface IncomingCallOverlayProps {
  twinName: string;
  peerName: string;
  peerTitle: string;
  peerOrg: string;
  slotLabel: string;
  onAccept: () => void;
  onDecline: () => void;
}

function getInitials(name: string): string {
  const cleaned = name.trim();
  if (!cleaned) return '分';
  if (/^[A-Za-z\s]+$/.test(cleaned)) {
    return cleaned
      .split(/\s+/)
      .slice(0, 2)
      .map((s) => s[0]?.toUpperCase() || '')
      .join('');
  }
  return cleaned.slice(0, 1);
}

const IconPhoneHangup: React.FC = () => (
  <svg width={24} height={24} viewBox="0 0 24 24" fill="none" aria-hidden="true">
    <path
      d="M4.2 14.3c4.7-3.4 10.9-3.4 15.6 0 .7.5.9 1.4.4 2.1l-1.3 1.7c-.4.6-1.2.8-1.8.5l-2.3-1.1a1.2 1.2 0 0 1-.7-1.1v-1.5a11.3 11.3 0 0 0-4.2 0v1.5c0 .5-.3.9-.7 1.1l-2.3 1.1c-.6.3-1.4.1-1.8-.5l-1.3-1.7c-.5-.7-.3-1.6.4-2.1Z"
      fill="currentColor"
    />
  </svg>
);

const IconPhoneAccept: React.FC = () => (
  <svg width={22} height={22} viewBox="0 0 24 24" fill="none" aria-hidden="true">
    <path
      d="M6.6 4.2h3l1.3 3.8-2 1.5a12.3 12.3 0 0 0 5.6 5.6l1.5-2 3.8 1.3v3a1.7 1.7 0 0 1-1.9 1.7C9.6 18.6 5.4 14.4 4.9 6.1A1.7 1.7 0 0 1 6.6 4.2Z"
      fill="currentColor"
    />
  </svg>
);

const IconSpeaker: React.FC<{ muted: boolean }> = ({ muted }) => (
  <svg width={15} height={15} viewBox="0 0 16 16" fill="none" aria-hidden="true">
    <path d="M3 6h2.6L9 3.3v9.4L5.6 10H3V6Z" stroke="currentColor" strokeWidth="1.35" strokeLinejoin="round" />
    {muted ? (
      <path d="m11.5 6 3 4m0-4-3 4" stroke="currentColor" strokeWidth="1.35" strokeLinecap="round" />
    ) : (
      <path d="M11.4 5.4a3.6 3.6 0 0 1 0 5.2M13 3.8a6 6 0 0 1 0 8.4" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" />
    )}
  </svg>
);

export const IncomingCallOverlay: React.FC<IncomingCallOverlayProps> = ({
  twinName,
  peerName,
  peerTitle,
  peerOrg,
  slotLabel,
  onAccept,
  onDecline,
}) => {
  const [audioState, setAudioState] = useState({
    ringing: true,
    muted: ringtoneEngine.isMuted(),
    autoplayBlocked: false,
  });
  const [answering, setAnswering] = useState(false);

  useEffect(() => {
    const unsub = ringtoneEngine.subscribe(setAudioState);
    ringtoneEngine.startRingtone();
    return () => {
      unsub();
      ringtoneEngine.stopRingtone();
    };
  }, []);

  const handleUnlockAudio = () => {
    if (audioState.autoplayBlocked || audioState.muted) {
      void ringtoneEngine.unlockAndResume();
    }
  };

  const handleToggleMute = (e: React.MouseEvent) => {
    e.stopPropagation();
    ringtoneEngine.setMuted(!audioState.muted);
  };

  const handleAccept = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (answering) return;
    setAnswering(true);
    ringtoneEngine.playAcceptChime();
    window.setTimeout(() => {
      onAccept();
    }, 680);
  };

  const handleDecline = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (answering) return;
    ringtoneEngine.playDeclineTone();
    onDecline();
  };

  return (
    <div
      className="lc4-call-backdrop"
      role="alertdialog"
      aria-modal="true"
      aria-label={`${twinName} 语音来电`}
      onClick={handleUnlockAudio}
    >
      <div className={`lc4-call-card ${answering ? 'is-answering' : ''}`}>
        <div className="lc4-call-top-row">
          <span className="lc4-call-status-pill">
            <i className="lc4-call-emerald-dot" aria-hidden="true" />
            <span>{answering ? '已接通' : `${twinName} 语音来电 · 约见已确认`}</span>
          </span>
          <button
            type="button"
            className="lc4-call-mute-btn"
            onClick={handleToggleMute}
            aria-label={audioState.muted ? '开启铃声' : '静音'}
            title={audioState.muted ? '开启铃声' : '静音'}
          >
            <IconSpeaker muted={audioState.muted} />
          </button>
        </div>

        {/* Breathing concentric rings around twin avatar */}
        <div className="lc4-call-avatar-stage">
          <span className="lc4-call-ring r1" aria-hidden="true" />
          <span className="lc4-call-ring r2" aria-hidden="true" />
          <span className="lc4-call-ring r3" aria-hidden="true" />
          <div className="lc4-call-avatar-core">
            <span>{getInitials(twinName)}</span>
          </div>
        </div>

        <h2 className="lc4-call-title">{peerName}</h2>
        <p className="lc4-call-subtitle">{peerTitle} · {peerOrg}</p>
        {!answering ? (
          <div className="lc4-call-slot-pill">
            <i className="lc4-call-slot-dot" aria-hidden="true" />
            <span>{slotLabel}</span>
          </div>
        ) : (
          <p className="lc4-call-connecting">已接通 · 正在打开约见详情</p>
        )}

        {/* Subtle autoplay unlock hint */}
        {!answering && audioState.autoplayBlocked && !audioState.muted && (
          <button
            type="button"
            className="lc4-call-audio-hint"
            onClick={(e) => {
              e.stopPropagation();
              void ringtoneEngine.unlockAndResume();
            }}
          >
            轻点开启清脆来电铃声
          </button>
        )}

        {/* Classic WeChat-style dual big circular controls */}
        <div className="lc4-call-actions">
          <button
            type="button"
            className="lc4-call-btn-wrap"
            onClick={handleDecline}
            disabled={answering}
            aria-label="挂断"
          >
            <span className="lc4-call-circle is-decline">
              <IconPhoneHangup />
            </span>
            <span className="lc4-call-btn-label">挂断</span>
          </button>

          <button
            type="button"
            className="lc4-call-btn-wrap"
            onClick={handleAccept}
            disabled={answering}
            aria-label="接听"
          >
            <span className="lc4-call-circle is-accept">
              <IconPhoneAccept />
            </span>
            <span className="lc4-call-btn-label">{answering ? '已接通' : '接听'}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
