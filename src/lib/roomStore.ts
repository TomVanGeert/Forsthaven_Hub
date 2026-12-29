import {
  doc,
  onSnapshot,
  runTransaction,
  type Unsubscribe,
} from 'firebase/firestore';
import type { RoomState } from '../types/room';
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

const ROOM_STORAGE_PREFIX = 'frosthaven:room:';
const RECENT_ROOMS_KEY = 'frosthaven:recent-rooms';
const BROADCAST_CHANNEL_NAME = 'frosthaven-war-room';
const MAX_RECENT_ROOMS = 8;
const MAX_MEMBERS = 16;
const MAX_TOASTS = 20;
const MAX_BETS = 120;
const MAX_HISTORY = 200;
const MAX_VOTES = 20;
const MAX_VERSION = 100000000;
const MAX_EPOCH_MS = 9999999999999;
const ROOM_CODE_ALPHABET = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';

type BroadcastPayload = {
  type: 'room_updated' | 'room_deleted';
  roomCode: string;
  room?: RoomState;
  updatedAt: number;
};

type LocalListener = (room: RoomState | null, mode: RoomSyncMode) => void;

const localListeners = new Map<string, Set<LocalListener>>();
let sharedChannel: BroadcastChannel | null = null;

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

function clampRoomBounds(room: RoomState): RoomState {
  const defaultOutpost = createDefaultOutpost();
  const defaultAudio = createDefaultAudioSettings();
  const o = room.outpost ?? defaultOutpost;
  const h = o.herbs ?? defaultOutpost.herbs;
  const a = room.audio ?? defaultAudio;
  const av = a.ambientVolumes ?? defaultAudio.ambientVolumes;

  const voteEntries =
    room.votes && typeof room.votes === 'object' && !Array.isArray(room.votes)
      ? Object.entries(room.votes).slice(0, MAX_VOTES)
      : [];
  const clampedVotes: RoomState['votes'] = {};
  for (const [key, value] of voteEntries) {
    if (value !== undefined) {
      clampedVotes[key] = value;
    }
  }

  const sd = room.showdown ?? { kind: 'none' as const, startedAt: Date.now() };
  const clampedShowdown: RoomState['showdown'] = {
    kind: sd.kind,
    startedAt: clampInt(sd.startedAt, 0, MAX_EPOCH_MS, Math.floor(Date.now())),
    ...(sd.countdownEndAt !== undefined
      ? { countdownEndAt: clampInt(sd.countdownEndAt, 0, MAX_EPOCH_MS, 0) }
      : {}),
    ...(sd.winnerTitle !== undefined
      ? { winnerTitle: String(sd.winnerTitle).slice(0, 80) }
      : {}),
    ...(sd.winnerName !== undefined
      ? { winnerName: String(sd.winnerName).slice(0, 160) }
      : {}),
    ...(sd.failName !== undefined
      ? { failName: String(sd.failName).slice(0, 80) }
      : {}),
  };

  const clampedLastSfx: RoomState['lastSfx'] = room.lastSfx
    ? {
        id: String(room.lastSfx.id ?? '').slice(0, 64),
        sfxId: room.lastSfx.sfxId,
        triggeredBy: String(room.lastSfx.triggeredBy ?? '').slice(0, 60),
        at: clampInt(room.lastSfx.at, 0, MAX_EPOCH_MS, Math.floor(Date.now())),
      }
    : null;

  return {
    ...room,
    updatedAt: clampInt(room.updatedAt, 0, MAX_EPOCH_MS, Math.floor(Date.now())),
    version: clampInt(room.version, 1, MAX_VERSION, 1),
    scenarioNumber: clampInt(room.scenarioNumber, 0, 999, 1),
    scenarioTitle: String(room.scenarioTitle ?? '').slice(0, 160),
    round: clampInt(room.round, 0, 200, 1),
    players: Array.isArray(room.players) ? room.players.slice(0, 12) : [],
    initiatives: Array.isArray(room.initiatives) ? room.initiatives.slice(0, 32) : [],
    bosses: Array.isArray(room.bosses) ? room.bosses.slice(0, 32) : [],
    bets: Array.isArray(room.bets) ? room.bets.slice(-MAX_BETS) : [],
    votes: clampedVotes,
    // Prepend-ordered logs: keep newest entries when capping at MAX_HISTORY.
    history: Array.isArray(room.history) ? room.history.slice(0, MAX_HISTORY) : [],
    activeToasts: Array.isArray(room.activeToasts)
      ? room.activeToasts.slice(-MAX_TOASTS)
      : [],
    memberUids: Array.isArray(room.memberUids)
      ? Array.from(new Set(room.memberUids.filter(Boolean))).slice(0, MAX_MEMBERS)
      : [],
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
 * Generates a cryptographically strong Frosthaven room code like `FH-K7P9M2` (`^[A-Z0-9-]{8,16}$`).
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
 * Normalizes user-entered room codes to uppercase `[A-Z0-9-]` (max 16 chars).
 */
export function normalizeRoomCode(code: string): string {
  return code
    .trim()
    .toUpperCase()
    .replace(/[\s_]+/g, '-')
    .replace(/[^A-Z0-9-]/g, '')
    .replace(/-{2,}/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 16);
}

function assertValidRoomCode(code: string, cloudMode: boolean): string {
  const normalized = normalizeRoomCode(code);
  const pattern = cloudMode ? /^[A-Z0-9-]{8,16}$/ : /^[A-Z0-9-]{4,16}$/;
  if (!pattern.test(normalized)) {
    throw new Error(
      cloudMode
        ? `Invalid Cloud room code "${code}". Use 8–16 letters, numbers, or hyphens (e.g. FH-K7P9M2).`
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

function writeLocalRoom(room: RoomState): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  const clean = stripUndefined(clampRoomBounds(room));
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

function captureFirestoreError(
  err: unknown,
  op: OperationType,
  path: string
): Error {
  try {
    handleFirestoreError(err, op, path);
  } catch (wrapped) {
    return toSafeError(wrapped);
  }
  return toSafeError(err);
}

/**
 * Subscribes to real-time updates for a room in Cloud (Firestore) or Local Live-Sync mode.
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
    const path = `rooms/${code}`;
    const ref = doc(firestoreDb, 'rooms', code);
    return onSnapshot(
      ref,
      (snap) => {
        if (!snap.exists()) {
          onData(null, 'cloud');
          return;
        }
        onData(snap.data() as RoomState, 'cloud');
      },
      (err) => {
        const structured = captureFirestoreError(err, OperationType.GET, path);
        onError?.(structured);
      }
    );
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

  // Emit current snapshot immediately.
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
 * Atomically creates a new room or opens an existing one (auto-joining in Cloud mode).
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

    try {
      const result = await runTransaction(db, async (tx) => {
        const snap = await tx.get(ref);
        if (snap.exists()) {
          const existing = snap.data() as RoomState;
          if (!existing.memberUids.includes(authUid)) {
            if (existing.memberUids.length >= MAX_MEMBERS) {
              throw new Error(`Room ${code} is full (maximum ${MAX_MEMBERS} connected devices).`);
            }
            const nextMembers = [...existing.memberUids, authUid];
            const now = Math.floor(Date.now());
            // Matches firestore.rules strict append-only join branch.
            tx.update(ref, {
              memberUids: nextMembers,
              updatedAt: now,
            });
            return {
              room: { ...existing, memberUids: nextMembers, updatedAt: now },
              created: false,
            };
          }
          return { room: existing, created: false };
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
        tx.set(ref, fresh);
        return { room: fresh, created: true };
      });

      saveRecentRoom(code, result.room.scenarioTitle, 'cloud');
      return { room: result.room, mode: 'cloud', created: result.created };
    } catch (err) {
      throw captureFirestoreError(err, OperationType.WRITE, path);
    }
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
      const result = await runTransaction(db, async (tx) => {
        const snap = await tx.get(ref);
        if (!snap.exists()) {
          return null;
        }
        const existing = snap.data() as RoomState;
        if (existing.memberUids.includes(authUid)) {
          return existing;
        }
        if (existing.memberUids.length >= MAX_MEMBERS) {
          throw new Error(`Room ${code} is full (maximum ${MAX_MEMBERS} connected devices).`);
        }
        const nextMembers = [...existing.memberUids, authUid];
        const now = Math.floor(Date.now());
        // Matches firestore.rules strict append-only join branch.
        tx.update(ref, {
          memberUids: nextMembers,
          updatedAt: now,
        });
        return {
          ...existing,
          memberUids: nextMembers,
          updatedAt: now,
        };
      });

      if (result) {
        saveRecentRoom(code, result.scenarioTitle, 'cloud');
      }
      return { room: result, mode: 'cloud' };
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
      updatedAt: Math.floor(Date.now()),
    };
    writeLocalRoom(updated);
    saveRecentRoom(code, updated.scenarioTitle, 'local');
    return { room: updated, mode: 'local' };
  }
  saveRecentRoom(code, existing.scenarioTitle, 'local');
  return { room: existing, mode: 'local' };
}

/**
 * Atomically mutates a room state, removes undefined values, clamps bounds, bumps `version`, and sets `updatedAt`.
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
    const path = `rooms/${code}`;
    const ref = doc(db, 'rooms', code);

    try {
      let didWrite = false;
      const next = await runTransaction(db, async (tx) => {
        const snap = await tx.get(ref);
        if (!snap.exists()) {
          throw new Error(`Room ${code} does not exist.`);
        }
        const prev = snap.data() as RoomState;
        const proposed = mutator(prev);
        if (proposed === prev) {
          didWrite = false;
          return prev;
        }
        // Preserve immutable fields enforced by firestore.rules and strictly increment version by 1.
        const finalized = stripUndefined(
          clampRoomBounds({
            ...proposed,
            roomCode: prev.roomCode,
            hostUid: prev.hostUid,
            memberUids: prev.memberUids,
            version: clampInt(prev.version, 1, MAX_VERSION - 1, 1) + 1,
            updatedAt: Math.floor(Date.now()),
          })
        );
        didWrite = true;
        tx.set(ref, finalized);
        return finalized;
      });
      if (didWrite) {
        saveRecentRoom(code, next.scenarioTitle, 'cloud');
      }
      return next;
    } catch (err) {
      throw captureFirestoreError(err, OperationType.UPDATE, path);
    }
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
    clampRoomBounds({
      ...proposed,
      roomCode: prev.roomCode,
      hostUid: prev.hostUid,
      memberUids: prev.memberUids,
      version: clampInt(prev.version, 1, MAX_VERSION - 1, 1) + 1,
      updatedAt: Math.floor(Date.now()),
    })
  );
  writeLocalRoom(finalized);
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
  const validCode = /^[A-Z0-9-]{8,16}$/.test(rawCode) ? rawCode : generateRoomCode();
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
