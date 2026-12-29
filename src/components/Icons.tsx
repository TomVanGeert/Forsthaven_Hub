import React, { useId } from 'react';

export type ElementId = 'fire' | 'ice' | 'air' | 'earth' | 'light' | 'dark';
export type ElementState = 'inert' | 'waning' | 'strong';
export type ConditionId =
  | 'poison'
  | 'wound'
  | 'muddle'
  | 'stun'
  | 'disarm'
  | 'immobilize'
  | 'brittle'
  | 'regenerate'
  | 'strengthen'
  | 'ward'
  | 'invisible'
  | 'bane';
export type HerbId =
  | 'arrowvine'
  | 'axenut'
  | 'corpsecap'
  | 'flamefruit'
  | 'rockroot'
  | 'snowthistle';
export type ResourceId =
  | 'lumber'
  | 'metal'
  | 'hide'
  | 'gold'
  | 'morale'
  | 'prosperity'
  | 'inspiration'
  | 'soldiers'
  | 'guards'
  | 'defense';
export type ClassIconId =
  | 'blade'
  | 'rift'
  | 'shield'
  | 'bow'
  | 'flame'
  | 'frost'
  | 'skull'
  | 'crown';

export interface FrosthavenCrestProps {
  className?: string;
}

/** Carved frost-crystal & hearth-diamond emblem for lobby and TV header. */
export const FrosthavenCrest: React.FC<FrosthavenCrestProps> = ({ className = 'h-10 w-10' }) => {
  const uid = useId().replace(/:/g, '');
  const shieldGrad = `fh-crest-shield-${uid}`;
  const iceGrad = `fh-crest-ice-${uid}`;
  const hearthGrad = `fh-crest-hearth-${uid}`;
  const rimGrad = `fh-crest-rim-${uid}`;

  return (
    <svg
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      role="img"
      aria-label="Frosthaven War Room crest"
    >
      <defs>
        <linearGradient id={shieldGrad} x1="32" y1="3" x2="32" y2="61" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#19334a" />
          <stop offset="52%" stopColor="#0d1e2e" />
          <stop offset="100%" stopColor="#071019" />
        </linearGradient>
        <linearGradient id={rimGrad} x1="10" y1="6" x2="54" y2="58" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#e2f2fc" />
          <stop offset="45%" stopColor="var(--fh-accent, #38bdf8)" />
          <stop offset="100%" stopColor="#476680" />
        </linearGradient>
        <linearGradient id={iceGrad} x1="32" y1="10" x2="32" y2="54" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#f0f9ff" />
          <stop offset="48%" stopColor="var(--fh-accent-2, #7dd3fc)" />
          <stop offset="100%" stopColor="var(--fh-accent, #38bdf8)" />
        </linearGradient>
        <linearGradient id={hearthGrad} x1="32" y1="22" x2="32" y2="42" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#fef08a" />
          <stop offset="55%" stopColor="#f59e0b" />
          <stop offset="100%" stopColor="#c2410c" />
        </linearGradient>
      </defs>

      {/* Outer carved hexagonal shield */}
      <polygon
        points="32,3 56,16 56,41 32,61 8,41 8,16"
        fill={`url(#${shieldGrad})`}
        stroke={`url(#${rimGrad})`}
        strokeWidth="2.4"
        strokeLinejoin="miter"
      />
      {/* Recessed inner bevel line */}
      <polygon
        points="32,7.5 51.5,18.2 51.5,38.8 32,55.5 12.5,38.8 12.5,18.2"
        stroke="#7dd3fc"
        strokeOpacity="0.28"
        strokeWidth="1"
      />

      {/* Primary vertical glacier crystal spire */}
      <polygon
        points="32,10 38,24 38,39 32,53 26,39 26,24"
        fill={`url(#${iceGrad})`}
        fillOpacity="0.22"
        stroke={`url(#${iceGrad})`}
        strokeWidth="1.6"
        strokeLinejoin="miter"
      />

      {/* Diagonal crystal cross-shards */}
      <path
        d="M15 21L26 27.5M49 21L38 27.5M15 41L26 35M49 41L38 35"
        stroke={`url(#${iceGrad})`}
        strokeWidth="2"
        strokeLinecap="square"
      />
      <polygon points="15,21 21,19 23.5,24 18,26" fill={`url(#${iceGrad})`} fillOpacity="0.55" />
      <polygon points="49,21 43,19 40.5,24 46,26" fill={`url(#${iceGrad})`} fillOpacity="0.55" />
      <polygon points="15,41 18,36 23.5,38 21,43" fill={`url(#${iceGrad})`} fillOpacity="0.4" />
      <polygon points="49,41 46,36 40.5,38 43,43" fill={`url(#${iceGrad})`} fillOpacity="0.4" />

      {/* Top and bottom frost spearheads */}
      <polygon points="32,10 35.5,20 32,18 28.5,20" fill="#f0f9ff" />
      <polygon points="32,53 35.5,43 32,45 28.5,43" fill="#7dd3fc" fillOpacity="0.85" />

      {/* Warm forged hearth diamond core */}
      <polygon
        points="32,21 42,31.5 32,42 22,31.5"
        fill="#160f0c"
        stroke={`url(#${hearthGrad})`}
        strokeWidth="2"
      />
      <polygon points="32,24.5 38.5,31.5 32,38.5 25.5,31.5" fill={`url(#${hearthGrad})`} />
      {/* Inner hearth highlight facet */}
      <polygon points="32,26 35,31.5 32,32 29,31.5" fill="#fffbeb" fillOpacity="0.8" />
    </svg>
  );
};

interface ElementVisualMeta {
  label: string;
  core: string;
  bright: string;
  dark: string;
  glow: string;
}

const ELEMENT_META: Record<ElementId, ElementVisualMeta> = {
  fire: {
    label: 'Fire',
    core: '#f97316',
    bright: '#fde047',
    dark: '#7c2d12',
    glow: 'rgba(249, 115, 22, 0.55)',
  },
  ice: {
    label: 'Ice',
    core: '#38bdf8',
    bright: '#e0f2fe',
    dark: '#0c4a6e',
    glow: 'rgba(56, 189, 248, 0.55)',
  },
  air: {
    label: 'Air',
    core: '#cbd5e1',
    bright: '#f8fafc',
    dark: '#334155',
    glow: 'rgba(226, 232, 240, 0.45)',
  },
  earth: {
    label: 'Earth',
    core: '#22c55e',
    bright: '#bbf7d0',
    dark: '#14532d',
    glow: 'rgba(34, 197, 94, 0.5)',
  },
  light: {
    label: 'Light',
    core: '#facc15',
    bright: '#fef9c3',
    dark: '#854d0e',
    glow: 'rgba(250, 204, 21, 0.55)',
  },
  dark: {
    label: 'Dark',
    core: '#a855f7',
    bright: '#e9d5ff',
    dark: '#3b0764',
    glow: 'rgba(168, 85, 247, 0.55)',
  },
};

function renderElementGlyph(element: ElementId, fill: string, accent: string, isInert: boolean) {
  const strokeWidth = isInert ? 1.8 : 1.3;
  switch (element) {
    case 'fire':
      return (
        <g>
          <path
            d="M24 9L29.5 18.5L34 15.5L36.5 23.5L32.5 34.5L24 38.5L15.5 34.5L12 24.5L16.5 19L19 22L24 9Z"
            fill={fill}
            stroke={accent}
            strokeWidth={strokeWidth}
            strokeLinejoin="miter"
          />
          <polygon points="24,20 29,29 24,35 19,29" fill={accent} fillOpacity={isInert ? 0.25 : 0.9} />
        </g>
      );
    case 'ice':
      return (
        <g stroke={accent} strokeWidth={2.2} strokeLinecap="square">
          <path d="M24 8.5V39.5M10.5 16.5L37.5 31.5M37.5 16.5L10.5 31.5" />
          <path
            d="M24 13L20.5 10.5M24 13L27.5 10.5M24 35L20.5 37.5M24 35L27.5 37.5"
            strokeWidth={1.6}
          />
          <polygon
            points="24,16 31,20 31,28 24,32 17,28 17,20"
            fill={fill}
            stroke={accent}
            strokeWidth={1.8}
          />
          <polygon points="24,20 27.5,24 24,28 20.5,24" fill={accent} fillOpacity={isInert ? 0.25 : 0.85} stroke="none" />
        </g>
      );
    case 'air':
      return (
        <g fill="none" strokeLinecap="square" strokeLinejoin="miter">
          <path d="M10 19H27L32 14L27.5 10.5" stroke={accent} strokeWidth={2.6} />
          <path d="M8.5 25H34L39 20L34.5 16.5" stroke={fill} strokeWidth={2.8} />
          <path d="M12.5 31.5H25.5L29.5 35.5L25 38.5" stroke={accent} strokeWidth={2.4} />
          <polygon points="10,25 16,22.2 16,27.8" fill={accent} stroke="none" />
        </g>
      );
    case 'earth':
      return (
        <g>
          <polygon
            points="24,10 38,33 10,33"
            fill={fill}
            stroke={accent}
            strokeWidth={strokeWidth}
            strokeLinejoin="miter"
          />
          <polygon points="24,16 30,27.5 24,25 18,27.5" fill={accent} fillOpacity={isInert ? 0.22 : 0.85} />
          <path d="M13 36.5H35" stroke={accent} strokeWidth={2.4} strokeLinecap="square" />
        </g>
      );
    case 'light':
      return (
        <g>
          <polygon
            points="24,7.5 27.8,17.5 38.5,14 33,23.5 41,24 33,26.5 38.5,35 27.8,31.5 24,40.5 20.2,31.5 9.5,35 15,26.5 7,24 15,23.5 9.5,14 20.2,17.5"
            fill={fill}
            stroke={accent}
            strokeWidth={1.1}
            strokeLinejoin="miter"
          />
          <polygon points="24,17 30.5,24 24,31 17.5,24" fill={accent} fillOpacity={isInert ? 0.3 : 0.95} />
        </g>
      );
    case 'dark':
      return (
        <g>
          <path
            d="M31.5 11.5C24.5 9.5 16.5 13 13.5 20C10.5 27 14 35 21 38C27.5 40.5 34.5 38 37.5 32.5C32.5 34.2 26.8 32 24.5 27C22.2 22 24.5 15.8 29.8 13.4C30.4 13.1 31 12.2 31.5 11.5Z"
            fill={fill}
            stroke={accent}
            strokeWidth={1.5}
            strokeLinejoin="round"
          />
          <polygon
            points="33,15.5 35,20 39.5,21 35,22.5 33,27 31.2,22.5 27,21 31.2,20"
            fill={accent}
            fillOpacity={isInert ? 0.3 : 0.92}
          />
        </g>
      );
  }
}

export interface ElementRuneProps {
  element: ElementId;
  state?: ElementState;
  size?: number;
  className?: string;
}

/** Angular hexagonal elemental rune supporting strong, waning (half-fade), and inert stone states. */
export const ElementRune: React.FC<ElementRuneProps> = ({
  element,
  state = 'inert',
  size = 40,
  className = '',
}) => {
  const uid = useId().replace(/:/g, '');
  const meta = ELEMENT_META[element];
  const bgId = `fh-el-bg-${uid}`;
  const glowId = `fh-el-glow-${uid}`;
  const clipId = `fh-el-half-${uid}`;

  const hexPoints = '24,2.5 43,13.5 43,34.5 24,45.5 5,34.5 5,13.5';
  const innerHexPoints = '24,5.5 40.5,15 40.5,33 24,42.5 7.5,33 7.5,15';

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 48 48"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={`${state === 'waning' ? 'motion-safe:animate-pulse' : ''} ${className}`.trim()}
      style={
        state === 'strong'
          ? { filter: `drop-shadow(0 0 ${Math.max(4, Math.round(size * 0.16))}px ${meta.glow})` }
          : undefined
      }
      role="img"
      aria-label={`${meta.label} (${state})`}
    >
      <defs>
        <radialGradient id={glowId} cx="50%" cy="42%" r="55%">
          <stop offset="0%" stopColor={meta.bright} stopOpacity="0.45" />
          <stop offset="55%" stopColor={meta.core} stopOpacity="0.28" />
          <stop offset="100%" stopColor={meta.dark} stopOpacity="0" />
        </radialGradient>
        <linearGradient id={bgId} x1="8" y1="6" x2="40" y2="42" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor={meta.dark} />
          <stop offset="100%" stopColor="#091119" />
        </linearGradient>
        <clipPath id={clipId}>
          <polygon points="48,0 48,48 0,48" />
        </clipPath>
      </defs>

      {state === 'inert' && (
        <>
          <polygon points={hexPoints} fill="#141c24" stroke="#334155" strokeWidth="2" />
          <polygon points={innerHexPoints} stroke="#475569" strokeOpacity="0.35" strokeWidth="1" />
          <g opacity="0.45">{renderElementGlyph(element, '#334155', '#64748b', true)}</g>
        </>
      )}

      {state === 'strong' && (
        <>
          <polygon points={hexPoints} fill={`url(#${bgId})`} stroke={meta.bright} strokeWidth="2.2" />
          <polygon points={hexPoints} fill={`url(#${glowId})`} />
          <polygon points={innerHexPoints} stroke={meta.core} strokeOpacity="0.65" strokeWidth="1.2" />
          {renderElementGlyph(element, meta.core, meta.bright, false)}
        </>
      )}

      {state === 'waning' && (
        <>
          {/* Dimmed stone base (top-left half) */}
          <polygon points={hexPoints} fill="#141c24" stroke="#475569" strokeWidth="2" />
          <g opacity="0.4">{renderElementGlyph(element, '#334155', '#64748b', true)}</g>

          {/* Lit decaying half (bottom-right) */}
          <g clipPath={`url(#${clipId})`}>
            <polygon points={hexPoints} fill={`url(#${bgId})`} stroke={meta.core} strokeWidth="2.2" />
            <polygon points={hexPoints} fill={`url(#${glowId})`} opacity="0.85" />
            <polygon points={innerHexPoints} stroke={meta.bright} strokeOpacity="0.45" strokeWidth="1.1" />
            {renderElementGlyph(element, meta.core, meta.bright, false)}
          </g>

          {/* Diagonal waning fracture line */}
          <line
            x1="40"
            y1="10"
            x2="8"
            y2="38"
            stroke={meta.bright}
            strokeOpacity="0.7"
            strokeWidth="1.5"
            strokeDasharray="3 2"
          />
        </>
      )}
    </svg>
  );
};

interface ConditionVisualMeta {
  label: string;
  bg: string;
  border: string;
  fg: string;
  shape: 'diamond' | 'hex' | 'shield' | 'octagon';
}

const CONDITION_META: Record<ConditionId, ConditionVisualMeta> = {
  poison: { label: 'Poison', bg: '#14532d', border: '#4ade80', fg: '#dcfce7', shape: 'diamond' },
  wound: { label: 'Wound', bg: '#7f1d1d', border: '#f87171', fg: '#fee2e2', shape: 'diamond' },
  muddle: { label: 'Muddle', bg: '#4c1d95', border: '#c084fc', fg: '#f3e8ff', shape: 'hex' },
  stun: { label: 'Stun', bg: '#713f12', border: '#facc15', fg: '#fef9c3', shape: 'hex' },
  disarm: { label: 'Disarm', bg: '#334155', border: '#cbd5e1', fg: '#f1f5f9', shape: 'octagon' },
  immobilize: { label: 'Immobilize', bg: '#7c2d12', border: '#fb923c', fg: '#ffedd5', shape: 'octagon' },
  brittle: { label: 'Brittle', bg: '#881337', border: '#fda4af', fg: '#ffe4e6', shape: 'diamond' },
  regenerate: { label: 'Regenerate', bg: '#134e4a', border: '#2dd4bf', fg: '#ccfbf1', shape: 'shield' },
  strengthen: { label: 'Strengthen', bg: '#1e3a8a', border: '#60a5fa', fg: '#dbeafe', shape: 'shield' },
  ward: { label: 'Ward', bg: '#164e63', border: '#67e8f9', fg: '#cffafe', shape: 'shield' },
  invisible: { label: 'Invisible', bg: '#1e293b', border: '#94a3b8', fg: '#e2e8f0', shape: 'hex' },
  bane: { label: 'Bane', bg: '#270a17', border: '#fb7185', fg: '#fecdd3', shape: 'octagon' },
};

function renderBadgeShape(shape: ConditionVisualMeta['shape'], bg: string, border: string, dashed?: boolean) {
  const strokeDash = dashed ? '2.5 2' : undefined;
  switch (shape) {
    case 'diamond':
      return <polygon points="16,2 30,16 16,30 2,16" fill={bg} stroke={border} strokeWidth="2" strokeDasharray={strokeDash} />;
    case 'hex':
      return <polygon points="16,2 28.5,9 28.5,23 16,30 3.5,23 3.5,9" fill={bg} stroke={border} strokeWidth="2" strokeDasharray={strokeDash} />;
    case 'shield':
      return <polygon points="16,2 28,6.5 27,19.5 16,30 5,19.5 4,6.5" fill={bg} stroke={border} strokeWidth="2" strokeDasharray={strokeDash} />;
    case 'octagon':
      return <polygon points="10.5,2.5 21.5,2.5 29.5,10.5 29.5,21.5 21.5,29.5 10.5,29.5 2.5,21.5 2.5,10.5" fill={bg} stroke={border} strokeWidth="2" strokeDasharray={strokeDash} />;
  }
}

function renderConditionGlyph(condition: ConditionId, fg: string, border: string) {
  switch (condition) {
    case 'poison':
      return (
        <g>
          <polygon points="16,8 22,15 20.5,21.5 11.5,21.5 10,15" fill={fg} />
          <rect x="13" y="14" width="2.2" height="2.4" fill="#14532d" />
          <rect x="16.8" y="14" width="2.2" height="2.4" fill="#14532d" />
          <path d="M11.5 23.5H20.5" stroke={border} strokeWidth="1.8" strokeLinecap="square" />
        </g>
      );
    case 'wound':
      return (
        <g>
          <path d="M16 7L22.5 17.5C23.5 21.5 20.3 24.5 16 24.5C11.7 24.5 8.5 21.5 9.5 17.5L16 7Z" fill={fg} />
          <path d="M18.5 12L13 21" stroke="#7f1d1d" strokeWidth="2" strokeLinecap="square" />
        </g>
      );
    case 'muddle':
      return (
        <g fill="none" stroke={fg} strokeWidth="2.1" strokeLinecap="square" strokeLinejoin="miter">
          <path d="M16 10H21.5V16.5L16 20L11 17V13L16 10Z" />
          <path d="M12.5 23H19.5" stroke={border} />
          <rect x="15" y="14" width="2.2" height="2.2" fill={fg} stroke="none" />
        </g>
      );
    case 'stun':
      return <polygon points="18,6.5 10,17.5 15.5,17.5 13.5,25.5 22.5,14 16.8,14" fill={fg} />;
    case 'disarm':
      return (
        <g stroke={fg} strokeWidth="2.2" strokeLinecap="square">
          <path d="M10.5 21.5L15 17M17.5 14.5L22 10" />
          <path d="M13 11L19 17" stroke={border} strokeWidth="1.8" />
          <path d="M9 10L23 22" stroke="#f87171" strokeWidth="2.1" />
        </g>
      );
    case 'immobilize':
      return (
        <g fill="none" stroke={fg} strokeWidth="2.1" strokeLinecap="square">
          <path d="M12 10.5H20V16.5L23.5 21H9.5V16.5L12 10.5Z" fill={fg} fillOpacity="0.88" stroke="none" />
          <path d="M8.5 23.5H23.5" stroke={border} strokeWidth="2.2" />
          <path d="M11 14H21" stroke="#7c2d12" strokeWidth="1.8" />
        </g>
      );
    case 'brittle':
      return (
        <g>
          <polygon points="16,7.5 23.5,16 16,24.5 8.5,16" fill={fg} fillOpacity="0.92" />
          <path d="M16 7.5L14 14L19 17.5L15.5 24.5" stroke="#881337" strokeWidth="2" fill="none" strokeLinejoin="miter" />
          <path d="M11 13L14 14" stroke="#881337" strokeWidth="1.5" />
        </g>
      );
    case 'regenerate':
      return (
        <g>
          <polygon points="14,8.5 18,8.5 18,13.5 23,13.5 23,17.5 18,17.5 18,22.5 14,22.5 14,17.5 9,17.5 9,13.5 14,13.5" fill={fg} />
        </g>
      );
    case 'strengthen':
      return (
        <g fill="none" stroke={fg} strokeWidth="2.5" strokeLinecap="square" strokeLinejoin="miter">
          <path d="M9.5 16L16 9.5L22.5 16" />
          <path d="M9.5 22L16 15.5L22.5 22" stroke={border} />
        </g>
      );
    case 'ward':
      return (
        <g>
          <polygon points="16,8 22.5,11.2 21.8,19 16,23.5 10.2,19 9.5,11.2" fill={fg} fillOpacity="0.9" />
          <polygon points="16,11.5 19.2,15.2 16,19.5 12.8,15.2" fill="#164e63" />
        </g>
      );
    case 'invisible':
      return (
        <g fill="none" stroke={fg} strokeWidth="2" strokeLinecap="square">
          <path d="M8.5 16L16 10.5L23.5 16L16 21.5L8.5 16Z" strokeDasharray="2.2 1.8" />
          <circle cx="16" cy="16" r="2.2" fill={border} stroke="none" />
          <path d="M10 22L22 10" stroke={border} strokeWidth="2" />
        </g>
      );
    case 'bane':
      return (
        <g>
          <polygon points="16,7 19.5,12.5 25,11 21.5,16 24.5,22 18.5,20.5 16,25.5 13.5,20.5 7.5,22 10.5,16 7,11 12.5,12.5" fill={fg} />
          <polygon points="16,12 18.8,16 16,20 13.2,16" fill="#270a17" />
        </g>
      );
  }
}

export interface ConditionIconProps {
  condition: ConditionId;
  size?: number;
  className?: string;
}

/** Crisp angular badge icons for all 12 Frosthaven combat conditions. */
export const ConditionIcon: React.FC<ConditionIconProps> = ({
  condition,
  size = 24,
  className = '',
}) => {
  const meta = CONDITION_META[condition];
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 32 32"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      role="img"
      aria-label={meta.label}
    >
      {renderBadgeShape(meta.shape, meta.bg, meta.border, condition === 'invisible')}
      {renderConditionGlyph(condition, meta.fg, meta.border)}
    </svg>
  );
};

export interface HerbIconProps {
  herb: HerbId;
  size?: number;
  className?: string;
}

const HERB_LABELS: Record<HerbId, string> = {
  arrowvine: 'Arrowvine',
  axenut: 'Axenut',
  corpsecap: 'Corpsecap',
  flamefruit: 'Flamefruit',
  rockroot: 'Rockroot',
  snowthistle: 'Snowthistle',
};

/** Distinct geometric botanical glyphs for all 6 Frosthaven herbs. */
export const HerbIcon: React.FC<HerbIconProps> = ({ herb, size = 24, className = '' }) => {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 32 32"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      role="img"
      aria-label={HERB_LABELS[herb]}
    >
      {herb === 'arrowvine' && (
        <g>
          <path d="M16 28V7" stroke="#4ade80" strokeWidth="2.4" strokeLinecap="square" />
          <polygon points="16,3.5 22,10.5 16,8.5 10,10.5" fill="#86efac" stroke="#166534" strokeWidth="1" />
          <polygon points="16,13.5 25,12 21.5,19 16,18" fill="#22c55e" stroke="#14532d" strokeWidth="1" />
          <polygon points="16,18 7,16.5 10.5,23.5 16,22.5" fill="#4ade80" stroke="#14532d" strokeWidth="1" />
        </g>
      )}
      {herb === 'axenut' && (
        <g>
          <path d="M16 5V10" stroke="#fbbf24" strokeWidth="2.2" strokeLinecap="square" />
          <polygon points="16,9 25.5,13 24,23.5 16,27.5 16,9" fill="#d97706" stroke="#78350f" strokeWidth="1.2" />
          <polygon points="16,9 6.5,13 8,23.5 16,27.5 16,9" fill="#f59e0b" stroke="#78350f" strokeWidth="1.2" />
          <path d="M16 9V27.5" stroke="#fef3c7" strokeWidth="1.4" />
          <polygon points="12,14 20,14 16,17.5" fill="#fef3c7" fillOpacity="0.65" />
        </g>
      )}
      {herb === 'corpsecap' && (
        <g>
          <polygon points="13,18 19,18 20.5,28 11.5,28" fill="#d6d3d1" stroke="#57534e" strokeWidth="1.2" />
          <polygon points="5,19 9,9 16,6 23,9 27,19 20,17 16,19 12,17" fill="#a78bfa" stroke="#4c1d95" strokeWidth="1.3" />
          <polygon points="11.5,12 14,11 13.5,14" fill="#ede9fe" />
          <polygon points="19,10.5 22,12 19.5,14.5" fill="#ede9fe" />
        </g>
      )}
      {herb === 'flamefruit' && (
        <g>
          <polygon points="16,4 19,8.5 16,10 13,8.5" fill="#4ade80" />
          <polygon points="16,9 23.5,13.5 24,22.5 16,28 8,22.5 8.5,13.5" fill="#ea580c" stroke="#7c2d12" strokeWidth="1.2" />
          <polygon points="16,11.5 20.5,15 20,21.5 16,24.5 12,21.5 11.5,15" fill="#fb923c" />
          <polygon points="16,14 18.5,18 16,21.5 13.5,18" fill="#fef08a" />
        </g>
      )}
      {herb === 'rockroot' && (
        <g>
          <polygon points="16,4 20,10 17,12 13,10" fill="#84cc16" />
          <polygon points="10,10 13.5,12 11,14" fill="#4ade80" />
          <polygon points="22,10 21,14 18.5,12" fill="#4ade80" />
          <polygon points="11,12.5 21,12.5 25,18.5 20.5,27 15,28 8,22.5" fill="#64748b" stroke="#1e293b" strokeWidth="1.3" />
          <polygon points="13,15 18.5,15 17,22 11.5,20" fill="#94a3b8" />
          <path d="M18.5 15L22 21.5L17 22" fill="#475569" />
        </g>
      )}
      {herb === 'snowthistle' && (
        <g>
          <path d="M16 28V16" stroke="#38bdf8" strokeWidth="2.2" strokeLinecap="square" />
          <path d="M16 23L10.5 20M16 23L21.5 20" stroke="#7dd3fc" strokeWidth="2" strokeLinecap="square" />
          <polygon points="16,4 19,10 26,8 21.5,14 27,17 19.5,17 16,21 12.5,17 5,17 10.5,14 6,8 13,10" fill="#e0f2fe" stroke="#0284c7" strokeWidth="1.2" strokeLinejoin="miter" />
          <polygon points="16,10 19,14 16,17 13,14" fill="#38bdf8" />
        </g>
      )}
    </svg>
  );
};

export interface ResourceIconProps {
  resource: ResourceId;
  size?: number;
  className?: string;
}

const RESOURCE_LABELS: Record<ResourceId, string> = {
  lumber: 'Lumber',
  metal: 'Metal',
  hide: 'Hide',
  gold: 'Gold',
  morale: 'Morale',
  prosperity: 'Prosperity',
  inspiration: 'Inspiration',
  soldiers: 'Soldiers',
  guards: 'Guards',
  defense: 'Defense',
};

/** Crisp angular outpost resource and defense icons. */
export const ResourceIcon: React.FC<ResourceIconProps> = ({
  resource,
  size = 24,
  className = '',
}) => {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 32 32"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      role="img"
      aria-label={RESOURCE_LABELS[resource]}
    >
      {resource === 'lumber' && (
        <g>
          <polygon points="5,19 18,9 27,13 14,23" fill="#b45309" stroke="#78350f" strokeWidth="1.3" />
          <polygon points="14,23 27,13 27,19 14,29" fill="#92400e" stroke="#451a03" strokeWidth="1.2" />
          <polygon points="5,19 14,23 14,29 5,25" fill="#fde68a" stroke="#78350f" strokeWidth="1.3" />
          <circle cx="9.5" cy="24" r="2" stroke="#92400e" strokeWidth="1.2" />
        </g>
      )}
      {resource === 'metal' && (
        <g>
          <polygon points="6,23 10.5,10 21.5,10 26,23" fill="#64748b" stroke="#e2e8f0" strokeWidth="1.3" />
          <polygon points="10.5,10 21.5,10 19,16 13,16" fill="#cbd5e1" />
          <polygon points="6,23 13,16 19,16 26,23" fill="#94a3b8" stroke="#334155" strokeWidth="1" />
          <path d="M12 12.5H19.5" stroke="#f8fafc" strokeWidth="1.2" />
        </g>
      )}
      {resource === 'hide' && (
        <g>
          <polygon
            points="11,5 21,5 23,9 27,11 24.5,16 27,22 21,23.5 19,27.5 13,27.5 11,23.5 5,22 7.5,16 5,11 9,9"
            fill="#a16207"
            stroke="#fde68a"
            strokeWidth="1.2"
          />
          <polygon points="12.5,10 19.5,10 20.5,21 11.5,21" fill="#ca8a04" />
          <path d="M16 10V21" stroke="#713f12" strokeWidth="1.3" />
        </g>
      )}
      {resource === 'gold' && (
        <g>
          <polygon points="16,4 26.5,10 26.5,22 16,28 5.5,22 5.5,10" fill="#eab308" stroke="#fef08a" strokeWidth="1.6" />
          <polygon points="16,7.5 23.2,11.8 23.2,20.2 16,24.5 8.8,20.2 8.8,11.8" stroke="#854d0e" strokeWidth="1.3" fill="#facc15" />
          <polygon points="16,10.5 19.8,16 16,21.5 12.2,16" fill="#fef9c3" />
        </g>
      )}
      {resource === 'morale' && (
        <g>
          <path d="M9 28V6" stroke="#e2e8f0" strokeWidth="2.4" strokeLinecap="square" />
          <polygon points="10.5,6.5 25.5,11.5 19.5,16 25.5,20.5 10.5,20.5" fill="#fb7185" stroke="#fecdd3" strokeWidth="1.2" />
          <polygon points="13,10.5 18.5,13.5 13,16.5" fill="#fef08a" />
        </g>
      )}
      {resource === 'prosperity' && (
        <g>
          <polygon points="16,3.5 24,11 21,27 11,27 8,11" fill="#0284c7" stroke="#bae6fd" strokeWidth="1.4" />
          <polygon points="16,3.5 20.5,12 16,27 11.5,12" fill="#38bdf8" />
          <polygon points="16,8 19,12.5 16,17 13,12.5" fill="#e0f2fe" />
        </g>
      )}
      {resource === 'inspiration' && (
        <g>
          <polygon points="16,3.5 19.5,12 28.5,16 19.5,20 16,28.5 12.5,20 3.5,16 12.5,12" fill="#c084fc" stroke="#f3e8ff" strokeWidth="1.2" />
          <polygon points="16,10 18.5,16 16,22 13.5,16" fill="#fef08a" />
        </g>
      )}
      {resource === 'soldiers' && (
        <g stroke="#fca5a5" strokeWidth="2.1" strokeLinecap="square">
          <path d="M7.5 25.5L23 10M24.5 25.5L9 10" />
          <polygon points="24.5,5.5 26,11.5 20.5,8.5" fill="#ef4444" stroke="none" />
          <polygon points="7.5,5.5 11.5,8.5 6,11.5" fill="#ef4444" stroke="none" />
          <path d="M12.5 20L19.5 13M19.5 20L12.5 13" stroke="#fee2e2" strokeWidth="1.5" />
        </g>
      )}
      {resource === 'guards' && (
        <g>
          <polygon points="16,4 26.5,8 25,19.5 16,28 7,19.5 5.5,8" fill="#1d4ed8" stroke="#bfdbfe" strokeWidth="1.5" />
          <polygon points="16,8.5 22,11 21,18.2 16,23.5 11,18.2 10,11" fill="#3b82f6" />
          <path d="M16 9V23M10.5 15.5H21.5" stroke="#dbeafe" strokeWidth="1.6" />
        </g>
      )}
      {resource === 'defense' && (
        <g>
          <polygon points="5,7 10,7 10,11 13.5,11 13.5,7 18.5,7 18.5,11 22,11 22,7 27,7 27,26.5 5,26.5" fill="#64748b" stroke="#e2e8f0" strokeWidth="1.3" />
          <rect x="13" y="18" width="6" height="8.5" fill="#0f172a" stroke="#94a3b8" strokeWidth="1" />
          <path d="M5 14H27" stroke="#cbd5e1" strokeWidth="1.2" />
        </g>
      )}
    </svg>
  );
};

export interface ClassCrestProps {
  iconId: ClassIconId;
  color?: string;
  size?: number;
  className?: string;
}

const CLASS_LABELS: Record<ClassIconId, string> = {
  blade: 'Blade crest',
  rift: 'Rift crest',
  shield: 'Shield crest',
  bow: 'Bow crest',
  flame: 'Flame crest',
  frost: 'Frost crest',
  skull: 'Skull crest',
  crown: 'Crown crest',
};

/** 8 spoiler-free angular geometric crests for player classes. */
export const ClassCrest: React.FC<ClassCrestProps> = ({
  iconId,
  color = '#38bdf8',
  size = 32,
  className = '',
}) => {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 40 40"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      role="img"
      aria-label={CLASS_LABELS[iconId]}
    >
      {/* Chamfered dark iron crest plate */}
      <polygon
        points="20,2.5 35,10 35,28 20,37.5 5,28 5,10"
        fill="#0b1520"
        stroke={color}
        strokeWidth="2.1"
      />
      <polygon
        points="20,5.5 32.2,11.6 32.2,26.4 20,34.2 7.8,26.4 7.8,11.6"
        fill={color}
        fillOpacity="0.14"
        stroke={color}
        strokeOpacity="0.45"
        strokeWidth="1"
      />

      {iconId === 'blade' && (
        <g>
          <polygon points="20,8 23,13 22,25 18,25 17,13" fill="#f8fafc" stroke={color} strokeWidth="1" />
          <path d="M13 25H27" stroke={color} strokeWidth="2.6" strokeLinecap="square" />
          <path d="M20 25V30.5" stroke="#f8fafc" strokeWidth="2.4" strokeLinecap="square" />
        </g>
      )}
      {iconId === 'rift' && (
        <g>
          <polygon points="20,8 28.5,19.5 20,31 11.5,19.5" fill="none" stroke={color} strokeWidth="2.2" />
          <polygon points="20,12 24.5,19.5 20,27 15.5,19.5" fill={color} fillOpacity="0.7" />
          <path d="M10 19.5H30" stroke="#f8fafc" strokeWidth="1.3" strokeOpacity="0.85" />
        </g>
      )}
      {iconId === 'shield' && (
        <g>
          <polygon points="20,9.5 28,13 26.5,24 20,30.5 13.5,24 12,13" fill={color} fillOpacity="0.85" stroke="#f8fafc" strokeWidth="1.3" />
          <path d="M20 11.5V28.5M13.5 19.5H26.5" stroke="#0b1520" strokeWidth="2" />
        </g>
      )}
      {iconId === 'bow' && (
        <g strokeLinecap="square">
          <path d="M15 9.5L23.5 19.5L15 29.5" stroke={color} strokeWidth="2.5" fill="none" />
          <path d="M15 9.5V29.5" stroke="#cbd5e1" strokeWidth="1.2" />
          <path d="M11 19.5H28.5" stroke="#f8fafc" strokeWidth="2" />
          <polygon points="29.5,19.5 25,16.5 26,19.5 25,22.5" fill={color} />
        </g>
      )}
      {iconId === 'flame' && (
        <g>
          <path d="M20 8L26.5 18L24.5 26.5L20 30L15.5 26.5L13.5 18L20 8Z" fill={color} stroke="#fef3c7" strokeWidth="1.2" />
          <polygon points="20,16 23.5,23 20,27 16.5,23" fill="#fef3c7" />
        </g>
      )}
      {iconId === 'frost' && (
        <g stroke="#f8fafc" strokeWidth="1.9" strokeLinecap="square">
          <path d="M20 8.5V30.5M10.5 14L29.5 25M29.5 14L10.5 25" stroke={color} />
          <polygon points="20,13.5 25,19.5 20,25.5 15,19.5" fill={color} stroke="#f8fafc" strokeWidth="1.4" />
        </g>
      )}
      {iconId === 'skull' && (
        <g>
          <polygon points="20,9.5 27.5,14 26.5,23 23.5,24.5 23.5,28.5 16.5,28.5 16.5,24.5 13.5,23 12.5,14" fill="#f1f5f9" stroke={color} strokeWidth="1.2" />
          <polygon points="15.5,17 18.5,17.5 17.5,20.5 15,20" fill="#0b1520" />
          <polygon points="24.5,17 21.5,17.5 22.5,20.5 25,20" fill="#0b1520" />
          <path d="M18.5 25.5V28.5M21.5 25.5V28.5" stroke="#0b1520" strokeWidth="1.4" />
        </g>
      )}
      {iconId === 'crown' && (
        <g>
          <polygon points="11,26 10,14 15.5,19 20,10.5 24.5,19 30,14 29,26" fill={color} stroke="#fef9c3" strokeWidth="1.3" strokeLinejoin="miter" />
          <rect x="11" y="25.5" width="18" height="3.2" fill="#f8fafc" />
        </g>
      )}
    </svg>
  );
};

export interface BadgeIconProps {
  badgeId: string;
  size?: number;
  className?: string;
}

const BADGE_COLORS: Record<string, { bg: string; border: string; fg: string; label: string }> = {
  null_magnet: { bg: '#1e293b', border: '#94a3b8', fg: '#f8fafc', label: 'Null Magnet' },
  crit_machine: { bg: '#713f12', border: '#facc15', fg: '#fef08a', label: 'Crit Machine' },
  loot_goblin: { bg: '#78350f', border: '#fbbf24', fg: '#fef3c7', label: 'Loot Goblin' },
  breachmaster: { bg: '#7c2d12', border: '#fb923c', fg: '#ffedd5', label: 'Breachmaster' },
  heavy_hitter: { bg: '#7f1d1d', border: '#ef4444', fg: '#fee2e2', label: 'Heavy Hitter' },
  iron_wall: { bg: '#1e3a8a', border: '#60a5fa', fg: '#dbeafe', label: 'Iron Wall' },
  first_to_fall: { bg: '#881337', border: '#fb7185', fg: '#ffe4e6', label: 'First to Fall' },
  slayer: { bg: '#450a0a', border: '#f87171', fg: '#fecaca', label: 'Slayer' },
  oracle_bettor: { bg: '#4c1d95', border: '#c084fc', fg: '#f3e8ff', label: 'Oracle Bettor' },
  frost_veteran: { bg: '#0c4a6e', border: '#38bdf8', fg: '#e0f2fe', label: 'Frost Veteran' },
};

/** Clean angular medal emblems for achievement badges. */
export const BadgeIcon: React.FC<BadgeIconProps> = ({ badgeId, size = 28, className = '' }) => {
  const meta = BADGE_COLORS[badgeId] ?? {
    bg: '#162636',
    border: 'var(--fh-accent, #38bdf8)',
    fg: '#e2f2fc',
    label: badgeId.replace(/_/g, ' '),
  };

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 36 36"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      role="img"
      aria-label={meta.label}
    >
      {/* Faceted octagonal seal */}
      <polygon
        points="11.5,2.5 24.5,2.5 33.5,11.5 33.5,24.5 24.5,33.5 11.5,33.5 2.5,24.5 2.5,11.5"
        fill={meta.bg}
        stroke={meta.border}
        strokeWidth="2.1"
      />
      <polygon
        points="13,5.5 23,5.5 30.5,13 30.5,23 23,30.5 13,30.5 5.5,23 5.5,13"
        stroke={meta.border}
        strokeOpacity="0.35"
        strokeWidth="1"
      />

      {badgeId === 'null_magnet' && (
        <g>
          <polygon points="18,9 26,18 18,27 10,18" fill="none" stroke={meta.fg} strokeWidth="2.4" />
          <path d="M10.5 25.5L25.5 10.5" stroke="#f87171" strokeWidth="2.4" strokeLinecap="square" />
        </g>
      )}
      {badgeId === 'crit_machine' && (
        <g>
          <polygon points="18,7 21.2,13.8 28.5,11 24.5,17.5 30,22 22.2,22 20,28.5 16.5,22.5 9.5,25.5 12.5,18.5 7,13.5 14.8,14" fill={meta.fg} />
          <polygon points="18,13 21.2,18 18,23 14.8,18" fill={meta.bg} />
        </g>
      )}
      {badgeId === 'loot_goblin' && (
        <g>
          <polygon points="18,8.5 26.5,14 26.5,22.5 18,27.5 9.5,22.5 9.5,14" fill={meta.border} stroke={meta.fg} strokeWidth="1.2" />
          <polygon points="18,12 22,18 18,23.5 14,18" fill={meta.fg} />
        </g>
      )}
      {badgeId === 'breachmaster' && (
        <g>
          <rect x="10.5" y="9" width="15" height="19" stroke={meta.border} strokeWidth="2" fill="#2b1206" />
          <polygon points="18,9 25.5,14 18,28 10.5,21" fill={meta.fg} fillOpacity="0.88" />
          <path d="M18 11V26" stroke={meta.bg} strokeWidth="1.5" />
        </g>
      )}
      {badgeId === 'heavy_hitter' && (
        <g>
          <rect x="10" y="9.5" width="16" height="8" fill={meta.fg} stroke={meta.border} strokeWidth="1.2" />
          <path d="M18 17.5V27.5" stroke={meta.fg} strokeWidth="3" strokeLinecap="square" />
          <path d="M10.5 26L14 23M25.5 26L22 23" stroke={meta.border} strokeWidth="2" strokeLinecap="square" />
        </g>
      )}
      {badgeId === 'iron_wall' && (
        <g>
          <polygon points="18,8.5 26.5,12 25.5,22.5 18,28 10.5,22.5 9.5,12" fill={meta.border} fillOpacity="0.85" stroke={meta.fg} strokeWidth="1.3" />
          <path d="M18 10.5V26M11 18.5H25" stroke={meta.bg} strokeWidth="2" />
        </g>
      )}
      {badgeId === 'first_to_fall' && (
        <g>
          <path d="M11 10H25M11 26H25" stroke={meta.fg} strokeWidth="2.3" strokeLinecap="square" />
          <polygon points="12.5,10 23.5,10 18,18" fill={meta.fg} fillOpacity="0.28" stroke={meta.border} strokeWidth="1.2" />
          <polygon points="18,18 23.5,26 12.5,26" fill={meta.fg} stroke={meta.border} strokeWidth="1.2" />
        </g>
      )}
      {badgeId === 'slayer' && (
        <g stroke={meta.fg} strokeWidth="2.4" strokeLinecap="square">
          <path d="M10 26L25 11M26 26L11 11" />
          <path d="M12.5 20.5L15.5 23.5M23.5 20.5L20.5 23.5" stroke={meta.border} strokeWidth="2.2" />
        </g>
      )}
      {badgeId === 'oracle_bettor' && (
        <g>
          <polygon points="7.5,18 18,10.5 28.5,18 18,25.5" fill={meta.bg} stroke={meta.fg} strokeWidth="2" />
          <polygon points="18,13 22,18 18,23 14,18" fill={meta.fg} />
        </g>
      )}
      {badgeId === 'frost_veteran' && (
        <g stroke={meta.fg} strokeWidth="2" strokeLinecap="square">
          <path d="M18 7.5V28.5M8.5 18H27.5" stroke={meta.border} />
          <polygon points="18,10.5 24,18 18,25.5 12,18" fill={meta.fg} stroke={meta.bg} strokeWidth="1.2" />
        </g>
      )}
      {!BADGE_COLORS[badgeId] && (
        <polygon
          points="18,8.5 20.8,14.8 27.5,15.5 22.4,20 23.8,26.8 18,23.2 12.2,26.8 13.6,20 8.5,15.5 15.2,14.8"
          fill={meta.fg}
        />
      )}
    </svg>
  );
};
