import React, { useState } from 'react';
import {
  BookOpen,
  Calendar,
  Minus,
  Play,
  Plus,
  Snowflake,
  Sun,
  Trash2,
} from 'lucide-react';
import type {
  HerbId,
  OutpostState,
  RoomState,
  ScenarioLogEntry,
  ScenarioOutcome,
} from '../../types/room';
import { HERB_MAP, HERB_ORDER, uid } from '../../lib/constants';
import { HerbIcon, ResourceIcon, ResourceId } from '../Icons';
import {
  applySetupNextScenario,
  SetupNextScenarioOptions,
  SetupNextScenarioPanel,
} from './RemoteTvDrawer';
import { haptic, UndoItem } from './UndoToast';

export interface OutpostTabProps {
  room: RoomState;
  onMutate: (mutator: (prev: RoomState) => RoomState, evaluateBadges?: boolean) => void;
  onPushUndo: (item: UndoItem) => void;
}

const CORE_RESOURCES: Array<{ id: Extract<ResourceId, 'lumber' | 'metal' | 'hide' | 'gold'>; label: string; color: string; bonusStep?: number }> = [
  { id: 'lumber', label: 'Lumber', color: '#a16207' },
  { id: 'metal', label: 'Metal', color: '#94a3b8' },
  { id: 'hide', label: 'Hide', color: '#d97706' },
  { id: 'gold', label: 'Gold', color: '#facc15', bonusStep: 5 },
];

const OUTPOST_STATS: Array<{ id: Extract<ResourceId, 'morale' | 'prosperity' | 'inspiration' | 'soldiers' | 'guards' | 'defense'>; label: string; min: number; max: number }> = [
  { id: 'morale', label: 'Morale', min: -10, max: 20 },
  { id: 'prosperity', label: 'Prosperity', min: 1, max: 9 },
  { id: 'inspiration', label: 'Inspiration', min: 0, max: 99 },
  { id: 'soldiers', label: 'Soldiers', min: 0, max: 99 },
  { id: 'guards', label: 'Guards', min: 0, max: 99 },
  { id: 'defense', label: 'Defense', min: 0, max: 200 },
];

export function OutpostTab({
  room,
  onMutate,
  onPushUndo,
}: OutpostTabProps): React.JSX.Element {
  const { outpost } = room;
  const [showSetupNext, setShowSetupNext] = useState(false);
  const [showAddScenario, setShowAddScenario] = useState(false);
  const [scNum, setScNum] = useState<number>(room.scenarioNumber);
  const [scName, setScName] = useState<string>(room.scenarioTitle);
  const [scOutcome, setScOutcome] = useState<ScenarioOutcome>('victory');
  const [scRounds, setScRounds] = useState<number>(room.round);
  const [scMvp, setScMvp] = useState<string>(room.players[0]?.name ?? '');
  const [scLoot, setScLoot] = useState<number>(
    room.players.reduce((sum, p) => sum + p.stats.loot, 0),
  );
  const [scNotes, setScNotes] = useState<string>('');

  const handleStartNextScenario = (opts: SetupNextScenarioOptions) => {
    onMutate((prev) => applySetupNextScenario(prev, opts), true);
    setShowSetupNext(false);
  };

  const updateOutpostField = (
    field: Exclude<keyof OutpostState, 'herbs' | 'season'>,
    label: string,
    delta: number,
    min = 0,
    max = 999,
  ) => {
    const prevVal = outpost[field];
    const nextVal = Math.max(min, Math.min(max, prevVal + delta));
    if (nextVal === prevVal) return;

    haptic(12);
    onMutate((prev) => ({
      ...prev,
      outpost: {
        ...prev.outpost,
        [field]: nextVal,
      },
    }));

    onPushUndo({
      id: uid('undo'),
      label: `${label}: ${delta > 0 ? `+${delta}` : delta}`,
      detail: `${prevVal} → ${nextVal}`,
      color: 'var(--fh-accent)',
      createdAt: Date.now(),
      undo: () => {
        onMutate((prev) => ({
          ...prev,
          outpost: {
            ...prev.outpost,
            [field]: prevVal,
          },
        }));
      },
    });
  };

  const updateHerb = (herbId: HerbId, delta: number) => {
    const prevVal = outpost.herbs[herbId] ?? 0;
    const nextVal = Math.max(0, Math.min(99, prevVal + delta));
    if (nextVal === prevVal) return;

    haptic(12);
    const meta = HERB_MAP[herbId];
    onMutate((prev) => ({
      ...prev,
      outpost: {
        ...prev.outpost,
        herbs: {
          ...prev.outpost.herbs,
          [herbId]: nextVal,
        },
      },
    }));

    onPushUndo({
      id: uid('undo'),
      label: `${meta.label}: ${delta > 0 ? `+${delta}` : delta}`,
      detail: `${prevVal} → ${nextVal}`,
      color: meta.color,
      createdAt: Date.now(),
      undo: () => {
        onMutate((prev) => ({
          ...prev,
          outpost: {
            ...prev.outpost,
            herbs: {
              ...prev.outpost.herbs,
              [herbId]: prevVal,
            },
          },
        }));
      },
    });
  };

  const setSeason = (season: 'winter' | 'summer') => {
    if (outpost.season === season) return;
    haptic(14);
    const prevSeason = outpost.season;
    onMutate((prev) => ({
      ...prev,
      outpost: {
        ...prev.outpost,
        season,
      },
    }));
    onPushUndo({
      id: uid('undo'),
      label: `Season → ${season === 'winter' ? 'Winter' : 'Summer'}`,
      color: season === 'winter' ? '#38bdf8' : '#f59e0b',
      createdAt: Date.now(),
      undo: () => {
        onMutate((prev) => ({
          ...prev,
          outpost: {
            ...prev.outpost,
            season: prevSeason,
          },
        }));
      },
    });
  };

  const handleAddScenario = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = scName.trim();
    if (!trimmed) return;
    haptic([18, 26]);
    const entry: ScenarioLogEntry = {
      id: uid('log'),
      scenarioNumber: Math.max(0, Number(scNum) || 0),
      name: trimmed,
      outcome: scOutcome,
      rounds: Math.max(1, Number(scRounds) || 1),
      mvpName: scMvp.trim() || 'Party',
      totalLoot: Math.max(0, Number(scLoot) || 0),
      notes: scNotes.trim(),
      dateIso: new Date().toISOString().slice(0, 10),
    };

    onMutate((prev) => ({
      ...prev,
      history: [entry, ...prev.history],
      activeToasts: [
        ...prev.activeToasts.slice(-11),
        {
          id: uid('toast'),
          kind: 'system',
          title: `Logged #${entry.scenarioNumber} ${entry.name}`,
          subtitle: `${entry.outcome.toUpperCase()} · ${entry.rounds} rounds`,
          color: entry.outcome === 'victory' ? '#34d399' : '#f87171',
          at: Date.now(),
        },
      ],
    }), true);

    onPushUndo({
      id: uid('undo'),
      label: `Logged #${entry.scenarioNumber} ${entry.name}`,
      color: entry.outcome === 'victory' ? '#34d399' : '#f87171',
      createdAt: Date.now(),
      undo: () => {
        onMutate((prev) => ({
          ...prev,
          history: prev.history.filter((h) => h.id !== entry.id),
        }));
      },
    });

    setScNotes('');
    setShowAddScenario(false);
  };

  const handleDeleteScenario = (entry: ScenarioLogEntry) => {
    haptic(16);
    const prevHistory = [...room.history];
    onMutate((prev) => ({
      ...prev,
      history: prev.history.filter((h) => h.id !== entry.id),
    }));
    onPushUndo({
      id: uid('undo'),
      label: `Deleted #${entry.scenarioNumber} ${entry.name}`,
      color: '#f87171',
      createdAt: Date.now(),
      undo: () => {
        onMutate((prev) => ({ ...prev, history: prevHistory }));
      },
    });
  };

  return (
    <div className="fh-scroll fh-bottom-nav-pad min-h-0 flex-1 overflow-y-auto px-3 pt-2">
      <div className="mx-auto flex w-full max-w-lg flex-col gap-3">
        {/* Start Next Scenario Quick Action */}
        <button
          type="button"
          onClick={() => {
            haptic(14);
            setShowSetupNext((v) => !v);
          }}
          className="fh-focus-ring flex min-h-[48px] w-full items-center justify-between gap-2 rounded-2xl border border-[var(--fh-accent)] bg-[var(--fh-accent-soft)] px-4 text-left transition-transform active:scale-[0.98]"
        >
          <span className="fh-display flex items-center gap-2 text-sm font-black uppercase tracking-wider text-[var(--fh-accent-2)]">
            <Play className="h-4 w-4 shrink-0" />
            Start Next Scenario
          </span>
          <span className="fh-tabular rounded-lg border border-white/15 bg-black/30 px-2 py-0.5 text-[11px] font-bold text-[var(--fh-text-muted)]">
            #{room.scenarioNumber} → #{room.scenarioNumber + 1}
          </span>
        </button>

        {showSetupNext && (
          <SetupNextScenarioPanel
            room={room}
            onStart={handleStartNextScenario}
            onCancel={() => setShowSetupNext(false)}
          />
        )}

        {/* Season & Week Bar */}
        <div className="flex flex-col gap-2.5 rounded-2xl border border-[var(--fh-border-strong)] bg-[var(--fh-surface)] p-3">
          <div className="grid grid-cols-2 gap-1.5 rounded-xl border border-white/10 bg-black/30 p-1">
            <button
              type="button"
              onClick={() => setSeason('winter')}
              className={`flex min-h-[44px] items-center justify-center gap-1.5 rounded-lg text-sm font-extrabold transition-all ${
                outpost.season === 'winter'
                  ? 'bg-sky-400 text-slate-950 shadow-[0_0_14px_rgba(56,189,248,0.4)]'
                  : 'text-[var(--fh-text-muted)]'
              }`}
            >
              <Snowflake className="h-4 w-4" />
              Winter
            </button>
            <button
              type="button"
              onClick={() => setSeason('summer')}
              className={`flex min-h-[44px] items-center justify-center gap-1.5 rounded-lg text-sm font-extrabold transition-all ${
                outpost.season === 'summer'
                  ? 'bg-amber-400 text-slate-950 shadow-[0_0_14px_rgba(245,158,11,0.4)]'
                  : 'text-[var(--fh-text-muted)]'
              }`}
            >
              <Sun className="h-4 w-4" />
              Summer
            </button>
          </div>

          <div className="flex items-center justify-between rounded-xl border border-white/10 bg-black/25 px-3 py-2">
            <span className="flex items-center gap-2 text-sm font-bold text-[var(--fh-text-heading)]">
              <Calendar className="h-4 w-4 text-[var(--fh-accent-2)]" />
              Outpost Week
            </span>
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={() => updateOutpostField('week', 'Week', -1, 1, 99)}
                aria-label="Decrease week"
                className="flex h-10 w-10 items-center justify-center rounded-xl border border-white/15 bg-[var(--fh-surface-2)] active:scale-90"
              >
                <Minus className="h-4 w-4" />
              </button>
              <span className="fh-display fh-tabular w-9 text-center text-2xl font-black text-[var(--fh-text-heading)]">
                {outpost.week}
              </span>
              <button
                type="button"
                onClick={() => updateOutpostField('week', 'Week', 1, 1, 99)}
                aria-label="Increase week"
                className="flex h-10 w-10 items-center justify-center rounded-xl border border-white/15 bg-[var(--fh-surface-2)] active:scale-90"
              >
                <Plus className="h-4 w-4" />
              </button>
            </div>
          </div>
        </div>

        {/* 4 Core Resources */}
        <div className="rounded-2xl border border-[var(--fh-border)] bg-[var(--fh-surface)] p-3">
          <h3 className="fh-display mb-2 text-sm font-bold text-[var(--fh-text-heading)]">
            Resources
          </h3>
          <div className="grid grid-cols-2 gap-2">
            {CORE_RESOURCES.map((res) => (
              <div
                key={res.id}
                className="flex flex-col gap-1.5 rounded-xl border border-white/10 bg-black/25 p-2.5"
              >
                <div className="flex items-center justify-between">
                  <span className="flex items-center gap-1.5 text-xs font-bold text-[var(--fh-text-muted)]">
                    <ResourceIcon resource={res.id} size={20} />
                    {res.label}
                  </span>
                  <span className="fh-tabular text-xl font-black text-[var(--fh-text-heading)]">
                    {outpost[res.id]}
                  </span>
                </div>
                <div className="flex gap-1.5">
                  <button
                    type="button"
                    onClick={() => updateOutpostField(res.id, res.label, -1, 0, 999)}
                    aria-label={`Decrease ${res.label}`}
                    className="flex min-h-[42px] flex-1 items-center justify-center rounded-lg border border-white/10 bg-[var(--fh-surface-2)] active:scale-90"
                  >
                    <Minus className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => updateOutpostField(res.id, res.label, 1, 0, 999)}
                    aria-label={`Increase ${res.label}`}
                    className="flex min-h-[42px] flex-1 items-center justify-center rounded-lg border border-white/10 bg-[var(--fh-surface-2)] active:scale-90"
                  >
                    <Plus className="h-4 w-4" />
                  </button>
                  {res.bonusStep && (
                    <button
                      type="button"
                      onClick={() => updateOutpostField(res.id, res.label, res.bonusStep!, 0, 999)}
                      className="fh-tabular flex min-h-[42px] items-center justify-center rounded-lg border border-amber-400/40 bg-amber-500/15 px-2.5 text-xs font-black text-amber-200 active:scale-90"
                    >
                      +{res.bonusStep}
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* 6 Frosthaven Herbs */}
        <div className="rounded-2xl border border-[var(--fh-border)] bg-[var(--fh-surface)] p-3">
          <h3 className="fh-display mb-2 text-sm font-bold text-[var(--fh-text-heading)]">
            Herbs
          </h3>
          <div className="grid grid-cols-2 gap-2">
            {HERB_ORDER.map((herbId) => {
              const meta = HERB_MAP[herbId];
              const count = outpost.herbs[herbId] ?? 0;
              return (
                <div
                  key={herbId}
                  className="flex flex-col gap-1.5 rounded-xl border border-white/10 bg-black/25 p-2"
                >
                  <div className="flex items-center justify-center gap-1.5 px-1">
                    <HerbIcon herb={herbId} size={18} className="shrink-0" />
                    <span
                      className="text-xs font-bold leading-tight"
                      style={{ color: meta.color }}
                    >
                      {meta.label}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-1">
                    <button
                      type="button"
                      onClick={() => updateHerb(herbId, -1)}
                      aria-label={`Decrease ${meta.label}`}
                      className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-white/10 bg-[var(--fh-surface-2)] active:scale-90"
                    >
                      <Minus className="h-4 w-4" />
                    </button>
                    <span className="fh-tabular text-lg font-black text-[var(--fh-text-heading)]">
                      {count}
                    </span>
                    <button
                      type="button"
                      onClick={() => updateHerb(herbId, 1)}
                      aria-label={`Increase ${meta.label}`}
                      className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-white/10 bg-[var(--fh-surface-2)] active:scale-90"
                    >
                      <Plus className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Outpost Stats */}
        <div className="rounded-2xl border border-[var(--fh-border)] bg-[var(--fh-surface)] p-3">
          <h3 className="fh-display mb-2 text-sm font-bold text-[var(--fh-text-heading)]">
            Outpost Status
          </h3>
          <div className="grid grid-cols-2 gap-2">
            {OUTPOST_STATS.map((st) => (
              <div
                key={st.id}
                className="flex items-center justify-between gap-1 rounded-xl border border-white/10 bg-black/25 px-2 py-1.5"
              >
                <button
                  type="button"
                  onClick={() => updateOutpostField(st.id, st.label, -1, st.min, st.max)}
                  aria-label={`Decrease ${st.label}`}
                  className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-white/10 bg-[var(--fh-surface-2)] active:scale-90"
                >
                  <Minus className="h-4 w-4" />
                </button>
                <div className="flex min-w-0 flex-col items-center">
                  <div className="flex items-center gap-1">
                    <ResourceIcon resource={st.id} size={17} />
                    <span className="fh-tabular text-base font-black text-[var(--fh-text-heading)]">
                      {outpost[st.id]}
                    </span>
                  </div>
                  <span className="text-[10px] font-semibold text-[var(--fh-text-muted)]">
                    {st.label}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => updateOutpostField(st.id, st.label, 1, st.min, st.max)}
                  aria-label={`Increase ${st.label}`}
                  className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-white/10 bg-[var(--fh-surface-2)] active:scale-90"
                >
                  <Plus className="h-4 w-4" />
                </button>
              </div>
            ))}
          </div>
        </div>

        {/* Scenario History Log */}
        <div className="rounded-2xl border border-[var(--fh-border)] bg-[var(--fh-surface)] p-3">
          <div className="mb-2 flex items-center justify-between">
            <h3 className="fh-display flex items-center gap-1.5 text-sm font-bold text-[var(--fh-text-heading)]">
              <BookOpen className="h-4 w-4 text-[var(--fh-accent-2)]" />
              Scenario Log ({room.history.length})
            </h3>
            <button
              type="button"
              onClick={() => {
                setScNum(room.scenarioNumber);
                setScName(room.scenarioTitle);
                setScRounds(room.round);
                setScLoot(room.players.reduce((sum, p) => sum + p.stats.loot, 0));
                setShowAddScenario((v) => !v);
              }}
              className="flex min-h-[38px] items-center gap-1 rounded-xl border border-[var(--fh-accent)] bg-[var(--fh-accent-soft)] px-3 text-xs font-extrabold text-[var(--fh-accent-2)] active:scale-95"
            >
              <Plus className="h-3.5 w-3.5" />
              Add Scenario
            </button>
          </div>

          {showAddScenario && (
            <form
              onSubmit={handleAddScenario}
              className="mb-3 flex flex-col gap-2 rounded-xl border border-[var(--fh-border-strong)] bg-black/30 p-2.5"
            >
              <div className="grid grid-cols-[72px_1fr] gap-2">
                <input
                  type="number"
                  min={0}
                  max={999}
                  value={scNum}
                  onChange={(e) => setScNum(Number(e.target.value))}
                  aria-label="Scenario number"
                  className="fh-tabular min-h-[42px] rounded-xl border border-white/15 bg-[#070d14] px-2.5 text-sm font-bold text-white"
                />
                <input
                  type="text"
                  required
                  value={scName}
                  onChange={(e) => setScName(e.target.value)}
                  placeholder="Scenario title"
                  className="min-h-[42px] rounded-xl border border-white/15 bg-[#070d14] px-3 text-sm text-white placeholder:text-[var(--fh-text-subtle)]"
                />
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                {(['victory', 'defeat'] as ScenarioOutcome[]).map((out) => (
                  <button
                    key={out}
                    type="button"
                    onClick={() => setScOutcome(out)}
                    className={`min-h-[40px] rounded-xl border text-xs font-black uppercase ${
                      scOutcome === out
                        ? out === 'victory'
                          ? 'border-emerald-400 bg-emerald-500/25 text-emerald-100'
                          : 'border-rose-400 bg-rose-500/25 text-rose-100'
                        : 'border-white/10 text-[var(--fh-text-muted)]'
                    }`}
                  >
                    {out}
                  </button>
                ))}
              </div>
              <div className="grid grid-cols-3 gap-1.5">
                <label className="text-[10px] font-bold text-[var(--fh-text-muted)]">
                  Rounds
                  <input
                    type="number"
                    min={1}
                    max={99}
                    value={scRounds}
                    onChange={(e) => setScRounds(Number(e.target.value))}
                    className="fh-tabular mt-0.5 min-h-[40px] w-full rounded-lg border border-white/15 bg-[#070d14] px-2 text-sm text-white"
                  />
                </label>
                <label className="text-[10px] font-bold text-[var(--fh-text-muted)]">
                  Loot
                  <input
                    type="number"
                    min={0}
                    max={999}
                    value={scLoot}
                    onChange={(e) => setScLoot(Number(e.target.value))}
                    className="fh-tabular mt-0.5 min-h-[40px] w-full rounded-lg border border-white/15 bg-[#070d14] px-2 text-sm text-white"
                  />
                </label>
                <label className="text-[10px] font-bold text-[var(--fh-text-muted)]">
                  MVP
                  <input
                    type="text"
                    value={scMvp}
                    onChange={(e) => setScMvp(e.target.value)}
                    className="mt-0.5 min-h-[40px] w-full rounded-lg border border-white/15 bg-[#070d14] px-2 text-sm text-white"
                  />
                </label>
              </div>
              <input
                type="text"
                maxLength={240}
                value={scNotes}
                onChange={(e) => setScNotes(e.target.value)}
                placeholder="Notes (optional)"
                className="min-h-[40px] rounded-lg border border-white/15 bg-[#070d14] px-3 text-xs text-white placeholder:text-[var(--fh-text-subtle)]"
              />
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setShowAddScenario(false)}
                  className="min-h-[42px] flex-1 rounded-xl border border-white/15 bg-[var(--fh-surface-2)] text-xs font-bold text-[var(--fh-text-muted)]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="min-h-[42px] flex-1 rounded-xl border border-[var(--fh-accent-2)] bg-[var(--fh-accent)] text-xs font-black uppercase text-[var(--fh-accent-ink)]"
                >
                  Save Entry
                </button>
              </div>
            </form>
          )}

          {room.history.length === 0 ? (
            <p className="py-4 text-center text-xs text-[var(--fh-text-subtle)]">
              No completed scenarios logged yet.
            </p>
          ) : (
            <div className="flex flex-col gap-2">
              {room.history.map((entry) => (
                <div
                  key={entry.id}
                  className="flex items-start justify-between gap-2 rounded-xl border border-white/10 bg-black/25 p-2.5"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span
                        className={`rounded-md px-1.5 py-0.5 text-[9px] font-black uppercase ${
                          entry.outcome === 'victory'
                            ? 'bg-emerald-500/20 text-emerald-200'
                            : 'bg-rose-500/20 text-rose-200'
                        }`}
                      >
                        {entry.outcome}
                      </span>
                      <span className="truncate text-sm font-bold text-[var(--fh-text-heading)]">
                        #{entry.scenarioNumber} {entry.name}
                      </span>
                    </div>
                    <div className="mt-0.5 text-[11px] text-[var(--fh-text-muted)]">
                      {entry.rounds} rnds · Loot {entry.totalLoot} · MVP {entry.mvpName} · {entry.dateIso}
                    </div>
                    {entry.notes && (
                      <div className="mt-0.5 text-[11px] italic text-[var(--fh-text-subtle)]">
                        {entry.notes}
                      </div>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => handleDeleteScenario(entry)}
                    aria-label={`Delete scenario ${entry.scenarioNumber}`}
                    className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-[var(--fh-text-muted)] hover:bg-rose-500/20 hover:text-rose-200"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
