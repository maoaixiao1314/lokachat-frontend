import React from 'react';

export type CanvasIconSize = 12 | 14 | 16 | 18 | 20;

export interface CanvasIconProps {
  size?: CanvasIconSize | number;
  className?: string;
  strokeWidth?: number;
}

const baseProps = (
  size: number,
  className?: string,
  strokeWidth?: number,
): React.SVGProps<SVGSVGElement> => ({
  width: size,
  height: size,
  viewBox: '0 0 24 24',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: strokeWidth ?? (size <= 12 ? 1.65 : 1.5),
  strokeLinecap: 'round',
  strokeLinejoin: 'round',
  'aria-hidden': true,
  className: className ? `lc4-ic ${className}` : 'lc4-ic',
});

/* ════════════════════════════════════════════════════════════════
   1. Directional & Navigation Icons (7)
   ════════════════════════════════════════════════════════════════ */

export const IconArrowRight: React.FC<CanvasIconProps> = ({ size = 14, className, strokeWidth }) => (
  <svg {...baseProps(size, className, strokeWidth)}>
    <path d="M5 12h14" vectorEffect="non-scaling-stroke" />
    <path d="m13 6 6 6-6 6" vectorEffect="non-scaling-stroke" />
  </svg>
);

export const IconArrowLeft: React.FC<CanvasIconProps> = ({ size = 14, className, strokeWidth }) => (
  <svg {...baseProps(size, className, strokeWidth)}>
    <path d="M19 12H5" vectorEffect="non-scaling-stroke" />
    <path d="m11 18-6-6 6-6" vectorEffect="non-scaling-stroke" />
  </svg>
);

export const IconArrowUp: React.FC<CanvasIconProps> = ({ size = 16, className, strokeWidth }) => (
  <svg {...baseProps(size, className, strokeWidth)}>
    <path d="M12 19V5" vectorEffect="non-scaling-stroke" />
    <path d="m6 11 6-6 6 6" vectorEffect="non-scaling-stroke" />
  </svg>
);

export const IconArrowDown: React.FC<CanvasIconProps> = ({ size = 14, className, strokeWidth }) => (
  <svg {...baseProps(size, className, strokeWidth)}>
    <path d="M12 5v14" vectorEffect="non-scaling-stroke" />
    <path d="m18 13-6 6-6-6" vectorEffect="non-scaling-stroke" />
  </svg>
);

export const IconArrowUpRight: React.FC<CanvasIconProps> = ({ size = 12, className, strokeWidth }) => (
  <svg {...baseProps(size, className, strokeWidth)}>
    <path d="M7 17 17 7" vectorEffect="non-scaling-stroke" />
    <path d="M8 7h9v9" vectorEffect="non-scaling-stroke" />
  </svg>
);

export const IconChevronRight: React.FC<CanvasIconProps> = ({ size = 12, className, strokeWidth }) => (
  <svg {...baseProps(size, className, strokeWidth)}>
    <path d="m9 6 6 6-6 6" vectorEffect="non-scaling-stroke" />
  </svg>
);

export const IconChevronDown: React.FC<CanvasIconProps & { open?: boolean }> = ({
  size = 12,
  className,
  strokeWidth,
  open = false,
}) => (
  <svg
    {...baseProps(size, `${open ? 'is-rotated ' : ''}${className || ''}`.trim(), strokeWidth)}
  >
    <path d="m6 9 6 6 6-6" vectorEffect="non-scaling-stroke" />
  </svg>
);

/* ════════════════════════════════════════════════════════════════
   2. Action & State Icons (6)
   ════════════════════════════════════════════════════════════════ */

export const IconPlus: React.FC<CanvasIconProps> = ({ size = 14, className, strokeWidth }) => (
  <svg {...baseProps(size, className, strokeWidth)}>
    <path d="M12 5v14" vectorEffect="non-scaling-stroke" />
    <path d="M5 12h14" vectorEffect="non-scaling-stroke" />
  </svg>
);

export const IconMinus: React.FC<CanvasIconProps> = ({ size = 16, className, strokeWidth }) => (
  <svg {...baseProps(size, className, strokeWidth)}>
    <path d="M5 12h14" vectorEffect="non-scaling-stroke" />
  </svg>
);

export const IconCheck: React.FC<CanvasIconProps> = ({ size = 12, className, strokeWidth }) => (
  <svg {...baseProps(size, className, strokeWidth)}>
    <path d="m5 12.5 4.5 4.5L19 7.5" vectorEffect="non-scaling-stroke" />
  </svg>
);

export const IconClose: React.FC<CanvasIconProps> = ({ size = 14, className, strokeWidth }) => (
  <svg {...baseProps(size, className, strokeWidth)}>
    <path d="M6 6 18 18" vectorEffect="non-scaling-stroke" />
    <path d="M18 6 6 18" vectorEffect="non-scaling-stroke" />
  </svg>
);

export const IconCopy: React.FC<CanvasIconProps> = ({ size = 14, className, strokeWidth }) => (
  <svg {...baseProps(size, className, strokeWidth)}>
    <rect x="9" y="9" width="11" height="11" rx="2.2" vectorEffect="non-scaling-stroke" />
    <path d="M5 15H4.5A1.5 1.5 0 0 1 3 13.5v-9A1.5 1.5 0 0 1 4.5 3h9A1.5 1.5 0 0 1 15 4.5V5" vectorEffect="non-scaling-stroke" />
  </svg>
);

export const IconRefresh: React.FC<CanvasIconProps & { spinning?: boolean }> = ({
  size = 14,
  className,
  strokeWidth,
  spinning = false,
}) => (
  <svg
    {...baseProps(size, `${spinning ? 'lc4-ic-spin ' : ''}${className || ''}`.trim(), strokeWidth)}
  >
    <path d="M20 12a8 8 0 1 1-2.34-5.66L20 8.5" vectorEffect="non-scaling-stroke" />
    <path d="M20 4v4.5h-4.5" vectorEffect="non-scaling-stroke" />
  </svg>
);

/* ════════════════════════════════════════════════════════════════
   3. Security & Product Domain Icons (11)
   ════════════════════════════════════════════════════════════════ */

export const IconShieldCheck: React.FC<CanvasIconProps> = ({ size = 16, className, strokeWidth }) => (
  <svg {...baseProps(size, className, strokeWidth)}>
    <path d="M12 3 5 6v5.5c0 4.6 3 8.1 7 9.5 4-1.4 7-4.9 7-9.5V6l-7-3Z" vectorEffect="non-scaling-stroke" />
    <path d="m9.2 12.2 2 2 3.8-4.1" vectorEffect="non-scaling-stroke" />
  </svg>
);

export const IconLock: React.FC<CanvasIconProps> = ({ size = 14, className, strokeWidth }) => (
  <svg {...baseProps(size, className, strokeWidth)}>
    <rect x="4.5" y="11" width="15" height="9.5" rx="2.4" vectorEffect="non-scaling-stroke" />
    <path d="M8 11V7.5a4 4 0 0 1 8 0V11" vectorEffect="non-scaling-stroke" />
  </svg>
);

export const IconUnlock: React.FC<CanvasIconProps> = ({ size = 14, className, strokeWidth }) => (
  <svg {...baseProps(size, className, strokeWidth)}>
    <rect x="4.5" y="11" width="15" height="9.5" rx="2.4" vectorEffect="non-scaling-stroke" />
    <path d="M8 11V7.5a4 4 0 0 1 7.6-1.7" vectorEffect="non-scaling-stroke" />
  </svg>
);

export const IconMail: React.FC<CanvasIconProps> = ({ size = 14, className, strokeWidth }) => (
  <svg {...baseProps(size, className, strokeWidth)}>
    <rect x="3.5" y="5.5" width="17" height="13" rx="2.4" vectorEffect="non-scaling-stroke" />
    <path d="m4.5 7 7.5 5.6L19.5 7" vectorEffect="non-scaling-stroke" />
  </svg>
);

export const IconCalendar: React.FC<CanvasIconProps> = ({ size = 16, className, strokeWidth }) => (
  <svg {...baseProps(size, className, strokeWidth)}>
    <rect x="4" y="5.5" width="16" height="14.5" rx="2.4" vectorEffect="non-scaling-stroke" />
    <path d="M8 3.5v3.5M16 3.5v3.5M4 10h16" vectorEffect="non-scaling-stroke" />
  </svg>
);

export const IconSpark: React.FC<CanvasIconProps> = ({ size = 14, className, strokeWidth }) => (
  <svg {...baseProps(size, className, strokeWidth)}>
    <path d="M12 3.5 14 9.5 20 11.5 14 13.5 12 19.5 10 13.5 4 11.5 10 9.5 12 3.5Z" vectorEffect="non-scaling-stroke" />
  </svg>
);

export const IconBolt: React.FC<CanvasIconProps> = ({ size = 14, className, strokeWidth }) => (
  <svg {...baseProps(size, className, strokeWidth)}>
    <path d="M13 3.5 5.5 13h6l-1 7.5L18.5 11h-6l.5-7.5Z" vectorEffect="non-scaling-stroke" />
  </svg>
);

export const IconGlobe: React.FC<CanvasIconProps> = ({ size = 16, className, strokeWidth }) => (
  <svg {...baseProps(size, className, strokeWidth)}>
    <circle cx="12" cy="12" r="8.5" vectorEffect="non-scaling-stroke" />
    <path d="M3.8 12h16.4M12 3.5c2.6 2.4 4 5.3 4 8.5s-1.4 6.1-4 8.5c-2.6-2.4-4-5.3-4-8.5s1.4-6.1 4-8.5Z" vectorEffect="non-scaling-stroke" />
  </svg>
);

export const IconUser: React.FC<CanvasIconProps> = ({ size = 16, className, strokeWidth }) => (
  <svg {...baseProps(size, className, strokeWidth)}>
    <circle cx="12" cy="8.5" r="3.6" vectorEffect="non-scaling-stroke" />
    <path d="M5.5 19.5a6.5 6.5 0 0 1 13 0" vectorEffect="non-scaling-stroke" />
  </svg>
);

export const IconMessageCircle: React.FC<CanvasIconProps> = ({ size = 16, className, strokeWidth }) => (
  <svg {...baseProps(size, className, strokeWidth)}>
    <path d="M12 4.5a7.5 7.5 0 0 1 6.7 10.9l1 3.6-3.6-1A7.5 7.5 0 1 1 12 4.5Z" vectorEffect="non-scaling-stroke" />
  </svg>
);

export const IconLinkedin: React.FC<CanvasIconProps> = ({ size = 16, className, strokeWidth }) => (
  <svg {...baseProps(size, className, strokeWidth)}>
    <rect x="4" y="4" width="16" height="16" rx="3" vectorEffect="non-scaling-stroke" />
    <path d="M8.2 10.5v5.3M8.2 8.1v.1M11.6 15.8v-3.2a2 2 0 0 1 4 0v3.2" vectorEffect="non-scaling-stroke" />
  </svg>
);

/* ════════════════════════════════════════════════════════════════
   4. Precision Brand Marks (6) — Normalized to 24×24 Grid
   ════════════════════════════════════════════════════════════════ */

export const BrandLokaChatMark: React.FC<{ size?: number; tone?: 'onDark' | 'onLight'; className?: string }> = ({
  size = 16,
  tone = 'onDark',
  className,
}) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    aria-hidden="true"
    className={className ? `lc4-ic ${className}` : 'lc4-ic'}
  >
    <circle
      cx="9.5"
      cy="12"
      r="5.6"
      stroke={tone === 'onDark' ? '#FFFFFF' : '#141518'}
      strokeWidth="1.9"
    />
    <circle
      cx="14.5"
      cy="12"
      r="5.6"
      stroke={tone === 'onDark' ? '#93C5FD' : '#1D4ED8'}
      strokeWidth="1.9"
    />
  </svg>
);

export const IconBrandClaude: React.FC<CanvasIconProps & { tone?: 'monochrome' | 'brand' }> = ({
  size = 20,
  className,
  tone = 'monochrome',
}) => (
  <svg
    {...baseProps(size, className, 1.75)}
    style={tone === 'brand' ? { color: '#C96442' } : undefined}
  >
    <path d="M12 4v16M4 12h16M6.3 6.3l11.4 11.4M17.7 6.3 6.3 17.7" vectorEffect="non-scaling-stroke" />
  </svg>
);

export const IconBrandCodex: React.FC<CanvasIconProps & { tone?: 'monochrome' | 'brand' }> = ({
  size = 20,
  className,
  tone = 'monochrome',
}) => (
  <svg
    {...baseProps(size, className, 1.7)}
    style={tone === 'brand' ? { color: '#1D4ED8' } : undefined}
  >
    <rect x="3.5" y="4.5" width="17" height="15" rx="3" vectorEffect="non-scaling-stroke" />
    <path d="m7.5 9.5 3 2.5-3 2.5M12.5 14.5h4" vectorEffect="non-scaling-stroke" />
  </svg>
);

export const IconBrandChatGPT: React.FC<CanvasIconProps & { tone?: 'monochrome' | 'brand' }> = ({
  size = 20,
  className,
  tone = 'monochrome',
}) => (
  <svg
    {...baseProps(size, className, 1.55)}
    style={tone === 'brand' ? { color: '#141518' } : undefined}
  >
    <path
      d="M12 4.4a3.9 3.9 0 0 1 3.4 2l2 3.5a3.9 3.9 0 0 1-1.4 5.3l-3.5 2a3.9 3.9 0 0 1-5.3-1.4l-2-3.5A3.9 3.9 0 0 1 6.6 7l3.5-2a3.9 3.9 0 0 1 1.9-.6Z"
      vectorEffect="non-scaling-stroke"
    />
    <circle cx="12" cy="12" r="2.2" vectorEffect="non-scaling-stroke" />
  </svg>
);

export const IconBrandCursor: React.FC<CanvasIconProps & { tone?: 'monochrome' | 'brand' }> = ({
  size = 20,
  className,
  tone = 'monochrome',
}) => (
  <svg
    {...baseProps(size, className, 1.6)}
    style={tone === 'brand' ? { color: '#141518' } : undefined}
  >
    <path d="M12 3.5 19.5 7.8v8.4L12 20.5 4.5 16.2V7.8L12 3.5Z" vectorEffect="non-scaling-stroke" />
    <path d="M12 12 19.5 7.8M12 12v8.5M12 12 4.5 7.8" vectorEffect="non-scaling-stroke" />
  </svg>
);

export const IconBrandGoogle: React.FC<{ size?: number; className?: string }> = ({
  size = 16,
  className,
}) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    aria-hidden="true"
    className={className ? `lc4-ic ${className}` : 'lc4-ic'}
  >
    <path
      fill="#4285F4"
      d="M21.8 12.23c0-.72-.06-1.42-.18-2.09H12v3.96h5.49a4.7 4.7 0 0 1-2.04 3.08v2.56h3.3c1.93-1.78 3.05-4.4 3.05-7.51Z"
    />
    <path
      fill="#34A853"
      d="M12 22c2.76 0 5.07-.91 6.76-2.47l-3.3-2.56c-.91.61-2.08.98-3.46.98-2.66 0-4.92-1.8-5.73-4.22H2.86v2.64A10.2 10.2 0 0 0 12 22Z"
    />
    <path
      fill="#FBBC05"
      d="M6.27 13.73a6.12 6.12 0 0 1 0-3.46V7.63H2.86a10.2 10.2 0 0 0 0 8.74l3.41-2.64Z"
    />
    <path
      fill="#EA4335"
      d="M12 6.05c1.5 0 2.85.52 3.91 1.53l2.93-2.93C17.06 2.99 14.76 2 12 2A10.2 10.2 0 0 0 2.86 7.63l3.41 2.64C7.08 7.85 9.34 6.05 12 6.05Z"
    />
  </svg>
);

/* ════════════════════════════════════════════════════════════════
   5. Editorial Warm-Graphite Double-Blind Avatar Stack
      (Replaces rainbow pastel letter circles on Hero!)
   ════════════════════════════════════════════════════════════════ */

export const HeroTrustAvatarStack: React.FC = () => (
  <div className="lc4-proof-avatars" aria-hidden="true">
    {/* #1 Warm Fog Platinum */}
    <span className="lc4-proof-av is-tone-1">
      <svg viewBox="0 0 32 32" width="32" height="32" fill="none">
        <circle cx="16" cy="12.2" r="4.3" fill="#3E3C38" />
        <path d="M7.5 27.5c1.1-5.1 4.4-7.9 8.5-7.9s7.4 2.8 8.5 7.9" fill="#3E3C38" />
      </svg>
    </span>
    {/* #2 Soft Stone Silver */}
    <span className="lc4-proof-av is-tone-2">
      <svg viewBox="0 0 32 32" width="32" height="32" fill="none">
        <circle cx="16.4" cy="12" r="4.1" fill="#2C2B28" />
        <path d="M8.5 27.5c1.4-4.8 4.4-7.4 8-7.4 3.6 0 6.5 2.6 7.8 7.4" fill="#2C2B28" />
        <path d="M13.5 19.6 16 21.8l2.5-2.2" stroke="#EAE7E0" strokeWidth="1.2" strokeLinecap="round" />
      </svg>
    </span>
    {/* #3 Champagne Alabaster (subtle glasses silhouette) */}
    <span className="lc4-proof-av is-tone-3">
      <svg viewBox="0 0 32 32" width="32" height="32" fill="none">
        <circle cx="16" cy="12.2" r="4.2" fill="#4A4235" />
        <path d="M13 12.2h2.2M16.8 12.2H19" stroke="#EFEAE0" strokeWidth="1.1" strokeLinecap="round" />
        <path d="M7.8 27.5c1.2-5 4.3-7.7 8.2-7.7s7 2.7 8.2 7.7" fill="#4A4235" />
      </svg>
    </span>
    {/* #4 Deep Warm Charcoal */}
    <span className="lc4-proof-av is-tone-4">
      <svg viewBox="0 0 32 32" width="32" height="32" fill="none">
        <circle cx="16" cy="12" r="4.2" fill="#EAE7E0" />
        <path d="M7.2 27.5c1-5.2 4.4-8 8.8-8s7.8 2.8 8.8 8" fill="#EAE7E0" />
      </svg>
    </span>
    {/* #5 Obsidian Graphite */}
    <span className="lc4-proof-av is-tone-5">
      <svg viewBox="0 0 32 32" width="32" height="32" fill="none">
        <path d="M11.6 12.4a4.4 4.4 0 0 1 8.8 0v2.4c0 1.4-.6 2.5-1.5 3.1-.8.5-1.9.8-2.9.8s-2.1-.3-2.9-.8c-.9-.6-1.5-1.7-1.5-3.1v-2.4Z" fill="#E2DFD7" />
        <path d="M8.2 27.5c1.1-4.8 4.1-7.4 7.8-7.4s6.7 2.6 7.8 7.4" fill="#E2DFD7" />
      </svg>
    </span>
    {/* #6 Midnight Shield Seal (echoes the Architectural Midnight Globe!) */}
    <span className="lc4-proof-av is-tone-6">
      <IconShieldCheck size={14} strokeWidth={1.65} />
    </span>
  </div>
);
