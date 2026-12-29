import React, { useEffect, useId, useRef, useState } from 'react';
import { Plus, Shield, Skull, Sparkles, Swords, Trash2, X } from 'lucide-react';
import type { BossCard, BossRank, ConditionId, RoomState } from '../../types/room';
import { CONDITIONS, decayElements, uid } from '../../lib/constants';
import { ConditionIcon } from '../Icons';
import { haptic, UndoItem, useDialogLightDismiss } from './UndoToast';

export interface BossDrawerProps {
  open: boolean;
  room: RoomState;
  onClose: () => void;
  onMutate: (mutator: (prev: RoomState) => RoomState) => void;
  onPushUndo: (item: UndoItem) => void;
}

const RANK_STYLE: Record<BossRank, { label: string; color: string }> = {
  boss: { label: 'BOSS', color: '#ef4444' },
  elite: { label: 'ELITE', color: '#f59e0b' },
  normal: { label: 'FOE', color: '#94a3b8' },
};

export function BossDrawer({
  open,
  room,
  onClose,
  onMutate,
  onPushUndo,
}: BossDrawerProps): React.JSX.Element {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const [showAdd, setShowAdd] = useState(false);
  const [name, setName] = useState('');
  const [rank, setRank] = useState<BossRank>('elite');
  const [maxHp, setMaxHp] = useState(14);
  const [shield, setShield] = useState(0);
  const [retaliate, setRetaliate] = useState(0);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open) {
      if (!dialog.open) dialog.showModal();
    } else if (dialog.open) {
      dialog.close();
    }
  }, [open]);

  useDialogLightDismiss(dialogRef, onClose);

  const handleNextRound = () => {
    haptic([20, 20, 28]);
    const prevRound = room.round;
    const prevElements = { ...room.elements };
    const prevPhase = room.initiativePhase;
    const prevInitiatives = room.initiatives.map((e) => ({ ...e }));

    onMutate((prev) => ({
      ...prev,
      round: Math.min(200, prev.round + 1),
      elements: decayElements(prev.elements),
      initiativePhase: 'hidden',
      initiatives: prev.initiatives.map((entry) => ({
        ...entry,
        locked: false,
        value: null,
      })),
      activeToasts: [
        ...prev.activeToasts.slice(-11),
        {
          id: uid('toast'),
          kind: 'system',
          title: `Round ${Math.min(200, prev.round + 1)}`,
          subtitle: 'Elements decayed & cards cleared',
          color: '#38bdf8',
          at: Date.now(),
        },
      ],
    }));

    onPushUndo({
      id: uid('undo'),
      label: `Advanced to Round ${prevRound + 1}`,
      detail: 'Elements decayed',
      color: '#38bdf8',
      createdAt: Date.now(),
      undo: () => {
        onMutate((prev) => ({
          ...prev,
          round: prevRound,
          elements: prevElements,
          initiativePhase: prevPhase,
          initiatives: prevInitiatives,
        }));
      },
    });
  };

  const adjustBossHp = (boss: BossCard, delta: number) => {
    haptic(delta < 0 ? 18 : 12);
    const prevHp = boss.hp;
    const nextHp = Math.max(0, Math.min(boss.maxHp, boss.hp + delta));
    if (nextHp === prevHp) return;

    onMutate((prev) => ({
      ...prev,
      bosses: prev.bosses.map((b) => (b.id === boss.id ? { ...b, hp: nextHp } : b)),
    }));

    onPushUndo({
      id: uid('undo'),
      label: `${boss.name}: ${delta > 0 ? `+${delta}` : delta} HP`,
      detail: `Now ${nextHp}/${boss.maxHp}`,
      color: delta < 0 ? '#f87171' : '#34d399',
      createdAt: Date.now(),
      undo: () => {
        onMutate((prev) => ({
          ...prev,
          bosses: prev.bosses.map((b) => (b.id === boss.id ? { ...b, hp: prevHp } : b)),
        }));
      },
    });
  };

  const adjustBossStat = (
    boss: BossCard,
    field: 'shield' | 'retaliate' | 'initiative',
    delta: number,
  ) => {
    haptic(12);
    const prevVal = boss[field];
    const nextVal =
      field === 'initiative'
        ? prevVal == null
          ? Math.max(1, Math.min(99, 50 + delta))
          : Math.max(1, Math.min(99, prevVal + delta))
        : Math.max(0, Math.min(20, (prevVal ?? 0) + delta));

    onMutate((prev) => ({
      ...prev,
      bosses: prev.bosses.map((b) => (b.id === boss.id ? { ...b, [field]: nextVal } : b)),
    }));

    onPushUndo({
      id: uid('undo'),
      label: `${boss.name}: ${field}`,
      detail: `${prevVal ?? '—'} → ${nextVal}`,
      color: 'var(--fh-accent)',
      createdAt: Date.now(),
      undo: () => {
        onMutate((prev) => ({
          ...prev,
          bosses: prev.bosses.map((b) => (b.id === boss.id ? { ...b, [field]: prevVal } : b)),
        }));
      },
    });
  };

  const toggleCondition = (boss: BossCard, condId: ConditionId) => {
    haptic(12);
    const has = boss.conditions.includes(condId);
    const prevConds = [...boss.conditions];
    const nextConds = has
      ? boss.conditions.filter((c) => c !== condId)
      : [...boss.conditions, condId];

    onMutate((prev) => ({
      ...prev,
      bosses: prev.bosses.map((b) => (b.id === boss.id ? { ...b, conditions: nextConds } : b)),
    }));

    onPushUndo({
      id: uid('undo'),
      label: `${boss.name}: ${has ? 'Removed' : 'Added'} ${condId}`,
      color: has ? '#94a3b8' : '#f59e0b',
      createdAt: Date.now(),
      undo: () => {
        onMutate((prev) => ({
          ...prev,
          bosses: prev.bosses.map((b) => (b.id === boss.id ? { ...b, conditions: prevConds } : b)),
        }));
      },
    });
  };

  const handleAddBoss = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) return;
    haptic(22);
    const clampedHp = Math.max(1, Math.min(999, Number(maxHp) || 10));
    const newCard: BossCard = {
      id: uid('boss'),
      name: trimmed,
      rank,
      hp: clampedHp,
      maxHp: clampedHp,
      shield: Math.max(0, Math.min(20, Number(shield) || 0)),
      retaliate: Math.max(0, Math.min(20, Number(retaliate) || 0)),
      conditions: [],
      initiative: null,
      color: RANK_STYLE[rank].color,
      standee: RANK_STYLE[rank].label,
    };

    onMutate((prev) => ({
      ...prev,
      bosses: [...prev.bosses, newCard],
    }));
    onPushUndo({
      id: uid('undo'),
      label: `Added ${newCard.name}`,
      detail: `${newCard.maxHp} HP`,
      color: newCard.color,
      createdAt: Date.now(),
      undo: () => {
        onMutate((prev) => ({
          ...prev,
          bosses: prev.bosses.filter((b) => b.id !== newCard.id),
        }));
      },
    });

    setName('');
    setMaxHp(14);
    setShield(0);
    setRetaliate(0);
    setShowAdd(false);
  };

  const handleDeleteBoss = (boss: BossCard) => {
    haptic(20);
    const index = room.bosses.findIndex((b) => b.id === boss.id);
    onMutate((prev) => ({
      ...prev,
      bosses: prev.bosses.filter((b) => b.id !== boss.id),
    }));
    onPushUndo({
      id: uid('undo'),
      label: `Removed ${boss.name}`,
      color: '#f87171',
      createdAt: Date.now(),
      undo: () => {
        onMutate((prev) => {
          if (prev.bosses.some((b) => b.id === boss.id)) return prev;
          const next = [...prev.bosses];
          next.splice(Math.max(0, index), 0, boss);
          return { ...prev, bosses: next };
        });
      },
    });
  };

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      onClose={onClose}
      className="fh-safe-bottom m-0 mt-auto max-h-[88dvh] w-full max-w-none overflow-y-auto overscroll-contain rounded-t-[28px] border border-b-0 border-[var(--fh-border-strong)] bg-[#0b131d] p-0 text-[var(--fh-text)] shadow-[0_-18px_50px_rgba(0,0,0,0.85)] [&::backdrop]:overflow-hidden [&::backdrop]:overscroll-contain [&::backdrop]:bg-black/75 [&::backdrop]:backdrop-blur-[3px]"
    >
      <div className="mx-auto flex w-full max-w-lg flex-col gap-3 px-4 pb-6 pt-2.5">
        <div className="mx-auto h-1.5 w-12 rounded-full bg-white/20" aria-hidden="true" />

        {/* Header */}
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-rose-500/40 bg-rose-500/15 text-rose-300">
              <Skull className="h-5 w-5" />
            </div>
            <div>
              <h2 id={titleId} className="fh-display text-base font-bold text-[var(--fh-text-heading)]">
                Bosses &amp; Foes
              </h2>
              <p className="text-xs text-[var(--fh-text-muted)]">
                Round {room.round} · {room.bosses.length} active
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close boss drawer"
            className="fh-focus-ring flex h-11 w-11 items-center justify-center rounded-xl border border-[var(--fh-border)] bg-[var(--fh-surface-2)] text-[var(--fh-text-muted)] active:scale-95"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Quick actions: Next Round + Add Foe */}
        <div className="flex gap-2">
          <button
            type="button"
            onClick={handleNextRound}
            className="fh-focus-ring flex min-h-[48px] flex-1 items-center justify-center gap-2 rounded-xl border border-[var(--fh-accent)] bg-[var(--fh-accent-soft)] px-3 text-sm font-extrabold text-[var(--fh-accent-2)] transition-transform active:scale-95"
          >
            <Sparkles className="h-4 w-4" />
            Next Round (Decay)
          </button>
          <button
            type="button"
            onClick={() => setShowAdd((v) => !v)}
            className="fh-focus-ring flex min-h-[48px] shrink-0 items-center justify-center gap-1.5 rounded-xl border border-[var(--fh-border)] bg-[var(--fh-surface-2)] px-3.5 text-sm font-bold text-[var(--fh-text-heading)] transition-transform active:scale-95"
          >
            <Plus className="h-4 w-4" />
            Add Foe
          </button>
        </div>

        {/* Add Boss/Foe Form */}
        {showAdd && (
          <form
            onSubmit={handleAddBoss}
            className="flex flex-col gap-2.5 rounded-2xl border border-[var(--fh-border-strong)] bg-[var(--fh-surface)] p-3"
          >
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Foe name (e.g. Snow Imp Elite)"
              className="min-h-[44px] w-full rounded-xl border border-[var(--fh-border)] bg-[#070d14] px-3 text-sm text-[var(--fh-text-heading)] placeholder:text-[var(--fh-text-subtle)] focus:border-[var(--fh-accent)] focus:outline-none"
            />
            <div className="grid grid-cols-3 gap-1.5">
              {(['boss', 'elite', 'normal'] as BossRank[]).map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => setRank(r)}
                  className={`min-h-[40px] rounded-xl border text-xs font-extrabold uppercase tracking-wider ${
                    rank === r
                      ? 'border-white/40 bg-white/15 text-white'
                      : 'border-[var(--fh-border)] bg-black/25 text-[var(--fh-text-muted)]'
                  }`}
                  style={rank === r ? { borderColor: RANK_STYLE[r].color, color: RANK_STYLE[r].color } : undefined}
                >
                  {RANK_STYLE[r].label}
                </button>
              ))}
            </div>
            <div className="grid grid-cols-3 gap-2">
              <label className="flex flex-col gap-1 text-[11px] font-semibold text-[var(--fh-text-muted)]">
                Max HP
                <input
                  type="number"
                  min={1}
                  max={999}
                  value={maxHp}
                  onChange={(e) => setMaxHp(Number(e.target.value))}
                  className="fh-tabular min-h-[42px] rounded-xl border border-[var(--fh-border)] bg-[#070d14] px-2.5 text-sm font-bold text-[var(--fh-text-heading)]"
                />
              </label>
              <label className="flex flex-col gap-1 text-[11px] font-semibold text-[var(--fh-text-muted)]">
                Shield
                <input
                  type="number"
                  min={0}
                  max={20}
                  value={shield}
                  onChange={(e) => setShield(Number(e.target.value))}
                  className="fh-tabular min-h-[42px] rounded-xl border border-[var(--fh-border)] bg-[#070d14] px-2.5 text-sm font-bold text-[var(--fh-text-heading)]"
                />
              </label>
              <label className="flex flex-col gap-1 text-[11px] font-semibold text-[var(--fh-text-muted)]">
                Retaliate
                <input
                  type="number"
                  min={0}
                  max={20}
                  value={retaliate}
                  onChange={(e) => setRetaliate(Number(e.target.value))}
                  className="fh-tabular min-h-[42px] rounded-xl border border-[var(--fh-border)] bg-[#070d14] px-2.5 text-sm font-bold text-[var(--fh-text-heading)]"
                />
              </label>
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setShowAdd(false)}
                className="min-h-[44px] flex-1 rounded-xl border border-[var(--fh-border)] bg-[var(--fh-surface-2)] text-sm font-bold text-[var(--fh-text-muted)]"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="min-h-[44px] flex-1 rounded-xl border border-[var(--fh-accent-2)] bg-[var(--fh-accent)] text-sm font-black text-[var(--fh-accent-ink)]"
              >
                Add to Board
              </button>
            </div>
          </form>
        )}

        {/* Boss Cards */}
        {room.bosses.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-[var(--fh-border)] py-8 text-center text-sm text-[var(--fh-text-muted)]">
            No bosses or foes tracked yet. Tap <strong>Add Foe</strong> above.
          </div>
        ) : (
          <div className="flex flex-col gap-3">
            {room.bosses.map((boss) => {
              const hpPct = boss.maxHp > 0 ? Math.max(0, Math.min(100, (boss.hp / boss.maxHp) * 100)) : 0;
              const rankMeta = RANK_STYLE[boss.rank];
              const defeated = boss.hp <= 0;

              return (
                <div
                  key={boss.id}
                  className="flex flex-col gap-2.5 rounded-2xl border border-[var(--fh-border)] bg-[var(--fh-surface)] p-3"
                  style={{
                    opacity: defeated ? 0.65 : 1,
                    borderColor: defeated ? 'rgba(248,113,113,0.35)' : undefined,
                  }}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span
                          className="rounded-md px-1.5 py-0.5 text-[10px] font-black tracking-wider text-black"
                          style={{ backgroundColor: rankMeta.color }}
                        >
                          {rankMeta.label}
                        </span>
                        <h3 className={`truncate text-base font-bold text-[var(--fh-text-heading)] ${defeated ? 'line-through' : ''}`}>
                          {boss.name}
                        </h3>
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      <span className="fh-tabular text-xl font-black text-[var(--fh-text-heading)]">
                        {boss.hp}
                        <span className="text-xs font-semibold text-[var(--fh-text-muted)]">/{boss.maxHp}</span>
                      </span>
                      <button
                        type="button"
                        onClick={() => handleDeleteBoss(boss)}
                        aria-label={`Remove ${boss.name}`}
                        className="flex h-9 w-9 items-center justify-center rounded-lg border border-white/10 bg-black/30 text-[var(--fh-text-muted)] hover:text-rose-300"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>

                  {/* HP Bar */}
                  <div className="h-3 w-full overflow-hidden rounded-full bg-black/50 ring-1 ring-white/10">
                    <div
                      className="h-full transition-all duration-300"
                      style={{
                        width: `${hpPct}%`,
                        background:
                          hpPct > 50
                            ? `linear-gradient(90deg, ${rankMeta.color}, #fb923c)`
                            : hpPct > 20
                              ? 'linear-gradient(90deg, #dc2626, #f97316)'
                              : '#ef4444',
                      }}
                    />
                  </div>

                  {/* HP Stepper Buttons */}
                  <div className="grid grid-cols-4 gap-1.5">
                    {[-5, -1, 1, 5].map((delta) => (
                      <button
                        key={delta}
                        type="button"
                        onClick={() => adjustBossHp(boss, delta)}
                        className={`fh-focus-ring fh-tabular flex min-h-[46px] items-center justify-center rounded-xl border text-base font-black transition-transform active:scale-95 ${
                          delta < 0
                            ? 'border-rose-500/40 bg-rose-500/15 text-rose-200'
                            : 'border-emerald-500/40 bg-emerald-500/15 text-emerald-200'
                        }`}
                      >
                        {delta > 0 ? `+${delta}` : delta}
                      </button>
                    ))}
                  </div>

                  {/* Shield / Retaliate / Initiative mini-steppers */}
                  <div className="grid grid-cols-3 gap-1.5 text-xs">
                    <div className="flex items-center justify-between rounded-xl border border-white/10 bg-black/25 px-1.5 py-1">
                      <button
                        type="button"
                        onClick={() => adjustBossStat(boss, 'shield', -1)}
                        className="flex h-8 w-8 items-center justify-center rounded-lg bg-white/5 font-bold"
                        aria-label="Decrease shield"
                      >
                        -
                      </button>
                      <span className="fh-tabular flex items-center gap-0.5 font-bold text-sky-300">
                        <Shield className="h-3.5 w-3.5" />
                        {boss.shield}
                      </span>
                      <button
                        type="button"
                        onClick={() => adjustBossStat(boss, 'shield', 1)}
                        className="flex h-8 w-8 items-center justify-center rounded-lg bg-white/5 font-bold"
                        aria-label="Increase shield"
                      >
                        +
                      </button>
                    </div>

                    <div className="flex items-center justify-between rounded-xl border border-white/10 bg-black/25 px-1.5 py-1">
                      <button
                        type="button"
                        onClick={() => adjustBossStat(boss, 'retaliate', -1)}
                        className="flex h-8 w-8 items-center justify-center rounded-lg bg-white/5 font-bold"
                        aria-label="Decrease retaliate"
                      >
                        -
                      </button>
                      <span className="fh-tabular flex items-center gap-0.5 font-bold text-amber-300">
                        <Swords className="h-3.5 w-3.5" />
                        {boss.retaliate}
                      </span>
                      <button
                        type="button"
                        onClick={() => adjustBossStat(boss, 'retaliate', 1)}
                        className="flex h-8 w-8 items-center justify-center rounded-lg bg-white/5 font-bold"
                        aria-label="Increase retaliate"
                      >
                        +
                      </button>
                    </div>

                    <div className="flex items-center justify-between rounded-xl border border-white/10 bg-black/25 px-1.5 py-1">
                      <button
                        type="button"
                        onClick={() => adjustBossStat(boss, 'initiative', -5)}
                        className="flex h-8 w-8 items-center justify-center rounded-lg bg-white/5 font-bold"
                        aria-label="Decrease enemy initiative"
                      >
                        -
                      </button>
                      <span className="fh-tabular font-bold text-[var(--fh-text-muted)]">
                        {boss.initiative != null ? String(boss.initiative).padStart(2, '0') : '--'}
                      </span>
                      <button
                        type="button"
                        onClick={() => adjustBossStat(boss, 'initiative', 5)}
                        className="flex h-8 w-8 items-center justify-center rounded-lg bg-white/5 font-bold"
                        aria-label="Increase enemy initiative"
                      >
                        +
                      </button>
                    </div>
                  </div>

                  {/* 12 Condition Toggles */}
                  <div className="grid grid-cols-4 gap-1.5">
                    {CONDITIONS.map((cond) => {
                      const active = boss.conditions.includes(cond.id);
                      return (
                        <button
                          key={cond.id}
                          type="button"
                          onClick={() => toggleCondition(boss, cond.id)}
                          aria-pressed={active}
                          className="fh-focus-ring flex min-h-[38px] items-center justify-center gap-1 rounded-lg border px-1.5 text-[10px] font-bold uppercase tracking-wide transition-transform active:scale-95"
                          style={
                            active
                              ? {
                                  borderColor: cond.color,
                                  backgroundColor: `${cond.color}28`,
                                  color: '#f8fcff',
                                  boxShadow: `0 0 10px ${cond.color}33`,
                                }
                              : {
                                  borderColor: 'rgba(255,255,255,0.09)',
                                  backgroundColor: 'rgba(0,0,0,0.28)',
                                  color: 'var(--fh-text-subtle)',
                                }
                          }
                        >
                          <ConditionIcon condition={cond.id} size={15} />
                          {cond.shortLabel}
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </dialog>
  );
}
