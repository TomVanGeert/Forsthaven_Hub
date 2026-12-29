import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  ArrowLeft,
  Cloud,
  LogIn,
  Plus,
  RefreshCw,
  Smartphone,
  Wifi,
} from 'lucide-react';
import type {
  InitiativeEntry,
  Player,
  RoomState,
  TVThemeId,
  ToastEvent,
} from './types/room';
import { evaluateNewBadges } from './lib/badges';
import { uid } from './lib/constants';
import {
  completeRedirectSignIn,
  isFirebaseConfigured,
  isPopupFallbackError,
  signInWithGoogle,
  signInWithGoogleRedirect,
  signOutUser,
  subscribeAuth,
  type FirestoreErrorInfo,
} from './lib/firebase';
import {
  canonicalizeJoinCode,
  createOrOpenRoom,
  deleteLocalRoom,
  exportRoomJson,
  generateRoomCode,
  getRecentRooms,
  importRoomJson,
  joinRoom,
  mutateRoom,
  normalizeRoomCode,
  saveRecentRoom,
  subscribeRoom,
  type RecentRoom,
  type RoomSyncMode,
} from './lib/roomStore';
import { AtmosphereCanvas } from './components/AtmosphereCanvas';
import { FrosthavenCrest } from './components/Icons';
import { ErrorAlertCard, Lobby, type AppErrorDisplay } from './components/Lobby';
import { OnboardingWizard } from './components/OnboardingWizard';
import { PhoneView } from './components/phone/PhoneView';
import { QrModal } from './components/QrModal';
import { RosterEditor } from './components/RosterEditor';
import { TvView } from './components/tv/TvView';

type AppRole = 'tv' | 'phone';

interface ParsedRoute {
  roomCode: string | null;
  explicitRole: AppRole | null;
}

const PREFER_LOCAL_KEY = 'frosthaven:prefer-local';
const LOBBY_THEME_KEY = 'frosthaven:lobby-theme';
const ROLE_KEY_PREFIX = 'frosthaven:role:';
const ACTIVE_PLAYER_PREFIX = 'frosthaven:active-player:';
const ONBOARDED_PREFIX = 'frosthaven:onboarded:';
const VALID_THEMES: readonly TVThemeId[] = ['glacial', 'hearth', 'cartography', 'nightfall'];

function parseHashRoute(hash: string): ParsedRoute {
  const cleaned = hash.replace(/^#/, '') || '/';
  const [pathPart, queryPart = ''] = cleaned.split('?');
  const match = pathPart.match(/^\/?room\/([^/]+)/i);
  if (!match) {
    return { roomCode: null, explicitRole: null };
  }
  const normalized = normalizeRoomCode(decodeURIComponent(match[1]));
  if (!/^[A-Z0-9-]{4,16}$/.test(normalized)) {
    return { roomCode: null, explicitRole: null };
  }
  const params = new URLSearchParams(queryPart);
  const roleParam = params.get('role')?.toLowerCase();
  const explicitRole: AppRole | null =
    roleParam === 'phone' || roleParam === 'tv' ? roleParam : null;
  return { roomCode: normalized, explicitRole };
}

function buildRoomHash(roomCode: string, role?: AppRole): string {
  return role ? `#/room/${roomCode}?role=${role}` : `#/room/${roomCode}`;
}

function readStorage(key: string): string | null {
  try {
    return typeof window !== 'undefined' ? window.localStorage.getItem(key) : null;
  } catch {
    return null;
  }
}

function writeStorage(key: string, value: string): void {
  try {
    if (typeof window !== 'undefined') {
      window.localStorage.setItem(key, value);
    }
  } catch {
    // Ignore storage quota/privacy mode failures.
  }
}

function resolveInitialRole(roomCode: string, explicitRole: AppRole | null): AppRole {
  if (explicitRole) return explicitRole;
  const saved = readStorage(`${ROLE_KEY_PREFIX}${roomCode}`);
  if (saved === 'phone' || saved === 'tv') return saved;
  if (typeof window !== 'undefined' && window.innerWidth < 768) {
    return 'phone';
  }
  return 'tv';
}

function getOrCreateLocalUid(): string {
  const key = 'frosthaven:local-uid';
  const existing = readStorage(key);
  if (existing) return existing;
  const generated = uid('local');
  writeStorage(key, generated);
  return generated;
}

type ExtendedFirestoreErrorInfo = FirestoreErrorInfo & {
  code?: string;
  projectId?: string;
  databaseId?: string;
  clientIso?: string;
};

function extractRoomCodeFromPath(path: string | null | undefined): string | undefined {
  if (!path) return undefined;
  const match = path.match(/(?:^|\/)rooms\/([^/]+)/i);
  return match?.[1] ? match[1].toUpperCase() : undefined;
}

function describeOperation(operationType: string, path: string | null | undefined): string {
  const isSubcollections = Boolean(path && path.includes('/subcollections'));
  switch (operationType) {
    case 'get':
    case 'list':
      return 'Reading room';
    case 'create':
      return isSubcollections ? 'Setting up room data' : 'Creating room';
    case 'write':
      return 'Saving room';
    case 'update':
      return 'Updating room data';
    case 'delete':
      return 'Removing room data';
    default:
      return 'Syncing room';
  }
}

function parseErrorDisplay(err: unknown): AppErrorDisplay {
  const raw = err instanceof Error ? err.message : String(err);

  if (raw.startsWith('{') && raw.includes('"operationType"')) {
    try {
      const info = JSON.parse(raw) as ExtendedFirestoreErrorInfo;
      const code = typeof info.code === 'string' && info.code.trim() ? info.code.trim() : undefined;
      const path = typeof info.path === 'string' && info.path.trim() ? info.path.trim() : undefined;
      const roomCode = extractRoomCodeFromPath(path);
      const stepLabel = describeOperation(info.operationType, path);
      const errText = info.error || 'Unknown cloud error';
      const lowerText = `${code ?? ''} ${errText}`.toLowerCase();

      const detailsPayload: Record<string, unknown> = {
        ...(code ? { code } : {}),
        operationType: info.operationType,
        ...(path ? { path } : {}),
        ...(info.projectId ? { projectId: info.projectId } : {}),
        ...(info.databaseId ? { databaseId: info.databaseId } : {}),
        ...(info.authInfo?.userId ? { userId: info.authInfo.userId } : {}),
        ...(info.clientIso ? { clientIso: info.clientIso } : {}),
        error: errText,
      };
      const details = JSON.stringify(detailsPayload, null, 2);

      if (
        code === 'permission-denied' ||
        lowerText.includes('missing or insufficient permissions') ||
        lowerText.includes('permission denied')
      ) {
        const isRead = info.operationType === 'get' || info.operationType === 'list';
        return {
          title: roomCode
            ? isRead
              ? `Couldn't open room ${roomCode}`
              : `Couldn't save room ${roomCode}`
            : 'Cloud Sync access denied',
          message: `${stepLabel}${roomCode ? ` (${roomCode})` : ''} was denied by Cloud Sync permissions.`,
          hint: 'Make sure you are signed in with Google and that your device date & time are set automatically, then retry — or switch to Local Live-Sync so your group can keep playing right away.',
          details,
          code,
          path,
          isPermissionDenied: true,
        };
      }

      if (code === 'unauthenticated' || lowerText.includes('unauthenticated')) {
        return {
          title: 'Sign in required',
          message: `Your Google session needs to be refreshed before ${stepLabel.toLowerCase()}.`,
          hint: 'Sign in with Google again to reconnect Cloud Sync, or switch to Local Live-Sync.',
          details,
          code,
          path,
        };
      }

      if (
        code === 'unavailable' ||
        lowerText.includes('offline') ||
        lowerText.includes('network') ||
        lowerText.includes('failed to fetch')
      ) {
        return {
          title: 'Cloud Sync is temporarily unreachable',
          message: `${stepLabel}${roomCode ? ` (${roomCode})` : ''} couldn't reach Firebase right now.`,
          hint: 'Check your internet connection and retry, or switch to Local Live-Sync in this browser.',
          details,
          code,
          path,
        };
      }

      return {
        title: roomCode ? `Cloud Sync issue (${roomCode})` : 'Cloud Sync issue',
        message: `${stepLabel} failed: ${errText}`,
        hint: 'Try again in a moment, or switch to Local Live-Sync to keep playing.',
        details,
        code,
        path,
      };
    } catch {
      return {
        title: 'Something went wrong',
        message: raw,
      };
    }
  }

  const lowerRaw = raw.toLowerCase();
  if (lowerRaw.includes('offline') || lowerRaw.includes('network') || lowerRaw.includes('failed to fetch')) {
    return {
      title: 'Connection issue',
      message: raw,
      hint: 'Check your internet connection and try again, or switch to Local Live-Sync.',
      details: raw,
    };
  }
  if (lowerRaw.includes('not signed in') || lowerRaw.includes('unauthenticated')) {
    return {
      title: 'Sign in required',
      message: raw,
      hint: 'Sign in with Google again to continue in Cloud Sync, or switch to Local Live-Sync.',
      details: raw,
    };
  }
  return {
    title: 'Action could not be completed',
    message: raw,
  };
}

export function App(): React.ReactElement {
  const [route, setRoute] = useState<ParsedRoute>(() =>
    parseHashRoute(typeof window !== 'undefined' ? window.location.hash : ''),
  );
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState<boolean>(!isFirebaseConfigured);
  const [preferLocal, setPreferLocal] = useState<boolean>(
    () => readStorage(PREFER_LOCAL_KEY) === 'true',
  );
  const [lobbyTheme, setLobbyTheme] = useState<TVThemeId>(() => {
    const saved = readStorage(LOBBY_THEME_KEY) as TVThemeId | null;
    return saved && VALID_THEMES.includes(saved) ? saved : 'glacial';
  });

  const [role, setRole] = useState<AppRole>(() =>
    route.roomCode ? resolveInitialRole(route.roomCode, route.explicitRole) : 'tv',
  );
  const [room, setRoom] = useState<RoomState | null>(null);
  const [syncMode, setSyncMode] = useState<RoomSyncMode>(() =>
    isFirebaseConfigured && !preferLocal ? 'cloud' : 'local',
  );
  const [roomLoading, setRoomLoading] = useState<boolean>(false);
  const [joiningRoom, setJoiningRoom] = useState<boolean>(false);
  const [roomNotFound, setRoomNotFound] = useState<boolean>(false);

  const [activePlayerId, setActivePlayerIdState] = useState<string>('');
  const [qrOpen, setQrOpen] = useState<boolean>(false);
  const [rosterOpen, setRosterOpen] = useState<boolean>(false);
  const [onboardingRoomCode, setOnboardingRoomCode] = useState<string | null>(null);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [errorState, setErrorState] = useState<AppErrorDisplay | null>(null);
  const [recentRooms, setRecentRooms] = useState<RecentRoom[]>(() => getRecentRooms());

  const lastRetryRef = useRef<(() => void) | null>(null);

  const localUidRef = useRef<string>(getOrCreateLocalUid());
  const joinAttemptedRef = useRef<Set<string>>(new Set());

  const effectivePreferLocal = !isFirebaseConfigured || preferLocal;
  const needsCloudSignIn =
    Boolean(route.roomCode) && isFirebaseConfigured && !preferLocal && authReady && !user;
  const currentUid = !effectivePreferLocal && user ? user.uid : localUidRef.current;

  const refreshRecentRooms = useCallback(() => {
    setRecentRooms(getRecentRooms());
  }, []);

  // Auth subscription + complete mobile redirect sign-in once on mount
  useEffect(() => {
    let active = true;
    const unsubscribe = subscribeAuth((nextUser) => {
      if (!active) return;
      setUser(nextUser);
      setAuthReady(true);
    });

    if (isFirebaseConfigured) {
      completeRedirectSignIn()
        .then((redirectUser) => {
          if (!active || !redirectUser) return;
          setUser(redirectUser);
          setAuthReady(true);
        })
        .catch((err) => {
          if (!active) return;
          setErrorState(parseErrorDisplay(err));
        });
    }

    return () => {
      active = false;
      unsubscribe();
    };
  }, []);

  // Hash route listener
  useEffect(() => {
    const handleHashChange = () => {
      const next = parseHashRoute(window.location.hash);
      setRoute(next);
      setErrorState(null);
      setRoomNotFound(false);
      setJoiningRoom(false);
      if (next.roomCode) {
        const resolved = resolveInitialRole(next.roomCode, next.explicitRole);
        setRole(resolved);
        writeStorage(`${ROLE_KEY_PREFIX}${next.roomCode}`, resolved);
      } else {
        setQrOpen(false);
        setRosterOpen(false);
        setOnboardingRoomCode(null);
        refreshRecentRooms();
      }
    };
    window.addEventListener('hashchange', handleHashChange);
    return () => window.removeEventListener('hashchange', handleHashChange);
  }, [refreshRecentRooms]);

  // Keep document theme and surface synchronized across all 4 themes & phone dark lock
  // (sync phone dark lock immediately even before room finishes loading!)
  useEffect(() => {
    const activeTheme = room?.theme ?? lobbyTheme;
    document.documentElement.dataset.theme = activeTheme;
    document.documentElement.dataset.surface = route.roomCode && role === 'phone' ? 'phone' : 'tv';
  }, [room?.theme, lobbyTheme, route.roomCode, role]);

  // Sync lobby theme preference
  const handleSelectLobbyTheme = useCallback((nextTheme: TVThemeId) => {
    setLobbyTheme(nextTheme);
    writeStorage(LOBBY_THEME_KEY, nextTheme);
  }, []);

  // Toggle Local Live-Sync preference even when Firebase is configured
  const handleTogglePreferLocal = useCallback((nextPreferLocal: boolean) => {
    setPreferLocal(nextPreferLocal);
    writeStorage(PREFER_LOCAL_KEY, String(nextPreferLocal));
    setErrorState(null);
    setRoomNotFound(false);
    setJoiningRoom(false);
    joinAttemptedRef.current.clear();
  }, []);

  // Subscribe to active room when inside `#/room/<CODE>`
  useEffect(() => {
    const code = route.roomCode;
    if (!code) {
      setRoom(null);
      setRoomLoading(false);
      setJoiningRoom(false);
      setRoomNotFound(false);
      return;
    }

    if (isFirebaseConfigured && !preferLocal) {
      if (!authReady) {
        setRoomLoading(true);
        return;
      }
      if (!user) {
        setRoom(null);
        setRoomLoading(false);
        setJoiningRoom(false);
        return;
      }
    }

    let active = true;
    setRoomLoading(true);
    setJoiningRoom(false);
    setRoomNotFound(false);

    const unsubscribe = subscribeRoom(
      code,
      (snapshot, mode) => {
        if (!active) return;
        setSyncMode(mode);
        setRoomLoading(false);

        if (!snapshot) {
          setRoom(null);
          setJoiningRoom(false);
          setRoomNotFound(true);
          return;
        }

        setRoomNotFound(false);
        setRoom(snapshot);
        saveRecentRoom(snapshot.roomCode, snapshot.scenarioTitle, mode);
        refreshRecentRooms();

        // Auto-join cloud rooms when opening a shared QR link as a signed-in non-member.
        if (mode === 'cloud' && user && !snapshot.memberUids.includes(user.uid)) {
          const attemptKey = `${code}:${user.uid}`;
          if (!joinAttemptedRef.current.has(attemptKey)) {
            joinAttemptedRef.current.add(attemptKey);
            setJoiningRoom(true);
            joinRoom(code, user.uid, false)
              .then((result) => {
                if (!active) return;
                if (result.room) {
                  setRoom(result.room);
                }
              })
              .catch((err) => {
                if (!active) return;
                joinAttemptedRef.current.delete(attemptKey);
                setErrorState(parseErrorDisplay(err));
              })
              .finally(() => {
                if (!active) return;
                setJoiningRoom(false);
              });
          }
        } else {
          setJoiningRoom(false);
        }
      },
      (err) => {
        if (!active) return;
        setRoomLoading(false);
        setJoiningRoom(false);
        setErrorState(parseErrorDisplay(err));
      },
      effectivePreferLocal,
    );

    return () => {
      active = false;
      unsubscribe();
    };
  }, [route.roomCode, effectivePreferLocal, preferLocal, authReady, user, refreshRecentRooms]);

  // Persist & validate activePlayerId per room
  useEffect(() => {
    if (!room || room.players.length === 0) {
      setActivePlayerIdState('');
      return;
    }
    const saved = readStorage(`${ACTIVE_PLAYER_PREFIX}${room.roomCode}`);
    const exists = saved && room.players.some((p) => p.id === saved);
    if (exists) {
      setActivePlayerIdState(saved);
    } else if (!room.players.some((p) => p.id === activePlayerId)) {
      const claimed = room.players.find((p) => p.uid && p.uid === currentUid)?.id;
      const fallback = claimed ?? room.players[0].id;
      setActivePlayerIdState(fallback);
      writeStorage(`${ACTIVE_PLAYER_PREFIX}${room.roomCode}`, fallback);
    }
  }, [room, activePlayerId, currentUid]);

  const handleSelectPlayer = useCallback(
    (playerId: string) => {
      setActivePlayerIdState(playerId);
      if (room?.roomCode) {
        writeStorage(`${ACTIVE_PLAYER_PREFIX}${room.roomCode}`, playerId);
      }
    },
    [room?.roomCode],
  );

  // Navigation helpers
  const navigateToRoom = useCallback((roomCode: string, nextRole: AppRole) => {
    writeStorage(`${ROLE_KEY_PREFIX}${roomCode}`, nextRole);
    setRole(nextRole);
    window.location.hash = buildRoomHash(roomCode, nextRole);
  }, []);

  const handleLeaveRoom = useCallback(() => {
    setQrOpen(false);
    setRosterOpen(false);
    setOnboardingRoomCode(null);
    setErrorState(null);
    window.location.hash = '#/';
    refreshRecentRooms();
  }, [refreshRecentRooms]);

  const handleSwitchRole = useCallback(
    (nextRole: AppRole) => {
      if (!route.roomCode) return;
      navigateToRoom(route.roomCode, nextRole);
    },
    [route.roomCode, navigateToRoom],
  );

  // Auth actions
  const handleSignInGoogle = useCallback(async () => {
    setBusyAction('signin');
    setErrorState(null);
    lastRetryRef.current = null;
    try {
      await signInWithGoogle();
    } catch (err) {
      const msg = err instanceof Error ? err.message.toLowerCase() : '';
      if (msg.includes('redirecting to google sign-in') || msg.includes('redirecting from 127.0.0.1')) {
        return;
      }
      lastRetryRef.current = () => {
        void handleSignInGoogle();
      };
      if (isPopupFallbackError(err)) {
        setErrorState({
          title: 'Google Sign-In popup was blocked or closed',
          message:
            'Your browser prevented or dismissed the Google Sign-In window before finishing.',
          hint: 'Use the redirect sign-in option below, allow popups for this site, or switch to Local Live-Sync.',
        });
      } else {
        setErrorState(parseErrorDisplay(err));
      }
    } finally {
      setBusyAction(null);
    }
  }, []);

  const handleSignInGoogleRedirect = useCallback(async () => {
    setBusyAction('signin-redirect');
    setErrorState(null);
    lastRetryRef.current = null;
    try {
      await signInWithGoogleRedirect();
    } catch (err) {
      const msg = err instanceof Error ? err.message.toLowerCase() : '';
      if (msg.includes('redirecting to google sign-in') || msg.includes('redirecting from 127.0.0.1')) {
        return;
      }
      lastRetryRef.current = () => {
        void handleSignInGoogleRedirect();
      };
      setErrorState(parseErrorDisplay(err));
      setBusyAction(null);
    }
  }, []);

  const handleSignOut = useCallback(async () => {
    setBusyAction('signout');
    setErrorState(null);
    lastRetryRef.current = null;
    try {
      await signOutUser();
    } catch (err) {
      setErrorState(parseErrorDisplay(err));
    } finally {
      setBusyAction(null);
    }
  }, []);

  // Room creation / join / import actions
  const handleCreateRoom = useCallback(
    async (targetRole: AppRole, explicitCode?: string) => {
      setBusyAction(targetRole === 'tv' ? 'create-tv' : 'create-phone');
      setErrorState(null);
      lastRetryRef.current = null;
      try {
        const useLocal = effectivePreferLocal || !user;
        if (useLocal && isFirebaseConfigured && !preferLocal) {
          setPreferLocal(true);
          writeStorage(PREFER_LOCAL_KEY, 'true');
        }
        const code = explicitCode ? normalizeRoomCode(explicitCode) : generateRoomCode();
        const result = await createOrOpenRoom(code, currentUid, useLocal);

        // Apply selected lobby theme to newly forged rooms
        if (result.created && lobbyTheme !== result.room.theme) {
          await mutateRoom(
            result.room.roomCode,
            (prev) => ({ ...prev, theme: lobbyTheme }),
            useLocal,
          );
        }

        if (result.created && readStorage(`${ONBOARDED_PREFIX}${result.room.roomCode}`) !== 'true') {
          setOnboardingRoomCode(result.room.roomCode);
        }

        setSyncMode(result.mode);
        setRoomNotFound(false);
        refreshRecentRooms();
        navigateToRoom(result.room.roomCode, targetRole);
      } catch (err) {
        lastRetryRef.current = () => {
          void handleCreateRoom(targetRole, explicitCode);
        };
        setErrorState(parseErrorDisplay(err));
      } finally {
        setBusyAction(null);
      }
    },
    [effectivePreferLocal, preferLocal, user, currentUid, lobbyTheme, navigateToRoom, refreshRecentRooms],
  );

  const handleJoinRoom = useCallback(
    async (roomCode: string, targetRole: AppRole) => {
      setBusyAction('join');
      setErrorState(null);
      lastRetryRef.current = null;
      try {
        const code = canonicalizeJoinCode(roomCode, isFirebaseConfigured && !preferLocal);
        if (isFirebaseConfigured && !preferLocal && !user) {
          // Route directly so the dedicated Cloud Sign-In gate card takes over seamlessly.
          navigateToRoom(code, targetRole);
          return;
        }
        const useLocal = effectivePreferLocal || !user;
        const joined = await joinRoom(code, currentUid, useLocal);
        if (!joined.room) {
          setErrorState({
            title: `Room ${code} not found`,
            message: `No active War Room matched ${code} in ${useLocal ? 'Local Live-Sync' : 'Cloud Sync'}.`,
            hint: 'Double-check the room code on the TV screen, or create a brand new War Room.',
          });
          return;
        }
        setSyncMode(joined.mode);
        refreshRecentRooms();
        navigateToRoom(code, targetRole);
      } catch (err) {
        lastRetryRef.current = () => {
          void handleJoinRoom(roomCode, targetRole);
        };
        setErrorState(parseErrorDisplay(err));
      } finally {
        setBusyAction(null);
      }
    },
    [effectivePreferLocal, preferLocal, user, currentUid, navigateToRoom, refreshRecentRooms],
  );

  const handleImportJson = useCallback(
    async (jsonText: string, targetRole: AppRole) => {
      setBusyAction('import');
      setErrorState(null);
      lastRetryRef.current = null;
      try {
        const imported = importRoomJson(jsonText);
        const useLocal = effectivePreferLocal || !user;
        if (useLocal && isFirebaseConfigured && !preferLocal) {
          setPreferLocal(true);
          writeStorage(PREFER_LOCAL_KEY, 'true');
        }
        const created = await createOrOpenRoom(imported.roomCode, currentUid, useLocal);
        await mutateRoom(
          created.room.roomCode,
          (prev) => ({
            ...imported,
            roomCode: prev.roomCode,
            hostUid: prev.hostUid,
            memberUids: prev.memberUids,
          }),
          useLocal,
        );
        setSyncMode(created.mode);
        refreshRecentRooms();
        navigateToRoom(created.room.roomCode, targetRole);
      } catch (err) {
        lastRetryRef.current = () => {
          void handleImportJson(jsonText, targetRole);
        };
        setErrorState(parseErrorDisplay(err));
      } finally {
        setBusyAction(null);
      }
    },
    [effectivePreferLocal, preferLocal, user, currentUid, navigateToRoom, refreshRecentRooms],
  );

  const handleDeleteLocalRoom = useCallback(
    (roomCode: string) => {
      deleteLocalRoom(roomCode);
      refreshRecentRooms();
    },
    [refreshRecentRooms],
  );

  // Central handleMutate pipeline with automatic badge evaluation & toast fan-out
  const handleMutate = useCallback(
    (mutator: (prev: RoomState) => RoomState) => {
      const code = route.roomCode;
      if (!code) return;

      const useLocal = syncMode === 'local';

      const enrichedMutator = (prev: RoomState): RoomState => {
        const proposed = mutator(prev);
        const unlocks = evaluateNewBadges(proposed);
        if (unlocks.length === 0) {
          return proposed;
        }

        const now = Date.now();
        const badgesByPlayer = new Map<string, string[]>();
        const newToasts: ToastEvent[] = [];

        for (const { playerId, badge } of unlocks) {
          const list = badgesByPlayer.get(playerId) ?? [];
          list.push(badge.id);
          badgesByPlayer.set(playerId, list);

          const hero = proposed.players.find((p) => p.id === playerId);
          newToasts.push({
            id: uid('toast-badge'),
            kind: 'badge',
            title: `${hero?.name ?? 'Hero'} unlocked ${badge.name}!`,
            subtitle: badge.description,
            color: badge.color,
            at: now,
          });
        }

        const nextPlayers = proposed.players.map((p) => {
          const earned = badgesByPlayer.get(p.id);
          if (!earned) return p;
          return {
            ...p,
            badges: Array.from(new Set([...p.badges, ...earned])),
          };
        });

        const existingToasts = Array.isArray(proposed.activeToasts) ? proposed.activeToasts : [];
        return {
          ...proposed,
          players: nextPlayers,
          activeToasts: [...existingToasts, ...newToasts].slice(-6),
        };
      };

      mutateRoom(code, enrichedMutator, useLocal).catch((err) => {
        setErrorState(parseErrorDisplay(err));
      });
    },
    [route.roomCode, syncMode],
  );

  // Fallback guard: if a room stays in `initiative_countdown` past `countdownEndAt + 1500ms`
  // (e.g. no TV tab mounted in ShowdownStage), advance safely to `initiative_reveal`.
  useEffect(() => {
    if (!room || room.showdown.kind !== 'initiative_countdown') return;
    const { startedAt, countdownEndAt } = room.showdown;
    const targetEnd = typeof countdownEndAt === 'number' ? countdownEndAt : startedAt + 3200;
    const delayMs = Math.max(0, targetEnd + 1500 - Date.now());

    const timer = window.setTimeout(() => {
      handleMutate((prev) => {
        if (
          prev.showdown.kind !== 'initiative_countdown' ||
          prev.showdown.startedAt !== startedAt
        ) {
          return prev;
        }
        return {
          ...prev,
          initiativePhase: 'revealed',
          showdown: {
            kind: 'initiative_reveal',
            startedAt: Date.now(),
          },
        };
      });
    }, delayMs);

    return () => window.clearTimeout(timer);
  }, [room?.roomCode, room?.showdown.kind, room?.showdown.startedAt, room?.showdown.countdownEndAt, handleMutate]);

  const handleSaveRoster = useCallback(
    (nextPlayers: Player[]) => {
      handleMutate((prev) => {
        const nextById = new Map(nextPlayers.map((p) => [p.id, p]));
        const existingPlayerInit = new Map<string, InitiativeEntry>();
        const enemyInits: InitiativeEntry[] = [];

        for (const entry of prev.initiatives) {
          if (entry.kind === 'enemy') {
            enemyInits.push(entry);
          } else {
            existingPlayerInit.set(entry.ownerId, entry);
          }
        }

        const nextPlayerInits: InitiativeEntry[] = nextPlayers.map((player) => {
          const existing = existingPlayerInit.get(player.id);
          if (existing) {
            return {
              ...existing,
              label: player.name,
              color: player.color,
            };
          }
          return {
            ownerId: player.id,
            kind: 'player',
            label: player.name,
            color: player.color,
            value: null,
            locked: false,
          };
        });

        const nextVotes = Object.fromEntries(
          Object.entries(prev.votes).filter(([, ballot]) => nextById.has(ballot.voterId)),
        );

        return {
          ...prev,
          players: nextPlayers,
          initiatives: [...nextPlayerInits, ...enemyInits],
          votes: nextVotes,
        };
      });
    },
    [handleMutate],
  );

  const handleCompleteOnboarding = useCallback(
    (mutator: (prev: RoomState) => RoomState) => {
      if (room?.roomCode) {
        writeStorage(`${ONBOARDED_PREFIX}${room.roomCode}`, 'true');
      }
      setOnboardingRoomCode(null);
      handleMutate(mutator);
    },
    [room?.roomCode, handleMutate],
  );

  const handleSkipOnboarding = useCallback(() => {
    if (room?.roomCode) {
      writeStorage(`${ONBOARDED_PREFIX}${room.roomCode}`, 'true');
    }
    setOnboardingRoomCode(null);
  }, [room?.roomCode]);

  const handleExportJson = useCallback(() => {
    if (!room) return;
    const json = exportRoomJson(room);
    const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `frosthaven-${room.roomCode.toLowerCase()}-r${room.round}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }, [room]);

  const effectiveActivePlayerId = useMemo(() => {
    if (!room || room.players.length === 0) return '';
    if (activePlayerId && room.players.some((p) => p.id === activePlayerId)) {
      return activePlayerId;
    }
    return room.players[0].id;
  }, [room, activePlayerId]);

  const handleDismissError = useCallback(() => {
    setErrorState(null);
    lastRetryRef.current = null;
  }, []);

  const handleRetryError = lastRetryRef.current
    ? () => {
        const retry = lastRetryRef.current;
        lastRetryRef.current = null;
        retry?.();
      }
    : undefined;

  const errorBanner = errorState ? (
    <div className="fh-scroll fixed left-1/2 top-2 z-50 max-h-[45dvh] w-[calc(100vw-1rem)] max-w-[42rem] -translate-x-1/2 overflow-y-auto overscroll-contain">
      <ErrorAlertCard
        error={errorState}
        onDismiss={handleDismissError}
        showLocalSyncAction={isFirebaseConfigured && !preferLocal}
        onUseLocal={() => {
          handleDismissError();
          handleTogglePreferLocal(true);
        }}
        onRetry={handleRetryError}
      />
    </div>
  ) : null;

  // 1. Lobby route
  if (!route.roomCode) {
    return (
      <Lobby
        lobbyTheme={lobbyTheme}
        onSelectTheme={handleSelectLobbyTheme}
        user={user}
        authReady={authReady}
        preferLocal={preferLocal}
        onTogglePreferLocal={handleTogglePreferLocal}
        onSignInGoogle={handleSignInGoogle}
        onSignOut={handleSignOut}
        recentRooms={recentRooms}
        busyAction={busyAction}
        errorState={errorState}
        onDismissError={handleDismissError}
        onRetryError={handleRetryError}
        onCreateRoom={(targetRole) => handleCreateRoom(targetRole)}
        onJoinRoom={handleJoinRoom}
        onImportJson={handleImportJson}
        onDeleteLocalRoom={handleDeleteLocalRoom}
      />
    );
  }

  const surfaceAttr = role === 'phone' ? 'phone' : 'tv';

  // 2. Cloud sign-in gate when opening a room link while signed out
  if (needsCloudSignIn) {
    return (
      <div
        data-surface={surfaceAttr}
        className="fh-ambient-bg relative flex min-h-dvh items-center justify-center overflow-y-auto px-4 py-6"
      >
        <AtmosphereCanvas season="winter" theme={lobbyTheme} intensity={0.8} />
        {errorBanner}
        <main className="fh-panel fh-panel-accent relative z-10 w-full max-w-md p-5 text-center sm:p-7">
          <div className="relative z-10 flex flex-col items-center">
            <FrosthavenCrest className="h-14 w-14 drop-shadow-[0_0_20px_var(--fh-accent-glow)] sm:h-16 sm:w-16" />
            <div className="mt-3.5 flex flex-wrap items-center justify-center gap-2">
              <span className="fh-tabular inline-flex items-center gap-1.5 rounded-full border border-[var(--fh-border-strong)] bg-[var(--fh-accent-soft)] px-3 py-1 text-xs font-bold tracking-[0.16em] text-[var(--fh-accent-2)]">
                <Cloud className="h-3.5 w-3.5" />
                {route.roomCode}
              </span>
              {role === 'phone' && (
                <span className="inline-flex items-center gap-1 rounded-full border border-[var(--fh-border)] bg-[var(--fh-surface-2)]/85 px-2.5 py-1 text-[11px] font-semibold uppercase tracking-[0.12em] text-[var(--fh-text-heading)]">
                  <Smartphone className="h-3 w-3 text-[var(--fh-accent)]" />
                  Phone Controller
                </span>
              )}
            </div>
            <h1 className="fh-display mt-3 text-lg font-bold uppercase tracking-[0.06em] text-[var(--fh-text-heading)] sm:text-2xl">
              Sign in with Google to join room {route.roomCode}
            </h1>
            <p className="mt-2 text-xs leading-relaxed text-[var(--fh-text-muted)] sm:text-sm">
              Cloud Sync connects your device to the table&apos;s live War Room across phones and TVs.
            </p>

            <button
              type="button"
              onClick={handleSignInGoogle}
              disabled={busyAction !== null}
              className="fh-focus-ring mt-5 flex w-full cursor-pointer items-center justify-center gap-2 rounded-lg bg-[var(--fh-accent)] px-5 py-3.5 text-sm font-bold uppercase tracking-[0.1em] text-[var(--fh-accent-ink)] shadow-[0_0_20px_var(--fh-accent-glow)] transition hover:brightness-110 disabled:opacity-60"
            >
              <LogIn className="h-4 w-4" />
              {busyAction === 'signin' ? 'Signing in…' : 'Sign in with Google'}
            </button>

            <button
              type="button"
              onClick={handleSignInGoogleRedirect}
              disabled={busyAction !== null}
              className="fh-focus-ring mt-2.5 flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-[var(--fh-border-strong)]/60 bg-[var(--fh-surface-2)]/65 px-4 py-2.5 text-xs font-medium text-[var(--fh-text-heading)] transition hover:bg-[var(--fh-accent-soft)] disabled:opacity-60"
            >
              <LogIn className="h-3.5 w-3.5 text-[var(--fh-accent)]" />
              {busyAction === 'signin-redirect'
                ? 'Redirecting to Google…'
                : 'Sign in via redirect (if popup fails)'}
            </button>

            <button
              type="button"
              onClick={() => handleTogglePreferLocal(true)}
              className="fh-focus-ring mt-2.5 flex w-full cursor-pointer items-center justify-center gap-2 rounded-lg border border-[var(--fh-border)] bg-[var(--fh-surface-2)]/75 px-4 py-2.5 text-xs font-semibold text-[var(--fh-text-heading)] transition hover:border-[var(--fh-border-strong)]"
            >
              <Wifi className="h-3.5 w-3.5 text-[var(--fh-success)]" />
              Test in Local Live-Sync Instead
            </button>

            <button
              type="button"
              onClick={handleLeaveRoom}
              className="fh-focus-ring mt-4 inline-flex cursor-pointer items-center gap-1.5 text-xs font-medium text-[var(--fh-text-muted)] hover:text-[var(--fh-text-heading)]"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Back to Lobby
            </button>
          </div>
        </main>
      </div>
    );
  }

  // 3. Loading or auto-joining state (prevents flashing "Room Not Found" during QR join)
  if ((roomLoading && !room) || joiningRoom) {
    return (
      <div
        data-surface={surfaceAttr}
        className="fh-ambient-bg relative flex min-h-dvh items-center justify-center overflow-y-auto px-4 py-6"
      >
        <AtmosphereCanvas season="winter" theme={lobbyTheme} intensity={0.75} />
        {errorBanner}
        <div className="fh-panel relative z-10 flex flex-col items-center gap-3 px-7 py-6 text-center">
          <RefreshCw className="relative z-10 h-7 w-7 animate-spin text-[var(--fh-accent)]" />
          <p className="fh-display relative z-10 text-sm font-bold uppercase tracking-[0.18em] text-[var(--fh-text-heading)]">
            {joiningRoom ? `Joining room ${route.roomCode}...` : `Opening ${route.roomCode}`}
          </p>
        </div>
      </div>
    );
  }

  // 4. Room not found state (offer instant creation)
  if (roomNotFound || !room) {
    return (
      <div
        data-surface={surfaceAttr}
        className="fh-ambient-bg relative flex min-h-dvh items-center justify-center overflow-y-auto px-4 py-6"
      >
        <AtmosphereCanvas season="winter" theme={lobbyTheme} intensity={0.75} />
        {errorBanner}
        <main className="fh-panel relative z-10 w-full max-w-md p-5 text-center sm:p-7">
          <div className="relative z-10 flex flex-col items-center">
            <FrosthavenCrest className="h-14 w-14 opacity-85" />
            <h1 className="fh-display mt-3 text-xl font-bold uppercase tracking-[0.08em] text-[var(--fh-text-heading)]">
              Room {route.roomCode} Not Found
            </h1>
            <p className="mt-2 text-xs leading-relaxed text-[var(--fh-text-muted)] sm:text-sm">
              No active War Room matches <strong className="fh-tabular">{route.roomCode}</strong> in{' '}
              {effectivePreferLocal ? 'Local Live-Sync' : 'Cloud Sync'} yet.
            </p>
            <button
              type="button"
              disabled={busyAction !== null}
              onClick={() => handleCreateRoom(role, route.roomCode ?? undefined)}
              className="fh-focus-ring mt-5 flex w-full cursor-pointer items-center justify-center gap-2 rounded-lg bg-[var(--fh-accent)] px-5 py-3 text-sm font-bold uppercase tracking-[0.1em] text-[var(--fh-accent-ink)] shadow-[0_0_20px_var(--fh-accent-glow)] transition hover:brightness-110 disabled:opacity-60"
            >
              <Plus className="h-4 w-4" />
              {busyAction ? 'Creating…' : `Create Room ${route.roomCode}`}
            </button>
            {isFirebaseConfigured && !preferLocal && (
              <button
                type="button"
                onClick={() => handleTogglePreferLocal(true)}
                className="fh-focus-ring mt-2.5 flex w-full cursor-pointer items-center justify-center gap-2 rounded-lg border border-[var(--fh-border)] bg-[var(--fh-surface-2)]/75 px-4 py-2.5 text-xs font-semibold text-[var(--fh-text-heading)] hover:border-[var(--fh-border-strong)]"
              >
                <Wifi className="h-3.5 w-3.5 text-[var(--fh-success)]" />
                Check Local Live-Sync
              </button>
            )}
            {isFirebaseConfigured && preferLocal && (
              <button
                type="button"
                onClick={() => handleTogglePreferLocal(false)}
                className="fh-focus-ring mt-2.5 flex w-full cursor-pointer items-center justify-center gap-2 rounded-lg border border-[var(--fh-border-strong)] bg-[var(--fh-surface-2)]/75 px-4 py-2.5 text-xs font-semibold text-[var(--fh-text-heading)] hover:bg-[var(--fh-accent-soft)]"
              >
                <Cloud className="h-3.5 w-3.5 text-[var(--fh-accent)]" />
                Switch to Cloud Sync
              </button>
            )}
            <button
              type="button"
              onClick={handleLeaveRoom}
              className="fh-focus-ring mt-4 inline-flex cursor-pointer items-center gap-1.5 text-xs font-medium text-[var(--fh-text-muted)] hover:text-[var(--fh-text-heading)]"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Back to Lobby
            </button>
          </div>
        </main>
      </div>
    );
  }

  // 5. Active War Room (TV Host or Phone Controller)
  return (
    <>
      {errorBanner}

      {role === 'phone' ? (
        <PhoneView
          room={room}
          syncMode={syncMode}
          currentUid={currentUid}
          activePlayerId={effectiveActivePlayerId}
          onSelectPlayer={handleSelectPlayer}
          onMutate={handleMutate}
          onOpenQr={() => setQrOpen(true)}
          onOpenRoster={() => setRosterOpen(true)}
          onSwitchRole={() => handleSwitchRole('tv')}
          onLeaveRoom={handleLeaveRoom}
        />
      ) : (
        <TvView
          room={room}
          syncMode={syncMode}
          currentUid={currentUid}
          onMutate={handleMutate}
          onOpenQr={() => setQrOpen(true)}
          onOpenRoster={() => setRosterOpen(true)}
          onSwitchRole={() => handleSwitchRole('phone')}
          onLeaveRoom={handleLeaveRoom}
          onExportJson={handleExportJson}
        />
      )}

      <QrModal
        open={qrOpen}
        onClose={() => setQrOpen(false)}
        roomCode={room.roomCode}
        modeLabel={syncMode === 'cloud' ? 'Cloud Sync (Firebase)' : 'Local Live-Sync'}
        scenarioTitle={`#${room.scenarioNumber} ${room.scenarioTitle}`}
        onOpenPhoneHere={() => {
          setQrOpen(false);
          handleSwitchRole('phone');
        }}
      />

      <RosterEditor
        open={rosterOpen}
        onClose={() => setRosterOpen(false)}
        players={room.players}
        onSave={handleSaveRoster}
      />

      <OnboardingWizard
        open={onboardingRoomCode === room.roomCode}
        room={room}
        syncMode={syncMode}
        onComplete={handleCompleteOnboarding}
        onSkip={handleSkipOnboarding}
        onOpenPhoneHere={
          role === 'tv' ? () => handleSwitchRole('phone') : undefined
        }
      />
    </>
  );
}
