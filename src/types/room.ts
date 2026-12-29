export type TVThemeId = 'glacial' | 'hearth' | 'cartography' | 'nightfall';

export type TVModeId = 'combat' | 'boss' | 'outpost' | 'cinema' | 'showdown';

export type Season = 'winter' | 'summer';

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

export type ConditionPolarity = 'buff' | 'debuff' | 'neutral';

export type HerbId =
  | 'arrowvine'
  | 'axenut'
  | 'corpsecap'
  | 'flamefruit'
  | 'rockroot'
  | 'snowthistle';

export type SfxId =
  | 'crit_horn'
  | 'null_groan'
  | 'door_dread'
  | 'coin_shower'
  | 'exhaust_bell'
  | 'boss_roar'
  | 'level_anvil'
  | 'victory_fanfare';

export type AmbientId = 'blizzard' | 'hearth' | 'cavern' | 'war_drums' | 'meadow';

export type StatKey =
  | 'crits'
  | 'nulls'
  | 'loot'
  | 'kills'
  | 'doors'
  | 'exhausts'
  | 'biggestHit';

export type ClassIconId =
  | 'blade'
  | 'rift'
  | 'shield'
  | 'bow'
  | 'flame'
  | 'frost'
  | 'skull'
  | 'crown';

export type InitiativePhase = 'hidden' | 'countdown' | 'revealed';

export type BossRank = 'boss' | 'elite' | 'normal';

export type BetCategory =
  | 'first_exhaust'
  | 'most_loot'
  | 'most_nulls'
  | 'most_kills'
  | 'round_bracket'
  | 'scenario_outcome';

export type BetStatus = 'open' | 'won' | 'lost';

export type VotePhase = 'closed' | 'open' | 'revealed';

export type ScenarioOutcome = 'victory' | 'defeat';

export type ToastKind = 'badge' | 'stat' | 'sfx' | 'bet' | 'system';

export type ShowdownKind =
  | 'none'
  | 'initiative_countdown'
  | 'initiative_reveal'
  | 'bet_reveal'
  | 'mvp_reveal'
  | 'scenario_complete';

export interface PlayerStats {
  crits: number;
  nulls: number;
  loot: number;
  kills: number;
  doors: number;
  exhausts: number;
  biggestHit: number;
}

export interface Player {
  id: string;
  uid?: string;
  name: string;
  classTitle: string;
  color: string;
  iconId: ClassIconId;
  stats: PlayerStats;
  badges: string[];
  betPoints: number;
  hp?: number;
  maxHp?: number;
  xp?: number;
}

export interface InitiativeEntry {
  ownerId: string;
  kind: 'player' | 'enemy';
  label: string;
  color: string;
  value: number | null;
  locked: boolean;
}

export interface BossCard {
  id: string;
  name: string;
  rank: BossRank;
  hp: number;
  maxHp: number;
  shield: number;
  retaliate: number;
  conditions: ConditionId[];
  initiative: number | null;
  color: string;
  standee?: string;
}

export interface OutpostState {
  lumber: number;
  metal: number;
  hide: number;
  gold: number;
  herbs: Record<HerbId, number>;
  morale: number;
  prosperity: number;
  inspiration: number;
  soldiers: number;
  guards: number;
  defense: number;
  week: number;
  season: Season;
}

export interface SideBet {
  id: string;
  category: BetCategory;
  bettorId: string;
  pick: string;
  pickLabel: string;
  status: BetStatus;
  points: number;
  createdAt: number;
}

export interface VoteBallot {
  voterId: string;
  mvpPlayerId: string;
  failPlayerId: string;
  submittedAt: number;
}

export interface ScenarioLogEntry {
  id: string;
  scenarioNumber: number;
  name: string;
  outcome: ScenarioOutcome;
  rounds: number;
  mvpName: string;
  failName?: string;
  totalLoot: number;
  notes: string;
  dateIso: string;
}

export interface SfxEvent {
  id: string;
  sfxId: SfxId;
  triggeredBy: string;
  at: number;
}

export interface ToastEvent {
  id: string;
  kind: ToastKind;
  title: string;
  subtitle: string;
  color?: string;
  at: number;
}

export interface ShowdownState {
  kind: ShowdownKind;
  startedAt: number;
  countdownEndAt?: number;
  winnerTitle?: string;
  winnerName?: string;
  failName?: string;
}

export interface AudioSettings {
  muted: boolean;
  masterVolume: number;
  sfxVolume: number;
  ambientVolumes: Record<AmbientId, number>;
  sfxCooldownSec: number;
}

export interface BadgeDef {
  id: string;
  name: string;
  description: string;
  color: string;
  icon: string;
}

export interface BadgeUnlock {
  playerId: string;
  badge: BadgeDef;
}

export interface RoomState {
  roomCode: string;
  hostUid: string;
  memberUids: string[];
  updatedAt: number;
  version: number;
  theme: TVThemeId;
  tvMode: TVModeId;
  autoSwitchModes: boolean;
  scenarioNumber: number;
  scenarioTitle: string;
  round: number;
  scenarioActive: boolean;
  elements: Record<ElementId, ElementState>;
  players: Player[];
  initiatives: InitiativeEntry[];
  initiativePhase: InitiativePhase;
  bosses: BossCard[];
  outpost: OutpostState;
  bets: SideBet[];
  votes: Record<string, VoteBallot>;
  votePhase: VotePhase;
  history: ScenarioLogEntry[];
  lastSfx: SfxEvent | null;
  activeToasts: ToastEvent[];
  showdown: ShowdownState;
  audio: AudioSettings;
}

export interface ThemeMeta {
  id: TVThemeId;
  label: string;
  subtitle: string;
  bgPreview: string;
  accent: string;
  accentSoft: string;
  surfacePreview: string;
}

export interface TVModeMeta {
  id: TVModeId;
  label: string;
  shortLabel: string;
  description: string;
  icon: string;
}

export interface ElementMeta {
  id: ElementId;
  label: string;
  color: string;
  waningColor: string;
  glow: string;
}

export interface ConditionMeta {
  id: ConditionId;
  label: string;
  shortLabel: string;
  color: string;
  polarity: ConditionPolarity;
  description: string;
}

export interface HerbMeta {
  id: HerbId;
  label: string;
  color: string;
  note: string;
}

export interface SfxMeta {
  id: SfxId;
  label: string;
  shortLabel: string;
  color: string;
  description: string;
  icon: string;
}

export interface AmbientMeta {
  id: AmbientId;
  label: string;
  description: string;
  color: string;
  icon: string;
}

export interface BetCategoryMeta {
  id: BetCategory;
  label: string;
  shortLabel: string;
  description: string;
  pickKind: 'player' | 'round_bracket' | 'outcome';
  points: number;
}

export interface StatMeta {
  key: StatKey;
  label: string;
  shortLabel: string;
  color: string;
  step: number;
  icon: string;
  isMax?: boolean;
}

export interface ClassIconMeta {
  id: ClassIconId;
  label: string;
}
