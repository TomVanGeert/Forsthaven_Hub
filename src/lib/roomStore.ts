import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  runTransaction,
  setDoc,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import type {
  BossCard,
  ConditionId,
  InitiativeEntry,
  Player,
  RoomState,
  ScenarioLogEntry,
  SideBet,
  ToastEvent,
  VoteBallot,
} from '../types/room';
import {
  createDefaultAudioSettings,
  createDefaultElements,
  createDefaultOutpost,
  createDefaultRoom,
} from './constants';
import {
  firebaseAuth,
  firestoreDb,
  handleFirestoreError,
  isFirebaseConfigured,
  OperationType,
} from './firebase';

export type RoomSyncMode = 'cloud' | 'local';

export interface RecentRoom {
  roomCode: string;
  scenarioTitle: string;
  lastVisitedAt: number;
  mode?: RoomSyncMode;
}

type RoomRootDoc = Omit<
  RoomState,
  'players' | 'initiatives' | 'bosses' | 'bets' | 'votes' | 'history' | 'activeToasts'
> & {
  bannedUids: string[];
};

interface RoomSubcollections {
  players: Map<string, Player>;
  initiatives: Map<string, InitiativeEntry>;
  bosses: Map<string, BossCard>;
  bets: Map<string, SideBet>;
  votes: Map<string, VoteBallot>;
  history: Map<string, ScenarioLogEntry>;
  toasts: Map<string, ToastEvent>;
}

const VALID_CONDITIONS = new Set<ConditionId>([
  'poison',
  'wound',
  'muddle',
  'stun',
  'disarm',
  'immobilize',
  'brittle',
  'regenerate',
  'strengthen',
  'ward',
  'invisible',
  'bane',
]);

const VALID_BADGES = new Set<string>([
  'null_magnet',
  'crit_machine',
  'loot_goblin',
  'breachmaster',
  'heavy_hitter',
  'iron_wall',
  'first_to_fall',
  'slayer',
  'oracle_bettor',
  'frost_veteran',
]);

const SUBCOLLECTION_NAMES = [
  'players',
  'initiatives',
  'bosses',
  'bets',
  'votes',
  'history',
  'toasts',
] as const;

type SubcollectionName = (typeof SUBCOLLECTION_NAMES)[number];

const ROOM_STORAGE_PREFIX = 'frosthaven:room:';
const RECENT_ROOMS_KEY = 'frosthaven:recent-rooms';
const BROADCAST_CHANNEL_NAME = 'frosthaven-war-room';
const MAX_RECENT_ROOMS = 8;
const MAX_MEMBERS = 16;
const MAX_BANNED = 64;
const MAX_TOASTS = 20;
const MAX_BETS = 120;
const MAX_HISTORY = 200;
const MAX_VOTES = 20;
const MAX_PLAYERS = 12;
const MAX_INITIATIVES = 32;
const MAX_BOSSES = 32;
const MAX_VERSION = 100000000;
const MAX_EPOCH_MS = 9999999999999;
const ROOM_CODE_ALPHABET = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
const CLOUD_ROOM_CODE_RE = /^FH-[23456789ABCDEFGHJKLMNPQRSTUVWXYZ]{6}$/;

const SUBCOLLECTION_LIMITS: Record<SubcollectionName, number> = {
  players: MAX_PLAYERS,
  initiatives: MAX_INITIATIVES,
  bosses: MAX_BOSSES,
  bets: MAX_BETS,
  votes: MAX_VOTES,
  history: MAX_HISTORY,
  toasts: MAX_TOASTS,
};

type BroadcastPayload = {
  type: 'room_updated' | 'room_deleted';
  roomCode: string;
  room?: RoomState;
  updatedAt: number;
};

type LocalListener = (room: RoomState | null, mode: RoomSyncMode) => void;

const localListeners = new Map<string, Set<LocalListener>>();
const cloudRoomCache = new Map<string, RoomState>();
const cloudBannedUidsCache = new Map<string, string[]>();
const roomWriteQueues = new Map<string, Promise<unknown>>();
let sharedChannel: BroadcastChannel | null = null;

class VersionStaleError extends Error {
  constructor() {
    super('Room version changed concurrently.');
    this.name = 'VersionStaleError';
  }
}

function enqueueRoomWrite<T>(roomCode: string, task: () => Promise<T>): Promise<T> {
  const previous = roomWriteQueues.get(roomCode) ?? Promise.resolve();
  const next = previous.then(task, task);
  roomWriteQueues.set(
    roomCode,
    next.finally(() => {
      if (roomWriteQueues.get(roomCode) === next) {
        roomWriteQueues.delete(roomCode);
      }
    })
  );
  return next;
}

function getBroadcastChannel(): BroadcastChannel | null {
  if (typeof window === 'undefined' || typeof BroadcastChannel === 'undefined') {
    return null;
  }
  if (!sharedChannel) {
    try {
      sharedChannel = new BroadcastChannel(BROADCAST_CHANNEL_NAME);
      sharedChannel.onmessage = (event: MessageEvent<BroadcastPayload>) => {
        const msg = event.data;
        if (!msg || typeof msg.roomCode !== 'string') return;
        const code = normalizeRoomCode(msg.roomCode);
        if (msg.type === 'room_deleted') {
          notifyLocalListeners(code, null);
        } else if (msg.type === 'room_updated' && msg.room) {
          notifyLocalListeners(code, msg.room);
        }
      };
    } catch {
      sharedChannel = null;
    }
  }
  return sharedChannel;
}

function notifyLocalListeners(roomCode: string, room: RoomState | null): void {
  const listeners = localListeners.get(roomCode);
  if (!listeners) return;
  listeners.forEach((cb) => {
    try {
      cb(room, 'local');
    } catch (err) {
      console.error('Local room listener error:', err);
    }
  });
}

function clampInt(value: unknown, min: number, max: number, fallback = min): number {
  const n = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, Math.round(n)));
}

function clampUnit(value: unknown, fallback = 0): number {
  const n = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(0, Math.min(1, n));
}

function clampNumber(value: unknown, min: number, max: number, fallback = min): number {
  const n = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, n));
}

function clampStr(value: unknown, max: number, fallback = ''): string {
  const s = value === undefined || value === null ? fallback : String(value);
  return s.slice(0, max);
}

/**
 * Recursively removes `undefined` properties so Firestore writes never fail on unsupported values.
 */
function stripUndefined<T>(value: T): T {
  if (value === null || typeof value !== 'object') {
    return value;
  }
  if (Array.isArray(value)) {
    return value
      .filter((item) => item !== undefined)
      .map((item) => stripUndefined(item)) as unknown as T;
  }
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
    if (v !== undefined) {
      out[k] = stripUndefined(v);
    }
  }
  return out as T;
}

function clampPlayer(p: Player, memberSet?: Set<string>): Player {
  const s = p.stats ?? ({} as Player['stats']);
  const validUid =
    typeof p.uid === 'string' &&
    p.uid.trim().length > 0 &&
    (!memberSet || memberSet.has(p.uid.trim()))
      ? clampStr(p.uid.trim(), 128)
      : undefined;

  const hasVitals =
    (typeof p.hp === 'number' && Number.isFinite(p.hp)) ||
    (typeof p.maxHp === 'number' && Number.isFinite(p.maxHp)) ||
    (typeof p.xp === 'number' && Number.isFinite(p.xp));
  const clampedMaxHp = hasVitals ? clampInt(p.maxHp, 1, 99, 10) : undefined;
  const clampedHp = hasVitals ? clampInt(p.hp, 0, clampedMaxHp!, clampedMaxHp!) : undefined;
  const clampedXp = hasVitals ? clampInt(p.xp, 0, 99, 0) : undefined;

  return {
    id: clampStr(p.id, 64),
    ...(validUid ? { uid: validUid } : {}),
    name: clampStr(p.name, 60),
    classTitle: clampStr(p.classTitle, 60),
    color: clampStr(p.color, 32, '#38bdf8'),
    iconId: p.iconId,
    stats: {
      crits: clampInt(s.crits, 0, 9999, 0),
      nulls: clampInt(s.nulls, 0, 9999, 0),
      loot: clampInt(s.loot, 0, 9999, 0),
      kills: clampInt(s.kills, 0, 9999, 0),
      doors: clampInt(s.doors, 0, 9999, 0),
      exhausts: clampInt(s.exhausts, 0, 9999, 0),
      biggestHit: clampInt(s.biggestHit, 0, 9999, 0),
    },
    badges: Array.isArray(p.badges)
      ? Array.from(
          new Set(
            p.badges.filter((b): b is string => typeof b === 'string' && VALID_BADGES.has(b))
          )
        ).slice(0, 20)
      : [],
    betPoints: clampInt(p.betPoints, -9999, 99999, 0),
    ...(hasVitals ? { hp: clampedHp, maxHp: clampedMaxHp, xp: clampedXp } : {}),
  };
}

function clampInitiative(i: InitiativeEntry): InitiativeEntry {
  return {
    ownerId: clampStr(i.ownerId, 64),
    kind: i.kind === 'enemy' ? 'enemy' : 'player',
    label: clampStr(i.label, 60),
    color: clampStr(i.color, 32, '#38bdf8'),
    value: i.value === null || i.value === undefined ? null : clampInt(i.value, 0, 99, 0),
    locked: Boolean(i.locked),
  };
}

function clampBoss(b: BossCard): BossCard {
  const maxHp = clampInt(b.maxHp, 1, 9999, 1);
  return {
    id: clampStr(b.id, 64),
    name: clampStr(b.name, 80),
    rank: b.rank === 'boss' || b.rank === 'elite' ? b.rank : 'normal',
    hp: clampInt(b.hp, 0, maxHp, maxHp),
    maxHp,
    shield: clampInt(b.shield, 0, 99, 0),
    retaliate: clampInt(b.retaliate, 0, 99, 0),
    conditions: Array.isArray(b.conditions)
      ? Array.from(new Set(b.conditions.filter((c): c is ConditionId => VALID_CONDITIONS.has(c)))).slice(0, 12)
      : [],
    initiative: b.initiative === null || b.initiative === undefined ? null : clampInt(b.initiative, 0, 99, 0),
    color: clampStr(b.color, 32, '#ef4444'),
    ...(b.standee !== undefined ? { standee: clampStr(b.standee, 24) } : {}),
  };
}

function clampBet(b: SideBet): SideBet {
  return {
    id: clampStr(b.id, 64),
    category: b.category,
    bettorId: clampStr(b.bettorId, 64),
    pick: clampStr(b.pick, 64),
    pickLabel: clampStr(b.pickLabel, 80),
    status: b.status === 'won' || b.status === 'lost' ? b.status : 'open',
    points: clampInt(b.points, 0, 999, 0),
    createdAt: clampInt(b.createdAt, 0, MAX_EPOCH_MS, Math.floor(Date.now())),
  };
}

function clampVote(v: VoteBallot, fallbackVoterId: string): VoteBallot {
  return {
    voterId: clampStr(v.voterId || fallbackVoterId, 64),
    mvpPlayerId: clampStr(v.mvpPlayerId, 64),
    failPlayerId: clampStr(v.failPlayerId, 64),
    submittedAt: clampInt(v.submittedAt, 0, MAX_EPOCH_MS, Math.floor(Date.now())),
  };
}

function clampHistory(h: ScenarioLogEntry): ScenarioLogEntry {
  return {
    id: clampStr(h.id, 64),
    scenarioNumber: clampInt(h.scenarioNumber, 0, 999, 1),
    name: clampStr(h.name, 160),
    outcome: h.outcome === 'defeat' ? 'defeat' : 'victory',
    rounds: clampInt(h.rounds, 0, 200, 0),
    mvpName: clampStr(h.mvpName, 60),
    ...(h.failName !== undefined ? { failName: clampStr(h.failName, 60) } : {}),
    totalLoot: clampInt(h.totalLoot, 0, 99999, 0),
    notes: clampStr(h.notes, 500),
    dateIso: clampStr(h.dateIso, 40),
  };
}

function clampToast(t: ToastEvent): ToastEvent {
  return {
    id: clampStr(t.id, 64),
    kind: t.kind,
    title: clampStr(t.title, 100),
    subtitle: clampStr(t.subtitle, 180),
    ...(t.color !== undefined ? { color: clampStr(t.color, 32) } : {}),
    at: clampInt(t.at, 0, MAX_EPOCH_MS, Math.floor(Date.now())),
  };
}

function clampRoomBounds(room: RoomState, minUpdatedAt = 0): RoomState {
  const defaultOutpost = createDefaultOutpost();
  const defaultAudio = createDefaultAudioSettings();
  const o = room.outpost ?? defaultOutpost;
  const h = o.herbs ?? defaultOutpost.herbs;
  const a = room.audio ?? defaultAudio;
  const av = a.ambientVolumes ?? defaultAudio.ambientVolumes;

  const memberUids = Array.isArray(room.memberUids)
    ? Array.from(new Set(room.memberUids.filter(Boolean))).slice(0, MAX_MEMBERS)
    : [];
  const memberSet = new Set(memberUids);

  const voteEntries =
    room.votes && typeof room.votes === 'object' && !Array.isArray(room.votes)
      ? Object.entries(room.votes).slice(0, MAX_VOTES)
      : [];
  const clampedVotes: RoomState['votes'] = {};
  for (const [key, value] of voteEntries) {
    if (value && typeof value === 'object') {
      const voterId = clampStr(value.voterId || key, 64);
      if (voterId) {
        clampedVotes[voterId] = clampVote(value, voterId);
      }
    }
  }

  const now = Math.max(minUpdatedAt, Math.floor(Date.now()));
  const MAX_CLOCK_SKEW_MS = 86400000;
  const sd = room.showdown ?? { kind: 'none' as const, startedAt: now };
  const clampedShowdown: RoomState['showdown'] = {
    kind: sd.kind,
    startedAt: clampInt(sd.startedAt, 0, now + MAX_CLOCK_SKEW_MS, now),
    ...(sd.countdownEndAt !== undefined
      ? { countdownEndAt: clampInt(sd.countdownEndAt, 0, now + MAX_CLOCK_SKEW_MS, now) }
      : {}),
    ...(sd.winnerTitle !== undefined
      ? { winnerTitle: clampStr(sd.winnerTitle, 80) }
      : {}),
    ...(sd.winnerName !== undefined
      ? { winnerName: clampStr(sd.winnerName, 160) }
      : {}),
    ...(sd.failName !== undefined
      ? { failName: clampStr(sd.failName, 80) }
      : {}),
  };

  const sfxIdStr = room.lastSfx ? clampStr(room.lastSfx.id, 64) : '';
  const clampedLastSfx: RoomState['lastSfx'] =
    room.lastSfx && sfxIdStr.length >= 1
      ? {
          id: sfxIdStr,
          sfxId: room.lastSfx.sfxId,
          triggeredBy: clampStr(room.lastSfx.triggeredBy, 60),
          at: clampInt(room.lastSfx.at, 0, now + MAX_CLOCK_SKEW_MS, now),
        }
      : null;

  return {
    ...room,
    updatedAt: Math.max(minUpdatedAt, clampInt(room.updatedAt, 0, MAX_EPOCH_MS, now)),
    version: clampInt(room.version, 1, MAX_VERSION, 1),
    scenarioNumber: clampInt(room.scenarioNumber, 0, 999, 1),
    scenarioTitle: clampStr(room.scenarioTitle, 160),
    round: clampInt(room.round, 0, 200, 1),
    players: Array.isArray(room.players)
      ? room.players
          .slice(0, MAX_PLAYERS)
          .map((p) => clampPlayer(p, memberSet))
          .filter((p) => p.id.length > 0)
      : [],
    initiatives: Array.isArray(room.initiatives)
      ? room.initiatives.slice(0, MAX_INITIATIVES).map(clampInitiative).filter((i) => i.ownerId.length > 0)
      : [],
    bosses: Array.isArray(room.bosses)
      ? room.bosses.slice(0, MAX_BOSSES).map(clampBoss).filter((b) => b.id.length > 0)
      : [],
    bets: Array.isArray(room.bets)
      ? room.bets.slice(-MAX_BETS).map(clampBet).filter((b) => b.id.length > 0)
      : [],
    votes: clampedVotes,
    // Prepend-ordered logs: keep newest entries when capping at MAX_HISTORY.
    history: Array.isArray(room.history)
      ? room.history.slice(0, MAX_HISTORY).map(clampHistory).filter((entry) => entry.id.length > 0)
      : [],
    activeToasts: Array.isArray(room.activeToasts)
      ? room.activeToasts.slice(-MAX_TOASTS).map(clampToast).filter((t) => t.id.length > 0)
      : [],
    memberUids,
    outpost: {
      lumber: clampInt(o.lumber, 0, 9999, 0),
      metal: clampInt(o.metal, 0, 9999, 0),
      hide: clampInt(o.hide, 0, 9999, 0),
      gold: clampInt(o.gold, 0, 999999, 0),
      herbs: {
        arrowvine: clampInt(h.arrowvine, 0, 9999, 0),
        axenut: clampInt(h.axenut, 0, 9999, 0),
        corpsecap: clampInt(h.corpsecap, 0, 9999, 0),
        flamefruit: clampInt(h.flamefruit, 0, 9999, 0),
        rockroot: clampInt(h.rockroot, 0, 9999, 0),
        snowthistle: clampInt(h.snowthistle, 0, 9999, 0),
      },
      morale: clampInt(o.morale, -10, 99, 0),
      prosperity: clampInt(o.prosperity, 0, 99, 1),
      inspiration: clampInt(o.inspiration, 0, 999, 0),
      soldiers: clampInt(o.soldiers, 0, 99, 0),
      guards: clampInt(o.guards, 0, 99, 0),
      defense: clampInt(o.defense, 0, 999, 0),
      week: clampInt(o.week, 0, 999, 1),
      season: o.season === 'summer' ? 'summer' : 'winter',
    },
    lastSfx: clampedLastSfx,
    showdown: clampedShowdown,
    audio: {
      muted: Boolean(a.muted),
      masterVolume: clampUnit(a.masterVolume, defaultAudio.masterVolume),
      sfxVolume: clampUnit(a.sfxVolume, defaultAudio.sfxVolume),
      ambientVolumes: {
        blizzard: clampUnit(av.blizzard, 0),
        hearth: clampUnit(av.hearth, 0),
        cavern: clampUnit(av.cavern, 0),
        war_drums: clampUnit(av.war_drums, 0),
        meadow: clampUnit(av.meadow, 0),
      },
      sfxCooldownSec: clampNumber(a.sfxCooldownSec, 0, 60, defaultAudio.sfxCooldownSec),
    },
  };
}

function splitRoom(
  room: RoomState,
  bannedUids: string[]
): { root: RoomRootDoc; subs: RoomSubcollections } {
  const {
    players,
    initiatives,
    bosses,
    bets,
    votes,
    history,
    activeToasts,
    ...rootRest
  } = room;

  return {
    root: {
      ...rootRest,
      bannedUids: Array.from(new Set(bannedUids.filter(Boolean))).slice(0, MAX_BANNED),
    },
    subs: {
      players: new Map(players.map((p) => [p.id, p])),
      initiatives: new Map(initiatives.map((i) => [i.ownerId, i])),
      bosses: new Map(bosses.map((b) => [b.id, b])),
      bets: new Map(bets.map((b) => [b.id, b])),
      votes: new Map(Object.entries(votes)),
      history: new Map(history.map((h) => [h.id, h])),
      toasts: new Map(activeToasts.map((t) => [t.id, t])),
    },
  };
}

function assembleRoom(root: RoomRootDoc, subs: RoomSubcollections): RoomState {
  const { bannedUids: _banned, ...roomRoot } = root;
  void _banned;

  const players = Array.from(subs.players.values()).sort((a, b) => a.id.localeCompare(b.id));
  const initiatives = Array.from(subs.initiatives.values()).sort((a, b) =>
    a.ownerId.localeCompare(b.ownerId)
  );
  const bosses = Array.from(subs.bosses.values()).sort((a, b) => a.id.localeCompare(b.id));
  const bets = Array.from(subs.bets.values()).sort(
    (a, b) => a.createdAt - b.createdAt || a.id.localeCompare(b.id)
  );
  const votes: Record<string, VoteBallot> = {};
  subs.votes.forEach((ballot, voterId) => {
    votes[voterId] = ballot;
  });
  const history = Array.from(subs.history.values()).sort(
    (a, b) => b.dateIso.localeCompare(a.dateIso) || b.id.localeCompare(a.id)
  );
  const activeToasts = Array.from(subs.toasts.values()).sort(
    (a, b) => a.at - b.at || a.id.localeCompare(b.id)
  );

  return {
    ...roomRoot,
    players,
    initiatives,
    bosses,
    bets,
    votes,
    history,
    activeToasts,
  };
}

function createEmptySubcollections(): RoomSubcollections {
  return {
    players: new Map(),
    initiatives: new Map(),
    bosses: new Map(),
    bets: new Map(),
    votes: new Map(),
    history: new Map(),
    toasts: new Map(),
  };
}

function roomStorageKey(roomCode: string): string {
  return `${ROOM_STORAGE_PREFIX}${roomCode}`;
}

export function shouldUseCloudMode(preferLocal = false): boolean {
  return (
    !preferLocal &&
    isFirebaseConfigured &&
    firestoreDb !== null &&
    firebaseAuth?.currentUser !== null &&
    firebaseAuth?.currentUser !== undefined
  );
}

/**
 * Generates a cryptographically strong Frosthaven room code like `FH-K7P9M2`.
 */
export function generateRoomCode(): string {
  const bytes = new Uint8Array(6);
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i += 1) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  let suffix = '';
  for (let i = 0; i < bytes.length; i += 1) {
    suffix += ROOM_CODE_ALPHABET[bytes[i] % ROOM_CODE_ALPHABET.length];
  }
  return `FH-${suffix}`;
}

/**
 * Normalizes user-entered room codes (or pasted join URLs) to uppercase `[A-Z0-9-]` (max 16 chars).
 */
export function normalizeRoomCode(code: string): string {
  const trimmed = code.trim();
  const urlMatch = trimmed.match(/\/room\/([^/?#]+)/i);
  let raw = trimmed;
  if (urlMatch?.[1]) {
    try {
      raw = decodeURIComponent(urlMatch[1]);
    } catch {
      raw = urlMatch[1];
    }
  }
  const cleaned = raw
    .toUpperCase()
    .replace(/[\s_]+/g, '-')
    .replace(/[^A-Z0-9-]/g, '')
    .replace(/-{2,}/g, '-')
    .replace(/^-+|-+$/g, '');
  const missingHyphen = cleaned.match(/^FH([23456789ABCDEFGHJKLMNPQRSTUVWXYZ]{6})$/);
  if (missingHyphen) {
    return `FH-${missingHyphen[1]}`;
  }
  return cleaned.slice(0, 16);
}

/**
 * Canonicalizes join codes for cloud or local lookup (inserts missing `FH-` prefix for 6-char cloud suffixes).
 */
export function canonicalizeJoinCode(raw: string, cloudMode: boolean): string {
  const normalized = normalizeRoomCode(raw);
  if (cloudMode && /^[23456789ABCDEFGHJKLMNPQRSTUVWXYZ]{6}$/.test(normalized)) {
    return `FH-${normalized}`;
  }
  return normalized;
}

function assertValidRoomCode(code: string, cloudMode: boolean): string {
  const normalized = canonicalizeJoinCode(code, cloudMode);
  const pattern = cloudMode ? CLOUD_ROOM_CODE_RE : /^[A-Z0-9-]{4,16}$/;
  if (!pattern.test(normalized)) {
    throw new Error(
      cloudMode
        ? `Invalid Cloud room code "${code}". Expected format FH-XXXXXX (e.g. FH-K7P9M2).`
        : `Invalid room code "${code}". Use 4–16 letters, numbers, or hyphens (e.g. FH-K7P9M2).`
    );
  }
  return normalized;
}

function readLocalRoom(roomCode: string): RoomState | null {
  if (typeof window === 'undefined' || !window.localStorage) return null;
  try {
    const raw = window.localStorage.getItem(roomStorageKey(roomCode));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as RoomState;
    if (!parsed || typeof parsed !== 'object' || !parsed.roomCode) return null;
    return parsed;
  } catch {
    return null;
  }
}

function writeLocalRoom(room: RoomState, minUpdatedAt = 0): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  const clean = stripUndefined(clampRoomBounds(room, minUpdatedAt));
  window.localStorage.setItem(roomStorageKey(clean.roomCode), JSON.stringify(clean));
  const payload: BroadcastPayload = {
    type: 'room_updated',
    roomCode: clean.roomCode,
    room: clean,
    updatedAt: clean.updatedAt,
  };
  getBroadcastChannel()?.postMessage(payload);
  notifyLocalListeners(clean.roomCode, clean);
}

function toSafeError(err: unknown): Error {
  return err instanceof Error ? err : new Error(String(err));
}

function hasFirebaseErrorCode(err: unknown): boolean {
  return (
    Boolean(err) &&
    typeof err === 'object' &&
    typeof (err as { code?: unknown }).code === 'string' &&
    (err as { code: string }).code.length > 0
  );
}

function captureFirestoreError(
  err: unknown,
  op: OperationType,
  path: string
): Error {
  if (!hasFirebaseErrorCode(err)) {
    return toSafeError(err);
  }
  try {
    handleFirestoreError(err, op, path);
  } catch (wrapped) {
    return toSafeError(wrapped);
  }
  return toSafeError(err);
}

async function fetchCloudRoom(code: string): Promise<RoomState | null> {
  if (!firestoreDb) return null;
  const db = firestoreDb;
  const rootRef = doc(db, 'rooms', code);
  const rootSnap = await getDoc(rootRef);
  if (!rootSnap.exists()) {
    cloudBannedUidsCache.delete(code);
    return null;
  }

  const root = rootSnap.data() as RoomRootDoc;
  const banned = Array.isArray(root.bannedUids) ? root.bannedUids : [];
  cloudBannedUidsCache.set(code, banned);

  const authUid = firebaseAuth?.currentUser?.uid;
  const subs = createEmptySubcollections();

  if (authUid && root.memberUids.includes(authUid)) {
    const snaps = await Promise.all(
      SUBCOLLECTION_NAMES.map((name) =>
        getDocs(query(collection(db, 'rooms', code, name), limit(SUBCOLLECTION_LIMITS[name])))
      )
    );
    SUBCOLLECTION_NAMES.forEach((name, idx) => {
      snaps[idx].forEach((d) => {
        (subs[name] as Map<string, unknown>).set(d.id, d.data());
      });
    });
  }

  return assembleRoom(root, subs);
}

async function commitSubcollectionsBatch(
  code: string,
  room: RoomState,
  bannedUids: string[]
): Promise<void> {
  if (!firestoreDb) return;
  const db = firestoreDb;
  const { subs } = splitRoom(room, bannedUids);
  const ops: { subName: SubcollectionName; docId: string; data: unknown }[] = [];

  for (const name of SUBCOLLECTION_NAMES) {
    const map = subs[name] as Map<string, unknown>;
    map.forEach((val, id) => {
      ops.push({ subName: name, docId: id, data: val });
    });
  }

  const MAX_BATCH_OPS = 440;
  for (let i = 0; i < ops.length; i += MAX_BATCH_OPS) {
    const batch = writeBatch(db);
    const slice = ops.slice(i, i + MAX_BATCH_OPS);
    for (const op of slice) {
      batch.set(
        doc(db, 'rooms', code, op.subName, op.docId),
        op.data as Record<string, unknown>
      );
    }
    await batch.commit();
  }
}

interface SubcollectionOp {
  kind: 'set' | 'delete';
  subName: SubcollectionName;
  docId: string;
  data?: Record<string, unknown>;
}

function computeSubcollectionDiff(
  prev: RoomState,
  next: RoomState,
  bannedUids: string[]
): { nextRoot: RoomRootDoc; ops: SubcollectionOp[]; touchedSubs: SubcollectionName[] } {
  const nextSplit = splitRoom(next, bannedUids);
  const prevSplit = splitRoom(prev, bannedUids);
  const ops: SubcollectionOp[] = [];
  const touched = new Set<SubcollectionName>();

  for (const name of SUBCOLLECTION_NAMES) {
    const nextMap = nextSplit.subs[name] as Map<string, unknown>;
    const prevMap = prevSplit.subs[name] as Map<string, unknown>;

    nextMap.forEach((val, id) => {
      const oldVal = prevMap.get(id);
      if (!oldVal || JSON.stringify(oldVal) !== JSON.stringify(val)) {
        ops.push({
          kind: 'set',
          subName: name,
          docId: id,
          data: val as Record<string, unknown>,
        });
        touched.add(name);
      }
    });

    prevMap.forEach((_val, id) => {
      if (!nextMap.has(id)) {
        ops.push({ kind: 'delete', subName: name, docId: id });
        touched.add(name);
      }
    });
  }

  return {
    nextRoot: nextSplit.root,
    ops,
    touchedSubs: Array.from(touched),
  };
}

/**
 * Subscribes to real-time updates for a room in Cloud (root + 7 bounded subcollections) or Local Live-Sync mode.
 */
export function subscribeRoom(
  roomCode: string,
  onData: (room: RoomState | null, mode: RoomSyncMode) => void,
  onError?: (err: Error) => void,
  preferLocal = false
): Unsubscribe {
  const cloud = shouldUseCloudMode(preferLocal);
  let code: string;
  try {
    code = assertValidRoomCode(roomCode, cloud);
  } catch (err) {
    onError?.(toSafeError(err));
    return () => {
      /* no-op */
    };
  }

  if (cloud && firestoreDb) {
    const db = firestoreDb;
    const rootPath = `rooms/${code}`;
    const rootRef = doc(db, 'rooms', code);

    let disposed = false;
    let currentRoot: RoomRootDoc | null | undefined = undefined;
    const subs = createEmptySubcollections();
    const loadedSubs = new Set<SubcollectionName>();
    let subsAttached = false;
    let subUnsubs: Unsubscribe[] = [];

    const emit = () => {
      if (disposed || currentRoot === undefined) return;
      if (currentRoot === null) {
        cloudRoomCache.delete(code);
        cloudBannedUidsCache.delete(code);
        onData(null, 'cloud');
        return;
      }
      if (subsAttached && loadedSubs.size < SUBCOLLECTION_NAMES.length) {
        return;
      }
      cloudBannedUidsCache.set(
        code,
        Array.isArray(currentRoot.bannedUids) ? currentRoot.bannedUids : []
      );
      const assembled = assembleRoom(currentRoot, subs);
      const cached = cloudRoomCache.get(code);
      if (!cached || assembled.version >= cached.version) {
        cloudRoomCache.set(code, assembled);
      }
      onData(assembled, 'cloud');
    };

    const detachSubs = () => {
      subUnsubs.forEach((unsub) => unsub());
      subUnsubs = [];
      loadedSubs.clear();
      subsAttached = false;
    };

    const attachSubs = () => {
      if (subUnsubs.length > 0) return;
      subsAttached = true;
      subUnsubs = SUBCOLLECTION_NAMES.map((name) =>
        onSnapshot(
          query(collection(db, 'rooms', code, name), limit(SUBCOLLECTION_LIMITS[name])),
          (colSnap) => {
            const target = subs[name] as Map<string, unknown>;
            target.clear();
            colSnap.forEach((d) => {
              target.set(d.id, d.data());
            });
            loadedSubs.add(name);
            emit();
          },
          (err) => {
            const structured = captureFirestoreError(err, OperationType.LIST, `${rootPath}/${name}`);
            onError?.(structured);
          }
        )
      );
    };

    const rootUnsub = onSnapshot(
      rootRef,
      (snap) => {
        if (!snap.exists()) {
          currentRoot = null;
          detachSubs();
          emit();
          return;
        }
        const root = snap.data() as RoomRootDoc;
        currentRoot = root;
        const authUid = firebaseAuth?.currentUser?.uid;
        if (authUid && root.memberUids.includes(authUid)) {
          attachSubs();
        } else {
          detachSubs();
        }
        emit();
      },
      (err) => {
        const structured = captureFirestoreError(err, OperationType.GET, rootPath);
        onError?.(structured);
      }
    );

    return () => {
      disposed = true;
      rootUnsub();
      detachSubs();
    };
  }

  // Local Live-Sync mode: localStorage + BroadcastChannel + storage fallback + in-tab set.
  getBroadcastChannel();
  let set = localListeners.get(code);
  if (!set) {
    set = new Set();
    localListeners.set(code, set);
  }
  set.add(onData);

  const onStorage = (ev: StorageEvent) => {
    if (ev.key !== roomStorageKey(code)) return;
    if (!ev.newValue) {
      onData(null, 'local');
      return;
    }
    try {
      onData(JSON.parse(ev.newValue) as RoomState, 'local');
    } catch (err) {
      onError?.(toSafeError(err));
    }
  };

  if (typeof window !== 'undefined') {
    window.addEventListener('storage', onStorage);
  }

  try {
    onData(readLocalRoom(code), 'local');
  } catch (err) {
    onError?.(toSafeError(err));
  }

  return () => {
    const currentSet = localListeners.get(code);
    if (currentSet) {
      currentSet.delete(onData);
      if (currentSet.size === 0) {
        localListeners.delete(code);
      }
    }
    if (typeof window !== 'undefined') {
      window.removeEventListener('storage', onStorage);
    }
  };
}

/**
 * Atomically creates a new room (root + initial subcollections) or opens/joins an existing one.
 */
export async function createOrOpenRoom(
  roomCode: string,
  hostUid: string,
  preferLocal = false
): Promise<{ room: RoomState; mode: RoomSyncMode; created: boolean }> {
  const cloud = shouldUseCloudMode(preferLocal);
  const code = assertValidRoomCode(roomCode, cloud);

  if (cloud && firestoreDb && firebaseAuth?.currentUser) {
    const db = firestoreDb;
    const authUid = firebaseAuth.currentUser.uid;
    const path = `rooms/${code}`;
    const ref = doc(db, 'rooms', code);

    let existingSnap;
    try {
      existingSnap = await getDoc(ref);
    } catch (err) {
      throw captureFirestoreError(err, OperationType.GET, path);
    }

    if (existingSnap.exists()) {
      const existingRoot = existingSnap.data() as RoomRootDoc;
      if (!existingRoot.memberUids.includes(authUid)) {
        await joinRoom(code, authUid, false);
      }
      let full: RoomState | null;
      try {
        full = await fetchCloudRoom(code);
      } catch (err) {
        throw captureFirestoreError(err, OperationType.GET, path);
      }
      if (!full) {
        throw new Error(`Room ${code} could not be loaded after opening.`);
      }
      cloudRoomCache.set(code, full);
      saveRecentRoom(code, full.scenarioTitle, 'cloud');
      return { room: full, mode: 'cloud', created: false };
    }

    const fresh = stripUndefined(
      clampRoomBounds({
        ...createDefaultRoom(code, authUid),
        hostUid: authUid,
        memberUids: [authUid],
        version: 1,
        updatedAt: Math.floor(Date.now()),
      })
    );
    const { root: rootDoc } = splitRoom(fresh, []);

    try {
      await setDoc(ref, rootDoc);
    } catch (err) {
      throw captureFirestoreError(err, OperationType.CREATE, path);
    }

    try {
      await commitSubcollectionsBatch(code, fresh, []);
    } catch (err) {
      await deleteDoc(ref).catch(() => {
        /* best-effort rollback to avoid orphaned empty room */
      });
      throw captureFirestoreError(err, OperationType.CREATE, `${path}/subcollections`);
    }

    cloudRoomCache.set(code, fresh);
    cloudBannedUidsCache.set(code, []);
    saveRecentRoom(code, fresh.scenarioTitle, 'cloud');
    return { room: fresh, mode: 'cloud', created: true };
  }

  // Local Live-Sync mode.
  const existing = readLocalRoom(code);
  if (existing) {
    saveRecentRoom(code, existing.scenarioTitle, 'local');
    return { room: existing, mode: 'local', created: false };
  }

  const effectiveUid = hostUid || 'local-host';
  const fresh = stripUndefined(
    clampRoomBounds({
      ...createDefaultRoom(code, effectiveUid),
      hostUid: effectiveUid,
      memberUids: [effectiveUid],
      version: 1,
      updatedAt: Math.floor(Date.now()),
    })
  );
  writeLocalRoom(fresh);
  saveRecentRoom(code, fresh.scenarioTitle, 'local');
  return { room: fresh, mode: 'local', created: true };
}

/**
 * Atomically joins an existing room by appending only the caller's UID to `memberUids` and updating `updatedAt`.
 */
export async function joinRoom(
  roomCode: string,
  uid: string,
  preferLocal = false
): Promise<{ room: RoomState | null; mode: RoomSyncMode }> {
  const cloud = shouldUseCloudMode(preferLocal);
  const code = assertValidRoomCode(roomCode, cloud);

  if (cloud && firestoreDb && firebaseAuth?.currentUser) {
    const db = firestoreDb;
    const authUid = firebaseAuth.currentUser.uid;
    const path = `rooms/${code}`;
    const ref = doc(db, 'rooms', code);

    try {
      const exists = await runTransaction(db, async (tx) => {
        const snap = await tx.get(ref);
        if (!snap.exists()) {
          return false;
        }
        const existing = snap.data() as RoomRootDoc;
        if (Array.isArray(existing.bannedUids) && existing.bannedUids.includes(authUid)) {
          throw new Error(`You have been removed from room ${code} by the host.`);
        }
        if (existing.memberUids.includes(authUid)) {
          return true;
        }
        if (existing.memberUids.length >= MAX_MEMBERS) {
          throw new Error(`Room ${code} is full (maximum ${MAX_MEMBERS} connected devices).`);
        }
        const nextUpdatedAt = Math.max(existing.updatedAt ?? 0, Math.floor(Date.now()));
        // Matches firestore.rules strict append-only join branch.
        tx.update(ref, {
          memberUids: [...existing.memberUids, authUid],
          updatedAt: nextUpdatedAt,
        });
        return true;
      });

      if (!exists) {
        return { room: null, mode: 'cloud' };
      }

      const full = await fetchCloudRoom(code);
      if (full) {
        cloudRoomCache.set(code, full);
        saveRecentRoom(code, full.scenarioTitle, 'cloud');
      }
      return { room: full, mode: 'cloud' };
    } catch (err) {
      throw captureFirestoreError(err, OperationType.UPDATE, path);
    }
  }

  // Local Live-Sync mode.
  const existing = readLocalRoom(code);
  if (!existing) {
    return { room: null, mode: 'local' };
  }
  const effectiveUid = uid || 'local-guest';
  if (!existing.memberUids.includes(effectiveUid) && existing.memberUids.length < MAX_MEMBERS) {
    const updated: RoomState = {
      ...existing,
      memberUids: [...existing.memberUids, effectiveUid],
      updatedAt: Math.max(existing.updatedAt ?? 0, Math.floor(Date.now())),
    };
    writeLocalRoom(updated, existing.updatedAt ?? 0);
    saveRecentRoom(code, updated.scenarioTitle, 'local');
    return { room: updated, mode: 'local' };
  }
  saveRecentRoom(code, existing.scenarioTitle, 'local');
  return { room: existing, mode: 'local' };
}

/**
 * Host-only: removes a non-host member from `memberUids` and adds them to `bannedUids`.
 */
export async function kickMember(roomCode: string, targetUid: string): Promise<void> {
  if (!shouldUseCloudMode(false) || !firestoreDb || !firebaseAuth?.currentUser) return;
  const code = assertValidRoomCode(roomCode, true);
  const path = `rooms/${code}`;
  const ref = doc(firestoreDb, 'rooms', code);

  try {
    await runTransaction(firestoreDb, async (tx) => {
      const snap = await tx.get(ref);
      if (!snap.exists()) return;
      const existing = snap.data() as RoomRootDoc;
      if (existing.hostUid !== firebaseAuth!.currentUser!.uid) {
        throw new Error('Only the room host can remove members.');
      }
      if (targetUid === existing.hostUid || !existing.memberUids.includes(targetUid)) {
        return;
      }
      const nextMembers = existing.memberUids.filter((u) => u !== targetUid);
      const currentBanned = Array.isArray(existing.bannedUids) ? existing.bannedUids : [];
      const nextBanned = currentBanned.includes(targetUid)
        ? currentBanned
        : [...currentBanned, targetUid].slice(0, MAX_BANNED);
      tx.update(ref, {
        memberUids: nextMembers,
        bannedUids: nextBanned,
        updatedAt: Math.max(existing.updatedAt ?? 0, Math.floor(Date.now())),
      });
      cloudBannedUidsCache.set(code, nextBanned);
    });
  } catch (err) {
    throw captureFirestoreError(err, OperationType.UPDATE, path);
  }
}

/**
 * Non-host self-leave helper removing only the caller's UID from `memberUids`.
 */
export async function leaveCloudRoom(roomCode: string, uid: string): Promise<void> {
  if (!shouldUseCloudMode(false) || !firestoreDb || !firebaseAuth?.currentUser) return;
  const code = assertValidRoomCode(roomCode, true);
  const path = `rooms/${code}`;
  const ref = doc(firestoreDb, 'rooms', code);

  try {
    await runTransaction(firestoreDb, async (tx) => {
      const snap = await tx.get(ref);
      if (!snap.exists()) return;
      const existing = snap.data() as RoomRootDoc;
      if (uid === existing.hostUid || !existing.memberUids.includes(uid)) {
        return;
      }
      tx.update(ref, {
        memberUids: existing.memberUids.filter((u) => u !== uid),
        updatedAt: Math.max(existing.updatedAt ?? 0, Math.floor(Date.now())),
      });
    });
    cloudRoomCache.delete(code);
    cloudBannedUidsCache.delete(code);
  } catch (err) {
    throw captureFirestoreError(err, OperationType.UPDATE, path);
  }
}

/**
 * Atomically mutates a room state: serialized per-room FIFO queue + Firestore runTransaction
 * reading authoritative live root fields (hostUid, roomCode, memberUids, bannedUids, version, updatedAt).
 */
export async function mutateRoom(
  roomCode: string,
  mutator: (prev: RoomState) => RoomState,
  preferLocal = false
): Promise<RoomState> {
  const cloud = shouldUseCloudMode(preferLocal);
  const code = assertValidRoomCode(roomCode, cloud);

  if (cloud && firestoreDb && firebaseAuth?.currentUser) {
    const db = firestoreDb;
    const rootPath = `rooms/${code}`;
    const rootRef = doc(db, 'rooms', code);

    return enqueueRoomWrite(code, async () => {
      let lastErr: unknown;
      let lastTouchedSubs: SubcollectionName[] = [];

      for (let attempt = 0; attempt < 3; attempt += 1) {
        try {
          const prev =
            attempt === 0 && cloudRoomCache.has(code)
              ? cloudRoomCache.get(code)!
              : await fetchCloudRoom(code);

          if (!prev) {
            throw new Error(`Room ${code} does not exist.`);
          }

          let didWrite = false;
          let txBannedUids: string[] = cloudBannedUidsCache.get(code) ?? [];

          const nextState = await runTransaction(db, async (tx) => {
            const rootSnap = await tx.get(rootRef);
            if (!rootSnap.exists()) {
              throw new Error(`Room ${code} does not exist.`);
            }

            const liveRoot = rootSnap.data() as RoomRootDoc;
            const liveBanned = Array.isArray(liveRoot.bannedUids) ? liveRoot.bannedUids : [];
            txBannedUids = liveBanned;

            // If another device bumped version since prev was loaded, refresh subcollections & retry.
            if (liveRoot.version !== prev.version) {
              throw new VersionStaleError();
            }

            const liveBase: RoomState = {
              ...prev,
              roomCode: liveRoot.roomCode,
              hostUid: liveRoot.hostUid,
              memberUids: liveRoot.memberUids,
              version: liveRoot.version,
              updatedAt: liveRoot.updatedAt,
            };

            const proposed = mutator(liveBase);
            if (proposed === liveBase) {
              didWrite = false;
              return liveBase;
            }

            const nextUpdatedAt = Math.max(liveRoot.updatedAt ?? 0, Math.floor(Date.now()));
            const finalized = stripUndefined(
              clampRoomBounds(
                {
                  ...proposed,
                  roomCode: liveRoot.roomCode,
                  hostUid: liveRoot.hostUid,
                  memberUids: liveRoot.memberUids,
                  version: clampInt(liveRoot.version, 1, MAX_VERSION - 1, 1) + 1,
                  updatedAt: nextUpdatedAt,
                },
                liveRoot.updatedAt ?? 0
              )
            );

            const { nextRoot, ops, touchedSubs } = computeSubcollectionDiff(
              liveBase,
              finalized,
              liveBanned
            );
            lastTouchedSubs = touchedSubs;
            didWrite = true;

            tx.set(rootRef, nextRoot);
            for (const op of ops) {
              const ref = doc(db, 'rooms', code, op.subName, op.docId);
              if (op.kind === 'set' && op.data) {
                tx.set(ref, op.data);
              } else {
                tx.delete(ref);
              }
            }
            return finalized;
          });

          cloudRoomCache.set(code, nextState);
          cloudBannedUidsCache.set(code, txBannedUids);
          if (didWrite) {
            saveRecentRoom(code, nextState.scenarioTitle, 'cloud');
          }
          return nextState;
        } catch (err) {
          lastErr = err;
          cloudRoomCache.delete(code);
          const errCode =
            err && typeof err === 'object' && typeof (err as { code?: unknown }).code === 'string'
              ? (err as { code: string }).code
              : '';
          const retryable =
            err instanceof VersionStaleError ||
            errCode === 'aborted' ||
            errCode === 'failed-precondition';
          if (!retryable || attempt === 2) {
            break;
          }
        }
      }

      const diagPath =
        lastTouchedSubs.length > 0
          ? `${rootPath} (+${lastTouchedSubs.join(',')})`
          : rootPath;
      throw captureFirestoreError(lastErr, OperationType.UPDATE, diagPath);
    });
  }

  // Local Live-Sync mode.
  const prev = readLocalRoom(code);
  if (!prev) {
    throw new Error(`Local room ${code} does not exist.`);
  }
  const proposed = mutator(prev);
  if (proposed === prev) {
    return prev;
  }
  const finalized = stripUndefined(
    clampRoomBounds(
      {
        ...proposed,
        roomCode: prev.roomCode,
        hostUid: prev.hostUid,
        memberUids: prev.memberUids,
        version: clampInt(prev.version, 1, MAX_VERSION - 1, 1) + 1,
        updatedAt: Math.max(prev.updatedAt ?? 0, Math.floor(Date.now())),
      },
      prev.updatedAt ?? 0
    )
  );
  writeLocalRoom(finalized, prev.updatedAt ?? 0);
  saveRecentRoom(code, finalized.scenarioTitle, 'local');
  return finalized;
}

/**
 * Serializes a room snapshot as portable JSON for backup or device transfer.
 */
export function exportRoomJson(room: RoomState): string {
  return JSON.stringify(stripUndefined(clampRoomBounds(room)), null, 2);
}

/**
 * Parses and normalizes an exported Frosthaven War Room JSON snapshot.
 */
export function importRoomJson(jsonText: string): RoomState {
  let parsed: unknown;
  try {
    parsed = JSON.parse(jsonText);
  } catch {
    throw new Error('Could not parse JSON backup file.');
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error('Invalid room backup: expected a JSON object.');
  }

  const raw = parsed as Partial<RoomState>;
  const rawCode = typeof raw.roomCode === 'string' ? normalizeRoomCode(raw.roomCode) : '';
  const validCode = CLOUD_ROOM_CODE_RE.test(rawCode) ? rawCode : generateRoomCode();
  const base = createDefaultRoom(
    validCode,
    typeof raw.hostUid === 'string' && raw.hostUid.trim() ? raw.hostUid : 'local-host'
  );

  const defaultOutpost = createDefaultOutpost();
  const defaultAudio = createDefaultAudioSettings();

  const mergedMembers = Array.isArray(raw.memberUids) && raw.memberUids.length > 0
    ? Array.from(new Set([base.hostUid, ...raw.memberUids.filter(Boolean)]))
    : base.memberUids;

  const merged: RoomState = {
    ...base,
    ...raw,
    roomCode: validCode,
    hostUid: base.hostUid,
    memberUids: mergedMembers,
    elements: {
      ...createDefaultElements(),
      ...(raw.elements && typeof raw.elements === 'object' ? raw.elements : {}),
    },
    outpost: {
      ...defaultOutpost,
      ...(raw.outpost && typeof raw.outpost === 'object' ? raw.outpost : {}),
      herbs: {
        ...defaultOutpost.herbs,
        ...(raw.outpost?.herbs && typeof raw.outpost.herbs === 'object'
          ? raw.outpost.herbs
          : {}),
      },
    },
    audio: {
      ...defaultAudio,
      ...(raw.audio && typeof raw.audio === 'object' ? raw.audio : {}),
      ambientVolumes: {
        ...defaultAudio.ambientVolumes,
        ...(raw.audio?.ambientVolumes && typeof raw.audio.ambientVolumes === 'object'
          ? raw.audio.ambientVolumes
          : {}),
      },
    },
    players: Array.isArray(raw.players) ? raw.players : base.players,
    initiatives: Array.isArray(raw.initiatives) ? raw.initiatives : base.initiatives,
    bosses: Array.isArray(raw.bosses) ? raw.bosses : base.bosses,
    bets: Array.isArray(raw.bets) ? raw.bets : [],
    votes: raw.votes && typeof raw.votes === 'object' && !Array.isArray(raw.votes)
      ? raw.votes
      : {},
    history: Array.isArray(raw.history) ? raw.history : [],
    activeToasts: Array.isArray(raw.activeToasts) ? raw.activeToasts : [],
    lastSfx: raw.lastSfx ?? null,
    showdown:
      raw.showdown && typeof raw.showdown === 'object' ? raw.showdown : base.showdown,
    updatedAt: Math.floor(Date.now()),
    version: clampInt(raw.version, 1, MAX_VERSION, 1),
  };

  return stripUndefined(clampRoomBounds(merged));
}

export function getRecentRooms(): RecentRoom[] {
  if (typeof window === 'undefined' || !window.localStorage) return [];
  try {
    const raw = window.localStorage.getItem(RECENT_ROOMS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (item): item is RecentRoom =>
          Boolean(item) &&
          typeof item.roomCode === 'string' &&
          typeof item.scenarioTitle === 'string' &&
          typeof item.lastVisitedAt === 'number'
      )
      .sort((a, b) => b.lastVisitedAt - a.lastVisitedAt)
      .slice(0, MAX_RECENT_ROOMS);
  } catch {
    return [];
  }
}

export function saveRecentRoom(
  roomCode: string,
  scenarioTitle: string,
  mode?: RoomSyncMode
): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  const code = normalizeRoomCode(roomCode);
  if (!code) return;
  try {
    const existing = getRecentRooms().filter((r) => r.roomCode !== code);
    const next: RecentRoom[] = [
      {
        roomCode: code,
        scenarioTitle: scenarioTitle.trim() || 'Untitled Scenario',
        lastVisitedAt: Math.floor(Date.now()),
        ...(mode ? { mode } : {}),
      },
      ...existing,
    ].slice(0, MAX_RECENT_ROOMS);
    window.localStorage.setItem(RECENT_ROOMS_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage quota errors for recent-rooms convenience cache.
  }
}

export function deleteLocalRoom(roomCode: string): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  const code = normalizeRoomCode(roomCode);
  if (!code) return;
  window.localStorage.removeItem(roomStorageKey(code));
  cloudRoomCache.delete(code);
  cloudBannedUidsCache.delete(code);
  try {
    const remaining = getRecentRooms().filter((r) => r.roomCode !== code);
    window.localStorage.setItem(RECENT_ROOMS_KEY, JSON.stringify(remaining));
  } catch {
    // Ignore storage errors when pruning recent list.
  }
  const payload: BroadcastPayload = {
    type: 'room_deleted',
    roomCode: code,
    updatedAt: Math.floor(Date.now()),
  };
  getBroadcastChannel()?.postMessage(payload);
  notifyLocalListeners(code, null);
}
