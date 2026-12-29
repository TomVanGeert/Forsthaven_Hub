import React, { useEffect, useId, useRef, useState } from 'react';
import { EyeOff, Heart, Minus, Plus, RotateCcw, Sparkles, Star, X } from 'lucide-react';
import type { Player, RoomState } from '../../types/room';
import { uid } from '../../lib/constants';
import { ClassCrest } from '../Icons';
import { haptic, UndoItem, useDialogLightDismiss } from './UndoToast';

export interface PersonalVitalsBarProps {
  roomCode: string;
  activePlayer: Player;
  onMutate: (mutator: (prev: RoomState) => RoomState) => void;
  onPushUndo: (item: UndoItem) => void;
}

interface VitalsState {
  hp: number;
  maxHp: number;
  xp: number;
}

const DEFAULT_VITALS: VitalsState = { hp: 10, maxHp: 10, xp: 0 };
const MAX_HP_PRESETS = [6, 8, 10, 12, 14, 16, 20] as const;

function vitalsStorageKey(roomCode: string, playerId: string): string {
  return `frosthaven:vitals:${roomCode}:${playerId}`;
}

function migratedStorageKey(roomCode: string, playerId: string): string {
  return `frosthaven:vitals-migrated:${roomCode}:${playerId}`;
}

function compactStorageKey(roomCode: string): string {
  return `frosthaven:vitals-compact:${roomCode}`;
}

function hasPlayerVitals(player: Pick<Player, 'hp' | 'maxHp' | 'xp'>): boolean {
  return (
    (typeof player.hp === 'number' && Number.isFinite(player.hp)) ||
    (typeof player.maxHp === 'number' && Number.isFinite(player.maxHp)) ||
    (typeof player.xp === 'number' && Number.isFinite(player.xp))
  );
}

function clampVitals(raw: Partial<VitalsState>): VitalsState {
  const maxHp = Math.max(
    1,
    Math.min(
      99,
      Math.round(
        typeof raw.maxHp === 'number' && Number.isFinite(raw.maxHp)
          ? raw.maxHp
          : DEFAULT_VITALS.maxHp,
      ),
    ),
  );
  const hp = Math.max(
    0,
    Math.min(
      maxHp,
      Math.round(typeof raw.hp === 'number' && Number.isFinite(raw.hp) ? raw.hp : maxHp),
    ),
  );
  const xp = Math.max(
    0,
    Math.min(
      99,
      Math.round(
        typeof raw.xp === 'number' && Number.isFinite(raw.xp) ? raw.xp : DEFAULT_VITALS.xp,
      ),
    ),
  );
  return { hp, maxHp, xp };
}

function readLocalVitals(roomCode: string, playerId: string): VitalsState | null {
  try {
    const raw = window.localStorage.getItem(vitalsStorageKey(roomCode, playerId));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<VitalsState>;
    return clampVitals(parsed);
  } catch {
    return null;
  }
}

function saveLocalVitals(roomCode: string, playerId: string, next: VitalsState): void {
  try {
    window.localStorage.setItem(vitalsStorageKey(roomCode, playerId), JSON.stringify(next));
  } catch {
    // Ignore storage quota or private-mode errors
  }
}

function removeLocalVitals(roomCode: string, playerId: string): void {
  try {
    window.localStorage.removeItem(vitalsStorageKey(roomCode, playerId));
  } catch {
    // Ignore storage quota or private-mode errors
  }
}

function isMigrated(roomCode: string, playerId: string): boolean {
  try {
    return window.localStorage.getItem(migratedStorageKey(roomCode, playerId)) === '1';
  } catch {
    return false;
  }
}

function markMigrated(roomCode: string, playerId: string): void {
  try {
    window.localStorage.setItem(migratedStorageKey(roomCode, playerId), '1');
  } catch {
    // Ignore storage quota or private-mode errors
  }
}

function loadCompact(roomCode: string): boolean {
  try {
    return window.localStorage.getItem(compactStorageKey(roomCode)) === '1';
  } catch {
    return false;
  }
}

function saveCompact(roomCode: string, compact: boolean): void {
  try {
    if (compact) {
      window.localStorage.setItem(compactStorageKey(roomCode), '1');
    } else {
      window.localStorage.removeItem(compactStorageKey(roomCode));
    }
  } catch {
    // Ignore storage quota or private-mode errors
  }
}

function getHpColor(
  hp: number,
  maxHp: number,
): { text: string; bar: string; border: string; glow: string } {
  if (hp <= 0) {
    return {
      text: '#94a3b8',
      bar: '#64748b',
      border: 'rgba(148, 163, 184, 0.35)',
      glow: 'rgba(100, 116, 139, 0.16)',
    };
  }
  const ratio = hp / Math.max(1, maxHp);
  if (ratio <= 0.25) {
    return {
      text: '#fb7185',
      bar: '#f43f5e',
      border: 'rgba(244, 63, 94, 0.58)',
      glow: 'rgba(244, 63, 94, 0.28)',
    };
  }
  if (ratio <= 0.5) {
    return {
      text: '#fcd34d',
      bar: '#f59e0b',
      border: 'rgba(245, 158, 11, 0.52)',
      glow: 'rgba(245, 158, 11, 0.22)',
    };
  }
  return {
    text: '#6ee7b7',
    bar: '#10b981',
    border: 'rgba(16, 185, 129, 0.45)',
    glow: 'rgba(16, 185, 129, 0.2)',
  };
}

export function PersonalVitalsBar({
  roomCode,
  activePlayer,
  onMutate,
  onPushUndo,
}: PersonalVitalsBarProps): React.JSX.Element {
  const [compact, setCompact] = useState<boolean>(() => loadCompact(roomCode));
  const [open, setOpen] = useState(false);

  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const onMutateRef = useRef(onMutate);
  onMutateRef.current = onMutate;

  const isTracked = hasPlayerVitals(activePlayer);
  const vitals: VitalsState = isTracked
    ? clampVitals({
        hp: activePlayer.hp,
        maxHp: activePlayer.maxHp,
        xp: activePlayer.xp,
      })
    : DEFAULT_VITALS;

  // One-time zero-data-loss migration from localStorage to DB, and ongoing local backup mirror
  useEffect(() => {
    const playerId = activePlayer.id;
    if (isTracked) {
      const mirrored = clampVitals({
        hp: activePlayer.hp,
        maxHp: activePlayer.maxHp,
        xp: activePlayer.xp,
      });
      saveLocalVitals(roomCode, playerId, mirrored);
      markMigrated(roomCode, playerId);
      return;
    }

    if (isMigrated(roomCode, playerId)) return;
    const saved = readLocalVitals(roomCode, playerId);
    if (!saved) return;

    markMigrated(roomCode, playerId);
    onMutateRef.current((prev) => ({
      ...prev,
      players: prev.players.map((p) => {
        if (p.id !== playerId) return p;
        // Never overwrite if another device already started tracking in the DB
        if (hasPlayerVitals(p)) return p;
        return {
          ...p,
          hp: saved.hp,
          maxHp: saved.maxHp,
          xp: saved.xp,
        };
      }),
    }));
  }, [roomCode, activePlayer.id, isTracked, activePlayer.hp, activePlayer.maxHp, activePlayer.xp]);

  useEffect(() => {
    setCompact(loadCompact(roomCode));
  }, [roomCode]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open) {
      if (!dialog.open) dialog.showModal();
    } else if (dialog.open) {
      dialog.close();
    }
  }, [open]);

  useDialogLightDismiss(dialogRef, () => setOpen(false));

  const writeVitalsToRoom = (
    targetPlayerId: string,
    updater: (prevVitals: VitalsState) => VitalsState,
  ) => {
    markMigrated(roomCode, targetPlayerId);
    onMutate((prev) => ({
      ...prev,
      players: prev.players.map((p) => {
        if (p.id !== targetPlayerId) return p;
        const base = hasPlayerVitals(p)
          ? clampVitals({ hp: p.hp, maxHp: p.maxHp, xp: p.xp })
          : DEFAULT_VITALS;
        const next = clampVitals(updater(base));
        saveLocalVitals(roomCode, targetPlayerId, next);
        return {
          ...p,
          hp: next.hp,
          maxHp: next.maxHp,
          xp: next.xp,
        };
      }),
    }));
  };

  const restoreVitalsToRoom = (
    targetRoomCode: string,
    targetPlayerId: string,
    snapshot: VitalsState,
  ) => {
    const clamped = clampVitals(snapshot);
    saveLocalVitals(targetRoomCode, targetPlayerId, clamped);
    markMigrated(targetRoomCode, targetPlayerId);
    onMutate((prev) => ({
      ...prev,
      players: prev.players.map((p) =>
        p.id === targetPlayerId
          ? {
              ...p,
              hp: clamped.hp,
              maxHp: clamped.maxHp,
              xp: clamped.xp,
            }
          : p,
      ),
    }));
  };

  const adjustHp = (delta: number) => {
    haptic(12);
    writeVitalsToRoom(activePlayer.id, (prev) => ({ ...prev, hp: prev.hp + delta }));
  };

  const adjustXp = (delta: number) => {
    haptic(delta < 0 ? 10 : 14);
    writeVitalsToRoom(activePlayer.id, (prev) => ({ ...prev, xp: prev.xp + delta }));
  };

  const adjustMaxHp = (delta: number) => {
    haptic(12);
    writeVitalsToRoom(activePlayer.id, (prev) => {
      const nextMax = Math.max(1, Math.min(99, prev.maxHp + delta));
      const nextHp = prev.hp === prev.maxHp ? nextMax : Math.min(prev.hp, nextMax);
      return { ...prev, maxHp: nextMax, hp: nextHp };
    });
  };

  const setMaxHpPreset = (preset: number) => {
    haptic(14);
    writeVitalsToRoom(activePlayer.id, (prev) => {
      const nextHp = prev.hp === prev.maxHp ? preset : Math.min(prev.hp, preset);
      return { ...prev, maxHp: preset, hp: nextHp };
    });
  };

  const handleFullHeal = () => {
    haptic([14, 16]);
    writeVitalsToRoom(activePlayer.id, (prev) => ({ ...prev, hp: prev.maxHp }));
  };

  const handleResetXp = () => {
    haptic(12);
    writeVitalsToRoom(activePlayer.id, (prev) => ({ ...prev, xp: 0 }));
  };

  const handleNewScenarioReset = () => {
    if (!isTracked) return;
    const snapshot: VitalsState = { ...vitals };
    const targetRoomCode = roomCode;
    const targetPlayerId = activePlayer.id;
    const playerName = activePlayer.name;
    haptic([18, 22]);
    writeVitalsToRoom(targetPlayerId, (prev) => ({ ...prev, hp: prev.maxHp, xp: 0 }));
    onPushUndo({
      id: uid('undo'),
      label: `Reset Life & XP · ${playerName}`,
      detail: `Restores ${snapshot.hp}/${snapshot.maxHp} HP · ${snapshot.xp} XP`,
      color: '#38bdf8',
      createdAt: Date.now(),
      undo: () => restoreVitalsToRoom(targetRoomCode, targetPlayerId, snapshot),
    });
  };

  const handleStopTracking = () => {
    if (!isTracked) return;
    const snapshot: VitalsState = { ...vitals };
    const targetRoomCode = roomCode;
    const targetPlayerId = activePlayer.id;
    const playerName = activePlayer.name;
    haptic(14);
    markMigrated(targetRoomCode, targetPlayerId);
    removeLocalVitals(targetRoomCode, targetPlayerId);
    onMutate((prev) => ({
      ...prev,
      players: prev.players.map((p) =>
        p.id === targetPlayerId
          ? {
              ...p,
              hp: undefined,
              maxHp: undefined,
              xp: undefined,
            }
          : p,
      ),
    }));
    setOpen(false);
    onPushUndo({
      id: uid('undo'),
      label: `Stopped tracking Life & XP · ${playerName}`,
      detail: `Hidden from TV · Undo to restore ${snapshot.hp}/${snapshot.maxHp} HP, ${snapshot.xp} XP`,
      color: '#94a3b8',
      createdAt: Date.now(),
      undo: () => restoreVitalsToRoom(targetRoomCode, targetPlayerId, snapshot),
    });
  };

  const toggleCompact = () => {
    haptic(10);
    setCompact((prev) => {
      const next = !prev;
      saveCompact(roomCode, next);
      return next;
    });
  };

  const hpPct = Math.max(0, Math.min(100, (vitals.hp / Math.max(1, vitals.maxHp)) * 100));
  const hpStyle = getHpColor(vitals.hp, vitals.maxHp);

  return (
    <>
      {!isTracked ? (
        <button
          type="button"
          onClick={() => {
            haptic(12);
            setOpen(true);
          }}
          aria-label="Open personal Life and XP tracker"
          className="fh-focus-ring flex min-h-[40px] w-full shrink-0 select-none items-center justify-between gap-2 rounded-2xl border border-dashed border-white/20 bg-[color-mix(in_srgb,var(--fh-surface)_88%,black)] px-3 py-1.5 text-left transition-transform active:scale-[0.99]"
        >
          <span className="flex min-w-0 items-center gap-2 text-xs font-extrabold text-[var(--fh-text-heading)]">
            <Heart className="h-3.5 w-3.5 shrink-0 text-emerald-300" />
            <span className="truncate">Track Life &amp; XP</span>
          </span>
          <span className="shrink-0 rounded-lg border border-sky-400/35 bg-sky-500/12 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-sky-300">
            Sync to TV
          </span>
        </button>
      ) : compact ? (
        <button
          type="button"
          onClick={() => {
            haptic(12);
            setOpen(true);
          }}
          aria-label="Open personal Life and XP tracker"
          className="fh-focus-ring flex min-h-[38px] w-full shrink-0 select-none items-center justify-between gap-2 rounded-2xl border bg-[color-mix(in_srgb,var(--fh-surface)_92%,black)] px-3 py-1.5 text-left transition-transform active:scale-[0.99]"
          style={{
            borderColor: hpStyle.border,
            boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.1)',
          }}
        >
          <span className="flex min-w-0 items-center gap-2 text-xs font-extrabold">
            <span className="inline-flex items-center gap-1" style={{ color: hpStyle.text }}>
              <Heart className="h-3.5 w-3.5 shrink-0 fill-current/25" />
              <span className="fh-tabular">
                {vitals.hp}/{vitals.maxHp}
              </span>
            </span>
            <span className="text-[var(--fh-text-subtle)]" aria-hidden="true">
              ·
            </span>
            <span className="inline-flex items-center gap-1 text-sky-300">
              <Star className="h-3.5 w-3.5 shrink-0 fill-sky-400/20" />
              <span className="fh-tabular">{vitals.xp} XP</span>
            </span>
          </span>
          <span className="shrink-0 rounded-lg border border-white/12 bg-black/35 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[var(--fh-text-muted)]">
            Tracker
          </span>
        </button>
      ) : (
        <div
          className="grid shrink-0 grid-cols-2 gap-1.5"
          role="group"
          aria-label="Personal Life and XP tracker"
        >
          {/* Life (HP) Card */}
          <div
            className="relative flex min-w-0 items-stretch overflow-hidden rounded-2xl border bg-[color-mix(in_srgb,var(--fh-surface)_90%,black)]"
            style={{
              borderColor: hpStyle.border,
              boxShadow: `inset 0 1px 0 rgba(255,255,255,0.1), 0 0 12px ${hpStyle.glow}`,
            }}
          >
            <button
              type="button"
              disabled={vitals.hp <= 0}
              onClick={() => adjustHp(-1)}
              aria-label="Decrease HP by 1"
              className="fh-focus-ring flex min-h-[44px] min-w-[40px] shrink-0 select-none items-center justify-center border-r border-white/10 bg-rose-500/14 text-rose-300 transition-transform active:scale-95 disabled:opacity-35"
            >
              <Minus className="h-4 w-4 stroke-[2.75]" />
            </button>

            <button
              type="button"
              onClick={() => {
                haptic(12);
                setOpen(true);
              }}
              aria-label="Open personal Life and XP tracker"
              className="fh-focus-ring flex min-h-[44px] min-w-0 flex-1 select-none flex-col items-center justify-center px-1 py-1 text-center transition-colors active:bg-white/5"
            >
              <span className="flex items-center gap-1 text-[9px] font-bold uppercase tracking-wider text-[var(--fh-text-muted)]">
                <Heart className="h-3 w-3 shrink-0" style={{ color: hpStyle.text }} />
                HP
              </span>
              <span
                className="fh-tabular text-sm font-black leading-tight sm:text-base"
                style={{ color: hpStyle.text }}
              >
                {vitals.hp}/{vitals.maxHp}
              </span>
            </button>

            <button
              type="button"
              disabled={vitals.hp >= vitals.maxHp}
              onClick={() => adjustHp(1)}
              aria-label="Increase HP by 1"
              className="fh-focus-ring flex min-h-[44px] min-w-[40px] shrink-0 select-none items-center justify-center border-l border-white/10 bg-emerald-500/14 text-emerald-300 transition-transform active:scale-95 disabled:opacity-35"
            >
              <Plus className="h-4 w-4 stroke-[2.75]" />
            </button>

            {/* Bottom health progress bar */}
            <span
              className="pointer-events-none absolute inset-x-0 bottom-0 h-[3px] bg-black/50"
              aria-hidden="true"
            >
              <span
                className="block h-full transition-all duration-200"
                style={{ width: `${hpPct}%`, backgroundColor: hpStyle.bar }}
              />
            </span>
          </div>

          {/* XP Card */}
          <div
            className="relative flex min-w-0 items-stretch overflow-hidden rounded-2xl border border-sky-400/45 bg-[color-mix(in_srgb,var(--fh-surface)_90%,black)]"
            style={{
              boxShadow: 'inset 0 1px 0 rgba(186,230,253,0.14), 0 0 12px rgba(56,189,248,0.18)',
            }}
          >
            <button
              type="button"
              disabled={vitals.xp <= 0}
              onClick={() => adjustXp(-1)}
              aria-label="Decrease XP by 1"
              className="fh-focus-ring flex min-h-[44px] min-w-[40px] shrink-0 select-none items-center justify-center border-r border-white/10 bg-white/5 text-[var(--fh-text-muted)] transition-transform active:scale-95 disabled:opacity-35"
            >
              <Minus className="h-4 w-4 stroke-[2.75]" />
            </button>

            <button
              type="button"
              onClick={() => {
                haptic(12);
                setOpen(true);
              }}
              aria-label="Open personal Life and XP tracker"
              className="fh-focus-ring flex min-h-[44px] min-w-0 flex-1 select-none flex-col items-center justify-center px-1 py-1 text-center transition-colors active:bg-white/5"
            >
              <span className="flex items-center gap-1 text-[9px] font-bold uppercase tracking-wider text-[var(--fh-text-muted)]">
                <Star className="h-3 w-3 shrink-0 text-sky-300" />
                XP
              </span>
              <span className="fh-tabular text-sm font-black leading-tight text-sky-300 sm:text-base">
                {vitals.xp}
              </span>
            </button>

            <button
              type="button"
              disabled={vitals.xp >= 99}
              onClick={() => adjustXp(1)}
              aria-label="Increase XP by 1"
              className="fh-focus-ring flex min-h-[44px] min-w-[40px] shrink-0 select-none items-center justify-center border-l border-white/10 bg-sky-500/18 text-sky-200 transition-transform active:scale-95 disabled:opacity-35"
            >
              <Plus className="h-4 w-4 stroke-[2.75]" />
            </button>
          </div>
        </div>
      )}

      {/* Personal Life & XP Options Bottom Sheet */}
      <dialog
        ref={dialogRef}
        aria-labelledby={titleId}
        {...({ closedby: 'any' } as Record<string, string>)}
        onClose={() => setOpen(false)}
        className="fh-safe-bottom m-0 mt-auto max-h-[90dvh] w-full max-w-none overflow-y-auto overscroll-contain rounded-t-[28px] border border-b-0 border-[var(--fh-border-strong)] bg-[#0b131d] p-0 text-[var(--fh-text)] shadow-[0_-18px_50px_rgba(0,0,0,0.85)] [&::backdrop]:overflow-hidden [&::backdrop]:overscroll-contain [&::backdrop]:bg-black/75 [&::backdrop]:backdrop-blur-[3px]"
      >
        <div className="mx-auto flex w-full max-w-md flex-col gap-4 px-4 pb-6 pt-2.5">
          <div className="mx-auto h-1.5 w-12 rounded-full bg-white/20" aria-hidden="true" />

          {/* Header */}
          <div className="flex items-center justify-between gap-2">
            <div className="flex min-w-0 items-center gap-2.5">
              <ClassCrest iconId={activePlayer.iconId} color={activePlayer.color} size={32} />
              <div className="min-w-0">
                <h2
                  id={titleId}
                  className="fh-display truncate text-base font-bold text-[var(--fh-text-heading)]"
                >
                  {activePlayer.name} — Life &amp; XP
                </h2>
                <p className="text-xs text-[var(--fh-text-muted)]">
                  Synced to TV · Optional per hero
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="Close Life and XP tracker"
              className="fh-focus-ring flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-[var(--fh-border)] bg-[var(--fh-surface-2)] text-[var(--fh-text-muted)]"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          {!isTracked && (
            <div className="rounded-2xl border border-sky-400/30 bg-sky-500/10 px-3.5 py-2.5 text-xs text-sky-100">
              Not currently shown on the TV. Tap any HP, Max HP, or XP control below to start
              tracking and sync live.
            </div>
          )}

          {/* Life (HP) Section */}
          <section className="flex flex-col gap-2.5 rounded-2xl border border-white/10 bg-[#0e1722] p-3.5">
            <div className="flex items-center justify-between gap-2">
              <span className="flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-[var(--fh-text-muted)]">
                <Heart className="h-4 w-4" style={{ color: hpStyle.text }} />
                Life (HP)
              </span>
              <span
                className="fh-display fh-tabular text-2xl font-black leading-none"
                style={{ color: hpStyle.text }}
              >
                {vitals.hp}{' '}
                <span className="text-base font-bold text-[var(--fh-text-muted)]">
                  / {vitals.maxHp}
                </span>
              </span>
            </div>

            <div className="h-2.5 w-full overflow-hidden rounded-full bg-black/50">
              <div
                className="h-full rounded-full transition-all duration-200"
                style={{ width: `${hpPct}%`, backgroundColor: hpStyle.bar }}
              />
            </div>

            <div className="grid grid-cols-4 gap-1.5">
              {[
                { delta: -5, label: '-5', cls: 'border-rose-500/45 bg-rose-500/18 text-rose-200' },
                { delta: -1, label: '-1', cls: 'border-rose-500/35 bg-rose-500/12 text-rose-300' },
                {
                  delta: 1,
                  label: '+1',
                  cls: 'border-emerald-500/35 bg-emerald-500/12 text-emerald-300',
                },
                {
                  delta: 5,
                  label: '+5',
                  cls: 'border-emerald-500/45 bg-emerald-500/18 text-emerald-200',
                },
              ].map((btn) => {
                const disabled =
                  btn.delta < 0 ? vitals.hp <= 0 : isTracked && vitals.hp >= vitals.maxHp;
                return (
                  <button
                    key={btn.label}
                    type="button"
                    disabled={disabled}
                    onClick={() => adjustHp(btn.delta)}
                    className={`fh-focus-ring fh-tabular flex min-h-[48px] items-center justify-center rounded-xl border text-base font-black transition-transform active:scale-95 disabled:opacity-35 ${btn.cls}`}
                  >
                    {btn.label}
                  </button>
                );
              })}
            </div>

            <div className="flex items-center justify-between gap-2 pt-0.5">
              <button
                type="button"
                disabled={isTracked && vitals.hp === vitals.maxHp}
                onClick={handleFullHeal}
                className="fh-focus-ring flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-xl border border-emerald-400/40 bg-emerald-500/12 px-3 text-xs font-extrabold uppercase tracking-wider text-emerald-200 transition-transform active:scale-95 disabled:opacity-35"
              >
                <Sparkles className="h-4 w-4 shrink-0" />
                {isTracked ? 'Full Heal' : 'Start at Full'}
              </button>

              <div className="flex items-center gap-1 rounded-xl border border-[var(--fh-border)] bg-black/35 p-1">
                <button
                  type="button"
                  disabled={vitals.maxHp <= 1}
                  onClick={() => adjustMaxHp(-1)}
                  aria-label="Decrease max HP"
                  className="fh-focus-ring flex h-9 w-9 items-center justify-center rounded-lg bg-[var(--fh-surface-2)] text-[var(--fh-text-heading)] active:scale-95 disabled:opacity-35"
                >
                  <Minus className="h-4 w-4" />
                </button>
                <div className="min-w-[54px] px-1 text-center">
                  <div className="text-[9px] font-bold uppercase tracking-wider text-[var(--fh-text-muted)]">
                    Max HP
                  </div>
                  <div className="fh-tabular text-sm font-black leading-tight text-[var(--fh-text-heading)]">
                    {vitals.maxHp}
                  </div>
                </div>
                <button
                  type="button"
                  disabled={vitals.maxHp >= 99}
                  onClick={() => adjustMaxHp(1)}
                  aria-label="Increase max HP"
                  className="fh-focus-ring flex h-9 w-9 items-center justify-center rounded-lg bg-[var(--fh-surface-2)] text-[var(--fh-text-heading)] active:scale-95 disabled:opacity-35"
                >
                  <Plus className="h-4 w-4" />
                </button>
              </div>
            </div>

            <div className="flex flex-col gap-1.5">
              <span className="text-[10px] font-bold uppercase tracking-wider text-[var(--fh-text-muted)]">
                Quick Max HP Presets
              </span>
              <div className="grid grid-cols-7 gap-1">
                {MAX_HP_PRESETS.map((preset) => {
                  const selected = isTracked && vitals.maxHp === preset;
                  return (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => setMaxHpPreset(preset)}
                      aria-pressed={selected}
                      className={`fh-focus-ring fh-tabular flex min-h-[44px] items-center justify-center rounded-xl border text-xs font-black transition-transform active:scale-95 ${
                        selected
                          ? 'border-emerald-300 bg-emerald-500/25 text-emerald-100'
                          : 'border-white/10 bg-[var(--fh-surface-2)] text-[var(--fh-text-muted)]'
                      }`}
                    >
                      {preset}
                    </button>
                  );
                })}
              </div>
            </div>
          </section>

          {/* XP Section */}
          <section className="flex flex-col gap-2.5 rounded-2xl border border-sky-400/30 bg-[#0e1722] p-3.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-[var(--fh-text-muted)]">
                  <Star className="h-4 w-4 text-sky-300" />
                  XP
                </span>
                <span className="fh-display fh-tabular text-2xl font-black leading-none text-sky-300">
                  {vitals.xp}
                </span>
              </div>
              <button
                type="button"
                disabled={!isTracked || vitals.xp === 0}
                onClick={handleResetXp}
                className="fh-focus-ring min-h-[40px] rounded-xl border border-white/12 bg-[var(--fh-surface-2)] px-3 text-xs font-bold uppercase tracking-wider text-[var(--fh-text-muted)] transition-transform active:scale-95 disabled:opacity-35"
              >
                Reset XP
              </button>
            </div>

            <div className="grid grid-cols-4 gap-1.5">
              {[
                {
                  delta: -1,
                  label: '-1',
                  cls: 'border-white/15 bg-white/5 text-[var(--fh-text-heading)]',
                },
                { delta: 1, label: '+1', cls: 'border-sky-400/40 bg-sky-500/16 text-sky-200' },
                { delta: 2, label: '+2', cls: 'border-sky-400/45 bg-sky-500/20 text-sky-100' },
                { delta: 5, label: '+5', cls: 'border-sky-300/60 bg-sky-500/28 text-white' },
              ].map((btn) => {
                const disabled = btn.delta < 0 ? !isTracked || vitals.xp <= 0 : vitals.xp >= 99;
                return (
                  <button
                    key={btn.label}
                    type="button"
                    disabled={disabled}
                    onClick={() => adjustXp(btn.delta)}
                    className={`fh-focus-ring fh-tabular flex min-h-[48px] items-center justify-center rounded-xl border text-base font-black transition-transform active:scale-95 disabled:opacity-35 ${btn.cls}`}
                  >
                    {btn.label}
                  </button>
                );
              })}
            </div>
          </section>

          {/* Bottom Options Row */}
          <div className="flex flex-col gap-2">
            {isTracked && (
              <>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={handleNewScenarioReset}
                    className="fh-focus-ring flex min-h-[48px] items-center justify-center gap-1.5 rounded-2xl border border-amber-400/45 bg-amber-500/12 px-2 text-xs font-extrabold uppercase tracking-wide text-amber-200 transition-transform active:scale-95"
                  >
                    <RotateCcw className="h-4 w-4 shrink-0" />
                    New Scenario Reset
                  </button>
                  <button
                    type="button"
                    onClick={toggleCompact}
                    className="fh-focus-ring flex min-h-[48px] items-center justify-center rounded-2xl border border-[var(--fh-border)] bg-[var(--fh-surface-2)] px-2 text-xs font-extrabold uppercase tracking-wide text-[var(--fh-text-heading)] transition-transform active:scale-95"
                  >
                    {compact ? 'Full Bar' : 'Compact Bar'}
                  </button>
                </div>

                <button
                  type="button"
                  onClick={handleStopTracking}
                  className="fh-focus-ring flex min-h-[46px] w-full items-center justify-center gap-1.5 rounded-2xl border border-white/15 bg-white/5 px-3 text-xs font-bold uppercase tracking-wider text-[var(--fh-text-muted)] transition-transform active:scale-95"
                >
                  <EyeOff className="h-4 w-4 shrink-0" />
                  Stop Tracking (Hide on TV)
                </button>
              </>
            )}

            <button
              type="button"
              onClick={() => setOpen(false)}
              className="fh-focus-ring min-h-[48px] w-full rounded-2xl border border-sky-300 bg-sky-400 text-sm font-black uppercase tracking-wider text-slate-950 shadow-[0_0_20px_rgba(56,189,248,0.3)] transition-transform active:scale-[0.98]"
            >
              Done
            </button>
          </div>
        </div>
      </dialog>
    </>
  );
}
