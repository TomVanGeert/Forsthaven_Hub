import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import {
  Minus,
  Plus,
  RotateCcw,
  Shield,
  Skull,
  Swords,
  Trash2,
  X,
} from 'lucide-react';
import type { BossCard, BossRank, ConditionId, ElementId, RoomState } from '../../types/room';
import {
  CONDITIONS,
  ELEMENTS,
  cycleElementState,
  uid,
} from '../../lib/constants';
import { ConditionIcon, ElementRune } from '../Icons';

export interface BossFocusModeProps {
  room: RoomState;
  onMutate: (mutator: (prev: RoomState) => RoomState) => void;
}

const FOE_PRESETS = [
  { name: 'Rimeguard Captain', rank: 'boss' as BossRank, maxHp: 42, shield: 1, retaliate: 0, color: '#ef4444' },
  { name: 'Glacier Behemoth', rank: 'boss' as BossRank, maxHp: 56, shield: 2, retaliate: 2, color: '#dc2626' },
  { name: 'Algox Brute', rank: 'elite' as BossRank, maxHp: 18, shield: 1, retaliate: 0, color: '#f97316' },
  { name: 'Harrower Infester', rank: 'elite' as BossRank, maxHp: 14, shield: 0, retaliate: 2, color: '#a855f7' },
  { name: 'Frost Scout', rank: 'normal' as BossRank, maxHp: 9, shield: 0, retaliate: 0, color: '#38bdf8' },
];

const FOE_COLORS = ['#ef4444', '#f97316', '#dc2626', '#a855f7', '#e11d48', '#38bdf8', '#10b981'];

export const BossFocusMode: React.FC<BossFocusModeProps> = ({ room, onMutate }) => {
  const [addOpen, setAddOpen] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const titleId = useId();

  // Add Boss form state
  const [newName, setNewName] = useState('');
  const [newRank, setNewRank] = useState<BossRank>('boss');
  const [newMaxHp, setNewMaxHp] = useState('32');
  const [newShield, setNewShield] = useState('0');
  const [newRetaliate, setNewRetaliate] = useState('0');
  const [newInit, setNewInit] = useState('');
  const [newStandee, setNewStandee] = useState('');
  const [newColor, setNewColor] = useState('#ef4444');

  // Native dialog closedby="any" + Safari fallback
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
    if (addOpen && !dialog.open) {
      dialog.showModal();
    } else if (!addOpen && dialog.open) {
      dialog.close();
    }
  }, [addOpen]);

  const sortedTurnChips = useMemo(() => {
    const list = [...room.initiatives];
    if (room.initiativePhase === 'revealed') {
      list.sort((a, b) => (a.value ?? 999) - (b.value ?? 999));
    }
    return list;
  }, [room.initiatives, room.initiativePhase]);

  const handleCycleElement = (id: ElementId) => {
    onMutate((prev) => ({
      ...prev,
      elements: {
        ...prev.elements,
        [id]: cycleElementState(prev.elements[id] ?? 'inert'),
      },
    }));
  };

  const handleHp = (bossId: string, delta: number) => {
    onMutate((prev) => ({
      ...prev,
      bosses: prev.bosses.map((b) =>
        b.id === bossId ? { ...b, hp: Math.max(0, Math.min(b.maxHp, b.hp + delta)) } : b,
      ),
    }));
  };

  const handleStat = (bossId: string, field: 'shield' | 'retaliate', delta: number) => {
    onMutate((prev) => ({
      ...prev,
      bosses: prev.bosses.map((b) =>
        b.id === bossId ? { ...b, [field]: Math.max(0, Math.min(20, b[field] + delta)) } : b,
      ),
    }));
  };

  const handleInitiativeChange = (bossId: string, raw: string) => {
    const trimmed = raw.trim();
    const val = trimmed === '' ? null : Math.max(1, Math.min(99, parseInt(trimmed, 10) || 1));
    onMutate((prev) => ({
      ...prev,
      bosses: prev.bosses.map((b) => (b.id === bossId ? { ...b, initiative: val } : b)),
    }));
  };

  const handleToggleCondition = (bossId: string, condId: ConditionId) => {
    onMutate((prev) => ({
      ...prev,
      bosses: prev.bosses.map((b) => {
        if (b.id !== bossId) return b;
        const exists = b.conditions.includes(condId);
        return {
          ...b,
          conditions: exists
            ? b.conditions.filter((c) => c !== condId)
            : [...b.conditions, condId],
        };
      }),
    }));
  };

  const handleDeleteBoss = (bossId: string) => {
    if (confirmDeleteId !== bossId) {
      setConfirmDeleteId(bossId);
      window.setTimeout(() => {
        setConfirmDeleteId((prev) => (prev === bossId ? null : prev));
      }, 3500);
      return;
    }
    onMutate((prev) => ({
      ...prev,
      bosses: prev.bosses.filter((b) => b.id !== bossId),
    }));
    setConfirmDeleteId(null);
  };

  const handleResetBossHp = (bossId: string) => {
    onMutate((prev) => ({
      ...prev,
      bosses: prev.bosses.map((b) => (b.id === bossId ? { ...b, hp: b.maxHp, conditions: [] } : b)),
    }));
  };

  const handleCreateBoss = (e: React.FormEvent) => {
    e.preventDefault();
    const maxHp = Math.max(1, Math.min(999, parseInt(newMaxHp, 10) || 20));
    const initVal = newInit.trim() === '' ? null : Math.max(1, Math.min(99, parseInt(newInit, 10) || 1));
    const card: BossCard = {
      id: uid('boss'),
      name: newName.trim() || 'Unnamed Foe',
      rank: newRank,
      hp: maxHp,
      maxHp,
      shield: Math.max(0, Math.min(20, parseInt(newShield, 10) || 0)),
      retaliate: Math.max(0, Math.min(20, parseInt(newRetaliate, 10) || 0)),
      conditions: [],
      initiative: initVal,
      color: newColor,
      standee: newStandee.trim() || newRank.toUpperCase(),
    };
    onMutate((prev) => ({
      ...prev,
      bosses: [...prev.bosses, card],
    }));
    setNewName('');
    setNewInit('');
    setNewStandee('');
    setAddOpen(false);
  };

  const gridClass =
    room.bosses.length <= 1
      ? 'grid-cols-1 max-w-4xl mx-auto w-full'
      : room.bosses.length === 2
        ? 'grid-cols-1 xl:grid-cols-2'
        : 'grid-cols-1 lg:grid-cols-2 2xl:grid-cols-3';

  return (
    <div className="relative z-10 mx-auto flex min-h-dvh w-full max-w-[1680px] flex-col gap-5 px-5 pb-24 pt-5 lg:px-8">
      {/* Slim Turn Order + Elements Bar */}
      <header className="fh-panel flex flex-wrap items-center justify-between gap-4 px-5 py-3">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2 pr-2">
            <Skull className="h-5 w-5" style={{ color: 'var(--fh-danger)' }} aria-hidden="true" />
            <span
              className="fh-display text-lg font-black uppercase tracking-wider"
              style={{ color: 'var(--fh-text-heading)' }}
            >
              Boss Focus
            </span>
          </div>
          <span
            className="fh-tabular rounded border px-2 py-0.5 text-xs font-bold uppercase"
            style={{
              borderColor: 'var(--fh-border-strong)',
              backgroundColor: 'var(--fh-surface-2)',
              color: 'var(--fh-accent)',
            }}
          >
            Rnd {room.round}
          </span>

          <div className="hidden h-5 w-px md:block" style={{ backgroundColor: 'var(--fh-border)' }} />

          {/* Compact turn order chips */}
          <div className="flex flex-wrap items-center gap-1.5" aria-label="Turn order summary">
            {sortedTurnChips.map((chip) => (
              <span
                key={chip.ownerId}
                className="flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-bold"
                style={{
                  borderColor: `color-mix(in srgb, ${chip.color} 55%, var(--fh-border))`,
                  backgroundColor: `color-mix(in srgb, ${chip.color} 14%, var(--fh-surface-2))`,
                  color: 'var(--fh-text-heading)',
                }}
              >
                {room.initiativePhase === 'revealed' && chip.value !== null && (
                  <span className="fh-tabular" style={{ color: chip.color }}>
                    {String(chip.value).padStart(2, '0')}
                  </span>
                )}
                <span>{chip.label}</span>
              </span>
            ))}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {/* Compact clickable elements */}
          <div className="flex items-center gap-1.5" role="group" aria-label="Elements">
            {ELEMENTS.map((el) => {
              const state = room.elements[el.id] ?? 'inert';
              return (
                <button
                  key={el.id}
                  type="button"
                  onClick={() => handleCycleElement(el.id)}
                  title={`${el.label}: ${state}`}
                  className="fh-focus-ring rounded-full border p-0.5 transition-transform hover:scale-110"
                  style={{
                    borderColor: state === 'inert' ? 'var(--fh-border)' : el.color,
                    backgroundColor:
                      state === 'inert'
                        ? 'var(--fh-surface-2)'
                        : `color-mix(in srgb, ${el.color} 18%, var(--fh-surface-2))`,
                    opacity: state === 'inert' ? 0.72 : 1,
                  }}
                >
                  <ElementRune element={el.id} state={state} size={32} />
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={() => setAddOpen(true)}
            className="fh-focus-ring flex items-center gap-1.5 rounded-md px-4 py-2 text-xs font-black uppercase tracking-wider transition-transform hover:scale-[1.03]"
            style={{
              backgroundColor: 'var(--fh-accent)',
              color: 'var(--fh-accent-ink)',
            }}
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>Add Foe</span>
          </button>
        </div>
      </header>

      {/* Boss Cards Grid */}
      {room.bosses.length === 0 ? (
        <div className="fh-panel mx-auto my-auto flex max-w-lg flex-col items-center gap-4 p-10 text-center">
          <Skull className="h-14 w-14 opacity-50" style={{ color: 'var(--fh-danger)' }} />
          <h2
            className="fh-display text-2xl font-bold"
            style={{ color: 'var(--fh-text-heading)' }}
          >
            No Active Bosses or Elites
          </h2>
          <p className="text-sm" style={{ color: 'var(--fh-text-muted)' }}>
            Add a boss, elite, or key enemy group to project its HP bar and conditions across the room.
          </p>
          <button
            type="button"
            onClick={() => setAddOpen(true)}
            className="fh-focus-ring flex items-center gap-2 rounded-lg px-5 py-2.5 text-sm font-black uppercase tracking-wider"
            style={{
              backgroundColor: 'var(--fh-accent)',
              color: 'var(--fh-accent-ink)',
            }}
          >
            <Plus className="h-4 w-4" />
            Add First Foe
          </button>
        </div>
      ) : (
        <div className={`grid gap-6 ${gridClass}`}>
          {room.bosses.map((boss) => {
            const pct =
              boss.maxHp > 0 ? Math.max(0, Math.min(100, (boss.hp / boss.maxHp) * 100)) : 0;
            const isDead = boss.hp === 0;
            const confirmingDel = confirmDeleteId === boss.id;

            return (
              <article
                key={boss.id}
                className="fh-panel flex flex-col gap-5 p-6"
                style={{
                  borderColor: isDead
                    ? 'var(--fh-border)'
                    : `color-mix(in srgb, ${boss.color} 60%, var(--fh-border))`,
                  opacity: isDead ? 0.72 : 1,
                }}
              >
                {/* Card Header */}
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className="rounded border px-2 py-0.5 text-xs font-black uppercase tracking-[0.16em]"
                        style={{
                          borderColor: `color-mix(in srgb, ${boss.color} 60%, transparent)`,
                          backgroundColor: `color-mix(in srgb, ${boss.color} 20%, var(--fh-surface-2))`,
                          color: boss.color,
                        }}
                      >
                        {boss.standee && boss.standee.toLowerCase() !== boss.rank.toLowerCase()
                          ? `${boss.rank} · ${boss.standee}`
                          : boss.rank}
                      </span>
                      {isDead && (
                        <span
                          className="rounded px-2 py-0.5 text-xs font-black uppercase tracking-widest"
                          style={{
                            backgroundColor: 'var(--fh-danger)',
                            color: '#fff',
                          }}
                        >
                          Defeated
                        </span>
                      )}
                    </div>
                    <h2
                      className="fh-display mt-2 text-3xl font-black leading-tight sm:text-4xl"
                      style={{ color: 'var(--fh-text-heading)' }}
                    >
                      {boss.name}
                    </h2>
                  </div>

                  {/* Initiative Input + Actions */}
                  <div className="flex items-center gap-2">
                    <label
                      className="flex flex-col items-center rounded-md border px-2 py-1"
                      style={{
                        borderColor: 'var(--fh-border)',
                        backgroundColor: 'var(--fh-surface-2)',
                      }}
                    >
                      <span
                        className="text-[0.55rem] font-bold uppercase tracking-[0.2em]"
                        style={{ color: 'var(--fh-text-subtle)' }}
                      >
                        Init
                      </span>
                      <input
                        type="number"
                        min={1}
                        max={99}
                        placeholder="--"
                        value={boss.initiative ?? ''}
                        onChange={(e) => handleInitiativeChange(boss.id, e.target.value)}
                        aria-label={`${boss.name} initiative`}
                        className="fh-tabular w-12 bg-transparent text-center text-lg font-black outline-none"
                        style={{ color: 'var(--fh-accent)' }}
                      />
                    </label>
                    <button
                      type="button"
                      onClick={() => handleResetBossHp(boss.id)}
                      title="Restore full HP & clear conditions"
                      aria-label={`Reset ${boss.name}`}
                      className="fh-focus-ring flex h-10 w-10 items-center justify-center rounded-md border"
                      style={{
                        borderColor: 'var(--fh-border)',
                        backgroundColor: 'var(--fh-surface-2)',
                        color: 'var(--fh-text-muted)',
                      }}
                    >
                      <RotateCcw className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteBoss(boss.id)}
                      title={confirmingDel ? 'Click again to delete' : 'Delete foe card'}
                      aria-label={`Delete ${boss.name}`}
                      className="fh-focus-ring flex h-10 items-center justify-center gap-1 rounded-md border px-2.5 text-xs font-bold"
                      style={{
                        borderColor: confirmingDel ? 'var(--fh-danger)' : 'var(--fh-border)',
                        backgroundColor: confirmingDel
                          ? 'var(--fh-danger)'
                          : 'var(--fh-surface-2)',
                        color: confirmingDel ? '#fff' : 'var(--fh-text-muted)',
                      }}
                    >
                      <Trash2 className="h-4 w-4" />
                      {confirmingDel && <span>Confirm</span>}
                    </button>
                  </div>
                </div>

                {/* Massive HP Readout & Animated Bar */}
                <div>
                  <div className="mb-2 flex items-baseline justify-between gap-4">
                    <div className="flex items-baseline gap-2">
                      <span
                        className="fh-display fh-tabular text-6xl font-black leading-none sm:text-7xl"
                        style={{
                          color: isDead
                            ? 'var(--fh-text-subtle)'
                            : pct <= 25
                              ? 'var(--fh-danger)'
                              : 'var(--fh-text-heading)',
                        }}
                      >
                        {boss.hp}
                      </span>
                      <span
                        className="fh-tabular text-2xl font-bold"
                        style={{ color: 'var(--fh-text-muted)' }}
                      >
                        / {boss.maxHp} HP
                      </span>
                    </div>
                    <span
                      className="fh-tabular text-lg font-black"
                      style={{ color: boss.color }}
                    >
                      {Math.round(pct)}%
                    </span>
                  </div>

                  <div
                    className="h-6 w-full overflow-hidden rounded-full border p-0.5"
                    style={{
                      borderColor: 'var(--fh-border-strong)',
                      backgroundColor: 'var(--fh-bg)',
                    }}
                  >
                    <div
                      className="h-full rounded-full transition-all duration-500 ease-out"
                      style={{
                        width: `${pct}%`,
                        background:
                          pct <= 25
                            ? 'linear-gradient(90deg, #991b1b 0%, #ef4444 100%)'
                            : `linear-gradient(90deg, color-mix(in srgb, ${boss.color} 78%, #000) 0%, ${boss.color} 65%, color-mix(in srgb, ${boss.color} 60%, #fff) 100%)`,
                        boxShadow: isDead ? 'none' : `0 0 18px color-mix(in srgb, ${boss.color} 55%, transparent)`,
                      }}
                    />
                  </div>
                </div>

                {/* Damage Keypad + Shield / Retaliate */}
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-2">
                    {[-10, -5, -1, 1, 5].map((delta) => {
                      const isDmg = delta < 0;
                      return (
                        <button
                          key={delta}
                          type="button"
                          onClick={() => handleHp(boss.id, delta)}
                          className="fh-focus-ring fh-tabular min-w-[3.75rem] rounded-lg border px-3.5 py-2.5 text-lg font-black transition-transform hover:scale-105 active:scale-95"
                          style={{
                            borderColor: isDmg
                              ? 'color-mix(in srgb, var(--fh-danger) 55%, var(--fh-border))'
                              : 'color-mix(in srgb, var(--fh-success) 55%, var(--fh-border))',
                            backgroundColor: isDmg
                              ? 'color-mix(in srgb, var(--fh-danger) 14%, var(--fh-surface-2))'
                              : 'color-mix(in srgb, var(--fh-success) 14%, var(--fh-surface-2))',
                            color: isDmg ? 'var(--fh-danger)' : 'var(--fh-success)',
                          }}
                        >
                          {delta > 0 ? `+${delta}` : delta}
                        </button>
                      );
                    })}
                  </div>

                  {/* Shield & Retaliate Crests */}
                  <div className="flex items-center gap-2.5">
                    <div
                      className="flex items-center gap-2 rounded-lg border px-3 py-1.5"
                      style={{
                        borderColor: 'color-mix(in srgb, var(--fh-accent) 45%, var(--fh-border))',
                        backgroundColor: 'var(--fh-surface-2)',
                      }}
                    >
                      <Shield className="h-4 w-4" style={{ color: 'var(--fh-accent)' }} />
                      <span
                        className="text-xs font-bold uppercase tracking-wider"
                        style={{ color: 'var(--fh-text-muted)' }}
                      >
                        Shd
                      </span>
                      <button
                        type="button"
                        onClick={() => handleStat(boss.id, 'shield', -1)}
                        aria-label={`Decrease ${boss.name} shield`}
                        className="fh-focus-ring rounded p-0.5 hover:opacity-80"
                        style={{ color: 'var(--fh-text-muted)' }}
                      >
                        <Minus className="h-3.5 w-3.5" />
                      </button>
                      <span
                        className="fh-tabular min-w-[1.2rem] text-center text-lg font-black"
                        style={{ color: 'var(--fh-text-heading)' }}
                      >
                        {boss.shield}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleStat(boss.id, 'shield', 1)}
                        aria-label={`Increase ${boss.name} shield`}
                        className="fh-focus-ring rounded p-0.5 hover:opacity-80"
                        style={{ color: 'var(--fh-text-muted)' }}
                      >
                        <Plus className="h-3.5 w-3.5" />
                      </button>
                    </div>

                    <div
                      className="flex items-center gap-2 rounded-lg border px-3 py-1.5"
                      style={{
                        borderColor: 'color-mix(in srgb, var(--fh-warning) 45%, var(--fh-border))',
                        backgroundColor: 'var(--fh-surface-2)',
                      }}
                    >
                      <Swords className="h-4 w-4" style={{ color: 'var(--fh-warning)' }} />
                      <span
                        className="text-xs font-bold uppercase tracking-wider"
                        style={{ color: 'var(--fh-text-muted)' }}
                      >
                        Ret
                      </span>
                      <button
                        type="button"
                        onClick={() => handleStat(boss.id, 'retaliate', -1)}
                        aria-label={`Decrease ${boss.name} retaliate`}
                        className="fh-focus-ring rounded p-0.5 hover:opacity-80"
                        style={{ color: 'var(--fh-text-muted)' }}
                      >
                        <Minus className="h-3.5 w-3.5" />
                      </button>
                      <span
                        className="fh-tabular min-w-[1.2rem] text-center text-lg font-black"
                        style={{ color: 'var(--fh-text-heading)' }}
                      >
                        {boss.retaliate}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleStat(boss.id, 'retaliate', 1)}
                        aria-label={`Increase ${boss.name} retaliate`}
                        className="fh-focus-ring rounded p-0.5 hover:opacity-80"
                        style={{ color: 'var(--fh-text-muted)' }}
                      >
                        <Plus className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                </div>

                {/* All 12 Frosthaven Condition Toggles */}
                <div>
                  <div
                    className="mb-2 text-[0.68rem] font-bold uppercase tracking-[0.2em]"
                    style={{ color: 'var(--fh-text-subtle)' }}
                  >
                    Conditions (Tap to Toggle)
                  </div>
                  <div className="grid grid-cols-3 gap-2 sm:grid-cols-4 md:grid-cols-6">
                    {CONDITIONS.map((cond) => {
                      const active = boss.conditions.includes(cond.id);
                      return (
                        <button
                          key={cond.id}
                          type="button"
                          onClick={() => handleToggleCondition(boss.id, cond.id)}
                          aria-pressed={active}
                          title={`${cond.label}: ${cond.description}`}
                          className="fh-focus-ring flex items-center gap-1.5 rounded-lg border px-2.5 py-2 text-left transition-all"
                          style={{
                            borderColor: active ? cond.color : 'var(--fh-border)',
                            backgroundColor: active
                              ? `color-mix(in srgb, ${cond.color} 26%, var(--fh-surface-2))`
                              : 'var(--fh-surface-2)',
                            opacity: active ? 1 : 0.62,
                            boxShadow: active
                              ? `0 0 14px color-mix(in srgb, ${cond.color} 40%, transparent)`
                              : 'none',
                          }}
                        >
                          <ConditionIcon condition={cond.id} size={18} />
                          <span
                            className="truncate text-[0.68rem] font-bold uppercase tracking-wide"
                            style={{ color: active ? 'var(--fh-text-heading)' : 'var(--fh-text-muted)' }}
                          >
                            {cond.shortLabel}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Native <dialog> Add Boss / Elite / Normal Modal */}
      <dialog
        ref={dialogRef}
        aria-labelledby={titleId}
        onClose={() => setAddOpen(false)}
        className="m-auto w-[min(34rem,calc(100vw-2rem))] overflow-visible border-0 bg-transparent p-0 shadow-none backdrop:bg-black/70 backdrop:backdrop-blur-sm"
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
            Add Boss, Elite, or Foe
          </h2>
          <button
            type="button"
            onClick={() => setAddOpen(false)}
            aria-label="Close add foe dialog"
            className="fh-focus-ring flex h-8 w-8 items-center justify-center rounded-md border"
            style={{
              borderColor: 'var(--fh-border)',
              color: 'var(--fh-text-muted)',
            }}
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Quick Presets */}
        <div className="mb-4">
          <div
            className="mb-1.5 text-[0.68rem] font-bold uppercase tracking-[0.18em]"
            style={{ color: 'var(--fh-text-subtle)' }}
          >
            Quick Presets
          </div>
          <div className="flex flex-wrap gap-1.5">
            {FOE_PRESETS.map((p) => (
              <button
                key={p.name}
                type="button"
                onClick={() => {
                  setNewName(p.name);
                  setNewRank(p.rank);
                  setNewMaxHp(String(p.maxHp));
                  setNewShield(String(p.shield));
                  setNewRetaliate(String(p.retaliate));
                  setNewColor(p.color);
                  setNewStandee(p.rank.toUpperCase());
                }}
                className="fh-focus-ring rounded border px-2.5 py-1 text-xs font-semibold"
                style={{
                  borderColor: 'var(--fh-border)',
                  backgroundColor: 'var(--fh-surface-2)',
                  color: 'var(--fh-text)',
                }}
              >
                {p.name}
              </button>
            ))}
          </div>
        </div>

        <form onSubmit={handleCreateBoss} className="flex flex-col gap-3.5">
          <div>
            <label
              htmlFor="boss-name-input"
              className="mb-1 block text-xs font-bold uppercase tracking-wider"
              style={{ color: 'var(--fh-text-muted)' }}
            >
              Foe Name
            </label>
            <input
              id="boss-name-input"
              type="text"
              required
              maxLength={40}
              placeholder="e.g. Rimeguard Captain"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              className="w-full rounded-md border px-3 py-2 text-sm font-semibold"
              style={{
                borderColor: 'var(--fh-border)',
                backgroundColor: 'var(--fh-surface-2)',
                color: 'var(--fh-text-heading)',
              }}
            />
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div>
              <label
                htmlFor="boss-rank-select"
                className="mb-1 block text-xs font-bold uppercase tracking-wider"
                style={{ color: 'var(--fh-text-muted)' }}
              >
                Rank
              </label>
              <select
                id="boss-rank-select"
                value={newRank}
                onChange={(e) => setNewRank(e.target.value as BossRank)}
                className="w-full rounded-md border px-2.5 py-2 text-sm font-semibold"
                style={{
                  borderColor: 'var(--fh-border)',
                  backgroundColor: 'var(--fh-surface-2)',
                  color: 'var(--fh-text-heading)',
                }}
              >
                <option value="boss">Boss</option>
                <option value="elite">Elite</option>
                <option value="normal">Normal</option>
              </select>
            </div>
            <div>
              <label
                htmlFor="boss-hp-input"
                className="mb-1 block text-xs font-bold uppercase tracking-wider"
                style={{ color: 'var(--fh-text-muted)' }}
              >
                Max HP
              </label>
              <input
                id="boss-hp-input"
                type="number"
                min={1}
                max={999}
                required
                value={newMaxHp}
                onChange={(e) => setNewMaxHp(e.target.value)}
                className="fh-tabular w-full rounded-md border px-3 py-2 text-sm font-bold"
                style={{
                  borderColor: 'var(--fh-border)',
                  backgroundColor: 'var(--fh-surface-2)',
                  color: 'var(--fh-text-heading)',
                }}
              />
            </div>
            <div>
              <label
                htmlFor="boss-standee-input"
                className="mb-1 block text-xs font-bold uppercase tracking-wider"
                style={{ color: 'var(--fh-text-muted)' }}
              >
                Standee #
              </label>
              <input
                id="boss-standee-input"
                type="text"
                maxLength={10}
                placeholder="BOSS / #4"
                value={newStandee}
                onChange={(e) => setNewStandee(e.target.value)}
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
              <label
                htmlFor="boss-shield-input"
                className="mb-1 block text-xs font-bold uppercase tracking-wider"
                style={{ color: 'var(--fh-text-muted)' }}
              >
                Shield
              </label>
              <input
                id="boss-shield-input"
                type="number"
                min={0}
                max={20}
                value={newShield}
                onChange={(e) => setNewShield(e.target.value)}
                className="fh-tabular w-full rounded-md border px-3 py-2 text-sm font-bold"
                style={{
                  borderColor: 'var(--fh-border)',
                  backgroundColor: 'var(--fh-surface-2)',
                  color: 'var(--fh-text-heading)',
                }}
              />
            </div>
            <div>
              <label
                htmlFor="boss-ret-input"
                className="mb-1 block text-xs font-bold uppercase tracking-wider"
                style={{ color: 'var(--fh-text-muted)' }}
              >
                Retaliate
              </label>
              <input
                id="boss-ret-input"
                type="number"
                min={0}
                max={20}
                value={newRetaliate}
                onChange={(e) => setNewRetaliate(e.target.value)}
                className="fh-tabular w-full rounded-md border px-3 py-2 text-sm font-bold"
                style={{
                  borderColor: 'var(--fh-border)',
                  backgroundColor: 'var(--fh-surface-2)',
                  color: 'var(--fh-text-heading)',
                }}
              />
            </div>
            <div>
              <label
                htmlFor="boss-init-input"
                className="mb-1 block text-xs font-bold uppercase tracking-wider"
                style={{ color: 'var(--fh-text-muted)' }}
              >
                Init (opt)
              </label>
              <input
                id="boss-init-input"
                type="number"
                min={1}
                max={99}
                placeholder="--"
                value={newInit}
                onChange={(e) => setNewInit(e.target.value)}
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
            <span
              className="mb-1.5 block text-xs font-bold uppercase tracking-wider"
              style={{ color: 'var(--fh-text-muted)' }}
            >
              Accent Color
            </span>
            <div className="flex items-center gap-2">
              {FOE_COLORS.map((hex) => (
                <button
                  key={hex}
                  type="button"
                  onClick={() => setNewColor(hex)}
                  aria-label={`Select color ${hex}`}
                  aria-pressed={newColor === hex}
                  className="fh-focus-ring h-7 w-7 rounded-full border-2 transition-transform hover:scale-110"
                  style={{
                    backgroundColor: hex,
                    borderColor: newColor === hex ? 'var(--fh-text-heading)' : 'transparent',
                  }}
                />
              ))}
            </div>
          </div>

          <div className="mt-2 flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setAddOpen(false)}
              className="fh-focus-ring rounded-md border px-4 py-2 text-sm font-semibold"
              style={{
                borderColor: 'var(--fh-border)',
                color: 'var(--fh-text-muted)',
              }}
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
              Add to Board
            </button>
          </div>
        </form>
        </div>
      </dialog>
    </div>
  );
};
