import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  Check,
  Edit3,
  Eye,
  Flag,
  Heart,
  Lock,
  Minus,
  Plus,
  RotateCcw,
  Shield,
  ShieldAlert,
  Skull,
  Sparkles,
  Star,
  Swords,
  Trophy,
  X,
} from 'lucide-react';
import type {
  ElementId,
  InitiativeEntry,
  Player,
  RoomState,
  ScenarioOutcome,
} from '../../types/room';
import {
  CONDITION_MAP,
  ELEMENTS,
  cycleElementState,
  decayElements,
  uid,
} from '../../lib/constants';
import { getBadgeById } from '../../lib/badges';
import { settleOpenBets } from '../../lib/betSettlement';
import { computePlayerScore, formatScoreBreakdown } from '../../lib/scoring';
import {
  BadgeIcon,
  ClassCrest,
  ConditionIcon,
  ElementRune,
  FrosthavenCrest,
} from '../Icons';

export interface CombatWarRoomProps {
  room: RoomState;
  onMutate: (mutator: (prev: RoomState) => RoomState) => void;
  onSwitchMode: (mode: 'boss' | 'showdown') => void;
  onOpenQr: () => void;
  onEndScenarioRecap?: (note: string) => void;
}

function getEnemyColor(index: number): string {
  const palette = ['#ef4444', '#f97316', '#e11d48', '#a855f7', '#dc2626'];
  return palette[index % palette.length];
}

export const CombatWarRoom: React.FC<CombatWarRoomProps> = ({
  room,
  onMutate,
  onSwitchMode,
  onOpenQr,
  onEndScenarioRecap,
}) => {
  const [editingHeader, setEditingHeader] = useState(false);
  const [draftNum, setDraftNum] = useState(String(room.scenarioNumber));
  const [draftTitle, setDraftTitle] = useState(room.scenarioTitle);

  const [addingEnemy, setAddingEnemy] = useState(false);
  const [enemyName, setEnemyName] = useState('');
  const [enemyInit, setEnemyInit] = useState('');

  const [editingInitId, setEditingInitId] = useState<string | null>(null);
  const [draftInitVal, setDraftInitVal] = useState('');

  const [endOpen, setEndOpen] = useState(false);
  const [endOutcome, setEndOutcome] = useState<ScenarioOutcome>('victory');
  const [endNote, setEndNote] = useState('');
  const endDialogRef = useRef<HTMLDialogElement | null>(null);
  const endTitleId = useId();

  useEffect(() => {
    const dialog = endDialogRef.current;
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
    const dialog = endDialogRef.current;
    if (!dialog) return;
    if (endOpen && !dialog.open) {
      setEndOutcome('victory');
      setEndNote('');
      dialog.showModal();
    } else if (!endOpen && dialog.open) {
      dialog.close();
    }
  }, [endOpen]);

  const handleConfirmEndScenario = (e: React.FormEvent) => {
    e.preventDefault();
    const now = Date.now();
    const trimmedNote = endNote.trim().slice(0, 240);
    onEndScenarioRecap?.(trimmedNote);
    onMutate((prev) => {
      const settled = settleOpenBets(prev, endOutcome);
      return {
        ...prev,
        scenarioActive: false,
        bets: settled.bets,
        players: settled.players,
        tvMode: prev.autoSwitchModes ? 'showdown' : prev.tvMode,
        lastSfx: {
          id: uid('sfx'),
          sfxId: endOutcome === 'victory' ? 'victory_fanfare' : 'exhaust_bell',
          triggeredBy: 'TV Host',
          at: now,
        },
        showdown: {
          kind: 'scenario_complete',
          startedAt: now,
          winnerTitle: endOutcome === 'victory' ? 'Victory!' : 'Defeat',
        },
      };
    });
    setEndOpen(false);
  };

  const playerMap = useMemo(() => {
    const map = new Map<string, Player>();
    for (const p of room.players) map.set(p.id, p);
    return map;
  }, [room.players]);

  const isRevealed = room.initiativePhase === 'revealed';

  const displayInitiatives = useMemo(() => {
    const list = [...room.initiatives];
    if (isRevealed) {
      list.sort((a, b) => {
        const av = a.value ?? 999;
        const bv = b.value ?? 999;
        if (av !== bv) return av - bv;
        return a.label.localeCompare(b.label);
      });
    } else {
      // Players first, then enemies while hidden
      list.sort((a, b) => {
        if (a.kind !== b.kind) return a.kind === 'player' ? -1 : 1;
        return 0;
      });
    }
    return list;
  }, [room.initiatives, isRevealed]);

  const lockedPlayersCount = useMemo(
    () => room.initiatives.filter((e) => e.kind === 'player' && e.locked).length,
    [room.initiatives],
  );
  const totalPlayersCount = useMemo(
    () => room.initiatives.filter((e) => e.kind === 'player').length,
    [room.initiatives],
  );

  const openHeaderEdit = () => {
    setDraftNum(String(room.scenarioNumber));
    setDraftTitle(room.scenarioTitle);
    setEditingHeader(true);
  };

  const saveHeaderEdit = (e?: React.FormEvent) => {
    e?.preventDefault();
    const parsedNum = Math.max(0, Math.min(999, parseInt(draftNum, 10) || 1));
    const trimmedTitle = draftTitle.trim() || `Scenario ${parsedNum}`;
    onMutate((prev) => ({
      ...prev,
      scenarioNumber: parsedNum,
      scenarioTitle: trimmedTitle,
    }));
    setEditingHeader(false);
  };

  const handleCycleElement = (id: ElementId) => {
    onMutate((prev) => ({
      ...prev,
      elements: {
        ...prev.elements,
        [id]: cycleElementState(prev.elements[id] ?? 'inert'),
      },
    }));
  };

  const handleDecayElements = () => {
    onMutate((prev) => ({
      ...prev,
      elements: decayElements(prev.elements),
    }));
  };

  const handleNextRound = () => {
    onMutate((prev) => {
      const nextRound = Math.min(200, prev.round + 1);
      return {
        ...prev,
        round: nextRound,
        elements: decayElements(prev.elements),
        initiativePhase: 'hidden',
        initiatives: prev.initiatives.map((entry) => ({
          ...entry,
          value: null,
          locked: false,
        })),
        activeToasts: [
          ...prev.activeToasts.slice(-6),
          {
            id: uid('toast'),
            kind: 'system',
            title: `Round ${nextRound}`,
            subtitle: 'Elements decayed & turn cards reset',
            at: Date.now(),
          },
        ],
      };
    });
  };

  const handleAdjustRound = (delta: number) => {
    onMutate((prev) => {
      const nextRound = Math.max(1, Math.min(200, prev.round + delta));
      const shouldDecay = delta > 0 && nextRound > prev.round;
      return {
        ...prev,
        round: nextRound,
        ...(shouldDecay ? { elements: decayElements(prev.elements) } : {}),
      };
    });
  };

  const handleStartCountdown = () => {
    const now = Date.now();
    onMutate((prev) => ({
      ...prev,
      initiativePhase: 'countdown',
      showdown: {
        kind: 'initiative_countdown',
        startedAt: now,
        countdownEndAt: now + 3200,
      },
    }));
    if (!room.autoSwitchModes) {
      onSwitchMode('showdown');
    }
  };

  const handleInstantReveal = () => {
    onMutate((prev) => ({
      ...prev,
      initiativePhase: prev.initiativePhase === 'revealed' ? 'hidden' : 'revealed',
    }));
  };

  const handleResetInitiatives = () => {
    onMutate((prev) => ({
      ...prev,
      initiativePhase: 'hidden',
      initiatives: prev.initiatives.map((entry) => ({
        ...entry,
        value: null,
        locked: false,
      })),
    }));
  };

  const handleAddEnemy = (e: React.FormEvent) => {
    e.preventDefault();
    const label = enemyName.trim();
    if (!label) return;
    const rawVal = enemyInit.trim();
    const numVal = rawVal === '' ? null : Math.max(1, Math.min(99, parseInt(rawVal, 10) || 1));
    const enemyCount = room.initiatives.filter((i) => i.kind === 'enemy').length;
    onMutate((prev) => ({
      ...prev,
      initiatives: [
        ...prev.initiatives,
        {
          ownerId: uid('enemy'),
          kind: 'enemy',
          label,
          color: getEnemyColor(enemyCount),
          value: numVal,
          locked: numVal !== null,
        },
      ],
    }));
    setEnemyName('');
    setEnemyInit('');
    setAddingEnemy(false);
  };

  const handleRemoveEnemy = (ownerId: string) => {
    onMutate((prev) => ({
      ...prev,
      initiatives: prev.initiatives.filter((entry) => entry.ownerId !== ownerId),
    }));
  };

  const startEditInit = (entry: InitiativeEntry) => {
    setEditingInitId(entry.ownerId);
    setDraftInitVal(entry.value === null ? '' : String(entry.value));
  };

  const saveEditInit = (ownerId: string) => {
    const trimmed = draftInitVal.trim();
    const parsed = trimmed === '' ? null : Math.max(1, Math.min(99, parseInt(trimmed, 10) || 1));
    onMutate((prev) => ({
      ...prev,
      initiatives: prev.initiatives.map((entry) =>
        entry.ownerId === ownerId
          ? { ...entry, value: parsed, locked: parsed !== null }
          : entry,
      ),
    }));
    setEditingInitId(null);
  };

  const handleBossHp = (bossId: string, delta: number) => {
    onMutate((prev) => ({
      ...prev,
      bosses: prev.bosses.map((b) =>
        b.id === bossId
          ? { ...b, hp: Math.max(0, Math.min(b.maxHp, b.hp + delta)) }
          : b,
      ),
    }));
  };

  return (
    <div className="relative z-10 mx-auto flex min-h-dvh w-full max-w-[1680px] flex-col gap-3.5 px-5 pb-28 pt-3.5 lg:px-7">
      {/* Header Row: Scenario Title + Round Counter + Next Round */}
      <header className="fh-panel flex flex-wrap items-center justify-between gap-3 px-5 py-2.5 lg:px-6">
        <div className="flex min-w-0 items-center gap-3.5">
          <FrosthavenCrest className="h-11 w-11 shrink-0 sm:h-12 sm:w-12" />

          {editingHeader ? (
            <form onSubmit={saveHeaderEdit} className="flex flex-wrap items-center gap-2">
              <label className="sr-only" htmlFor="edit-scenario-num">
                Scenario Number
              </label>
              <input
                id="edit-scenario-num"
                type="number"
                min={0}
                max={999}
                value={draftNum}
                onChange={(e) => setDraftNum(e.target.value)}
                className="fh-tabular w-20 rounded-md border px-2.5 py-1.5 text-lg font-bold"
                style={{
                  borderColor: 'var(--fh-border-strong)',
                  backgroundColor: 'var(--fh-surface-2)',
                  color: 'var(--fh-text-heading)',
                }}
              />
              <label className="sr-only" htmlFor="edit-scenario-title">
                Scenario Title
              </label>
              <input
                id="edit-scenario-title"
                type="text"
                autoFocus
                maxLength={60}
                value={draftTitle}
                onChange={(e) => setDraftTitle(e.target.value)}
                className="fh-display w-64 rounded-md border px-3 py-1.5 text-lg font-bold sm:w-80"
                style={{
                  borderColor: 'var(--fh-border-strong)',
                  backgroundColor: 'var(--fh-surface-2)',
                  color: 'var(--fh-text-heading)',
                }}
              />
              <button
                type="submit"
                aria-label="Save scenario title"
                className="fh-focus-ring flex h-9 w-9 items-center justify-center rounded-md"
                style={{
                  backgroundColor: 'var(--fh-accent)',
                  color: 'var(--fh-accent-ink)',
                }}
              >
                <Check className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => setEditingHeader(false)}
                aria-label="Cancel editing scenario"
                className="fh-focus-ring flex h-9 w-9 items-center justify-center rounded-md border"
                style={{
                  borderColor: 'var(--fh-border)',
                  color: 'var(--fh-text-muted)',
                }}
              >
                <X className="h-4 w-4" />
              </button>
            </form>
          ) : (
            <button
              type="button"
              onClick={openHeaderEdit}
              title="Click to edit scenario number & title"
              className="fh-focus-ring group flex min-w-0 flex-col items-start rounded-md px-1 py-0.5 text-left transition-colors"
            >
              <div className="flex items-center gap-2">
                <span
                  className="text-xs font-bold uppercase tracking-[0.22em]"
                  style={{ color: 'var(--fh-accent)' }}
                >
                  Scenario <span className="fh-tabular">{room.scenarioNumber}</span>
                </span>
                <span
                  className="text-xs font-semibold uppercase tracking-[0.14em]"
                  style={{ color: 'var(--fh-text-subtle)' }}
                >
                  &middot; {room.outpost.season} Wk {room.outpost.week}
                </span>
                <Edit3
                  className="h-3.5 w-3.5 opacity-0 transition-opacity group-hover:opacity-80"
                  style={{ color: 'var(--fh-accent)' }}
                  aria-hidden="true"
                />
              </div>
              <h1
                className="fh-display fh-text-glow truncate text-2xl font-black uppercase leading-tight tracking-[0.06em] sm:text-3xl lg:text-4xl"
                style={{ color: 'var(--fh-text-heading)' }}
              >
                {room.scenarioTitle || 'Frosthaven Scenario'}
              </h1>
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-3 sm:gap-5">
          {/* Room code chip */}
          <button
            type="button"
            onClick={onOpenQr}
            title="Show QR Join Modal"
            className="fh-focus-ring hidden flex-col items-center rounded-lg border px-3 py-1.5 transition-transform hover:scale-105 md:flex"
            style={{
              borderColor: 'var(--fh-border)',
              backgroundColor: 'var(--fh-surface-2)',
            }}
          >
            <span
              className="text-[0.58rem] font-bold uppercase tracking-[0.22em]"
              style={{ color: 'var(--fh-text-subtle)' }}
            >
              Room Code
            </span>
            <span
              className="fh-display fh-tabular text-base font-black tracking-[0.14em]"
              style={{ color: 'var(--fh-accent)' }}
            >
              {room.roomCode}
            </span>
          </button>

          {/* Round Counter */}
          <div
            className="flex items-center gap-2.5 rounded-lg border px-3 py-1.5"
            style={{
              borderColor: 'var(--fh-border-strong)',
              backgroundColor: 'var(--fh-surface-2)',
            }}
          >
            <button
              type="button"
              onClick={() => handleAdjustRound(-1)}
              aria-label="Decrease round"
              className="fh-focus-ring flex h-8 w-8 items-center justify-center rounded border transition-colors"
              style={{
                borderColor: 'var(--fh-border)',
                color: 'var(--fh-text-muted)',
              }}
            >
              <Minus className="h-4 w-4" />
            </button>
            <div className="min-w-[4.5rem] text-center">
              <div
                className="text-[0.6rem] font-bold uppercase tracking-[0.26em]"
                style={{ color: 'var(--fh-text-muted)' }}
              >
                Round
              </div>
              <div
                className="fh-display fh-tabular text-4xl font-black leading-none"
                style={{ color: 'var(--fh-text-heading)' }}
              >
                {room.round}
              </div>
            </div>
            <button
              type="button"
              onClick={() => handleAdjustRound(1)}
              aria-label="Increase round"
              className="fh-focus-ring flex h-8 w-8 items-center justify-center rounded border transition-colors"
              style={{
                borderColor: 'var(--fh-border)',
                color: 'var(--fh-text-muted)',
              }}
            >
              <Plus className="h-4 w-4" />
            </button>
          </div>

          {/* Big Next Round Button */}
          <button
            type="button"
            onClick={handleNextRound}
            className="fh-focus-ring flex items-center gap-2 rounded-lg px-4 py-2.5 text-sm font-black uppercase tracking-[0.12em] transition-transform hover:scale-[1.03] active:scale-[0.98]"
            style={{
              backgroundColor: 'var(--fh-accent)',
              color: 'var(--fh-accent-ink)',
              boxShadow: '0 0 24px var(--fh-accent-glow)',
            }}
          >
            <span>Next Round</span>
            <ArrowRight className="h-4 w-4 stroke-[3]" aria-hidden="true" />
          </button>

          {/* End Scenario Button */}
          <button
            type="button"
            onClick={() => setEndOpen(true)}
            title="Finish scenario (Victory / Defeat) & reveal finale"
            className="fh-focus-ring flex items-center gap-1.5 rounded-lg border px-3.5 py-2.5 text-xs font-black uppercase tracking-[0.12em] transition-transform hover:scale-[1.03] active:scale-[0.98]"
            style={{
              borderColor: 'var(--fh-border-strong)',
              backgroundColor: 'var(--fh-surface-2)',
              color: 'var(--fh-warning)',
            }}
          >
            <Flag className="h-4 w-4" aria-hidden="true" />
            <span>End Scenario</span>
          </button>
        </div>
      </header>

      {/* Main Hero Row: Turn Order (left) + Elements (right) */}
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
        {/* Turn Order / Initiative Flip Panel */}
        <section
          aria-label="Turn order and initiative cards"
          className="fh-panel flex flex-col justify-between p-5 xl:col-span-8"
        >
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <Swords className="h-5 w-5" style={{ color: 'var(--fh-accent)' }} aria-hidden="true" />
              <h2
                className="fh-display text-xl font-bold uppercase tracking-wider"
                style={{ color: 'var(--fh-text-heading)' }}
              >
                Turn Order
              </h2>
              <span
                className="fh-tabular rounded-full border px-2.5 py-0.5 text-xs font-bold uppercase tracking-wider"
                style={{
                  borderColor: isRevealed ? 'var(--fh-success)' : 'var(--fh-border-strong)',
                  backgroundColor: isRevealed
                    ? 'color-mix(in srgb, var(--fh-success) 16%, transparent)'
                    : 'var(--fh-accent-soft)',
                  color: isRevealed ? 'var(--fh-success)' : 'var(--fh-accent)',
                }}
              >
                {isRevealed
                  ? 'Revealed'
                  : `${lockedPlayersCount}/${totalPlayersCount} Locked`}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleStartCountdown}
                className="fh-focus-ring flex items-center gap-1.5 rounded-md border px-3 py-1.5 text-xs font-bold uppercase tracking-wider transition-transform hover:scale-[1.03]"
                style={{
                  borderColor: 'var(--fh-accent)',
                  backgroundColor: 'var(--fh-accent-soft)',
                  color: 'var(--fh-text-heading)',
                }}
              >
                <Sparkles className="h-3.5 w-3.5" style={{ color: 'var(--fh-accent)' }} />
                <span>3-2-1 Flip</span>
              </button>

              <button
                type="button"
                onClick={handleInstantReveal}
                className="fh-focus-ring flex items-center gap-1.5 rounded-md border px-3 py-1.5 text-xs font-bold uppercase tracking-wider"
                style={{
                  borderColor: 'var(--fh-border)',
                  backgroundColor: 'var(--fh-surface-2)',
                  color: 'var(--fh-text)',
                }}
              >
                <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{isRevealed ? 'Hide' : 'Reveal'}</span>
              </button>

              <button
                type="button"
                onClick={() => setAddingEnemy((v) => !v)}
                className="fh-focus-ring flex items-center gap-1 rounded-md border px-3 py-1.5 text-xs font-bold uppercase tracking-wider"
                style={{
                  borderColor: addingEnemy ? 'var(--fh-danger)' : 'var(--fh-border)',
                  backgroundColor: addingEnemy
                    ? 'color-mix(in srgb, var(--fh-danger) 16%, var(--fh-surface-2))'
                    : 'var(--fh-surface-2)',
                  color: addingEnemy ? 'var(--fh-danger)' : 'var(--fh-text)',
                }}
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Enemy</span>
              </button>

              <button
                type="button"
                onClick={handleResetInitiatives}
                title="Clear initiatives for a new turn"
                aria-label="Reset initiatives"
                className="fh-focus-ring flex h-8 w-8 items-center justify-center rounded-md border"
                style={{
                  borderColor: 'var(--fh-border)',
                  backgroundColor: 'var(--fh-surface-2)',
                  color: 'var(--fh-text-muted)',
                }}
              >
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
          </div>

          {addingEnemy && (
            <form
              onSubmit={handleAddEnemy}
              className="mb-4 flex flex-wrap items-center gap-2 rounded-lg border p-2.5"
              style={{
                borderColor: 'var(--fh-border-strong)',
                backgroundColor: 'var(--fh-surface-2)',
              }}
            >
              <input
                type="text"
                autoFocus
                placeholder="Enemy / Monster group (e.g. Algox Guards)"
                value={enemyName}
                onChange={(e) => setEnemyName(e.target.value)}
                maxLength={32}
                className="min-w-[12rem] flex-1 rounded-md border px-3 py-1.5 text-sm font-medium"
                style={{
                  borderColor: 'var(--fh-border)',
                  backgroundColor: 'var(--fh-surface)',
                  color: 'var(--fh-text-heading)',
                }}
              />
              <input
                type="number"
                min={1}
                max={99}
                placeholder="Init"
                value={enemyInit}
                onChange={(e) => setEnemyInit(e.target.value)}
                className="fh-tabular w-20 rounded-md border px-2.5 py-1.5 text-sm font-bold"
                style={{
                  borderColor: 'var(--fh-border)',
                  backgroundColor: 'var(--fh-surface)',
                  color: 'var(--fh-text-heading)',
                }}
              />
              <button
                type="submit"
                className="fh-focus-ring rounded-md px-3.5 py-1.5 text-xs font-bold uppercase tracking-wider"
                style={{
                  backgroundColor: 'var(--fh-accent)',
                  color: 'var(--fh-accent-ink)',
                }}
              >
                Add
              </button>
              <button
                type="button"
                onClick={() => setAddingEnemy(false)}
                className="fh-focus-ring rounded-md border px-2.5 py-1.5 text-xs font-semibold"
                style={{
                  borderColor: 'var(--fh-border)',
                  color: 'var(--fh-text-muted)',
                }}
              >
                Cancel
              </button>
            </form>
          )}

          {/* 3D Flip Initiative Cards */}
          <div className="grid grid-cols-2 gap-3.5 sm:grid-cols-4 lg:grid-cols-4 xl:grid-cols-5">
            {displayInitiatives.map((entry, idx) => {
              const player = entry.kind === 'player' ? playerMap.get(entry.ownerId) : undefined;
              const isFlipped = isRevealed && entry.value !== null;
              const isEditingThis = editingInitId === entry.ownerId;

              return (
                <div key={entry.ownerId} className="fh-flip-scene h-36 sm:h-40">
                  <div className={`fh-flip-card ${isFlipped ? 'is-flipped' : ''}`}>
                    {/* FRONT: Hidden / Locked / Ready Card */}
                    <div
                      className={`fh-flip-face fh-panel-sm flex flex-col items-center justify-between p-3 text-center ${
                        entry.locked && !isRevealed ? 'fh-rune-pulse' : ''
                      }`}
                      style={{
                        borderColor: entry.locked
                          ? `color-mix(in srgb, ${entry.color} 72%, var(--fh-border))`
                          : 'var(--fh-border)',
                        background: entry.locked
                          ? `linear-gradient(180deg, color-mix(in srgb, ${entry.color} 22%, var(--fh-surface-2)) 0%, var(--fh-surface) 100%)`
                          : 'var(--fh-surface-grad)',
                      }}
                    >
                      <div className="flex w-full items-center justify-between">
                        <span
                          className="text-[0.58rem] font-bold uppercase tracking-[0.18em]"
                          style={{ color: entry.color }}
                        >
                          {entry.kind === 'enemy' ? 'Foe' : 'Hero'}
                        </span>
                        {entry.kind === 'enemy' && (
                          <button
                            type="button"
                            onClick={() => handleRemoveEnemy(entry.ownerId)}
                            aria-label={`Remove ${entry.label}`}
                            className="fh-focus-ring rounded p-0.5 opacity-60 hover:opacity-100"
                            style={{ color: 'var(--fh-danger)' }}
                          >
                            <X className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>

                      <div className="flex flex-col items-center gap-1.5">
                        {entry.locked ? (
                          <div
                            className="flex h-12 w-12 items-center justify-center rounded-full border-2"
                            style={{
                              borderColor: entry.color,
                              backgroundColor: `color-mix(in srgb, ${entry.color} 22%, transparent)`,
                              boxShadow: `0 0 18px color-mix(in srgb, ${entry.color} 45%, transparent)`,
                            }}
                          >
                            <Lock className="h-5 w-5" style={{ color: entry.color }} />
                          </div>
                        ) : player ? (
                          <ClassCrest iconId={player.iconId} color={player.color} size={44} />
                        ) : (
                          <Skull className="h-10 w-10" style={{ color: entry.color }} />
                        )}
                        <span
                          className="fh-display line-clamp-1 text-base font-bold"
                          style={{ color: 'var(--fh-text-heading)' }}
                        >
                          {entry.label}
                        </span>
                      </div>

                      {isEditingThis ? (
                        <form
                          onSubmit={(e) => {
                            e.preventDefault();
                            saveEditInit(entry.ownerId);
                          }}
                          className="flex w-full items-center gap-1"
                        >
                          <input
                            type="number"
                            min={1}
                            max={99}
                            autoFocus
                            value={draftInitVal}
                            onChange={(e) => setDraftInitVal(e.target.value)}
                            onBlur={() => saveEditInit(entry.ownerId)}
                            className="fh-tabular w-full rounded border px-1.5 py-0.5 text-center text-sm font-bold"
                            style={{
                              borderColor: 'var(--fh-accent)',
                              backgroundColor: 'var(--fh-surface-2)',
                              color: 'var(--fh-text-heading)',
                            }}
                          />
                        </form>
                      ) : (
                        <button
                          type="button"
                          onClick={() => startEditInit(entry)}
                          title={`Click to set initiative for ${entry.label}`}
                          className="fh-focus-ring w-full rounded border px-2 py-1 text-[0.65rem] font-extrabold uppercase tracking-[0.2em]"
                          style={{
                            borderColor: entry.locked
                              ? `color-mix(in srgb, ${entry.color} 55%, transparent)`
                              : 'var(--fh-border)',
                            backgroundColor: entry.locked
                              ? `color-mix(in srgb, ${entry.color} 18%, transparent)`
                              : 'var(--fh-surface-2)',
                            color: entry.locked ? entry.color : 'var(--fh-text-muted)',
                          }}
                        >
                          {entry.locked ? 'Locked' : entry.kind === 'enemy' ? 'Set Init' : 'Waiting'}
                        </button>
                      )}
                    </div>

                    {/* BACK: Revealed Initiative Card */}
                    <div
                      className="fh-flip-face fh-flip-back fh-panel-sm flex flex-col items-center justify-between p-2.5 text-center"
                      style={{
                        borderColor: entry.color,
                        background: `linear-gradient(180deg, color-mix(in srgb, ${entry.color} 26%, var(--fh-surface-2)) 0%, var(--fh-surface) 100%)`,
                        boxShadow: `0 0 24px color-mix(in srgb, ${entry.color} 32%, transparent)`,
                      }}
                    >
                      <div className="flex w-full items-center justify-between">
                        <span
                          className="fh-tabular rounded px-1.5 py-0.5 text-[0.62rem] font-black"
                          style={{
                            backgroundColor: entry.color,
                            color: '#07111a',
                          }}
                        >
                          #{idx + 1}
                        </span>
                        {entry.kind === 'enemy' ? (
                          <button
                            type="button"
                            onClick={() => handleRemoveEnemy(entry.ownerId)}
                            aria-label={`Remove ${entry.label}`}
                            className="fh-focus-ring rounded p-0.5 opacity-70 hover:opacity-100"
                            style={{ color: 'var(--fh-danger)' }}
                          >
                            <X className="h-3.5 w-3.5" />
                          </button>
                        ) : player ? (
                          <ClassCrest iconId={player.iconId} color={player.color} size={20} />
                        ) : null}
                      </div>

                      <button
                        type="button"
                        onClick={() => startEditInit(entry)}
                        title="Click to edit initiative"
                        className="fh-focus-ring fh-display fh-tabular text-5xl font-black leading-none"
                        style={{
                          color: 'var(--fh-text-heading)',
                          textShadow: `0 0 24px color-mix(in srgb, ${entry.color} 55%, transparent)`,
                        }}
                      >
                        {entry.value !== null ? String(entry.value).padStart(2, '0') : '--'}
                      </button>

                      <div className="w-full">
                        <div
                          className="fh-display truncate text-base font-bold"
                          style={{ color: entry.color }}
                        >
                          {entry.label}
                        </div>
                        {player && (
                          <div
                            className="truncate text-[0.68rem] font-medium"
                            style={{ color: 'var(--fh-text-muted)' }}
                          >
                            {player.classTitle}
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* Elements Board */}
        <section
          aria-label="Elemental infusions"
          className="fh-panel flex flex-col justify-between p-4 xl:col-span-4"
        >
          <div className="mb-2 flex items-center justify-between gap-2">
            <h2
              className="fh-display text-lg font-bold uppercase tracking-wider"
              style={{ color: 'var(--fh-text-heading)' }}
            >
              Elements
            </h2>
            <button
              type="button"
              onClick={handleDecayElements}
              title="Step all elements down one level (Strong → Waning → Inert)"
              className="fh-focus-ring rounded-md border px-2.5 py-1 text-xs font-bold uppercase tracking-wider"
              style={{
                borderColor: 'var(--fh-border)',
                backgroundColor: 'var(--fh-surface-2)',
                color: 'var(--fh-text-muted)',
              }}
            >
              Decay All
            </button>
          </div>

          <div className="grid grid-cols-3 gap-2.5">
            {ELEMENTS.map((el) => {
              const state = room.elements[el.id] ?? 'inert';
              return (
                <button
                  key={el.id}
                  type="button"
                  onClick={() => handleCycleElement(el.id)}
                  aria-label={`${el.label} element is ${state}. Click to cycle.`}
                  className="fh-panel-sm fh-focus-ring flex flex-col items-center justify-center gap-1 px-2 py-2.5 transition-transform hover:scale-[1.05] active:scale-[0.97]"
                  style={{
                    borderColor:
                      state === 'strong'
                        ? el.color
                        : state === 'waning'
                          ? el.waningColor
                          : 'var(--fh-border)',
                    background:
                      state === 'strong'
                        ? `radial-gradient(circle at 50% 35%, color-mix(in srgb, ${el.color} 28%, var(--fh-surface-2)) 0%, var(--fh-surface) 88%)`
                        : state === 'waning'
                          ? `linear-gradient(135deg, color-mix(in srgb, ${el.color} 18%, var(--fh-surface-2)) 0%, var(--fh-surface) 60%)`
                          : 'var(--fh-surface)',
                    boxShadow: state === 'strong' ? `0 0 22px ${el.glow}` : undefined,
                  }}
                >
                  <div
                    className={state === 'strong' ? 'scale-105 transition-transform' : 'transition-transform'}
                    style={{ opacity: state === 'inert' ? 0.56 : 1 }}
                  >
                    <ElementRune element={el.id} state={state} size={42} />
                  </div>
                  <div className="text-center">
                    <div
                      className="text-xs font-bold uppercase tracking-[0.14em]"
                      style={{
                        color: state === 'inert' ? 'var(--fh-text-muted)' : el.color,
                      }}
                    >
                      {el.label}
                    </div>
                    <div
                      className="mt-0.5 text-[0.6rem] font-extrabold uppercase tracking-[0.18em]"
                      style={{
                        color:
                          state === 'strong'
                            ? 'var(--fh-text-heading)'
                            : state === 'waning'
                              ? 'var(--fh-warning)'
                              : 'var(--fh-text-subtle)',
                      }}
                    >
                      {state}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </section>
      </div>

      {/* Compact Boss / Elite Strip */}
      <section aria-label="Active bosses and elites">
        <div className="mb-2.5 flex items-center justify-between px-1">
          <div className="flex items-center gap-2">
            <Skull className="h-4 w-4" style={{ color: 'var(--fh-danger)' }} aria-hidden="true" />
            <h2
              className="fh-display text-sm font-bold uppercase tracking-[0.2em]"
              style={{ color: 'var(--fh-text-muted)' }}
            >
              Active Bosses &amp; Elites
            </h2>
          </div>
          <button
            type="button"
            onClick={() => onSwitchMode('boss')}
            className="fh-focus-ring text-xs font-bold uppercase tracking-[0.16em]"
            style={{ color: 'var(--fh-accent)' }}
          >
            Open Boss Focus &rarr;
          </button>
        </div>

        {room.bosses.length === 0 ? (
          <div
            className="fh-panel-sm flex items-center justify-between px-5 py-3.5 text-sm"
            style={{ color: 'var(--fh-text-muted)' }}
          >
            <span>No bosses or elites tracked right now.</span>
            <button
              type="button"
              onClick={() => onSwitchMode('boss')}
              className="fh-focus-ring rounded-md border px-3 py-1 text-xs font-bold uppercase tracking-wider"
              style={{
                borderColor: 'var(--fh-border-strong)',
                color: 'var(--fh-accent)',
              }}
            >
              + Add Foe
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
            {room.bosses.map((boss) => {
              const pct = boss.maxHp > 0 ? Math.max(0, Math.min(100, (boss.hp / boss.maxHp) * 100)) : 0;
              return (
                <div
                  key={boss.id}
                  className="fh-panel-sm flex flex-col gap-3 p-4"
                  style={{
                    borderColor: `color-mix(in srgb, ${boss.color} 48%, var(--fh-border))`,
                  }}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span
                          className="rounded px-1.5 py-0.5 text-[0.6rem] font-black uppercase tracking-wider"
                          style={{
                            backgroundColor: `color-mix(in srgb, ${boss.color} 22%, var(--fh-surface-2))`,
                            color: boss.color,
                          }}
                        >
                          {boss.standee || boss.rank}
                        </span>
                        {boss.shield > 0 && (
                          <span
                            className="fh-tabular flex items-center gap-1 text-xs font-bold"
                            style={{ color: 'var(--fh-accent)' }}
                          >
                            <Shield className="h-3.5 w-3.5" /> {boss.shield}
                          </span>
                        )}
                        {boss.retaliate > 0 && (
                          <span
                            className="fh-tabular flex items-center gap-1 text-xs font-bold"
                            style={{ color: 'var(--fh-warning)' }}
                          >
                            <Swords className="h-3.5 w-3.5" /> {boss.retaliate}
                          </span>
                        )}
                      </div>
                      <h3
                        className="fh-display mt-1 truncate text-lg font-bold"
                        style={{ color: 'var(--fh-text-heading)' }}
                      >
                        {boss.name}
                      </h3>
                    </div>

                    <div className="text-right">
                      <span
                        className="fh-display fh-tabular text-2xl font-black"
                        style={{
                          color: boss.hp === 0 ? 'var(--fh-text-subtle)' : 'var(--fh-text-heading)',
                        }}
                      >
                        {boss.hp}
                      </span>
                      <span
                        className="fh-tabular text-sm font-semibold"
                        style={{ color: 'var(--fh-text-muted)' }}
                      >
                        /{boss.maxHp}
                      </span>
                    </div>
                  </div>

                  {/* HP Bar */}
                  <div
                    className="h-3 w-full overflow-hidden rounded-full border"
                    style={{
                      borderColor: 'var(--fh-border)',
                      backgroundColor: 'var(--fh-bg)',
                    }}
                  >
                    <div
                      className="h-full rounded-full transition-all duration-300"
                      style={{
                        width: `${pct}%`,
                        background:
                          pct <= 25
                            ? 'var(--fh-danger)'
                            : `linear-gradient(90deg, ${boss.color} 0%, color-mix(in srgb, ${boss.color} 72%, #fff) 100%)`,
                      }}
                    />
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      {boss.conditions.slice(0, 5).map((condId) => (
                        <span
                          key={condId}
                          title={CONDITION_MAP[condId]?.label ?? condId}
                          className="flex items-center gap-1 rounded border px-1.5 py-0.5 text-[0.62rem] font-bold uppercase"
                          style={{
                            borderColor: `color-mix(in srgb, ${CONDITION_MAP[condId]?.color ?? '#94a3b8'} 55%, transparent)`,
                            backgroundColor: `color-mix(in srgb, ${CONDITION_MAP[condId]?.color ?? '#94a3b8'} 18%, var(--fh-surface-2))`,
                            color: 'var(--fh-text)',
                          }}
                        >
                          <ConditionIcon condition={condId} size={14} />
                          {CONDITION_MAP[condId]?.shortLabel}
                        </span>
                      ))}
                      {boss.conditions.length > 5 && (
                        <span
                          className="text-xs font-bold"
                          style={{ color: 'var(--fh-text-muted)' }}
                        >
                          +{boss.conditions.length - 5}
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-1">
                      {[-5, -1, 1].map((delta) => (
                        <button
                          key={delta}
                          type="button"
                          onClick={() => handleBossHp(boss.id, delta)}
                          className="fh-focus-ring fh-tabular rounded border px-2.5 py-1 text-xs font-black transition-transform active:scale-95"
                          style={{
                            borderColor:
                              delta < 0
                                ? 'color-mix(in srgb, var(--fh-danger) 50%, var(--fh-border))'
                                : 'color-mix(in srgb, var(--fh-success) 50%, var(--fh-border))',
                            backgroundColor: 'var(--fh-surface-2)',
                            color: delta < 0 ? 'var(--fh-danger)' : 'var(--fh-success)',
                          }}
                        >
                          {delta > 0 ? `+${delta}` : delta}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* 4-Player Party Status Cards */}
      <section aria-label="Party status and live stats">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {room.players.map((player) => {
            const hasVitals =
              typeof player.hp === 'number' ||
              typeof player.maxHp === 'number' ||
              typeof player.xp === 'number';
            const maxHp = Math.max(1, Math.min(99, player.maxHp ?? 10));
            const hp = Math.max(0, Math.min(maxHp, player.hp ?? maxHp));
            const xp = Math.max(0, Math.min(99, player.xp ?? 0));
            const hpPct = (hp / maxHp) * 100;
            const hpRatio = hp / maxHp;
            const hpColor =
              hp <= 0
                ? '#94a3b8'
                : hpRatio <= 0.25
                  ? '#fb7185'
                  : hpRatio <= 0.5
                    ? '#fcd34d'
                    : '#6ee7b7';
            const hpBarColor =
              hp <= 0
                ? '#64748b'
                : hpRatio <= 0.25
                  ? '#f43f5e'
                  : hpRatio <= 0.5
                    ? '#f59e0b'
                    : '#10b981';

            return (
              <article
                key={player.id}
                className="fh-panel flex flex-col justify-between gap-3 p-4"
                style={{
                  borderTop: `3px solid ${player.color}`,
                }}
              >
                <div className="flex items-center justify-between gap-3">
                  <div className="flex min-w-0 items-center gap-3">
                    <div
                      className="flex h-12 w-12 shrink-0 items-center justify-center rounded-lg border"
                      style={{
                        borderColor: `color-mix(in srgb, ${player.color} 55%, var(--fh-border))`,
                        backgroundColor: `color-mix(in srgb, ${player.color} 16%, var(--fh-surface-2))`,
                      }}
                    >
                      <ClassCrest iconId={player.iconId} color={player.color} size={32} />
                    </div>
                    <div className="min-w-0">
                      <h3
                        className="fh-display truncate text-xl font-bold leading-tight"
                        style={{ color: 'var(--fh-text-heading)' }}
                      >
                        {player.name}
                        {player.uid && (
                          <span title="Claimed by a phone" aria-label="Connected" className="ml-2 inline-block h-2.5 w-2.5 rounded-full bg-[#7ee787] align-middle shadow-[0_0_8px_#7ee787]" />
                        )}
                      </h3>
                      <p
                        className="truncate text-xs font-semibold uppercase tracking-wider"
                        style={{ color: player.color }}
                      >
                        {player.classTitle}
                      </p>
                    </div>
                  </div>

                  {(() => {
                    const score = computePlayerScore(player);
                    return (
                      <div
                        className="shrink-0 rounded-md border px-2 py-1 text-center"
                        style={{
                          borderColor: 'var(--fh-border)',
                          backgroundColor: 'var(--fh-surface-2)',
                        }}
                        title={`Total Score (${formatScoreBreakdown(score)})`}
                      >
                        <div
                          className="fh-tabular text-base font-black leading-none"
                          style={{ color: 'var(--fh-warning)' }}
                        >
                          {score.total}
                        </div>
                        <div
                          className="mt-0.5 text-[0.55rem] font-bold uppercase tracking-wider"
                          style={{ color: 'var(--fh-text-subtle)' }}
                        >
                          Pts
                        </div>
                      </div>
                    );
                  })()}
                </div>

                {/* Optional Live Vitals (only shown when player tracks HP/XP in app) */}
                {hasVitals && (
                  <div className="flex items-center gap-2.5" aria-label={`${player.name} vitals`}>
                    <div className="min-w-0 flex-1">
                      <div className="mb-1 flex items-center justify-between gap-2 text-[0.65rem] font-extrabold uppercase tracking-wider">
                        <span className="flex items-center gap-1" style={{ color: hpColor }}>
                          <Heart className="h-3.5 w-3.5 shrink-0 fill-current/25" />
                          <span>HP</span>
                        </span>
                        <span className="fh-tabular text-xs font-black" style={{ color: hpColor }}>
                          {hp}/{maxHp}
                        </span>
                      </div>
                      <div className="h-1.5 w-full overflow-hidden rounded-full bg-black/45">
                        <div
                          className="h-full rounded-full transition-all duration-300"
                          style={{ width: `${hpPct}%`, backgroundColor: hpBarColor }}
                        />
                      </div>
                    </div>

                    <div
                      className="fh-tabular flex shrink-0 items-center gap-1 rounded-md border border-sky-400/35 bg-sky-500/12 px-2 py-1 text-xs font-black text-sky-300"
                      title="Scenario XP"
                    >
                      <Star className="h-3.5 w-3.5 shrink-0 fill-sky-400/20" />
                      <span>{xp} XP</span>
                    </div>
                  </div>
                )}

                {/* Stat Pills */}
              <div className="grid grid-cols-5 gap-1.5 text-center">
                {[
                  { label: 'Crit', value: player.stats.crits, color: 'var(--fh-crit)' },
                  { label: 'Null', value: player.stats.nulls, color: 'var(--fh-null)' },
                  { label: 'Loot', value: player.stats.loot, color: '#facc15' },
                  { label: 'Kill', value: player.stats.kills, color: 'var(--fh-danger)' },
                  { label: 'Max', value: player.stats.biggestHit, color: 'var(--fh-accent)' },
                ].map((stat) => (
                  <div
                    key={stat.label}
                    className="rounded-md border px-1 py-1.5"
                    style={{
                      borderColor: 'var(--fh-border)',
                      backgroundColor: 'var(--fh-surface-2)',
                    }}
                  >
                    <div
                      className="fh-tabular text-lg font-black leading-none"
                      style={{ color: stat.value > 0 ? stat.color : 'var(--fh-text-subtle)' }}
                    >
                      {stat.value}
                    </div>
                    <div
                      className="mt-1 text-[0.58rem] font-bold uppercase tracking-wider"
                      style={{ color: 'var(--fh-text-muted)' }}
                    >
                      {stat.label}
                    </div>
                  </div>
                ))}
              </div>

              {/* Earned Badges */}
              <div className="flex min-h-[1.75rem] flex-wrap items-center gap-1.5">
                {player.badges.length === 0 ? (
                  <span
                    className="text-[0.68rem] italic"
                    style={{ color: 'var(--fh-text-subtle)' }}
                  >
                    No badges earned yet
                  </span>
                ) : (
                  player.badges.map((badgeId) => {
                    const def = getBadgeById(badgeId);
                    return (
                      <span
                        key={badgeId}
                        title={def ? `${def.name}: ${def.description}` : badgeId}
                        className="flex items-center gap-1 rounded-full border px-2 py-0.5 text-[0.65rem] font-bold"
                        style={{
                          borderColor: `color-mix(in srgb, ${def?.color ?? 'var(--fh-accent)'} 55%, transparent)`,
                          backgroundColor: `color-mix(in srgb, ${def?.color ?? 'var(--fh-accent)'} 16%, var(--fh-surface-2))`,
                          color: 'var(--fh-text-heading)',
                        }}
                      >
                        <BadgeIcon badgeId={badgeId} size={15} />
                        <span>{def?.name ?? badgeId}</span>
                      </span>
                    );
                  })
                )}
                </div>
              </article>
            );
          })}
        </div>
      </section>

      {/* Native <dialog> End Scenario Modal */}
      <dialog
        ref={endDialogRef}
        aria-labelledby={endTitleId}
        onClose={() => setEndOpen(false)}
        className="m-auto w-[min(30rem,calc(100vw-2rem))] overflow-visible border-0 bg-transparent p-0 shadow-none backdrop:bg-black/75 backdrop:backdrop-blur-sm"
      >
        <div
          className="fh-panel max-h-[90dvh] overflow-y-auto overscroll-contain p-6"
          style={{ backgroundColor: 'var(--fh-surface)', color: 'var(--fh-text)' }}
        >
          <div className="mb-4 flex items-center justify-between gap-3">
            <div>
              <p
                className="text-[0.65rem] font-bold uppercase tracking-[0.24em]"
                style={{ color: 'var(--fh-accent)' }}
              >
                Scenario #{room.scenarioNumber} &middot; Round {room.round}
              </p>
              <h2
                id={endTitleId}
                className="fh-display text-xl font-black uppercase tracking-wider"
                style={{ color: 'var(--fh-text-heading)' }}
              >
                End Scenario
              </h2>
            </div>
            <button
              type="button"
              onClick={() => setEndOpen(false)}
              aria-label="Close end scenario dialog"
              className="fh-focus-ring flex h-8 w-8 items-center justify-center rounded-md border"
              style={{
                borderColor: 'var(--fh-border)',
                backgroundColor: 'var(--fh-surface-2)',
                color: 'var(--fh-text-muted)',
              }}
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <form onSubmit={handleConfirmEndScenario} className="flex flex-col gap-4">
            <div className="grid grid-cols-2 gap-3" role="group" aria-label="Scenario outcome">
              <button
                type="button"
                onClick={() => setEndOutcome('victory')}
                aria-pressed={endOutcome === 'victory'}
                className="fh-focus-ring flex flex-col items-center gap-1.5 rounded-lg border p-4 transition-all"
                style={{
                  borderColor: endOutcome === 'victory' ? 'var(--fh-success)' : 'var(--fh-border)',
                  backgroundColor:
                    endOutcome === 'victory'
                      ? 'color-mix(in srgb, var(--fh-success) 20%, var(--fh-surface-2))'
                      : 'var(--fh-surface-2)',
                  color: endOutcome === 'victory' ? 'var(--fh-success)' : 'var(--fh-text-muted)',
                  boxShadow:
                    endOutcome === 'victory'
                      ? '0 0 20px color-mix(in srgb, var(--fh-success) 32%, transparent)'
                      : 'none',
                }}
              >
                <Trophy className="h-7 w-7" />
                <span className="fh-display text-base font-black uppercase tracking-wider">
                  Victory
                </span>
              </button>

              <button
                type="button"
                onClick={() => setEndOutcome('defeat')}
                aria-pressed={endOutcome === 'defeat'}
                className="fh-focus-ring flex flex-col items-center gap-1.5 rounded-lg border p-4 transition-all"
                style={{
                  borderColor: endOutcome === 'defeat' ? 'var(--fh-danger)' : 'var(--fh-border)',
                  backgroundColor:
                    endOutcome === 'defeat'
                      ? 'color-mix(in srgb, var(--fh-danger) 20%, var(--fh-surface-2))'
                      : 'var(--fh-surface-2)',
                  color: endOutcome === 'defeat' ? 'var(--fh-danger)' : 'var(--fh-text-muted)',
                  boxShadow:
                    endOutcome === 'defeat'
                      ? '0 0 20px color-mix(in srgb, var(--fh-danger) 32%, transparent)'
                      : 'none',
                }}
              >
                <ShieldAlert className="h-7 w-7" />
                <span className="fh-display text-base font-black uppercase tracking-wider">
                  Defeat
                </span>
              </button>
            </div>

            <div>
              <label
                htmlFor="end-scenario-note"
                className="mb-1 block text-xs font-bold uppercase tracking-wider"
                style={{ color: 'var(--fh-text-muted)' }}
              >
                Recap Note (Optional)
              </label>
              <textarea
                id="end-scenario-note"
                rows={2}
                maxLength={240}
                placeholder="Memorable crits, final-round escape, loot haul..."
                value={endNote}
                onChange={(e) => setEndNote(e.target.value)}
                className="w-full rounded-md border px-3 py-2 text-sm"
                style={{
                  borderColor: 'var(--fh-border)',
                  backgroundColor: 'var(--fh-surface-2)',
                  color: 'var(--fh-text-heading)',
                }}
              />
            </div>

            {room.bets.some((b) => b.status === 'open') && (
              <div
                className="rounded-md border px-3 py-2 text-xs font-semibold"
                style={{
                  borderColor: 'color-mix(in srgb, var(--fh-warning) 45%, var(--fh-border))',
                  backgroundColor: 'color-mix(in srgb, var(--fh-warning) 10%, var(--fh-surface-2))',
                  color: 'var(--fh-warning)',
                }}
              >
                {(() => {
                  const openCount = room.bets.filter((b) => b.status === 'open').length;
                  return `${openCount} open side-bet${openCount === 1 ? '' : 's'} will be automatically settled based on this outcome.`;
                })()}
              </div>
            )}

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setEndOpen(false)}
                className="fh-focus-ring rounded-md border px-4 py-2 text-sm font-semibold"
                style={{ borderColor: 'var(--fh-border)', color: 'var(--fh-text-muted)' }}
              >
                Cancel
              </button>
              <button
                type="submit"
                className="fh-focus-ring rounded-md px-5 py-2 text-sm font-black uppercase tracking-wider"
                style={{
                  backgroundColor:
                    endOutcome === 'victory' ? 'var(--fh-success)' : 'var(--fh-danger)',
                  color: '#07111a',
                }}
              >
                Reveal {endOutcome === 'victory' ? 'Victory' : 'Defeat'}
              </button>
            </div>
          </form>
        </div>
      </dialog>
    </div>
  );
};
