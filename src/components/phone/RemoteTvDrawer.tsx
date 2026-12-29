import React, { useEffect, useId, useRef, useState } from 'react';
import {
  Castle,
  LogOut,
  Monitor,
  QrCode,
  Skull,
  Snowflake,
  Sparkles,
  Sun,
  Swords,
  Trophy,
  Tv,
  X,
  Zap,
} from 'lucide-react';
import type { RoomState, TVModeId, TVThemeId } from '../../types/room';
import { THEMES, TV_MODES, uid } from '../../lib/constants';
import { haptic, useDialogLightDismiss } from './UndoToast';

export interface RemoteTvDrawerProps {
  open: boolean;
  room: RoomState;
  syncMode: 'cloud' | 'local';
  onClose: () => void;
  onMutate: (mutator: (prev: RoomState) => RoomState) => void;
  onOpenQr: () => void;
  onSwitchRole: (role: 'tv') => void;
  onLeaveRoom: () => void;
}

function getTvModeIcon(iconName: string): React.JSX.Element {
  switch (iconName) {
    case 'swords':
      return <Swords className="h-4 w-4" />;
    case 'skull':
      return <Skull className="h-4 w-4" />;
    case 'castle':
      return <Castle className="h-4 w-4" />;
    case 'sparkles':
      return <Sparkles className="h-4 w-4" />;
    case 'trophy':
      return <Trophy className="h-4 w-4" />;
    default:
      return <Monitor className="h-4 w-4" />;
  }
}

export function RemoteTvDrawer({
  open,
  room,
  syncMode,
  onClose,
  onMutate,
  onOpenQr,
  onSwitchRole,
  onLeaveRoom,
}: RemoteTvDrawerProps): React.JSX.Element {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const [confirmLeave, setConfirmLeave] = useState(false);

  useDialogLightDismiss(dialogRef, onClose);

  useEffect(() => {
    if (!open) {
      setConfirmLeave(false);
    }
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open) {
      if (!dialog.open) dialog.showModal();
    } else if (dialog.open) {
      dialog.close();
    }
  }, [open]);

  const setMode = (mode: TVModeId) => {
    haptic(14);
    onMutate((prev) => ({
      ...prev,
      tvMode: mode,
      showdown: mode === 'showdown' ? prev.showdown : { kind: 'none', startedAt: Date.now() },
    }));
  };

  const setTheme = (theme: TVThemeId) => {
    haptic(14);
    onMutate((prev) => ({ ...prev, theme }));
  };

  const toggleAutoSwitch = () => {
    haptic(12);
    onMutate((prev) => ({ ...prev, autoSwitchModes: !prev.autoSwitchModes }));
  };

  const toggleSeason = () => {
    haptic(14);
    onMutate((prev) => ({
      ...prev,
      outpost: {
        ...prev.outpost,
        season: prev.outpost.season === 'winter' ? 'summer' : 'winter',
      },
    }));
  };

  const triggerInitiativeCountdown = () => {
    haptic([24, 32, 24]);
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
          subtitle: '3… 2… 1… reveal on TV',
          color: '#38bdf8',
          at: now,
        },
      ],
    }));
    onClose();
  };

  const triggerScenarioComplete = (outcome: 'victory' | 'defeat') => {
    haptic([30, 40, 60]);
    const now = Date.now();
    onMutate((prev) => {
      const next: RoomState = {
        ...prev,
        scenarioActive: false,
        tvMode: prev.autoSwitchModes ? 'showdown' : prev.tvMode,
        lastSfx:
          outcome === 'victory'
            ? {
                id: uid('sfx'),
                sfxId: 'victory_fanfare',
                triggeredBy: 'Phone Remote',
                at: now,
              }
            : {
                id: uid('sfx'),
                sfxId: 'exhaust_bell',
                triggeredBy: 'Phone Remote',
                at: now,
              },
        showdown: {
          kind: 'scenario_complete',
          startedAt: now,
          winnerTitle: outcome === 'victory' ? 'VICTORY!' : 'DEFEAT',
          winnerName: prev.scenarioTitle.slice(0, 80),
        },
        activeToasts: [
          ...prev.activeToasts.slice(-11),
          {
            id: uid('toast'),
            kind: 'system',
            title: outcome === 'victory' ? 'Scenario Victory!' : 'Scenario Defeat',
            subtitle: `#${prev.scenarioNumber} ${prev.scenarioTitle}`,
            color: outcome === 'victory' ? '#34d399' : '#f87171',
            at: now,
          },
        ],
      };

      return next;
    });
    onClose();
  };

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      onClose={onClose}
      className="fh-safe-bottom m-0 mt-auto max-h-[88dvh] w-full max-w-none overflow-y-auto overscroll-contain rounded-t-[28px] border border-b-0 border-[var(--fh-border-strong)] bg-[#0b131d] p-0 text-[var(--fh-text)] shadow-[0_-18px_50px_rgba(0,0,0,0.85)] [&::backdrop]:overflow-hidden [&::backdrop]:overscroll-contain [&::backdrop]:bg-black/75 [&::backdrop]:backdrop-blur-[3px]"
    >
      <div className="mx-auto flex w-full max-w-lg flex-col gap-3.5 px-4 pb-6 pt-2.5">
        <div className="mx-auto h-1.5 w-12 rounded-full bg-white/20" aria-hidden="true" />

        {/* Header */}
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-[var(--fh-accent)] bg-[var(--fh-accent-soft)] text-[var(--fh-accent-2)]">
              <Tv className="h-5 w-5" />
            </div>
            <div>
              <h2 id={titleId} className="fh-display text-base font-bold text-[var(--fh-text-heading)]">
                TV Remote Control
              </h2>
              <p className="text-xs text-[var(--fh-text-muted)]">
                Room <span className="fh-tabular font-bold text-[var(--fh-accent-2)]">{room.roomCode}</span> ·{' '}
                {syncMode === 'cloud' ? 'Cloud Sync' : 'Local Live-Sync'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close TV remote"
            className="fh-focus-ring flex h-11 w-11 items-center justify-center rounded-xl border border-[var(--fh-border)] bg-[var(--fh-surface-2)] text-[var(--fh-text-muted)] active:scale-95"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Dramatic Showdown Triggers */}
        <div className="grid grid-cols-1 gap-2">
          <button
            type="button"
            onClick={triggerInitiativeCountdown}
            className="fh-focus-ring flex min-h-[54px] items-center justify-center gap-2 rounded-2xl border border-[var(--fh-accent-2)] bg-[var(--fh-accent)] px-4 text-sm font-black uppercase tracking-wider text-[var(--fh-accent-ink)] shadow-[0_0_22px_var(--fh-accent-glow)] transition-transform active:scale-[0.97]"
          >
            <Zap className="h-5 w-5" />
            Flip Initiatives (3-2-1 TV Showdown)
          </button>

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => triggerScenarioComplete('victory')}
              className="fh-focus-ring flex min-h-[48px] items-center justify-center gap-1.5 rounded-xl border border-emerald-500/50 bg-emerald-500/15 text-sm font-extrabold text-emerald-200 transition-transform active:scale-95"
            >
              <Trophy className="h-4 w-4" />
              Scenario Victory
            </button>
            <button
              type="button"
              onClick={() => triggerScenarioComplete('defeat')}
              className="fh-focus-ring flex min-h-[48px] items-center justify-center gap-1.5 rounded-xl border border-rose-500/50 bg-rose-500/15 text-sm font-extrabold text-rose-200 transition-transform active:scale-95"
            >
              <Skull className="h-4 w-4" />
              Scenario Defeat
            </button>
          </div>
        </div>

        {/* 5 TV Modes */}
        <div>
          <div className="mb-1.5 text-[11px] font-bold uppercase tracking-[0.14em] text-[var(--fh-text-muted)]">
            TV Display Mode
          </div>
          <div className="grid grid-cols-5 gap-1.5">
            {TV_MODES.map((m) => {
              const active = room.tvMode === m.id;
              return (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setMode(m.id)}
                  className={`fh-focus-ring flex min-h-[58px] flex-col items-center justify-center gap-1 rounded-xl border px-1 text-[11px] font-bold transition-transform active:scale-95 ${
                    active
                      ? 'border-[var(--fh-accent)] bg-[var(--fh-accent-soft)] text-[var(--fh-accent-2)]'
                      : 'border-[var(--fh-border)] bg-[var(--fh-surface)] text-[var(--fh-text-muted)]'
                  }`}
                >
                  {getTvModeIcon(m.icon)}
                  <span>{m.shortLabel}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* 4 TV Themes */}
        <div>
          <div className="mb-1.5 text-[11px] font-bold uppercase tracking-[0.14em] text-[var(--fh-text-muted)]">
            TV Theme Palette
          </div>
          <div className="grid grid-cols-2 gap-2">
            {THEMES.map((t) => {
              const active = room.theme === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setTheme(t.id)}
                  className={`fh-focus-ring flex min-h-[52px] items-center gap-2.5 rounded-xl border px-3 text-left transition-transform active:scale-95 ${
                    active
                      ? 'border-[var(--fh-accent)] bg-[var(--fh-accent-soft)]'
                      : 'border-[var(--fh-border)] bg-[var(--fh-surface)]'
                  }`}
                >
                  <span
                    className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-white/25"
                    style={{ backgroundColor: t.bgPreview }}
                  >
                    <span
                      className="h-3 w-3 rounded-full"
                      style={{ backgroundColor: t.accent }}
                    />
                  </span>
                  <div className="min-w-0">
                    <div className="truncate text-xs font-extrabold text-[var(--fh-text-heading)]">
                      {t.label}
                    </div>
                    <div className="truncate text-[10px] text-[var(--fh-text-subtle)]">
                      {active ? 'Active theme' : t.id}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Quick Toggles */}
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={toggleAutoSwitch}
            aria-pressed={room.autoSwitchModes}
            className={`fh-focus-ring flex min-h-[48px] items-center justify-center gap-2 rounded-xl border px-3 text-xs font-bold transition-transform active:scale-95 ${
              room.autoSwitchModes
                ? 'border-[var(--fh-accent)] bg-[var(--fh-accent-soft)] text-[var(--fh-accent-2)]'
                : 'border-[var(--fh-border)] bg-[var(--fh-surface)] text-[var(--fh-text-muted)]'
            }`}
          >
            <Sparkles className="h-4 w-4" />
            Auto-Switch: {room.autoSwitchModes ? 'ON' : 'OFF'}
          </button>

          <button
            type="button"
            onClick={toggleSeason}
            className="fh-focus-ring flex min-h-[48px] items-center justify-center gap-2 rounded-xl border border-[var(--fh-border)] bg-[var(--fh-surface)] px-3 text-xs font-bold text-[var(--fh-text-heading)] transition-transform active:scale-95"
          >
            {room.outpost.season === 'winter' ? (
              <>
                <Snowflake className="h-4 w-4 text-sky-300" />
                Season: Winter
              </>
            ) : (
              <>
                <Sun className="h-4 w-4 text-amber-300" />
                Season: Summer
              </>
            )}
          </button>
        </div>

        {/* Utility Row */}
        <div className="grid grid-cols-2 gap-2 border-t border-[var(--fh-border)] pt-3">
          <button
            type="button"
            onClick={() => {
              onClose();
              onOpenQr();
            }}
            className="fh-focus-ring flex min-h-[48px] items-center justify-center gap-2 rounded-xl border border-[var(--fh-border)] bg-[var(--fh-surface-2)] text-xs font-bold text-[var(--fh-text-heading)] active:scale-95"
          >
            <QrCode className="h-4 w-4" />
            Show Join QR
          </button>

          <button
            type="button"
            onClick={() => {
              onClose();
              onSwitchRole('tv');
            }}
            className="fh-focus-ring flex min-h-[48px] items-center justify-center gap-2 rounded-xl border border-[var(--fh-border)] bg-[var(--fh-surface-2)] text-xs font-bold text-[var(--fh-text-heading)] active:scale-95"
          >
            <Monitor className="h-4 w-4" />
            Switch to TV Mode
          </button>
        </div>

        <button
          type="button"
          onClick={() => {
            if (!confirmLeave) {
              setConfirmLeave(true);
              return;
            }
            haptic(24);
            onClose();
            onLeaveRoom();
          }}
          className={`fh-focus-ring flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl border text-xs font-bold uppercase tracking-wider transition-colors ${
            confirmLeave
              ? 'border-rose-500 bg-rose-500/25 text-rose-100'
              : 'border-rose-500/30 bg-rose-500/10 text-rose-300'
          }`}
        >
          <LogOut className="h-4 w-4" />
          {confirmLeave ? 'Tap Again to Leave Room' : 'Leave Room'}
        </button>
      </div>
    </dialog>
  );
}
