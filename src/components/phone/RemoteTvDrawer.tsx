import React, { useEffect, useId, useRef, useState } from 'react';
import {
  Castle,
  LogOut,
  Monitor,
  Play,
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
import type {
  RoomState,
  ScenarioLogEntry,
  ScenarioOutcome,
  TVModeId,
  TVThemeId,
} from '../../types/room';
import {
  createDefaultElements,
  createEmptyStats,
  THEMES,
  TV_MODES,
  uid,
} from '../../lib/constants';
import { settleOpenBets } from '../../lib/betSettlement';
import { haptic, useDialogLightDismiss } from './UndoToast';

export interface SetupNextScenarioOptions {
  nextNumber: number;
  nextTitle: string;
  saveCurrent: boolean;
  currentOutcome: ScenarioOutcome;
  currentNotes: string;
  resetRoundAndState: boolean;
  clearBosses: boolean;
  advanceWeek: boolean;
  resetStats: boolean;
  clearOpenBets: boolean;
}

function tallyTopVotedPlayerName(
  room: RoomState,
  field: 'mvpPlayerId' | 'failPlayerId',
): string | undefined {
  const counts = new Map<string, number>();
  for (const ballot of Object.values(room.votes)) {
    const id = ballot[field];
    if (!id) continue;
    counts.set(id, (counts.get(id) ?? 0) + 1);
  }
  let bestId = '';
  let bestCount = 0;
  for (const [id, count] of counts.entries()) {
    if (count > bestCount) {
      bestCount = count;
      bestId = id;
    }
  }
  if (!bestId) return undefined;
  return room.players.find((p) => p.id === bestId)?.name;
}

function resolveScenarioMvp(room: RoomState): string {
  const voted = tallyTopVotedPlayerName(room, 'mvpPlayerId');
  if (voted) return voted;
  const sortedByKills = [...room.players].sort((a, b) => b.stats.kills - a.stats.kills);
  if (sortedByKills[0] && sortedByKills[0].stats.kills > 0) {
    return sortedByKills[0].name;
  }
  return 'Party';
}

export function applySetupNextScenario(
  prev: RoomState,
  opts: SetupNextScenarioOptions,
): RoomState {
  const now = Date.now();
  const nextNumber = Math.max(1, Math.min(999, Math.round(opts.nextNumber) || prev.scenarioNumber + 1));
  const nextTitle = (opts.nextTitle.trim() || `Scenario ${nextNumber}`).slice(0, 120);
  const todayIso = new Date(now).toISOString().slice(0, 10);

  let nextHistory = prev.history;
  if (opts.saveCurrent && prev.scenarioNumber > 0) {
    const alreadyLogged = prev.history.some(
      (entry) =>
        entry.scenarioNumber === prev.scenarioNumber &&
        entry.name === prev.scenarioTitle &&
        entry.dateIso === todayIso,
    );
    if (!alreadyLogged) {
      const mvpName = resolveScenarioMvp(prev);
      const failName = tallyTopVotedPlayerName(prev, 'failPlayerId');
      const totalLoot = prev.players.reduce((sum, p) => sum + p.stats.loot, 0);
      const entry: ScenarioLogEntry = {
        id: uid('log'),
        scenarioNumber: prev.scenarioNumber,
        name: prev.scenarioTitle,
        outcome: opts.currentOutcome,
        rounds: Math.max(1, prev.round),
        mvpName,
        ...(failName ? { failName } : {}),
        totalLoot,
        notes: opts.currentNotes.trim().slice(0, 240),
        dateIso: todayIso,
      };
      nextHistory = [entry, ...prev.history];
    }
  }

  return {
    ...prev,
    scenarioNumber: nextNumber,
    scenarioTitle: nextTitle,
    scenarioActive: true,
    tvMode: 'combat',
    showdown: { kind: 'none', startedAt: now },
    history: nextHistory,
    ...(opts.resetRoundAndState
      ? {
          round: 1,
          elements: createDefaultElements(),
          initiatives: prev.initiatives.map((e) => ({
            ...e,
            locked: false,
            value: null,
          })),
          initiativePhase: 'hidden' as const,
          votes: {},
          votePhase: 'closed' as const,
        }
      : {}),
    ...(opts.clearBosses ? { bosses: [] } : {}),
    ...(opts.advanceWeek
      ? {
          outpost: {
            ...prev.outpost,
            week: Math.min(99, prev.outpost.week + 1),
          },
        }
      : {}),
    ...(opts.resetStats || opts.resetRoundAndState
      ? {
          players: prev.players.map((p) => {
            const hasVitals =
              typeof p.maxHp === 'number' || typeof p.hp === 'number' || typeof p.xp === 'number';
            return {
              ...p,
              ...(opts.resetStats ? { stats: createEmptyStats() } : {}),
              ...(opts.resetRoundAndState && hasVitals
                ? { hp: p.maxHp ?? 10, maxHp: p.maxHp ?? 10, xp: 0 }
                : {}),
            };
          }),
        }
      : {}),
    ...(opts.clearOpenBets
      ? { bets: prev.bets.filter((b) => b.status !== 'open') }
      : {}),
    activeToasts: [
      ...prev.activeToasts.slice(-11),
      {
        id: uid('toast'),
        kind: 'system',
        title: `Scenario #${nextNumber} Begins!`,
        subtitle: nextTitle,
        color: '#38bdf8',
        at: now,
      },
    ],
  };
}

export interface SetupNextScenarioPanelProps {
  room: RoomState;
  onStart: (opts: SetupNextScenarioOptions) => void;
  onCancel: () => void;
}

export function SetupNextScenarioPanel({
  room,
  onStart,
  onCancel,
}: SetupNextScenarioPanelProps): React.JSX.Element {
  const [nextNumber, setNextNumber] = useState<number>(room.scenarioNumber + 1);
  const [nextTitle, setNextTitle] = useState<string>('');
  const [saveCurrent, setSaveCurrent] = useState<boolean>(room.scenarioNumber > 0);
  const [currentOutcome, setCurrentOutcome] = useState<ScenarioOutcome>(
    room.showdown.winnerTitle?.toUpperCase().includes('DEFEAT') ? 'defeat' : 'victory',
  );
  const [currentNotes, setCurrentNotes] = useState<string>('');
  const [resetRoundAndState, setResetRoundAndState] = useState<boolean>(true);
  const [clearBosses, setClearBosses] = useState<boolean>(true);
  const [advanceWeek, setAdvanceWeek] = useState<boolean>(true);
  const [resetStats, setResetStats] = useState<boolean>(false);
  const [clearOpenBets, setClearOpenBets] = useState<boolean>(false);

  useEffect(() => {
    setNextNumber(room.scenarioNumber + 1);
    setSaveCurrent(room.scenarioNumber > 0);
  }, [room.scenarioNumber]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    haptic([20, 24, 32]);
    onStart({
      nextNumber,
      nextTitle,
      saveCurrent,
      currentOutcome,
      currentNotes,
      resetRoundAndState,
      clearBosses,
      advanceWeek,
      resetStats,
      clearOpenBets,
    });
  };

  const toggleItems: Array<{
    checked: boolean;
    onChange: (next: boolean) => void;
    label: string;
  }> = [
    {
      checked: resetRoundAndState,
      onChange: setResetRoundAndState,
      label: 'Reset round to 1, elements, initiatives & votes',
    },
    {
      checked: clearBosses,
      onChange: setClearBosses,
      label: 'Clear active bosses & foes',
    },
    {
      checked: advanceWeek,
      onChange: setAdvanceWeek,
      label: `Advance Outpost Week (${room.outpost.week} → ${Math.min(99, room.outpost.week + 1)})`,
    },
    {
      checked: resetStats,
      onChange: setResetStats,
      label: 'Reset per-scenario hero stats (keeps badges & bet pts)',
    },
    {
      checked: clearOpenBets,
      onChange: setClearOpenBets,
      label: 'Clear open side-bets',
    },
  ];

  return (
    <form
      onSubmit={handleSubmit}
      className="flex flex-col gap-2.5 rounded-2xl border border-[var(--fh-accent)] bg-[color-mix(in_srgb,var(--fh-surface)_95%,black)] p-3"
    >
      <div className="flex items-center justify-between gap-2">
        <div className="fh-display flex items-center gap-1.5 text-sm font-bold text-[var(--fh-accent-2)]">
          <Play className="h-4 w-4" />
          Setup Next Scenario
        </div>
        <button
          type="button"
          onClick={onCancel}
          className="text-xs font-semibold text-[var(--fh-text-muted)] hover:text-white"
        >
          Close
        </button>
      </div>

      <div className="grid grid-cols-[76px_1fr] gap-2">
        <label className="flex flex-col gap-1 text-[10px] font-bold uppercase tracking-wide text-[var(--fh-text-muted)]">
          #
          <input
            type="number"
            min={1}
            max={999}
            value={nextNumber}
            onChange={(e) => setNextNumber(Number(e.target.value))}
            className="fh-tabular min-h-[42px] rounded-xl border border-white/15 bg-[#070d14] px-2.5 text-sm font-bold text-white focus:border-[var(--fh-accent)] focus:outline-none"
          />
        </label>
        <label className="flex flex-col gap-1 text-[10px] font-bold uppercase tracking-wide text-[var(--fh-text-muted)]">
          Scenario Title
          <input
            type="text"
            maxLength={120}
            value={nextTitle}
            onChange={(e) => setNextTitle(e.target.value)}
            placeholder="e.g. Frozen Cavern"
            className="min-h-[42px] rounded-xl border border-white/15 bg-[#070d14] px-3 text-sm text-white placeholder:text-[var(--fh-text-subtle)] focus:border-[var(--fh-accent)] focus:outline-none"
          />
        </label>
      </div>

      {room.scenarioNumber > 0 && (
        <div className="flex flex-col gap-2 rounded-xl border border-white/10 bg-black/25 p-2.5">
          <label className="flex min-h-[34px] cursor-pointer items-center gap-2.5 text-xs font-semibold text-[var(--fh-text-heading)]">
            <input
              type="checkbox"
              checked={saveCurrent}
              onChange={(e) => setSaveCurrent(e.target.checked)}
              className="h-4 w-4 accent-[var(--fh-accent)]"
            />
            <span>
              Save current (#{room.scenarioNumber} {room.scenarioTitle}) to History
            </span>
          </label>
          {saveCurrent && (
            <>
              <div className="grid grid-cols-2 gap-1.5">
                {(['victory', 'defeat'] as ScenarioOutcome[]).map((out) => (
                  <button
                    key={out}
                    type="button"
                    onClick={() => setCurrentOutcome(out)}
                    className={`min-h-[36px] rounded-lg border text-[11px] font-black uppercase ${
                      currentOutcome === out
                        ? out === 'victory'
                          ? 'border-emerald-400 bg-emerald-500/20 text-emerald-200'
                          : 'border-rose-400 bg-rose-500/20 text-rose-200'
                        : 'border-white/10 text-[var(--fh-text-muted)]'
                    }`}
                  >
                    {out}
                  </button>
                ))}
              </div>
              <input
                type="text"
                maxLength={240}
                value={currentNotes}
                onChange={(e) => setCurrentNotes(e.target.value)}
                placeholder="Recap note (optional)"
                className="min-h-[38px] rounded-lg border border-white/15 bg-[#070d14] px-2.5 text-xs text-white placeholder:text-[var(--fh-text-subtle)]"
              />
            </>
          )}
        </div>
      )}

      <div className="flex flex-col gap-1 rounded-xl border border-white/10 bg-black/20 p-2">
        {toggleItems.map((item) => (
          <label
            key={item.label}
            className="flex min-h-[34px] cursor-pointer items-center gap-2.5 px-1 text-xs text-[var(--fh-text)]"
          >
            <input
              type="checkbox"
              checked={item.checked}
              onChange={(e) => item.onChange(e.target.checked)}
              className="h-4 w-4 shrink-0 accent-[var(--fh-accent)]"
            />
            <span className="leading-snug">{item.label}</span>
          </label>
        ))}
      </div>

      <div className="flex gap-2 pt-0.5">
        <button
          type="button"
          onClick={onCancel}
          className="min-h-[46px] rounded-xl border border-[var(--fh-border)] bg-[var(--fh-surface-2)] px-4 text-xs font-bold text-[var(--fh-text-muted)]"
        >
          Cancel
        </button>
        <button
          type="submit"
          className="fh-focus-ring flex min-h-[46px] flex-1 items-center justify-center gap-1.5 rounded-xl border border-[var(--fh-accent-2)] bg-[var(--fh-accent)] px-4 text-xs font-black uppercase tracking-wider text-[var(--fh-accent-ink)] shadow-[0_0_16px_var(--fh-accent-glow)] active:scale-[0.97]"
        >
          <Play className="h-4 w-4" />
          Start Scenario #{Math.max(1, Math.round(nextNumber) || room.scenarioNumber + 1)}
        </button>
      </div>
    </form>
  );
}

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
  const [showSetupNext, setShowSetupNext] = useState(false);

  useDialogLightDismiss(dialogRef, onClose);

  useEffect(() => {
    if (!open) {
      setConfirmLeave(false);
      setShowSetupNext(false);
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
      const settled = settleOpenBets(prev, outcome);
      const next: RoomState = {
        ...prev,
        scenarioActive: false,
        bets: settled.bets,
        players: settled.players,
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
              className="fh-focus-ring flex min-h-[48px] items-center justify-center gap-1.5 rounded-xl border border-emerald-500/50 bg-emerald-500/15 px-2 text-xs font-extrabold text-emerald-200 transition-transform active:scale-95 sm:text-sm"
            >
              <Trophy className="h-4 w-4 shrink-0" />
              <span className="truncate">Scenario Victory</span>
            </button>
            <button
              type="button"
              onClick={() => triggerScenarioComplete('defeat')}
              className="fh-focus-ring flex min-h-[48px] items-center justify-center gap-1.5 rounded-xl border border-rose-500/50 bg-rose-500/15 px-2 text-xs font-extrabold text-rose-200 transition-transform active:scale-95 sm:text-sm"
            >
              <Skull className="h-4 w-4 shrink-0" />
              <span className="truncate">Scenario Defeat</span>
            </button>
          </div>

          <button
            type="button"
            onClick={() => {
              haptic(14);
              setShowSetupNext((v) => !v);
            }}
            className={`fh-focus-ring flex min-h-[46px] items-center justify-center gap-2 rounded-xl border px-3 text-xs font-black uppercase tracking-wider transition-transform active:scale-95 ${
              showSetupNext
                ? 'border-[var(--fh-accent)] bg-[var(--fh-accent-soft)] text-[var(--fh-accent-2)]'
                : 'border-[var(--fh-border-strong)] bg-[var(--fh-surface-2)] text-[var(--fh-text-heading)]'
            }`}
          >
            <Play className="h-4 w-4" />
            Setup Next Scenario
          </button>

          {showSetupNext && (
            <SetupNextScenarioPanel
              room={room}
              onCancel={() => setShowSetupNext(false)}
              onStart={(opts) => {
                onMutate((prev) => applySetupNextScenario(prev, opts));
                setShowSetupNext(false);
                onClose();
              }}
            />
          )}
        </div>

        {/* 5 TV Modes */}
        <div>
          <div className="mb-1.5 text-[11px] font-bold uppercase tracking-[0.14em] text-[var(--fh-text-muted)]">
            TV Display Mode
          </div>
          <div className="grid grid-cols-5 gap-1">
            {TV_MODES.map((m) => {
              const active = room.tvMode === m.id;
              return (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setMode(m.id)}
                  className={`fh-focus-ring flex min-h-[56px] min-w-0 flex-col items-center justify-center gap-1 rounded-xl border px-0.5 text-[9px] font-bold tracking-tight transition-transform active:scale-95 sm:text-[10px] ${
                    active
                      ? 'border-[var(--fh-accent)] bg-[var(--fh-accent-soft)] text-[var(--fh-accent-2)]'
                      : 'border-[var(--fh-border)] bg-[var(--fh-surface)] text-[var(--fh-text-muted)]'
                  }`}
                >
                  {getTvModeIcon(m.icon)}
                  <span className="max-w-full truncate">{m.shortLabel}</span>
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
