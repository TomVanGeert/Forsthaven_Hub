import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import { Play, ShieldAlert, Trophy, X } from 'lucide-react';
import type { RoomState, ScenarioLogEntry, ScenarioOutcome } from '../../types/room';
import { createDefaultElements, createEmptyStats, uid } from '../../lib/constants';

export interface SetupNextScenarioDialogProps {
  open: boolean;
  onClose: () => void;
  room: RoomState;
  onMutate: (mutator: (prev: RoomState) => RoomState) => void;
  /** Default checked state for "Save current scenario to Chronicle first". */
  defaultSaveCurrent?: boolean;
  /** Default outcome if saving the current scenario from this dialog. */
  defaultOutcome?: ScenarioOutcome;
  /** Optional recap note prefilled when saving the current scenario. */
  defaultRecapNote?: string;
  /** Called after launching the next scenario. */
  onStarted?: () => void;
}

export function computeMvpName(room: RoomState): string {
  const mvpCounts = new Map<string, number>();
  for (const ballot of Object.values(room.votes)) {
    if (ballot.mvpPlayerId) {
      mvpCounts.set(ballot.mvpPlayerId, (mvpCounts.get(ballot.mvpPlayerId) ?? 0) + 1);
    }
  }

  let topVotePlayerId: string | null = null;
  let topVotes = 0;
  for (const [playerId, count] of mvpCounts.entries()) {
    if (count > topVotes) {
      topVotes = count;
      topVotePlayerId = playerId;
    }
  }
  if (topVotePlayerId && topVotes > 0) {
    const found = room.players.find((p) => p.id === topVotePlayerId);
    if (found) return found.name;
  }

  const validWinnerName =
    room.showdown.winnerName &&
    room.showdown.winnerName.trim().toLowerCase() !== room.scenarioTitle.trim().toLowerCase()
      ? room.showdown.winnerName.trim()
      : '';
  if (validWinnerName) return validWinnerName;

  const topSlayer = [...room.players].sort((a, b) => b.stats.kills - a.stats.kills)[0];
  return topSlayer?.name || 'Party';
}

export function computeFailName(room: RoomState): string | undefined {
  const failCounts = new Map<string, number>();
  for (const ballot of Object.values(room.votes)) {
    if (ballot.failPlayerId) {
      failCounts.set(ballot.failPlayerId, (failCounts.get(ballot.failPlayerId) ?? 0) + 1);
    }
  }

  let topFailId: string | null = null;
  let topVotes = 0;
  for (const [playerId, count] of failCounts.entries()) {
    if (count > topVotes) {
      topVotes = count;
      topFailId = playerId;
    }
  }
  if (topFailId && topVotes > 0) {
    const found = room.players.find((p) => p.id === topFailId);
    if (found) return found.name;
  }

  return room.showdown.failName || undefined;
}

export function buildScenarioSnapshot(
  room: RoomState,
  outcome: ScenarioOutcome,
  note?: string,
): ScenarioLogEntry {
  const totalLoot = room.players.reduce((sum, p) => sum + p.stats.loot, 0);
  const trimmedNote = note?.trim() ?? '';
  return {
    id: uid('log'),
    scenarioNumber: room.scenarioNumber,
    name: room.scenarioTitle.trim() || `Scenario ${room.scenarioNumber}`,
    outcome,
    rounds: Math.max(1, room.round),
    mvpName: computeMvpName(room),
    failName: computeFailName(room),
    totalLoot,
    notes: (trimmedNote || (outcome === 'defeat' ? 'Retreated to Frosthaven to regroup.' : 'Scenario conquered!')).slice(0, 240),
    dateIso: new Date().toISOString().slice(0, 10),
  };
}

export function hasMatchingHistoryEntry(
  history: ScenarioLogEntry[],
  candidate: Pick<ScenarioLogEntry, 'scenarioNumber' | 'name' | 'outcome' | 'rounds' | 'dateIso'>,
): boolean {
  return history.some(
    (entry) =>
      entry.scenarioNumber === candidate.scenarioNumber &&
      entry.name.trim().toLowerCase() === candidate.name.trim().toLowerCase() &&
      entry.outcome === candidate.outcome &&
      entry.rounds === candidate.rounds &&
      entry.dateIso === candidate.dateIso,
  );
}

export const SetupNextScenarioDialog: React.FC<SetupNextScenarioDialogProps> = ({
  open,
  onClose,
  room,
  onMutate,
  defaultSaveCurrent = true,
  defaultOutcome = 'victory',
  defaultRecapNote = '',
  onStarted,
}) => {
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const titleId = useId();

  const [nextNum, setNextNum] = useState(String(Math.min(999, room.scenarioNumber + 1)));
  const [nextTitle, setNextTitle] = useState('');
  const [saveCurrent, setSaveCurrent] = useState(defaultSaveCurrent);
  const [outcome, setOutcome] = useState<ScenarioOutcome>(defaultOutcome);
  const [recapNote, setRecapNote] = useState(defaultRecapNote);

  const [resetBoard, setResetBoard] = useState(true);
  const [clearBosses, setClearBosses] = useState(true);
  const [advanceWeek, setAdvanceWeek] = useState(true);
  const [clearOpenBets, setClearOpenBets] = useState(false);
  const [resetHeroStats, setResetHeroStats] = useState(false);

  // Sync defaults whenever dialog opens
  useEffect(() => {
    if (!open) return;
    setNextNum(String(Math.min(999, room.scenarioNumber + 1)));
    setNextTitle('');
    setSaveCurrent(defaultSaveCurrent);
    setOutcome(defaultOutcome);
    setRecapNote(defaultRecapNote);
    setResetBoard(true);
    setClearBosses(true);
    setAdvanceWeek(true);
    setClearOpenBets(false);
    setResetHeroStats(false);
  }, [open, room.scenarioNumber, defaultSaveCurrent, defaultOutcome, defaultRecapNote]);

  // Native dialog closedby="any" + pointerdown/pointerup bounds fallback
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
    if (open && !dialog.open) {
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  const currentMvpPreview = useMemo(() => computeMvpName(room), [room]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const parsedNum = Math.max(0, Math.min(999, parseInt(nextNum, 10) || room.scenarioNumber + 1));
    const finalTitle = (nextTitle.trim() || `Scenario ${parsedNum}`).slice(0, 120);
    const now = Date.now();

    onMutate((prev) => {
      let nextHistory = prev.history;
      if (saveCurrent) {
        const snapshot = buildScenarioSnapshot(prev, outcome, recapNote);
        if (!hasMatchingHistoryEntry(prev.history, snapshot)) {
          nextHistory = [snapshot, ...prev.history];
        }
      }

      const nextPlayers =
        resetHeroStats || resetBoard
          ? prev.players.map((p) => {
              const hasVitals =
                typeof p.maxHp === 'number' || typeof p.hp === 'number' || typeof p.xp === 'number';
              return {
                ...p,
                ...(resetHeroStats ? { stats: createEmptyStats() } : {}),
                ...(resetBoard && hasVitals ? { hp: p.maxHp ?? 10, maxHp: p.maxHp ?? 10, xp: 0 } : {}),
              };
            })
          : prev.players;

      const nextInitiatives = resetBoard
        ? prev.players.map((p) => ({
            ownerId: p.id,
            kind: 'player' as const,
            label: p.name,
            color: p.color,
            value: null,
            locked: false,
          }))
        : prev.initiatives;

      return {
        ...prev,
        scenarioNumber: parsedNum,
        scenarioTitle: finalTitle,
        scenarioActive: true,
        tvMode: 'combat',
        round: resetBoard ? 1 : prev.round,
        elements: resetBoard ? createDefaultElements() : prev.elements,
        initiativePhase: resetBoard ? 'hidden' : prev.initiativePhase,
        initiatives: nextInitiatives,
        votes: resetBoard ? {} : prev.votes,
        votePhase: resetBoard ? 'closed' : prev.votePhase,
        bosses: clearBosses ? [] : prev.bosses,
        outpost: advanceWeek
          ? { ...prev.outpost, week: Math.min(999, prev.outpost.week + 1) }
          : prev.outpost,
        bets: clearOpenBets ? prev.bets.filter((b) => b.status !== 'open') : prev.bets,
        players: nextPlayers,
        history: nextHistory,
        showdown: {
          kind: 'none',
          startedAt: now,
        },
        activeToasts: [
          ...prev.activeToasts.slice(-5),
          {
            id: uid('toast'),
            kind: 'system',
            title: `Scenario #${parsedNum} Begins!`,
            subtitle: finalTitle,
            at: now,
          },
        ],
      };
    });

    onStarted?.();
    onClose();
  };

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      onClose={onClose}
      className="m-auto w-[min(36rem,calc(100vw-2rem))] overflow-visible border-0 bg-transparent p-0 shadow-none backdrop:bg-black/75 backdrop:backdrop-blur-sm"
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
              Preserve History &amp; Reset Table
            </p>
            <h2
              id={titleId}
              className="fh-display text-2xl font-black uppercase tracking-wider"
              style={{ color: 'var(--fh-text-heading)' }}
            >
              Setup Next Scenario
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close setup next scenario dialog"
            className="fh-focus-ring flex h-8 w-8 shrink-0 items-center justify-center rounded-md border"
            style={{
              borderColor: 'var(--fh-border)',
              backgroundColor: 'var(--fh-surface-2)',
              color: 'var(--fh-text-muted)',
            }}
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex flex-col gap-4">
          <div className="grid grid-cols-4 gap-3">
            <div className="col-span-1">
              <label
                htmlFor="next-scenario-num"
                className="mb-1 block text-xs font-bold uppercase tracking-wider"
                style={{ color: 'var(--fh-text-muted)' }}
              >
                Next #
              </label>
              <input
                id="next-scenario-num"
                type="number"
                min={0}
                max={999}
                required
                value={nextNum}
                onChange={(e) => setNextNum(e.target.value)}
                className="fh-tabular w-full rounded-md border px-3 py-2 text-base font-black"
                style={{
                  borderColor: 'var(--fh-border-strong)',
                  backgroundColor: 'var(--fh-surface-2)',
                  color: 'var(--fh-text-heading)',
                }}
              />
            </div>
            <div className="col-span-3">
              <label
                htmlFor="next-scenario-title"
                className="mb-1 block text-xs font-bold uppercase tracking-wider"
                style={{ color: 'var(--fh-text-muted)' }}
              >
                Scenario Title
              </label>
              <input
                id="next-scenario-title"
                type="text"
                autoFocus
                maxLength={120}
                placeholder="e.g. Frozen Cavern"
                value={nextTitle}
                onChange={(e) => setNextTitle(e.target.value)}
                className="fh-display w-full rounded-md border px-3 py-2 text-base font-bold"
                style={{
                  borderColor: 'var(--fh-border-strong)',
                  backgroundColor: 'var(--fh-surface-2)',
                  color: 'var(--fh-text-heading)',
                }}
              />
            </div>
          </div>

          {/* Save current scenario snapshot option */}
          <div
            className="rounded-lg border p-3.5"
            style={{
              borderColor: saveCurrent ? 'var(--fh-accent)' : 'var(--fh-border)',
              backgroundColor: 'var(--fh-surface-2)',
            }}
          >
            <label className="flex cursor-pointer items-start gap-2.5">
              <input
                type="checkbox"
                checked={saveCurrent}
                onChange={(e) => setSaveCurrent(e.target.checked)}
                className="mt-0.5 h-4 w-4 accent-[var(--fh-accent)]"
              />
              <span className="text-sm font-bold" style={{ color: 'var(--fh-text-heading)' }}>
                Save current scenario (#{room.scenarioNumber}{' '}
                {room.scenarioTitle || 'Untitled'}) to Chronicle first
              </span>
            </label>

            {saveCurrent && (
              <div className="mt-3 flex flex-col gap-2.5 pl-6">
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setOutcome('victory')}
                    aria-pressed={outcome === 'victory'}
                    className="fh-focus-ring flex items-center gap-1.5 rounded-md border px-3 py-1.5 text-xs font-black uppercase tracking-wider"
                    style={{
                      borderColor: outcome === 'victory' ? 'var(--fh-success)' : 'var(--fh-border)',
                      backgroundColor:
                        outcome === 'victory'
                          ? 'color-mix(in srgb, var(--fh-success) 22%, transparent)'
                          : 'var(--fh-surface)',
                      color: outcome === 'victory' ? 'var(--fh-success)' : 'var(--fh-text-muted)',
                    }}
                  >
                    <Trophy className="h-3.5 w-3.5" />
                    Victory
                  </button>
                  <button
                    type="button"
                    onClick={() => setOutcome('defeat')}
                    aria-pressed={outcome === 'defeat'}
                    className="fh-focus-ring flex items-center gap-1.5 rounded-md border px-3 py-1.5 text-xs font-black uppercase tracking-wider"
                    style={{
                      borderColor: outcome === 'defeat' ? 'var(--fh-danger)' : 'var(--fh-border)',
                      backgroundColor:
                        outcome === 'defeat'
                          ? 'color-mix(in srgb, var(--fh-danger) 22%, transparent)'
                          : 'var(--fh-surface)',
                      color: outcome === 'defeat' ? 'var(--fh-danger)' : 'var(--fh-text-muted)',
                    }}
                  >
                    <ShieldAlert className="h-3.5 w-3.5" />
                    Defeat
                  </button>
                  <span className="ml-auto text-[0.7rem]" style={{ color: 'var(--fh-text-subtle)' }}>
                    MVP: <strong style={{ color: 'var(--fh-warning)' }}>{currentMvpPreview}</strong>
                  </span>
                </div>
                <input
                  type="text"
                  maxLength={240}
                  placeholder="Optional recap note (e.g. Clutch crit on Round 11)"
                  value={recapNote}
                  onChange={(e) => setRecapNote(e.target.value)}
                  className="w-full rounded-md border px-3 py-1.5 text-xs"
                  style={{
                    borderColor: 'var(--fh-border)',
                    backgroundColor: 'var(--fh-surface)',
                    color: 'var(--fh-text-heading)',
                  }}
                />
              </div>
            )}
          </div>

          {/* Reset Checklist */}
          <fieldset className="flex flex-col gap-2 rounded-lg border p-3.5" style={{ borderColor: 'var(--fh-border)', backgroundColor: 'var(--fh-surface-2)' }}>
            <legend
              className="px-1 text-[0.68rem] font-bold uppercase tracking-[0.2em]"
              style={{ color: 'var(--fh-text-subtle)' }}
            >
              Reset Options
            </legend>

            {[
              {
                checked: resetBoard,
                set: setResetBoard,
                label: 'Reset round to 1, clear all elements, unlock initiatives & close votes',
              },
              {
                checked: clearBosses,
                set: setClearBosses,
                label: 'Clear active Bosses & Elites',
              },
              {
                checked: advanceWeek,
                set: setAdvanceWeek,
                label: `Advance Outpost Week +1 (to Week ${Math.min(999, room.outpost.week + 1)})`,
              },
              {
                checked: clearOpenBets,
                set: setClearOpenBets,
                label: 'Clear open side-bets',
              },
              {
                checked: resetHeroStats,
                set: setResetHeroStats,
                label: 'Reset per-scenario hero stats (keeps badges, bet points, roster & history!)',
              },
            ].map((opt) => (
              <label key={opt.label} className="flex cursor-pointer items-start gap-2.5 text-xs font-medium">
                <input
                  type="checkbox"
                  checked={opt.checked}
                  onChange={(e) => opt.set(e.target.checked)}
                  className="mt-0.5 h-4 w-4 shrink-0 accent-[var(--fh-accent)]"
                />
                <span style={{ color: 'var(--fh-text)' }}>{opt.label}</span>
              </label>
            ))}
          </fieldset>

          <div className="mt-1 flex justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="fh-focus-ring rounded-md border px-4 py-2 text-sm font-semibold"
              style={{ borderColor: 'var(--fh-border)', color: 'var(--fh-text-muted)' }}
            >
              Cancel
            </button>
            <button
              type="submit"
              className="fh-focus-ring flex items-center gap-2 rounded-md px-5 py-2 text-sm font-black uppercase tracking-wider"
              style={{
                backgroundColor: 'var(--fh-accent)',
                color: 'var(--fh-accent-ink)',
                boxShadow: '0 0 20px var(--fh-accent-glow)',
              }}
            >
              <Play className="h-4 w-4 fill-current" />
              Start Scenario #{parseInt(nextNum, 10) || room.scenarioNumber + 1}
            </button>
          </div>
        </form>
      </div>
    </dialog>
  );
};
