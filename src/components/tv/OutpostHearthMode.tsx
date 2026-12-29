import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import {
  Castle,
  Coins,
  Crown,
  Minus,
  Play,
  Plus,
  ScrollText,
  Snowflake,
  Sun,
  Trash2,
  Trophy,
  X,
} from 'lucide-react';
import type {
  HerbId,
  OutpostState,
  RoomState,
  ScenarioLogEntry,
  ScenarioOutcome,
} from '../../types/room';
import { BET_CATEGORY_MAP, HERBS, uid } from '../../lib/constants';
import { formatScoreBreakdown, rankPlayers } from '../../lib/scoring';
import { ClassCrest, HerbIcon, ResourceIcon } from '../Icons';
import { SetupNextScenarioDialog } from './SetupNextScenarioDialog';

export interface OutpostHearthModeProps {
  room: RoomState;
  onMutate: (mutator: (prev: RoomState) => RoomState) => void;
}

type ResourceKey = 'lumber' | 'metal' | 'hide' | 'gold';
type StatKeyOutpost = 'morale' | 'prosperity' | 'inspiration' | 'soldiers' | 'guards' | 'defense';

const CORE_RESOURCES: { key: ResourceKey; label: string; color: string; bigStep?: number }[] = [
  { key: 'lumber', label: 'Lumber', color: '#a16207' },
  { key: 'metal', label: 'Metal', color: '#94a3b8' },
  { key: 'hide', label: 'Hide', color: '#d97706' },
  { key: 'gold', label: 'Gold', color: '#facc15', bigStep: 5 },
];

const OUTPOST_STATS: { key: StatKeyOutpost; label: string; color: string; min: number; max: number; bigStep?: number }[] = [
  { key: 'morale', label: 'Morale', color: '#f43f5e', min: -10, max: 20 },
  { key: 'prosperity', label: 'Prosperity', color: '#38bdf8', min: 1, max: 9 },
  { key: 'inspiration', label: 'Inspiration', color: '#c084fc', min: 0, max: 99 },
  { key: 'soldiers', label: 'Soldiers', color: '#f59e0b', min: 0, max: 30 },
  { key: 'guards', label: 'Guards', color: '#10b981', min: 0, max: 30 },
  { key: 'defense', label: 'Defense', color: '#60a5fa', min: 0, max: 120, bigStep: 5 },
];

export const OutpostHearthMode: React.FC<OutpostHearthModeProps> = ({ room, onMutate }) => {
  const [logOpen, setLogOpen] = useState(false);
  const [setupOpen, setSetupOpen] = useState(false);
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const titleId = useId();

  // Log form fields
  const [logNum, setLogNum] = useState(String(room.scenarioNumber));
  const [logName, setLogName] = useState(room.scenarioTitle);
  const [logOutcome, setLogOutcome] = useState<ScenarioOutcome>('victory');
  const [logRounds, setLogRounds] = useState(String(room.round));
  const [logMvp, setLogMvp] = useState(room.players[0]?.name ?? '');
  const [logLoot, setLogLoot] = useState('0');
  const [logNotes, setLogNotes] = useState('');

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    dialog.setAttribute('closedby', 'any');
    if ('closedBy' in HTMLDialogElement.prototype) return;

    const isOutside = (e: PointerEvent) => {
      const rect = dialog.getBoundingClientRect();
      return (
        e.clientX < rect.left ||
        e.clientX > rect.right ||
        e.clientY < rect.top ||
        e.clientY > rect.bottom
      );
    };
    let pressedOutside = false;
    const onDown = (e: PointerEvent) => {
      pressedOutside = isOutside(e);
    };
    const onUp = (e: PointerEvent) => {
      if (pressedOutside && isOutside(e)) dialog.close();
      pressedOutside = false;
    };
    dialog.addEventListener('pointerdown', onDown);
    dialog.addEventListener('pointerup', onUp);
    return () => {
      dialog.removeEventListener('pointerdown', onDown);
      dialog.removeEventListener('pointerup', onUp);
    };
  }, []);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (logOpen && !dialog.open) {
      setLogNum(String(room.scenarioNumber));
      setLogName(room.scenarioTitle);
      setLogRounds(String(room.round));
      setLogMvp(room.players[0]?.name ?? '');
      const totalLoot = room.players.reduce((sum, p) => sum + p.stats.loot, 0);
      setLogLoot(String(totalLoot));
      dialog.showModal();
    } else if (!logOpen && dialog.open) {
      dialog.close();
    }
  }, [logOpen, room.scenarioNumber, room.scenarioTitle, room.round, room.players]);

  const updateOutpost = (patch: Partial<OutpostState>) => {
    onMutate((prev) => ({
      ...prev,
      outpost: { ...prev.outpost, ...patch },
    }));
  };

  const adjustResource = (key: ResourceKey, delta: number) => {
    onMutate((prev) => ({
      ...prev,
      outpost: {
        ...prev.outpost,
        [key]: Math.max(0, Math.min(9999, prev.outpost[key] + delta)),
      },
    }));
  };

  const adjustHerb = (herbId: HerbId, delta: number) => {
    onMutate((prev) => ({
      ...prev,
      outpost: {
        ...prev.outpost,
        herbs: {
          ...prev.outpost.herbs,
          [herbId]: Math.max(0, Math.min(99, (prev.outpost.herbs[herbId] ?? 0) + delta)),
        },
      },
    }));
  };

  const adjustStat = (key: StatKeyOutpost, delta: number, min: number, max: number) => {
    onMutate((prev) => ({
      ...prev,
      outpost: {
        ...prev.outpost,
        [key]: Math.max(min, Math.min(max, prev.outpost[key] + delta)),
      },
    }));
  };

  const leaderboard = useMemo(
    () => rankPlayers(room.players),
    [room.players],
  );

  const playerById = useMemo(() => {
    const map = new Map(room.players.map((p) => [p.id, p]));
    return map;
  }, [room.players]);

  const handleAddLog = (e: React.FormEvent) => {
    e.preventDefault();
    const entry: ScenarioLogEntry = {
      id: uid('log'),
      scenarioNumber: Math.max(0, parseInt(logNum, 10) || 1),
      name: logName.trim() || `Scenario ${logNum}`,
      outcome: logOutcome,
      rounds: Math.max(1, parseInt(logRounds, 10) || 1),
      mvpName: logMvp.trim() || 'Party',
      totalLoot: Math.max(0, parseInt(logLoot, 10) || 0),
      notes: logNotes.trim(),
      dateIso: new Date().toISOString().slice(0, 10),
    };
    onMutate((prev) => ({
      ...prev,
      history: [entry, ...prev.history],
    }));
    setLogNotes('');
    setLogOpen(false);
  };

  const handleDeleteLog = (id: string) => {
    onMutate((prev) => ({
      ...prev,
      history: prev.history.filter((entry) => entry.id !== id),
    }));
  };

  const { outpost } = room;

  return (
    <div className="relative z-10 mx-auto flex min-h-dvh w-full max-w-[1680px] flex-col gap-3.5 px-5 pb-28 pt-3.5 lg:px-7">
      {/* Header: Outpost Console + Season Toggle + Calendar Week */}
      <header className="fh-panel flex flex-wrap items-center justify-between gap-3 px-5 py-3">
        <div className="flex items-center gap-4">
          <div
            className="flex h-12 w-12 items-center justify-center rounded-lg border"
            style={{
              borderColor: 'var(--fh-border-strong)',
              backgroundColor: 'var(--fh-accent-soft)',
            }}
          >
            <Castle className="h-6 w-6" style={{ color: 'var(--fh-accent)' }} />
          </div>
          <div>
            <p
              className="text-xs font-bold uppercase tracking-[0.24em]"
              style={{ color: 'var(--fh-accent)' }}
            >
              Outpost Quartermaster
            </p>
            <h1
              className="fh-display text-2xl font-black uppercase tracking-wider sm:text-3xl"
              style={{ color: 'var(--fh-text-heading)' }}
            >
              Frosthaven Hearth &amp; Ledger
            </h1>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => setSetupOpen(true)}
            className="fh-focus-ring flex items-center gap-2 rounded-lg px-4 py-2.5 text-xs font-black uppercase tracking-[0.14em] transition-transform hover:scale-[1.03] active:scale-[0.98]"
            style={{
              backgroundColor: 'var(--fh-accent)',
              color: 'var(--fh-accent-ink)',
              boxShadow: '0 0 18px var(--fh-accent-glow)',
            }}
          >
            <Play className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
            <span>Start New Scenario</span>
          </button>

          {/* Season Switcher */}
          <div
            className="flex items-center overflow-hidden rounded-lg border"
            style={{
              borderColor: 'var(--fh-border)',
              backgroundColor: 'var(--fh-surface-2)',
            }}
            role="group"
            aria-label="Campaign season"
          >
            <button
              type="button"
              onClick={() => updateOutpost({ season: 'winter' })}
              aria-pressed={outpost.season === 'winter'}
              className="fh-focus-ring flex items-center gap-1.5 px-4 py-2 text-xs font-black uppercase tracking-wider transition-colors"
              style={{
                backgroundColor: outpost.season === 'winter' ? '#0284c7' : 'transparent',
                color: outpost.season === 'winter' ? '#f0f9ff' : 'var(--fh-text-muted)',
              }}
            >
              <Snowflake className="h-4 w-4" />
              Winter
            </button>
            <button
              type="button"
              onClick={() => updateOutpost({ season: 'summer' })}
              aria-pressed={outpost.season === 'summer'}
              className="fh-focus-ring flex items-center gap-1.5 px-4 py-2 text-xs font-black uppercase tracking-wider transition-colors"
              style={{
                backgroundColor: outpost.season === 'summer' ? '#d97706' : 'transparent',
                color: outpost.season === 'summer' ? '#fffbeb' : 'var(--fh-text-muted)',
              }}
            >
              <Sun className="h-4 w-4" />
              Summer
            </button>
          </div>

          {/* Calendar Week Stepper */}
          <div
            className="flex items-center gap-2 rounded-lg border px-3 py-1.5"
            style={{
              borderColor: 'var(--fh-border-strong)',
              backgroundColor: 'var(--fh-surface-2)',
            }}
          >
            <button
              type="button"
              onClick={() => updateOutpost({ week: Math.max(1, outpost.week - 1) })}
              aria-label="Previous week"
              className="fh-focus-ring flex h-8 w-8 items-center justify-center rounded border"
              style={{ borderColor: 'var(--fh-border)', color: 'var(--fh-text-muted)' }}
            >
              <Minus className="h-4 w-4" />
            </button>
            <div className="min-w-[4.5rem] text-center">
              <div
                className="text-[0.58rem] font-bold uppercase tracking-[0.22em]"
                style={{ color: 'var(--fh-text-subtle)' }}
              >
                Week
              </div>
              <div
                className="fh-display fh-tabular text-2xl font-black leading-none"
                style={{ color: 'var(--fh-text-heading)' }}
              >
                {outpost.week}
              </div>
            </div>
            <button
              type="button"
              onClick={() => updateOutpost({ week: Math.min(999, outpost.week + 1) })}
              aria-label="Next week"
              className="fh-focus-ring flex h-8 w-8 items-center justify-center rounded border"
              style={{ borderColor: 'var(--fh-border)', color: 'var(--fh-text-muted)' }}
            >
              <Plus className="h-4 w-4" />
            </button>
          </div>
        </div>
      </header>

      {/* Top Row: Resources + Herbs */}
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
        {/* 4 Core Resources */}
        <section className="fh-panel p-5 xl:col-span-5" aria-label="Core outpost resources">
          <h2
            className="fh-display mb-4 text-lg font-bold uppercase tracking-wider"
            style={{ color: 'var(--fh-text-heading)' }}
          >
            Core Supplies
          </h2>
          <div className="grid grid-cols-2 gap-3.5">
            {CORE_RESOURCES.map((res) => (
              <div
                key={res.key}
                className="fh-panel-sm flex flex-col items-center gap-2.5 p-4"
                style={{
                  borderColor: `color-mix(in srgb, ${res.color} 40%, var(--fh-border))`,
                }}
              >
                <div className="flex items-center gap-2">
                  <ResourceIcon resource={res.key} size={26} />
                  <span
                    className="text-xs font-bold uppercase tracking-[0.16em]"
                    style={{ color: 'var(--fh-text-muted)' }}
                  >
                    {res.label}
                  </span>
                </div>
                <div
                  className="fh-display fh-tabular text-4xl font-black leading-none"
                  style={{ color: 'var(--fh-text-heading)' }}
                >
                  {outpost[res.key]}
                </div>
                <div className="flex items-center gap-1.5">
                  {res.bigStep && (
                    <button
                      type="button"
                      onClick={() => adjustResource(res.key, -res.bigStep!)}
                      className="fh-focus-ring fh-tabular rounded border px-2 py-1 text-xs font-bold"
                      style={{
                        borderColor: 'var(--fh-border)',
                        backgroundColor: 'var(--fh-surface-2)',
                        color: 'var(--fh-text-muted)',
                      }}
                    >
                      -{res.bigStep}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => adjustResource(res.key, -1)}
                    aria-label={`Decrease ${res.label}`}
                    className="fh-focus-ring flex h-8 w-8 items-center justify-center rounded border"
                    style={{
                      borderColor: 'var(--fh-border)',
                      backgroundColor: 'var(--fh-surface-2)',
                      color: 'var(--fh-danger)',
                    }}
                  >
                    <Minus className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => adjustResource(res.key, 1)}
                    aria-label={`Increase ${res.label}`}
                    className="fh-focus-ring flex h-8 w-8 items-center justify-center rounded border"
                    style={{
                      borderColor: 'var(--fh-border)',
                      backgroundColor: 'var(--fh-surface-2)',
                      color: 'var(--fh-success)',
                    }}
                  >
                    <Plus className="h-4 w-4" />
                  </button>
                  {res.bigStep && (
                    <button
                      type="button"
                      onClick={() => adjustResource(res.key, res.bigStep!)}
                      className="fh-focus-ring fh-tabular rounded border px-2 py-1 text-xs font-bold"
                      style={{
                        borderColor: 'var(--fh-border)',
                        backgroundColor: 'var(--fh-surface-2)',
                        color: 'var(--fh-text-muted)',
                      }}
                    >
                      +{res.bigStep}
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* 6 Frosthaven Herbs */}
        <section className="fh-panel p-5 xl:col-span-7" aria-label="Outpost herbarium">
          <h2
            className="fh-display mb-4 text-lg font-bold uppercase tracking-wider"
            style={{ color: 'var(--fh-text-heading)' }}
          >
            Herbarium
          </h2>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            {HERBS.map((herb) => {
              const count = outpost.herbs[herb.id] ?? 0;
              return (
                <div
                  key={herb.id}
                  className="fh-panel-sm flex flex-col items-center justify-between gap-2 p-3.5 text-center"
                  style={{
                    borderColor: `color-mix(in srgb, ${herb.color} 40%, var(--fh-border))`,
                  }}
                >
                  <div className="flex flex-col items-center gap-1">
                    <HerbIcon herb={herb.id} size={32} />
                    <span
                      className="text-xs font-bold uppercase tracking-wider"
                      style={{ color: herb.color }}
                    >
                      {herb.label}
                    </span>
                  </div>
                  <div className="flex items-center gap-2.5">
                    <button
                      type="button"
                      onClick={() => adjustHerb(herb.id, -1)}
                      aria-label={`Decrease ${herb.label}`}
                      className="fh-focus-ring flex h-8 w-8 items-center justify-center rounded border"
                      style={{
                        borderColor: 'var(--fh-border)',
                        backgroundColor: 'var(--fh-surface-2)',
                        color: 'var(--fh-danger)',
                      }}
                    >
                      <Minus className="h-3.5 w-3.5" />
                    </button>
                    <span
                      className="fh-display fh-tabular min-w-[2rem] text-3xl font-black"
                      style={{ color: 'var(--fh-text-heading)' }}
                    >
                      {count}
                    </span>
                    <button
                      type="button"
                      onClick={() => adjustHerb(herb.id, 1)}
                      aria-label={`Increase ${herb.label}`}
                      className="fh-focus-ring flex h-8 w-8 items-center justify-center rounded border"
                      style={{
                        borderColor: 'var(--fh-border)',
                        backgroundColor: 'var(--fh-surface-2)',
                        color: 'var(--fh-success)',
                      }}
                    >
                      <Plus className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      </div>

      {/* Outpost Stats Bar */}
      <section className="fh-panel p-5" aria-label="Outpost status metrics">
        <div className="grid grid-cols-2 gap-3.5 sm:grid-cols-3 xl:grid-cols-6">
          {OUTPOST_STATS.map((st) => (
            <div
              key={st.key}
              className="fh-panel-sm flex flex-col items-center gap-2 p-3.5"
            >
              <div className="flex items-center gap-1.5">
                <ResourceIcon resource={st.key} size={20} />
                <span
                  className="text-[0.68rem] font-bold uppercase tracking-[0.14em]"
                  style={{ color: 'var(--fh-text-muted)' }}
                >
                  {st.label}
                </span>
              </div>
              <div
                className="fh-display fh-tabular text-3xl font-black leading-none"
                style={{ color: 'var(--fh-text-heading)' }}
              >
                {outpost[st.key]}
              </div>
              <div className="flex items-center gap-1">
                {st.bigStep && (
                  <button
                    type="button"
                    onClick={() => adjustStat(st.key, -st.bigStep!, st.min, st.max)}
                    className="fh-focus-ring fh-tabular rounded border px-1.5 py-0.5 text-[0.68rem] font-bold"
                    style={{
                      borderColor: 'var(--fh-border)',
                      backgroundColor: 'var(--fh-surface-2)',
                      color: 'var(--fh-text-muted)',
                    }}
                  >
                    -{st.bigStep}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => adjustStat(st.key, -1, st.min, st.max)}
                  aria-label={`Decrease ${st.label}`}
                  className="fh-focus-ring flex h-7 w-7 items-center justify-center rounded border"
                  style={{
                    borderColor: 'var(--fh-border)',
                    backgroundColor: 'var(--fh-surface-2)',
                    color: 'var(--fh-text-muted)',
                  }}
                >
                  <Minus className="h-3 w-3" />
                </button>
                <button
                  type="button"
                  onClick={() => adjustStat(st.key, 1, st.min, st.max)}
                  aria-label={`Increase ${st.label}`}
                  className="fh-focus-ring flex h-7 w-7 items-center justify-center rounded border"
                  style={{
                    borderColor: 'var(--fh-border)',
                    backgroundColor: 'var(--fh-surface-2)',
                    color: 'var(--fh-text-muted)',
                  }}
                >
                  <Plus className="h-3 w-3" />
                </button>
                {st.bigStep && (
                  <button
                    type="button"
                    onClick={() => adjustStat(st.key, st.bigStep!, st.min, st.max)}
                    className="fh-focus-ring fh-tabular rounded border px-1.5 py-0.5 text-[0.68rem] font-bold"
                    style={{
                      borderColor: 'var(--fh-border)',
                      backgroundColor: 'var(--fh-surface-2)',
                      color: 'var(--fh-text-muted)',
                    }}
                  >
                    +{st.bigStep}
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Bottom Row: Side-Bets Leaderboard + Scenario History Log */}
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
        {/* Side-Bets Leaderboard & Active Bets */}
        <section className="fh-panel p-5 xl:col-span-5" aria-label="Side-bets leaderboard">
          <div className="mb-4 flex items-center gap-2">
            <Trophy className="h-5 w-5" style={{ color: 'var(--fh-warning)' }} aria-hidden="true" />
            <h2
              className="fh-display text-lg font-bold uppercase tracking-wider"
              style={{ color: 'var(--fh-text-heading)' }}
            >
              Party Standings
            </h2>
          </div>

          <div className="flex flex-col gap-2">
            {leaderboard.map((entry) => {
              const { player, score, rank, isLeader } = entry;
              return (
                <div
                  key={player.id}
                  className="flex items-center justify-between gap-3 rounded-lg border px-3.5 py-2.5"
                  style={{
                    borderColor: isLeader ? 'var(--fh-warning)' : 'var(--fh-border)',
                    backgroundColor: isLeader
                      ? 'color-mix(in srgb, var(--fh-warning) 10%, var(--fh-surface-2))'
                      : 'var(--fh-surface-2)',
                  }}
                  title={formatScoreBreakdown(score)}
                >
                  <div className="flex min-w-0 items-center gap-3">
                    {isLeader ? (
                      <Crown className="h-5 w-5 shrink-0" style={{ color: 'var(--fh-warning)' }} />
                    ) : (
                      <span
                        className="fh-display fh-tabular w-6 shrink-0 text-center text-lg font-black"
                        style={{ color: 'var(--fh-text-subtle)' }}
                      >
                        {rank}
                      </span>
                    )}
                    <ClassCrest iconId={player.iconId} color={player.color} size={26} />
                    <div className="min-w-0">
                      <div
                        className="truncate text-sm font-bold"
                        style={{ color: 'var(--fh-text-heading)' }}
                      >
                        {player.name}
                      </div>
                      <div
                        className="truncate text-[0.65rem]"
                        style={{ color: 'var(--fh-text-muted)' }}
                      >
                        {formatScoreBreakdown(score)}
                      </div>
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-1.5">
                    <Coins className="h-4 w-4" style={{ color: 'var(--fh-warning)' }} />
                    <span
                      className="fh-display fh-tabular text-xl font-black"
                      style={{ color: 'var(--fh-warning)' }}
                    >
                      {score.total}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>

          <div className="mt-4">
            <h3
              className="mb-2 text-[0.68rem] font-bold uppercase tracking-[0.2em]"
              style={{ color: 'var(--fh-text-subtle)' }}
            >
              Active &amp; Recent Bets ({room.bets.length})
            </h3>
            {room.bets.length === 0 ? (
              <p
                className="rounded-lg border border-dashed px-3 py-4 text-center text-xs"
                style={{ borderColor: 'var(--fh-border)', color: 'var(--fh-text-muted)' }}
              >
                No bets placed yet. Players can wager from their phones!
              </p>
            ) : (
              <div className="flex max-h-48 flex-col gap-1.5 overflow-y-auto pr-1">
                {room.bets.slice(0, 8).map((bet) => {
                  const bettor = playerById.get(bet.bettorId);
                  const cat = BET_CATEGORY_MAP[bet.category];
                  return (
                    <div
                      key={bet.id}
                      className="flex items-center justify-between gap-2 rounded-md border px-3 py-1.5 text-xs"
                      style={{
                        borderColor: 'var(--fh-border)',
                        backgroundColor: 'var(--fh-surface)',
                      }}
                    >
                      <div className="min-w-0 truncate">
                        <span className="font-bold" style={{ color: bettor?.color ?? 'var(--fh-text)' }}>
                          {bettor?.name ?? 'Player'}
                        </span>{' '}
                        <span style={{ color: 'var(--fh-text-muted)' }}>on</span>{' '}
                        <span className="font-semibold" style={{ color: 'var(--fh-text-heading)' }}>
                          {cat?.shortLabel ?? bet.category}: {bet.pickLabel}
                        </span>
                      </div>
                      <span
                        className="shrink-0 rounded px-1.5 py-0.5 text-[0.6rem] font-black uppercase"
                        style={{
                          backgroundColor:
                            bet.status === 'won'
                              ? 'color-mix(in srgb, var(--fh-success) 20%, transparent)'
                              : bet.status === 'lost'
                                ? 'color-mix(in srgb, var(--fh-danger) 20%, transparent)'
                                : 'var(--fh-accent-soft)',
                          color:
                            bet.status === 'won'
                              ? 'var(--fh-success)'
                              : bet.status === 'lost'
                                ? 'var(--fh-danger)'
                                : 'var(--fh-accent)',
                        }}
                      >
                        {bet.status}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </section>

        {/* Scenario History Log */}
        <section className="fh-panel p-5 xl:col-span-7" aria-label="Scenario history log">
          <div className="mb-4 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <ScrollText className="h-5 w-5" style={{ color: 'var(--fh-accent)' }} aria-hidden="true" />
              <h2
                className="fh-display text-lg font-bold uppercase tracking-wider"
                style={{ color: 'var(--fh-text-heading)' }}
              >
                Scenario Chronicle ({room.history.length})
              </h2>
            </div>
            <button
              type="button"
              onClick={() => setLogOpen(true)}
              className="fh-focus-ring flex items-center gap-1.5 rounded-md px-3.5 py-2 text-xs font-black uppercase tracking-wider"
              style={{
                backgroundColor: 'var(--fh-accent)',
                color: 'var(--fh-accent-ink)',
              }}
            >
              <Plus className="h-3.5 w-3.5" />
              Log Scenario
            </button>
          </div>

          {room.history.length === 0 ? (
            <div
              className="flex flex-col items-center justify-center rounded-lg border border-dashed px-6 py-10 text-center"
              style={{ borderColor: 'var(--fh-border)', color: 'var(--fh-text-muted)' }}
            >
              <ScrollText className="mb-2 h-8 w-8 opacity-40" />
              <p className="text-sm font-medium">No completed scenarios logged yet.</p>
              <p className="mt-1 text-xs" style={{ color: 'var(--fh-text-subtle)' }}>
                Record victories, retreats, MVPs, loot totals, and memorable moments here.
              </p>
            </div>
          ) : (
            <div className="flex max-h-80 flex-col gap-2.5 overflow-y-auto pr-1">
              {room.history.map((entry) => (
                <article
                  key={entry.id}
                  className="fh-panel-sm flex flex-wrap items-start justify-between gap-3 p-3.5"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className="rounded px-2 py-0.5 text-[0.62rem] font-black uppercase tracking-wider"
                        style={{
                          backgroundColor:
                            entry.outcome === 'victory'
                              ? 'color-mix(in srgb, var(--fh-success) 22%, transparent)'
                              : 'color-mix(in srgb, var(--fh-danger) 22%, transparent)',
                          color:
                            entry.outcome === 'victory' ? 'var(--fh-success)' : 'var(--fh-danger)',
                        }}
                      >
                        {entry.outcome}
                      </span>
                      <span
                        className="fh-display fh-tabular text-sm font-bold"
                        style={{ color: 'var(--fh-text-heading)' }}
                      >
                        #{entry.scenarioNumber} {entry.name}
                      </span>
                      <span
                        className="text-xs"
                        style={{ color: 'var(--fh-text-subtle)' }}
                      >
                        {entry.dateIso}
                      </span>
                    </div>
                    <div
                      className="mt-1.5 flex flex-wrap items-center gap-3 text-xs font-medium"
                      style={{ color: 'var(--fh-text-muted)' }}
                    >
                      <span>
                        Rounds: <strong className="fh-tabular" style={{ color: 'var(--fh-text)' }}>{entry.rounds}</strong>
                      </span>
                      <span>
                        MVP: <strong style={{ color: 'var(--fh-warning)' }}>{entry.mvpName}</strong>
                      </span>
                      <span>
                        Loot: <strong className="fh-tabular" style={{ color: '#facc15' }}>{entry.totalLoot}</strong>
                      </span>
                    </div>
                    {entry.notes && (
                      <p className="mt-1.5 text-xs italic" style={{ color: 'var(--fh-text-muted)' }}>
                        &ldquo;{entry.notes}&rdquo;
                      </p>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => handleDeleteLog(entry.id)}
                    aria-label={`Delete log entry for ${entry.name}`}
                    className="fh-focus-ring flex h-8 w-8 shrink-0 items-center justify-center rounded border"
                    style={{
                      borderColor: 'var(--fh-border)',
                      backgroundColor: 'var(--fh-surface-2)',
                      color: 'var(--fh-text-muted)',
                    }}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </article>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* Native <dialog> Log Scenario Modal */}
      <dialog
        ref={dialogRef}
        aria-labelledby={titleId}
        onClose={() => setLogOpen(false)}
        className="m-auto w-[min(32rem,calc(100vw-2rem))] overflow-visible border-0 bg-transparent p-0 shadow-none backdrop:bg-black/70 backdrop:backdrop-blur-sm"
      >
        <div
          className="fh-panel max-h-[90dvh] overflow-y-auto overscroll-contain p-6"
          style={{ backgroundColor: 'var(--fh-surface)', color: 'var(--fh-text)' }}
        >
        <div className="mb-4 flex items-center justify-between">
          <h2
            id={titleId}
            className="fh-display text-xl font-bold uppercase tracking-wider"
            style={{ color: 'var(--fh-text-heading)' }}
          >
            Log Completed Scenario
          </h2>
          <button
            type="button"
            onClick={() => setLogOpen(false)}
            aria-label="Close log scenario dialog"
            className="fh-focus-ring flex h-8 w-8 items-center justify-center rounded border"
            style={{ borderColor: 'var(--fh-border)', color: 'var(--fh-text-muted)' }}
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleAddLog} className="flex flex-col gap-3.5">
          <div className="grid grid-cols-3 gap-3">
            <div>
              <label htmlFor="log-num" className="mb-1 block text-xs font-bold uppercase tracking-wider" style={{ color: 'var(--fh-text-muted)' }}>
                #
              </label>
              <input
                id="log-num"
                type="number"
                min={0}
                value={logNum}
                onChange={(e) => setLogNum(e.target.value)}
                className="fh-tabular w-full rounded-md border px-3 py-2 text-sm font-bold"
                style={{
                  borderColor: 'var(--fh-border)',
                  backgroundColor: 'var(--fh-surface-2)',
                  color: 'var(--fh-text-heading)',
                }}
              />
            </div>
            <div className="col-span-2">
              <label htmlFor="log-name" className="mb-1 block text-xs font-bold uppercase tracking-wider" style={{ color: 'var(--fh-text-muted)' }}>
                Scenario Name
              </label>
              <input
                id="log-name"
                type="text"
                required
                value={logName}
                onChange={(e) => setLogName(e.target.value)}
                className="w-full rounded-md border px-3 py-2 text-sm font-semibold"
                style={{
                  borderColor: 'var(--fh-border)',
                  backgroundColor: 'var(--fh-surface-2)',
                  color: 'var(--fh-text-heading)',
                }}
              />
            </div>
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div>
              <label htmlFor="log-outcome" className="mb-1 block text-xs font-bold uppercase tracking-wider" style={{ color: 'var(--fh-text-muted)' }}>
                Outcome
              </label>
              <select
                id="log-outcome"
                value={logOutcome}
                onChange={(e) => setLogOutcome(e.target.value as ScenarioOutcome)}
                className="w-full rounded-md border px-2 py-2 text-sm font-bold"
                style={{
                  borderColor: 'var(--fh-border)',
                  backgroundColor: 'var(--fh-surface-2)',
                  color: 'var(--fh-text-heading)',
                }}
              >
                <option value="victory">Victory</option>
                <option value="defeat">Defeat</option>
              </select>
            </div>
            <div>
              <label htmlFor="log-rounds" className="mb-1 block text-xs font-bold uppercase tracking-wider" style={{ color: 'var(--fh-text-muted)' }}>
                Rounds
              </label>
              <input
                id="log-rounds"
                type="number"
                min={1}
                value={logRounds}
                onChange={(e) => setLogRounds(e.target.value)}
                className="fh-tabular w-full rounded-md border px-3 py-2 text-sm font-bold"
                style={{
                  borderColor: 'var(--fh-border)',
                  backgroundColor: 'var(--fh-surface-2)',
                  color: 'var(--fh-text-heading)',
                }}
              />
            </div>
            <div>
              <label htmlFor="log-loot" className="mb-1 block text-xs font-bold uppercase tracking-wider" style={{ color: 'var(--fh-text-muted)' }}>
                Total Loot
              </label>
              <input
                id="log-loot"
                type="number"
                min={0}
                value={logLoot}
                onChange={(e) => setLogLoot(e.target.value)}
                className="fh-tabular w-full rounded-md border px-3 py-2 text-sm font-bold"
                style={{
                  borderColor: 'var(--fh-border)',
                  backgroundColor: 'var(--fh-surface-2)',
                  color: 'var(--fh-text-heading)',
                }}
              />
            </div>
          </div>

          <div>
            <label htmlFor="log-mvp" className="mb-1 block text-xs font-bold uppercase tracking-wider" style={{ color: 'var(--fh-text-muted)' }}>
              MVP
            </label>
            <input
              id="log-mvp"
              type="text"
              value={logMvp}
              onChange={(e) => setLogMvp(e.target.value)}
              className="w-full rounded-md border px-3 py-2 text-sm font-semibold"
              style={{
                borderColor: 'var(--fh-border)',
                backgroundColor: 'var(--fh-surface-2)',
                color: 'var(--fh-text-heading)',
              }}
            />
          </div>

          <div>
            <label htmlFor="log-notes" className="mb-1 block text-xs font-bold uppercase tracking-wider" style={{ color: 'var(--fh-text-muted)' }}>
              Chronicle Notes
            </label>
            <textarea
              id="log-notes"
              rows={2}
              maxLength={240}
              placeholder="Epic crits, tragic exhausts, loot hauls..."
              value={logNotes}
              onChange={(e) => setLogNotes(e.target.value)}
              className="w-full rounded-md border px-3 py-2 text-sm"
              style={{
                borderColor: 'var(--fh-border)',
                backgroundColor: 'var(--fh-surface-2)',
                color: 'var(--fh-text-heading)',
              }}
            />
          </div>

          <div className="mt-1 flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setLogOpen(false)}
              className="fh-focus-ring rounded-md border px-4 py-2 text-sm font-semibold"
              style={{ borderColor: 'var(--fh-border)', color: 'var(--fh-text-muted)' }}
            >
              Cancel
            </button>
            <button
              type="submit"
              className="fh-focus-ring rounded-md px-5 py-2 text-sm font-black uppercase tracking-wider"
              style={{
                backgroundColor: 'var(--fh-accent)',
                color: 'var(--fh-accent-ink)',
              }}
            >
              Save Entry
            </button>
          </div>
        </form>
        </div>
      </dialog>

      <SetupNextScenarioDialog
        open={setupOpen}
        onClose={() => setSetupOpen(false)}
        room={room}
        onMutate={onMutate}
        defaultSaveCurrent={room.scenarioActive}
      />
    </div>
  );
};
