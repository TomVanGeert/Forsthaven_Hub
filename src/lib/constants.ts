import type {
  AmbientId,
  AmbientMeta,
  AudioSettings,
  BetCategoryMeta,
  BossCard,
  ClassIconMeta,
  ConditionId,
  ConditionMeta,
  ElementId,
  ElementMeta,
  ElementState,
  HerbId,
  HerbMeta,
  OutpostState,
  Player,
  PlayerStats,
  RoomState,
  SfxMeta,
  StatMeta,
  TVModeMeta,
  ThemeMeta,
} from '../types/room';

export const ROOM_SCHEMA_VERSION = 1;

export const THEMES: ThemeMeta[] = [
  {
    id: 'glacial',
    label: 'Glacial Frost',
    subtitle: 'Midnight ice & rune glow',
    bgPreview: '#07111a',
    accent: '#38bdf8',
    accentSoft: '#7dd3fc',
    surfacePreview: '#0d1e2d',
  },
  {
    id: 'hearth',
    label: 'Outpost Hearth',
    subtitle: 'Forged iron & amber embers',
    bgPreview: '#160f0c',
    accent: '#f59e0b',
    accentSoft: '#fb923c',
    surfacePreview: '#251913',
  },
  {
    id: 'cartography',
    label: 'Aged Cartography',
    subtitle: 'Parchment & antique brass',
    bgPreview: '#ebe1cc',
    accent: '#9a7432',
    accentSoft: '#d4a84f',
    surfacePreview: '#dfd2b4',
  },
  {
    id: 'nightfall',
    label: 'OLED Nightfall',
    subtitle: 'Pitch black & razor cyan',
    bgPreview: '#000000',
    accent: '#22d3ee',
    accentSoft: '#67e8f9',
    surfacePreview: '#0a0d12',
  },
];

export const TV_MODES: TVModeMeta[] = [
  {
    id: 'combat',
    label: 'Combat Board',
    shortLabel: 'Combat',
    description: 'Initiatives, elements, round & party stats',
    icon: 'swords',
  },
  {
    id: 'boss',
    label: 'Boss & Foes',
    shortLabel: 'Boss',
    description: 'Large enemy HP bars, shield, retaliate & statuses',
    icon: 'skull',
  },
  {
    id: 'outpost',
    label: 'Outpost Hall',
    shortLabel: 'Outpost',
    description: 'Resources, herbs, morale, defense & campaign log',
    icon: 'castle',
  },
  {
    id: 'cinema',
    label: 'Cinema Ambient',
    shortLabel: 'Cinema',
    description: 'Minimal round clock, elements & glowing frost art',
    icon: 'sparkles',
  },
  {
    id: 'showdown',
    label: 'Showdown Stage',
    shortLabel: 'Showdown',
    description: 'Countdown reveals, bets, MVP & scenario finale',
    icon: 'trophy',
  },
];

export const ELEMENT_ORDER: readonly ElementId[] = [
  'fire',
  'ice',
  'air',
  'earth',
  'light',
  'dark',
] as const;

export const ELEMENTS: ElementMeta[] = [
  {
    id: 'fire',
    label: 'Fire',
    color: '#f97316',
    waningColor: '#c2410c',
    glow: 'rgba(249, 115, 22, 0.55)',
  },
  {
    id: 'ice',
    label: 'Ice',
    color: '#38bdf8',
    waningColor: '#0369a1',
    glow: 'rgba(56, 189, 248, 0.55)',
  },
  {
    id: 'air',
    label: 'Air',
    color: '#94a3b8',
    waningColor: '#475569',
    glow: 'rgba(148, 163, 184, 0.45)',
  },
  {
    id: 'earth',
    label: 'Earth',
    color: '#84cc16',
    waningColor: '#4d7c0f',
    glow: 'rgba(132, 204, 22, 0.5)',
  },
  {
    id: 'light',
    label: 'Light',
    color: '#facc15',
    waningColor: '#a16207',
    glow: 'rgba(250, 204, 21, 0.55)',
  },
  {
    id: 'dark',
    label: 'Dark',
    color: '#a855f7',
    waningColor: '#6b21a8',
    glow: 'rgba(168, 85, 247, 0.55)',
  },
];

export const ELEMENT_MAP: Record<ElementId, ElementMeta> = ELEMENTS.reduce(
  (acc, item) => {
    acc[item.id] = item;
    return acc;
  },
  {} as Record<ElementId, ElementMeta>,
);

/**
 * Cycles an element in tabletop infusion order: inert -> strong -> waning -> inert.
 */
export function cycleElementState(state: ElementState): ElementState {
  if (state === 'inert') return 'strong';
  if (state === 'strong') return 'waning';
  return 'inert';
}

/**
 * Decays all elements by one step at the end of a round.
 */
export function decayElements(
  elements: Record<ElementId, ElementState>,
): Record<ElementId, ElementState> {
  const next: Record<ElementId, ElementState> = { ...elements };
  for (const id of ELEMENT_ORDER) {
    const current = elements[id] ?? 'inert';
    next[id] = current === 'strong' ? 'waning' : 'inert';
  }
  return next;
}

export function createDefaultElements(): Record<ElementId, ElementState> {
  return {
    fire: 'inert',
    ice: 'inert',
    air: 'inert',
    earth: 'inert',
    light: 'inert',
    dark: 'inert',
  };
}

export const CONDITIONS: ConditionMeta[] = [
  {
    id: 'poison',
    label: 'Poison',
    shortLabel: 'PSN',
    color: '#65a30d',
    polarity: 'debuff',
    description: '+1 damage from attacks; blocks healing until removed.',
  },
  {
    id: 'wound',
    label: 'Wound',
    shortLabel: 'WND',
    color: '#ea580c',
    polarity: 'debuff',
    description: 'Suffer 1 damage at the start of each turn.',
  },
  {
    id: 'muddle',
    label: 'Muddle',
    shortLabel: 'MDL',
    color: '#a16207',
    polarity: 'debuff',
    description: 'Disadvantage on all attacks.',
  },
  {
    id: 'stun',
    label: 'Stun',
    shortLabel: 'STN',
    color: '#3b82f6',
    polarity: 'debuff',
    description: 'Cannot perform abilities on next turn.',
  },
  {
    id: 'disarm',
    label: 'Disarm',
    shortLabel: 'DSM',
    color: '#64748b',
    polarity: 'debuff',
    description: 'Cannot perform attack abilities.',
  },
  {
    id: 'immobilize',
    label: 'Immobilize',
    shortLabel: 'IMM',
    color: '#dc2626',
    polarity: 'debuff',
    description: 'Cannot perform move abilities.',
  },
  {
    id: 'brittle',
    label: 'Brittle',
    shortLabel: 'BRT',
    color: '#22d3ee',
    polarity: 'debuff',
    description: 'Next damage suffered is doubled.',
  },
  {
    id: 'bane',
    label: 'Bane',
    shortLabel: 'BAN',
    color: '#991b1b',
    polarity: 'debuff',
    description: 'Suffer 10 damage at end of next turn unless healed.',
  },
  {
    id: 'regenerate',
    label: 'Regenerate',
    shortLabel: 'RGN',
    color: '#10b981',
    polarity: 'buff',
    description: 'Heal 1 at the start of each turn.',
  },
  {
    id: 'strengthen',
    label: 'Strengthen',
    shortLabel: 'STR',
    color: '#06b6d4',
    polarity: 'buff',
    description: 'Advantage on all attacks.',
  },
  {
    id: 'ward',
    label: 'Ward',
    shortLabel: 'WRD',
    color: '#c084fc',
    polarity: 'buff',
    description: 'Next damage suffered is halved (rounded down).',
  },
  {
    id: 'invisible',
    label: 'Invisible',
    shortLabel: 'INV',
    color: '#cbd5e1',
    polarity: 'neutral',
    description: 'Cannot be focused or targeted by enemies.',
  },
];

export const CONDITION_MAP: Record<ConditionId, ConditionMeta> = CONDITIONS.reduce(
  (acc, item) => {
    acc[item.id] = item;
    return acc;
  },
  {} as Record<ConditionId, ConditionMeta>,
);

export const HERB_ORDER: readonly HerbId[] = [
  'arrowvine',
  'axenut',
  'corpsecap',
  'flamefruit',
  'rockroot',
  'snowthistle',
] as const;

export const HERBS: HerbMeta[] = [
  {
    id: 'arrowvine',
    label: 'Arrowvine',
    color: '#4ade80',
    note: 'Sharp creeping shoots',
  },
  {
    id: 'axenut',
    label: 'Axenut',
    color: '#d97706',
    note: 'Hard ironwood seed',
  },
  {
    id: 'corpsecap',
    label: 'Corpsecap',
    color: '#a855f7',
    note: 'Pale cavern fungus',
  },
  {
    id: 'flamefruit',
    label: 'Flamefruit',
    color: '#f97316',
    note: 'Warm ember blossom',
  },
  {
    id: 'rockroot',
    label: 'Rockroot',
    color: '#94a3b8',
    note: 'Dense glacial tuber',
  },
  {
    id: 'snowthistle',
    label: 'Snowthistle',
    color: '#38bdf8',
    note: 'Silver tundra bloom',
  },
];

export const HERB_MAP: Record<HerbId, HerbMeta> = HERBS.reduce(
  (acc, item) => {
    acc[item.id] = item;
    return acc;
  },
  {} as Record<HerbId, HerbMeta>,
);

export const SFX_LIST: SfxMeta[] = [
  {
    id: 'crit_horn',
    label: 'Crit Horn',
    shortLabel: '2x Crit',
    color: '#f59e0b',
    description: 'Brassy warhorn for critical strikes',
    icon: 'zap',
  },
  {
    id: 'null_groan',
    label: 'Null Groan',
    shortLabel: 'Null!',
    color: '#f43f5e',
    description: 'Doom brass groan for misses',
    icon: 'ban',
  },
  {
    id: 'door_dread',
    label: 'Door Dread',
    shortLabel: 'Door',
    color: '#8b5cf6',
    description: 'Heavy creak & dungeon boom',
    icon: 'door-open',
  },
  {
    id: 'coin_shower',
    label: 'Coin Shower',
    shortLabel: 'Loot!',
    color: '#facc15',
    description: 'Cascading metallic loot chimes',
    icon: 'coins',
  },
  {
    id: 'exhaust_bell',
    label: 'Exhaust Bell',
    shortLabel: 'Exhaust',
    color: '#94a3b8',
    description: 'Somber iron toll for exhaustion',
    icon: 'bell',
  },
  {
    id: 'boss_roar',
    label: 'Boss Roar',
    shortLabel: 'Roar',
    color: '#ef4444',
    description: 'Subterranean frost-titan roar',
    icon: 'flame',
  },
  {
    id: 'level_anvil',
    label: 'Forge Anvil',
    shortLabel: 'Anvil',
    color: '#38bdf8',
    description: 'Steel strike for upgrades & builds',
    icon: 'hammer',
  },
  {
    id: 'victory_fanfare',
    label: 'Victory Fanfare',
    shortLabel: 'Victory',
    color: '#10b981',
    description: 'Triumphant Nordic horn chord',
    icon: 'trophy',
  },
];

export const SFX_MAP: Record<SfxMeta['id'], SfxMeta> = SFX_LIST.reduce(
  (acc, item) => {
    acc[item.id] = item;
    return acc;
  },
  {} as Record<SfxMeta['id'], SfxMeta>,
);

export const AMBIENT_ORDER: readonly AmbientId[] = [
  'blizzard',
  'hearth',
  'cavern',
  'war_drums',
  'meadow',
] as const;

export const AMBIENTS: AmbientMeta[] = [
  {
    id: 'blizzard',
    label: 'Blizzard Wind',
    description: 'Howling glacial gusts & frost whistle',
    color: '#38bdf8',
    icon: 'wind',
  },
  {
    id: 'hearth',
    label: 'Outpost Hearth',
    description: 'Warm low rumble & crackling embers',
    color: '#f59e0b',
    icon: 'flame',
  },
  {
    id: 'cavern',
    label: 'Deep Cavern',
    description: 'Hollow drone & echoing water drips',
    color: '#818cf8',
    icon: 'droplets',
  },
  {
    id: 'war_drums',
    label: 'War Drums',
    description: 'Steady pulsing taiko battle rhythm',
    color: '#f43f5e',
    icon: 'drum',
  },
  {
    id: 'meadow',
    label: 'Summer Breeze',
    description: 'Gentle wind & sparse airy chimes',
    color: '#34d399',
    icon: 'sun',
  },
];

export const BET_CATEGORIES: BetCategoryMeta[] = [
  {
    id: 'first_exhaust',
    label: 'First to Exhaust',
    shortLabel: 'First Out',
    description: 'Who collapses into the frost first?',
    pickKind: 'player',
    points: 12,
  },
  {
    id: 'most_loot',
    label: 'Most Loot',
    shortLabel: 'Loot King',
    description: 'Who hoards the most tokens & herbs?',
    pickKind: 'player',
    points: 10,
  },
  {
    id: 'most_nulls',
    label: 'Most Nulls',
    shortLabel: 'Null Curse',
    description: 'Who draws the most cursed misses?',
    pickKind: 'player',
    points: 10,
  },
  {
    id: 'most_kills',
    label: 'Most Kills',
    shortLabel: 'Top Slayer',
    description: 'Who racks up the highest body count?',
    pickKind: 'player',
    points: 10,
  },
  {
    id: 'round_bracket',
    label: 'Round Bracket',
    shortLabel: 'Rounds',
    description: 'How long will this scenario drag on?',
    pickKind: 'round_bracket',
    points: 12,
  },
  {
    id: 'scenario_outcome',
    label: 'Scenario Outcome',
    shortLabel: 'Outcome',
    description: 'Triumph in the snow or retreat?',
    pickKind: 'outcome',
    points: 6,
  },
];

export const BET_CATEGORY_MAP: Record<BetCategoryMeta['id'], BetCategoryMeta> =
  BET_CATEGORIES.reduce(
    (acc, item) => {
      acc[item.id] = item;
      return acc;
    },
    {} as Record<BetCategoryMeta['id'], BetCategoryMeta>,
  );

export const ROUND_BRACKET_OPTIONS = [
  { value: '1-6', label: 'Blitz (1–6)' },
  { value: '7-10', label: 'Standard (7–10)' },
  { value: '11-14', label: 'Grind (11–14)' },
  { value: '15+', label: 'Marathon (15+)' },
] as const;

export const OUTCOME_OPTIONS = [
  { value: 'victory', label: 'Victory' },
  { value: 'defeat', label: 'Defeat' },
] as const;

export const STATS_META: StatMeta[] = [
  { key: 'crits', label: 'Crits', shortLabel: 'Crit', color: '#f59e0b', step: 1, icon: 'zap' },
  { key: 'nulls', label: 'Nulls', shortLabel: 'Null', color: '#f43f5e', step: 1, icon: 'ban' },
  { key: 'loot', label: 'Loot', shortLabel: 'Loot', color: '#facc15', step: 1, icon: 'coins' },
  { key: 'kills', label: 'Kills', shortLabel: 'Kill', color: '#ef4444', step: 1, icon: 'skull' },
  { key: 'doors', label: 'Doors', shortLabel: 'Door', color: '#8b5cf6', step: 1, icon: 'door-open' },
  { key: 'exhausts', label: 'Exhausts', shortLabel: 'Exh', color: '#94a3b8', step: 1, icon: 'heart-crack' },
  {
    key: 'biggestHit',
    label: 'Biggest Hit',
    shortLabel: 'Max',
    color: '#38bdf8',
    step: 1,
    icon: 'flame',
    isMax: true,
  },
];

export const CLASS_ICONS: ClassIconMeta[] = [
  { id: 'blade', label: 'Blade' },
  { id: 'rift', label: 'Rift' },
  { id: 'shield', label: 'Shield' },
  { id: 'bow', label: 'Bow' },
  { id: 'flame', label: 'Flame' },
  { id: 'frost', label: 'Frost' },
  { id: 'skull', label: 'Skull' },
  { id: 'crown', label: 'Crown' },
];

export const PLAYER_COLORS: string[] = [
  '#38bdf8', // Glacial cyan
  '#c084fc', // Rift violet
  '#f59e0b', // Hearth amber
  '#f43f5e', // Ember rose
  '#10b981', // Pine emerald
  '#facc15', // Sun gold
  '#818cf8', // Night indigo
  '#fb923c', // Forge orange
];

export function createEmptyStats(): PlayerStats {
  return {
    crits: 0,
    nulls: 0,
    loot: 0,
    kills: 0,
    doors: 0,
    exhausts: 0,
    biggestHit: 0,
  };
}

export const DEFAULT_PLAYERS: Player[] = [
  {
    id: 'p-kael',
    name: 'Kael',
    classTitle: 'Frostblade',
    color: '#38bdf8',
    iconId: 'blade',
    stats: createEmptyStats(),
    badges: [],
    betPoints: 0,
  },
  {
    id: 'p-lyra',
    name: 'Lyra',
    classTitle: 'Riftweaver',
    color: '#c084fc',
    iconId: 'rift',
    stats: createEmptyStats(),
    badges: [],
    betPoints: 0,
  },
  {
    id: 'p-torin',
    name: 'Torin',
    classTitle: 'Hearthwarden',
    color: '#f59e0b',
    iconId: 'shield',
    stats: createEmptyStats(),
    badges: [],
    betPoints: 0,
  },
  {
    id: 'p-vex',
    name: 'Vex',
    classTitle: 'Ashstalker',
    color: '#f43f5e',
    iconId: 'bow',
    stats: createEmptyStats(),
    badges: [],
    betPoints: 0,
  },
];

export function createDefaultOutpost(): OutpostState {
  return {
    lumber: 4,
    metal: 3,
    hide: 3,
    gold: 25,
    herbs: {
      arrowvine: 1,
      axenut: 1,
      corpsecap: 0,
      flamefruit: 0,
      rockroot: 1,
      snowthistle: 1,
    },
    morale: 0,
    prosperity: 1,
    inspiration: 2,
    soldiers: 2,
    guards: 1,
    defense: 20,
    week: 1,
    season: 'winter',
  };
}

export function createDefaultBosses(): BossCard[] {
  return [
    {
      id: 'boss-starter',
      name: 'Rimeguard Captain',
      rank: 'boss',
      hp: 42,
      maxHp: 42,
      shield: 1,
      retaliate: 0,
      conditions: [],
      initiative: null,
      color: '#ef4444',
      standee: 'BOSS',
    },
  ];
}

export function createDefaultAudioSettings(): AudioSettings {
  return {
    muted: false,
    masterVolume: 0.75,
    sfxVolume: 0.85,
    ambientVolumes: {
      blizzard: 0.25,
      hearth: 0,
      cavern: 0,
      war_drums: 0,
      meadow: 0,
    },
    sfxCooldownSec: 3,
  };
}

export const ROOM_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

/**
 * Generates a short collision-friendly ID for events, entities, and bets.
 */
export function uid(prefix = 'id'): string {
  const rand =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().slice(0, 8)
      : Math.random().toString(36).slice(2, 10);
  return `${prefix}-${Date.now().toString(36)}-${rand}`;
}

/**
 * Generates a Frosthaven room code like `FH-A7K2M9` (9 chars total)
 * using `crypto.getRandomValues` and avoiding ambiguous glyphs (0/O/1/I).
 */
export function generateRoomCode(length = 6): string {
  const alphabetLen = ROOM_CODE_ALPHABET.length; // 32 (power of two — zero modulo bias)
  const bytes = new Uint8Array(length);
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < length; i += 1) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  let suffix = '';
  for (let i = 0; i < length; i += 1) {
    suffix += ROOM_CODE_ALPHABET[bytes[i] % alphabetLen];
  }
  return `FH-${suffix}`;
}

/**
 * Builds a complete spoiler-free initial RoomState ready for Firebase or local play.
 */
export function createDefaultRoom(roomCode: string, hostUid: string): RoomState {
  const now = Date.now();
  const players: Player[] = DEFAULT_PLAYERS.map((p) => ({
    ...p,
    stats: createEmptyStats(),
    badges: [],
  }));
  const bosses = createDefaultBosses();

  return {
    roomCode: roomCode.trim().toUpperCase(),
    hostUid,
    memberUids: hostUid ? [hostUid] : [],
    updatedAt: now,
    version: ROOM_SCHEMA_VERSION,
    theme: 'glacial',
    tvMode: 'combat',
    autoSwitchModes: true,
    scenarioNumber: 1,
    scenarioTitle: 'Whiteout Approach',
    round: 1,
    scenarioActive: true,
    elements: createDefaultElements(),
    players,
    initiatives: players.map((p) => ({
      ownerId: p.id,
      kind: 'player',
      label: p.name,
      color: p.color,
      value: null,
      locked: false,
    })),
    initiativePhase: 'hidden',
    bosses,
    outpost: createDefaultOutpost(),
    bets: [],
    votes: {},
    votePhase: 'closed',
    history: [],
    lastSfx: null,
    activeToasts: [],
    showdown: {
      kind: 'none',
      startedAt: now,
    },
    audio: createDefaultAudioSettings(),
  };
}
