import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import {
  Ban,
  Bell,
  Coins,
  Delete,
  DoorOpen,
  Flame,
  HeartCrack,
  Lock,
  Skull,
  Sparkles,
  Volume2,
  X,
  Zap,
} from 'lucide-react';
import type { ElementId, Player, RoomState, SfxId, StatKey } from '../../types/room';
import {
  cycleElementState,
  ELEMENT_MAP,
  ELEMENT_ORDER,
  SFX_MAP,
  uid,
} from '../../lib/constants';
import { ClassCrest, ElementRune } from '../Icons';
import { PersonalVitalsBar } from './PersonalVitalsBar';
import { haptic, UndoItem, useDialogLightDismiss } from './UndoToast';

export interface BattleCockpitProps {
  room: RoomState;
  activePlayer: Player;
  onMutate: (mutator: (prev: RoomState) => RoomState, evaluateBadges?: boolean) => void;
  onPushUndo: (item: UndoItem) => void;
  onOpenInitiative: () => void;
  onTriggerSfx: (sfxId: SfxId, opts?: { force?: boolean; silentIfCooling?: boolean }) => boolean;
  getSfxCooldownLeft: (sfxId: SfxId) => number;
}

interface StatButtonDef {
  key: Exclude<StatKey, 'biggestHit'>;
  label: string;
  badgeText: string;
  sublabel: string;
  color: string;
  border: string;
  bg: string;
  glow: string;
  sfx?: SfxId;
  icon: React.ReactNode;
}

const STAT_BUTTONS: StatButtonDef[] = [
  {
    key: 'crits',
    label: 'CRIT',
    badgeText: '×2',
    sublabel: '2× Modifier',
    color: '#fde047',
    border: 'rgba(245, 158, 11, 0.65)',
    bg: 'linear-gradient(155deg, rgba(245, 158, 11, 0.28) 0%, rgba(120, 53, 15, 0.34) 55%, rgba(14, 23, 34, 0.96) 100%)',
    glow: 'rgba(245, 158, 11, 0.32)',
    sfx: 'crit_horn',
    icon: <Zap className="h-4 w-4 shrink-0 sm:h-5 sm:w-5" />,
  },
  {
    key: 'nulls',
    label: 'NULL',
    badgeText: '∅',
    sublabel: 'Missed Attack',
    color: '#fda4af',
    border: 'rgba(244, 63, 94, 0.65)',
    bg: 'linear-gradient(155deg, rgba(244, 63, 94, 0.28) 0%, rgba(136, 19, 55, 0.34) 55%, rgba(14, 23, 34, 0.96) 100%)',
    glow: 'rgba(244, 63, 94, 0.32)',
    sfx: 'null_groan',
    icon: <Ban className="h-4 w-4 shrink-0 sm:h-5 sm:w-5" />,
  },
  {
    key: 'loot',
    label: 'LOOT',
    badgeText: '+1',
    sublabel: 'Coin / Herb',
    color: '#6ee7b7',
    border: 'rgba(16, 185, 129, 0.6)',
    bg: 'linear-gradient(155deg, rgba(16, 185, 129, 0.24) 0%, rgba(202, 138, 4, 0.2) 55%, rgba(14, 23, 34, 0.96) 100%)',
    glow: 'rgba(52, 211, 153, 0.28)',
    icon: <Coins className="h-4 w-4 shrink-0 sm:h-5 sm:w-5" />,
  },
  {
    key: 'kills',
    label: 'KILL',
    badgeText: '+1',
    sublabel: 'Foe Slain',
    color: '#fecdd3',
    border: 'rgba(225, 29, 72, 0.58)',
    bg: 'linear-gradient(155deg, rgba(225, 29, 72, 0.24) 0%, rgba(71, 85, 105, 0.34) 60%, rgba(14, 23, 34, 0.96) 100%)',
    glow: 'rgba(244, 63, 94, 0.25)',
    icon: <Skull className="h-4 w-4 shrink-0 sm:h-5 sm:w-5" />,
  },
  {
    key: 'doors',
    label: 'DOOR',
    badgeText: '+1',
    sublabel: 'Room Breach',
    color: '#7dd3fc',
    border: 'rgba(56, 189, 248, 0.58)',
    bg: 'linear-gradient(155deg, rgba(56, 189, 248, 0.25) 0%, rgba(12, 74, 110, 0.32) 58%, rgba(14, 23, 34, 0.96) 100%)',
    glow: 'rgba(56, 189, 248, 0.28)',
    icon: <DoorOpen className="h-4 w-4 shrink-0 sm:h-5 sm:w-5" />,
  },
  {
    key: 'exhausts',
    label: 'EXHAUST',
    badgeText: '+1',
    sublabel: 'Out of Cards',
    color: '#c4b5fd',
    border: 'rgba(139, 92, 246, 0.55)',
    bg: 'linear-gradient(155deg, rgba(139, 92, 246, 0.24) 0%, rgba(51, 65, 85, 0.36) 58%, rgba(14, 23, 34, 0.96) 100%)',
    glow: 'rgba(139, 92, 246, 0.25)',
    icon: <HeartCrack className="h-4 w-4 shrink-0 sm:h-5 sm:w-5" />,
  },
];

const QUICK_SFX: Array<{ id: SfxId; label: string; icon: React.ReactNode }> = [
  { id: 'crit_horn', label: '×2 Horn', icon: <Zap className="h-3.5 w-3.5" /> },
  { id: 'null_groan', label: 'Null', icon: <Ban className="h-3.5 w-3.5" /> },
  { id: 'door_dread', label: 'Door', icon: <DoorOpen className="h-3.5 w-3.5" /> },
  { id: 'exhaust_bell', label: 'Exhaust', icon: <Bell className="h-3.5 w-3.5" /> },
];

const HIT_KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'CLR', '0', 'DEL'] as const;

export function BattleCockpit({
  room,
  activePlayer,
  onMutate,
  onPushUndo,
  onOpenInitiative,
  onTriggerSfx,
  getSfxCooldownLeft,
}: BattleCockpitProps): React.JSX.Element {
  const [flashKey, setFlashKey] = useState<string | null>(null);
  const [hitOpen, setHitOpen] = useState(false);
  const [hitInput, setHitInput] = useState('');
  const hitDialogRef = useRef<HTMLDialogElement>(null);
  const hitTitleId = useId();

  useDialogLightDismiss(hitDialogRef, () => setHitOpen(false));

  useEffect(() => {
    const dialog = hitDialogRef.current;
    if (!dialog) return;
    if (hitOpen) {
      setHitInput('');
      if (!dialog.open) dialog.showModal();
    } else if (dialog.open) {
      dialog.close();
    }
  }, [hitOpen]);

  const myEntry = useMemo(
    () => room.initiatives.find((e) => e.ownerId === activePlayer.id),
    [room.initiatives, activePlayer.id],
  );

  const lockedPlayersCount = useMemo(() => {
    const playerIds = new Set(room.players.map((p) => p.id));
    return room.initiatives.filter((e) => playerIds.has(e.ownerId) && e.locked).length;
  }, [room.initiatives, room.players]);

  const myRank = useMemo(() => {
    if (room.initiativePhase !== 'revealed' || !myEntry || myEntry.value == null) return null;
    const revealed = room.initiatives
      .filter((e) => e.value != null && e.locked)
      .sort((a, b) => (a.value ?? 99) - (b.value ?? 99));
    const idx = revealed.findIndex((e) => e.ownerId === activePlayer.id);
    if (idx === -1) return null;
    return { rank: idx + 1, total: revealed.length };
  }, [room.initiativePhase, room.initiatives, myEntry, activePlayer.id]);

  const partyRecord = useMemo(
    () => Math.max(0, ...room.players.map((p) => p.stats.biggestHit)),
    [room.players],
  );

  const canFlip =
    room.initiativePhase !== 'revealed' &&
    room.initiativePhase !== 'countdown' &&
    lockedPlayersCount >= 2;

  const triggerFlash = (key: string) => {
    setFlashKey(key);
    window.setTimeout(() => {
      setFlashKey((curr) => (curr === key ? null : curr));
    }, 280);
  };

  const handleElementTap = (elId: ElementId) => {
    const prevState = room.elements[elId] ?? 'inert';
    const nextState = cycleElementState(prevState);
    const meta = ELEMENT_MAP[elId];
    haptic(nextState === 'strong' ? [14, 14] : 10);
    triggerFlash(`el-${elId}`);

    onMutate((prev) => ({
      ...prev,
      elements: {
        ...prev.elements,
        [elId]: nextState,
      },
    }));

    onPushUndo({
      id: uid('undo'),
      label: `${meta.label} → ${nextState.toUpperCase()}`,
      detail: `Was ${prevState}`,
      color: meta.color,
      createdAt: Date.now(),
      undo: () => {
        onMutate((prev) => ({
          ...prev,
          elements: {
            ...prev.elements,
            [elId]: prevState,
          },
        }));
      },
    });
  };

  const handleStatTap = (def: StatButtonDef) => {
    const prevVal = activePlayer.stats[def.key];
    const nextVal = prevVal + 1;
    const playerId = activePlayer.id;

    haptic(def.key === 'crits' ? [16, 22, 16] : def.key === 'nulls' ? [35] : 16);
    triggerFlash(`stat-${def.key}`);

    onMutate((prev) => ({
      ...prev,
      players: prev.players.map((p) =>
        p.id === playerId
          ? {
              ...p,
              stats: {
                ...p.stats,
                [def.key]: Math.min(999, p.stats[def.key] + 1),
              },
            }
          : p,
      ),
      activeToasts:
        def.key === 'crits' || def.key === 'nulls'
          ? [
              ...prev.activeToasts.slice(-11),
              {
                id: uid('toast'),
                kind: 'stat',
                title: def.key === 'crits' ? `${activePlayer.name} CRIT ×2!` : `${activePlayer.name} drew NULL!`,
                subtitle: `Session total: ${nextVal}`,
                color: def.color,
                at: Date.now(),
              },
            ]
          : prev.activeToasts,
    }), true);

    if (def.sfx) {
      onTriggerSfx(def.sfx, { silentIfCooling: true });
    }

    onPushUndo({
      id: uid('undo'),
      label: `+1 ${def.label} · ${activePlayer.name}`,
      detail: `Total: ${nextVal}`,
      color: def.color,
      createdAt: Date.now(),
      undo: () => {
        onMutate((prev) => ({
          ...prev,
          players: prev.players.map((p) =>
            p.id === playerId
              ? {
                  ...p,
                  stats: {
                    ...p.stats,
                    [def.key]: prevVal,
                  },
                }
              : p,
          ),
        }));
      },
    });
  };

  const handleFlipInitiatives = (e: React.MouseEvent) => {
    e.stopPropagation();
    haptic([24, 32, 28]);
    const now = Date.now();
    onMutate((prev) => ({
      ...prev,
      initiativePhase: 'countdown',
      tvMode: prev.autoSwitchModes ? 'showdown' : prev.tvMode,
      showdown: {
        kind: 'initiative_countdown',
        startedAt: now,
        countdownEndAt: now + 3400,
      },
      activeToasts: [
        ...prev.activeToasts.slice(-11),
        {
          id: uid('toast'),
          kind: 'system',
          title: 'Initiatives Flipping!',
          subtitle: `${lockedPlayersCount}/${room.players.length} locked · 3… 2… 1…`,
          color: '#38bdf8',
          at: now,
        },
      ],
    }));
  };

  const handleHitKey = (key: string) => {
    haptic(12);
    if (key === 'CLR') {
      setHitInput('');
      return;
    }
    if (key === 'DEL') {
      setHitInput((s) => s.slice(0, -1));
      return;
    }
    setHitInput((s) => {
      if (s.length >= 3) return s;
      if (s === '0') return key;
      return `${s}${key}`;
    });
  };

  const handleSaveHit = (explicitVal?: number) => {
    const val = Math.max(0, Math.min(999, Math.round(explicitVal ?? Number(hitInput))));
    if (!Number.isFinite(val) || val <= 0) return;

    const prevHit = activePlayer.stats.biggestHit;
    const isPersonalBest = val > prevHit;
    const isPartyRecord = val > partyRecord && partyRecord > 0;
    const nextHit = Math.max(prevHit, val);
    const playerId = activePlayer.id;

    haptic(isPersonalBest ? [20, 26, 36] : 16);

    onMutate((prev) => ({
      ...prev,
      players: prev.players.map((p) =>
        p.id === playerId
          ? {
              ...p,
              stats: {
                ...p.stats,
                biggestHit: nextHit,
              },
            }
          : p,
      ),
      activeToasts: isPersonalBest
        ? [
            ...prev.activeToasts.slice(-11),
            {
              id: uid('toast'),
              kind: 'stat',
              title: isPartyRecord
                ? `NEW PARTY RECORD: ${val}!`
                : `${activePlayer.name} hit for ${val}!`,
              subtitle: isPartyRecord
                ? `${activePlayer.name} smashed the biggest hit`
                : `New personal best (was ${prevHit})`,
              color: '#38bdf8',
              at: Date.now(),
            },
          ]
        : prev.activeToasts,
    }), true);

    onPushUndo({
      id: uid('undo'),
      label: isPersonalBest
        ? `Biggest Hit: ${val} · ${activePlayer.name}`
        : `Hit logged (${val}, best stays ${prevHit})`,
      detail: isPersonalBest ? `Previous best: ${prevHit}` : undefined,
      color: '#38bdf8',
      createdAt: Date.now(),
      undo: () => {
        onMutate((prev) => ({
          ...prev,
          players: prev.players.map((p) =>
            p.id === playerId
              ? {
                  ...p,
                  stats: {
                    ...p.stats,
                    biggestHit: prevHit,
                  },
                }
              : p,
          ),
        }));
      },
    });

    setHitOpen(false);
  };

  const isLocked = Boolean(myEntry?.locked && myEntry?.value != null);
  const isRevealed = room.initiativePhase === 'revealed' && isLocked;
  const isCountdown = room.initiativePhase === 'countdown';

  const ordinal = (n: number) =>
    n === 1 ? '1st' : n === 2 ? '2nd' : n === 3 ? '3rd' : `${n}th`;

  return (
    <>
      <div className="flex min-h-full w-full flex-1 flex-col gap-1.5 px-2.5 pb-2 pt-1.5">
        {/* 1. Pinned Giant Initiative Button */}
        <div
          className="relative flex min-h-[58px] shrink-0 items-stretch gap-1.5 sm:min-h-[60px]"
        >
          <button
            type="button"
            onClick={() => {
              haptic(14);
              onOpenInitiative();
            }}
            className="fh-focus-ring flex min-w-0 flex-1 select-none items-center justify-between gap-2 rounded-2xl border px-3 py-2 text-left transition-transform active:scale-[0.98] sm:px-3.5"
            style={{
              borderColor: isRevealed
                ? activePlayer.color
                : isLocked
                  ? 'var(--fh-accent)'
                  : 'rgba(255,255,255,0.2)',
              background: isRevealed
                ? `linear-gradient(125deg, color-mix(in srgb, ${activePlayer.color} 26%, #0e1722), #0a121b)`
                : isLocked
                  ? 'linear-gradient(125deg, color-mix(in srgb, var(--fh-accent) 24%, #0e1722), #0a121b)'
                  : 'linear-gradient(125deg, #162436, #0d1622)',
              boxShadow: isLocked
                ? '0 0 18px var(--fh-accent-soft), inset 0 1px 0 rgba(255,255,255,0.16)'
                : 'inset 0 1px 0 rgba(255,255,255,0.12)',
            }}
          >
            <div className="flex min-w-0 items-center gap-2 sm:gap-2.5">
              <div
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-white/15 bg-black/35 sm:h-10 sm:w-10"
                style={{
                  boxShadow: isLocked ? '0 0 12px var(--fh-accent-glow)' : undefined,
                }}
              >
                {isRevealed ? (
                  <span
                    className="fh-display fh-tabular text-lg font-black leading-none sm:text-xl"
                    style={{ color: activePlayer.color }}
                  >
                    {String(myEntry!.value).padStart(2, '0')}
                  </span>
                ) : isLocked ? (
                  <Lock className="h-4 w-4 text-[var(--fh-accent-2)] sm:h-5 sm:w-5" />
                ) : (
                  <ClassCrest iconId={activePlayer.iconId} color={activePlayer.color} size={22} />
                )}
              </div>

              <div className="min-w-0">
                <div className="fh-display truncate text-[13px] font-black leading-tight tracking-wide text-[var(--fh-text-heading)] sm:text-[15px]">
                  {isCountdown
                    ? 'FLIPPING…'
                    : isRevealed
                      ? `INITIATIVE ${String(myEntry!.value).padStart(2, '0')}`
                      : isLocked
                        ? 'LOCKED — ••'
                        : 'PICK INITIATIVE'}
                </div>
                <div className="truncate text-[10px] font-medium text-[var(--fh-text-muted)] sm:text-[11px]">
                  {isRevealed && myRank
                    ? `${ordinal(myRank.rank)} of ${myRank.total} · Tap to change`
                    : isLocked
                      ? `${lockedPlayersCount}/${room.players.length} locked · Tap to edit`
                      : `${lockedPlayersCount}/${room.players.length} locked · Hidden on TV`}
                </div>
              </div>
            </div>

            {!canFlip && (
              <span className="shrink-0 rounded-xl border border-white/15 bg-black/30 px-2 py-1 text-[10px] font-extrabold uppercase tracking-wider text-[var(--fh-accent-2)] sm:px-2.5 sm:text-[11px]">
                {isLocked ? 'Edit' : '01–99'}
              </span>
            )}
          </button>

          {canFlip && (
            <button
              type="button"
              onClick={handleFlipInitiatives}
              className="fh-focus-ring fh-rune-pulse flex shrink-0 select-none flex-col items-center justify-center rounded-2xl border border-amber-300 bg-gradient-to-b from-amber-400 to-amber-600 px-3 text-slate-950 shadow-[0_0_20px_rgba(245,158,11,0.45)] transition-transform active:scale-95 sm:px-3.5"
            >
              <Sparkles className="h-4 w-4 stroke-[2.5]" />
              <span className="text-[11px] font-black uppercase leading-tight tracking-wider sm:text-[12px]">
                FLIP!
              </span>
            </button>
          )}
        </div>

        {/* 1b. Personal Life (HP) & XP Tracker */}
        <PersonalVitalsBar
          roomCode={room.roomCode}
          activePlayer={activePlayer}
          onMutate={onMutate}
          onPushUndo={onPushUndo}
        />

        {/* 2. Big 6-Element Tap Strip */}
        <div
          className="grid shrink-0 grid-cols-6 gap-1"
          role="group"
          aria-label="Elemental infusions"
        >
          {ELEMENT_ORDER.map((elId) => {
            const state = room.elements[elId] ?? 'inert';
            const meta = ELEMENT_MAP[elId];
            const isFlashing = flashKey === `el-${elId}`;
            return (
              <button
                key={elId}
                type="button"
                onClick={() => handleElementTap(elId)}
                aria-label={`${meta.label}: ${state}. Tap to cycle.`}
                className={`fh-focus-ring relative flex min-h-[52px] min-w-0 select-none flex-col items-center justify-center gap-0.5 overflow-hidden rounded-xl border px-0.5 py-1 transition-all active:scale-90 sm:min-h-[56px] ${
                  isFlashing ? 'scale-95' : ''
                }`}
                style={{
                  borderColor:
                    state === 'strong'
                      ? meta.color
                      : state === 'waning'
                        ? meta.waningColor
                        : 'rgba(255,255,255,0.12)',
                  background:
                    state === 'strong'
                      ? `radial-gradient(circle at 50% 35%, ${meta.color}38, #0e1722 82%)`
                      : state === 'waning'
                        ? `linear-gradient(135deg, ${meta.waningColor}38 0%, #0d1520 75%)`
                        : 'rgba(14, 23, 34, 0.85)',
                  boxShadow:
                    state === 'strong' ? `0 0 14px ${meta.glow}` : undefined,
                }}
              >
                <ElementRune element={elId} state={state} size={24} />
                <span
                  className="max-w-full truncate text-[8px] font-bold uppercase tracking-tight sm:text-[9px] sm:tracking-wider"
                  style={{
                    color:
                      state === 'strong'
                        ? meta.color
                        : state === 'waning'
                          ? '#e2eff8'
                          : 'var(--fh-text-subtle)',
                  }}
                >
                  {meta.label}
                </span>
                {/* State indicator bar */}
                <span className="h-[3px] w-5 overflow-hidden rounded-full bg-black/50 sm:w-7">
                  <span
                    className="block h-full transition-all duration-200"
                    style={{
                      width: state === 'strong' ? '100%' : state === 'waning' ? '50%' : '0%',
                      backgroundColor: meta.color,
                    }}
                  />
                </span>
              </button>
            );
          })}
        </div>

        {/* 3. 2×3 Jumbo Color-Coded Stat Buttons */}
        <div className="grid flex-1 grid-cols-2 grid-rows-3 gap-1.5 sm:gap-2">
          {STAT_BUTTONS.map((def) => {
            const count = activePlayer.stats[def.key];
            const isFlashing = flashKey === `stat-${def.key}`;
            return (
              <button
                key={def.key}
                type="button"
                onClick={() => handleStatTap(def)}
                className="fh-focus-ring relative flex h-full min-h-[58px] min-w-0 select-none items-center justify-between gap-1.5 overflow-hidden rounded-2xl border px-2.5 py-2 text-left transition-transform duration-100 active:scale-[0.95] sm:min-h-[66px] sm:gap-2 sm:px-3.5"
                style={{
                  borderColor: isFlashing ? '#ffffff' : def.border,
                  background: def.bg,
                  boxShadow: isFlashing
                    ? `0 0 26px ${def.color}, inset 0 0 28px rgba(255,255,255,0.22)`
                    : `0 6px 16px rgba(0,0,0,0.35), inset 0 1px 0 rgba(255,255,255,0.16), 0 0 14px ${def.glow}`,
                }}
              >
                {/* Flash overlay */}
                {isFlashing && (
                  <span
                    className="pointer-events-none absolute inset-0 bg-white/15"
                    aria-hidden="true"
                  />
                )}

                <div className="relative flex min-w-0 flex-1 flex-col justify-center gap-0.5">
                  <div className="flex min-w-0 items-center gap-1 sm:gap-1.5" style={{ color: def.color }}>
                    {def.icon}
                    <span className="fh-display truncate text-[13px] font-black leading-tight tracking-wide text-white sm:text-[16px]">
                      {def.key === 'crits' ? '×2 CRIT' : def.label}
                    </span>
                  </div>
                  <span className="truncate text-[9px] font-semibold uppercase tracking-[0.06em] text-white/65 sm:text-[10px] sm:tracking-[0.12em]">
                    {def.sublabel}
                  </span>
                </div>

                <div className="relative flex shrink-0 flex-col items-end justify-center">
                  <span
                    className="fh-tabular text-[26px] font-black leading-none sm:text-[34px]"
                    style={{
                      color: def.color,
                      textShadow: `0 0 16px ${def.glow}`,
                    }}
                  >
                    {count}
                  </span>
                </div>
              </button>
            );
          })}
        </div>

        {/* 4. Jumbo + Log Hit Pill */}
        <button
          type="button"
          onClick={() => {
            haptic(14);
            setHitOpen(true);
          }}
          className="fh-focus-ring flex min-h-[46px] shrink-0 select-none items-center justify-between gap-2 rounded-2xl border border-sky-400/50 bg-gradient-to-r from-sky-500/20 via-[#112233] to-cyan-500/20 px-3 transition-transform active:scale-[0.98] sm:min-h-[48px] sm:px-4"
          style={{
            boxShadow: 'inset 0 1px 0 rgba(186,230,253,0.22)',
          }}
        >
          <div className="flex min-w-0 items-center gap-1.5 sm:gap-2">
            <Flame className="h-4 w-4 shrink-0 text-sky-300 sm:h-5 sm:w-5" />
            <span className="truncate text-xs font-black uppercase tracking-wider text-sky-100 sm:text-sm">
              + Log Hit
            </span>
          </div>
          <div className="flex shrink-0 items-center gap-1.5 text-[11px] font-semibold text-[var(--fh-text-muted)] sm:gap-2 sm:text-xs">
            <span>Best:</span>
            <span className="fh-tabular rounded-lg border border-sky-400/40 bg-sky-500/15 px-2 py-0.5 text-sm font-black text-sky-200 sm:px-2.5 sm:text-base">
              {activePlayer.stats.biggestHit}
            </span>
          </div>
        </button>

        {/* 5. Quick SFX Bar */}
        <div className="grid shrink-0 grid-cols-4 gap-1 sm:gap-1.5" role="group" aria-label="Quick TV sound effects">
          {QUICK_SFX.map((item) => {
            const meta = SFX_MAP[item.id];
            const cool = getSfxCooldownLeft(item.id);
            const cooling = cool > 0;
            return (
              <button
                key={item.id}
                type="button"
                disabled={cooling}
                onClick={() => {
                  onTriggerSfx(item.id, { force: true });
                }}
                className="fh-focus-ring relative flex min-h-[40px] min-w-0 select-none items-center justify-center gap-1 overflow-hidden rounded-xl border px-1 text-[10px] font-extrabold transition-transform active:scale-95 disabled:opacity-60 sm:min-h-[42px] sm:px-1.5 sm:text-[11px]"
                style={{
                  borderColor: cooling ? 'rgba(255,255,255,0.1)' : `${meta.color}66`,
                  backgroundColor: cooling ? 'rgba(14,23,34,0.6)' : `${meta.color}1e`,
                  color: cooling ? 'var(--fh-text-subtle)' : meta.color,
                }}
              >
                {cooling ? (
                  <span className="fh-tabular text-[10px] font-black sm:text-[11px]">{cool}s</span>
                ) : (
                  <>
                    <span className="shrink-0">{item.icon}</span>
                    <span className="truncate">{item.label}</span>
                  </>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Fast Numeric Keypad Modal for + Log Hit */}
      <dialog
        ref={hitDialogRef}
        aria-labelledby={hitTitleId}
        onClose={() => setHitOpen(false)}
        className="fh-safe-bottom m-0 mt-auto max-h-[92dvh] w-full max-w-none overflow-y-auto overscroll-contain rounded-t-[28px] border border-b-0 border-sky-400/60 bg-[#0b131d] p-0 text-[var(--fh-text)] shadow-[0_-18px_50px_rgba(0,0,0,0.85)] [&::backdrop]:overflow-hidden [&::backdrop]:overscroll-contain [&::backdrop]:bg-black/75 [&::backdrop]:backdrop-blur-[3px]"
      >
        <div className="mx-auto flex w-full max-w-md flex-col gap-3 px-4 pb-5 pt-2.5">
          <div className="mx-auto h-1.5 w-12 rounded-full bg-white/20" aria-hidden="true" />

          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Flame className="h-5 w-5 text-sky-300" />
              <div>
                <h2 id={hitTitleId} className="fh-display text-base font-bold text-[var(--fh-text-heading)]">
                  Log Single Hit
                </h2>
                <p className="text-xs text-[var(--fh-text-muted)]">
                  Your best: <strong className="fh-tabular text-sky-300">{activePlayer.stats.biggestHit}</strong> · Party record:{' '}
                  <strong className="fh-tabular text-amber-300">{partyRecord}</strong>
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setHitOpen(false)}
              aria-label="Close hit logger"
              className="flex h-10 w-10 items-center justify-center rounded-xl border border-[var(--fh-border)] bg-[var(--fh-surface-2)] text-[var(--fh-text-muted)]"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          <div className="flex items-center justify-between rounded-2xl border border-sky-400/50 bg-sky-500/10 px-4 py-3">
            <div className="text-xs font-bold uppercase tracking-wider text-sky-200">
              {hitInput && Number(hitInput) > partyRecord
                ? 'New Party Record!'
                : hitInput && Number(hitInput) > activePlayer.stats.biggestHit
                  ? 'New Personal Best!'
                  : 'Damage Dealt'}
            </div>
            <div className="fh-display fh-tabular text-5xl font-black leading-none text-white">
              {hitInput || '0'}
            </div>
          </div>

          {/* Quick Damage Presets */}
          <div className="grid grid-cols-6 gap-1.5">
            {[6, 8, 10, 12, 15, 20].map((dmg) => (
              <button
                key={dmg}
                type="button"
                onClick={() => handleSaveHit(dmg)}
                className="fh-tabular flex min-h-[42px] items-center justify-center rounded-xl border border-sky-400/30 bg-[var(--fh-surface-2)] text-sm font-black text-sky-200 active:scale-95"
              >
                {dmg}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-3 gap-1.5">
            {HIT_KEYS.map((key) => {
              const isAction = key === 'CLR' || key === 'DEL';
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => handleHitKey(key)}
                  className={`fh-tabular flex min-h-[54px] select-none items-center justify-center rounded-xl border text-xl font-extrabold active:scale-95 ${
                    isAction
                      ? 'border-[var(--fh-border)] bg-[var(--fh-surface)] text-sm text-[var(--fh-text-muted)]'
                      : 'border-[var(--fh-border)] bg-[var(--fh-surface-2)] text-[var(--fh-text-heading)]'
                  }`}
                >
                  {key === 'DEL' ? <Delete className="h-5 w-5" /> : key}
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setHitOpen(false)}
              className="min-h-[54px] rounded-2xl border border-[var(--fh-border)] bg-[var(--fh-surface-2)] px-4 text-sm font-bold text-[var(--fh-text-muted)]"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={!hitInput || Number(hitInput) <= 0}
              onClick={() => handleSaveHit()}
              className="flex min-h-[54px] flex-1 items-center justify-center gap-2 rounded-2xl border border-sky-300 bg-sky-400 px-5 text-base font-black uppercase tracking-wider text-slate-950 shadow-[0_0_22px_rgba(56,189,248,0.4)] active:scale-[0.97] disabled:opacity-40"
            >
              <Volume2 className="h-5 w-5" />
              Save Hit
            </button>
          </div>
        </div>
      </dialog>
    </>
  );
}
