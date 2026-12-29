import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Award,
  Castle,
  Check,
  Coins,
  Crown,
  Flame,
  Play,
  RotateCcw,
  ScrollText,
  Skull,
  Sparkles,
  Trophy,
  Vote,
} from 'lucide-react';
import type { Player, RoomState, ScenarioOutcome, TVModeId } from '../../types/room';
import { BET_CATEGORY_MAP } from '../../lib/constants';
import { getBadgeById } from '../../lib/badges';
import { describeBetOutcome, settleOpenBets } from '../../lib/betSettlement';
import { formatLeaderSummary, formatScoreBreakdown, rankPlayers } from '../../lib/scoring';
import { audioEngine } from '../../lib/audio';
import { BadgeIcon, ClassCrest, FrosthavenCrest } from '../Icons';
import {
  SetupNextScenarioDialog,
  buildScenarioSnapshot,
  hasMatchingHistoryEntry,
} from './SetupNextScenarioDialog';

export interface ShowdownStageProps {
  room: RoomState;
  onMutate: (mutator: (prev: RoomState) => RoomState) => void;
  onSwitchMode: (mode: TVModeId) => void;
  onDismissShowdown: () => void;
  onUnlockAudio: () => void;
  initialRecapNote?: string;
  onClearRecapNote?: () => void;
}

export const ShowdownStage: React.FC<ShowdownStageProps> = ({
  room,
  onMutate,
  onSwitchMode,
  onDismissShowdown,
  onUnlockAudio,
  initialRecapNote = '',
  onClearRecapNote,
}) => {
  const { showdown } = room;
  const [countdownNum, setCountdownNum] = useState<number>(3);
  const [flippedCount, setFlippedCount] = useState<number>(0);
  const [setupOpen, setSetupOpen] = useState(false);
  const [loggedShowdownAt, setLoggedShowdownAt] = useState<number | null>(null);
  const lastTickRef = useRef<number | null>(null);
  const revealFiredRef = useRef<number | null>(null);
  const loggedAtRef = useRef<number | null>(null);

  const playerMap = useMemo(() => {
    const map = new Map<string, Player>();
    for (const p of room.players) map.set(p.id, p);
    return map;
  }, [room.players]);

  const sortedInitiatives = useMemo(() => {
    return [...room.initiatives].sort((a, b) => {
      const av = a.value ?? 999;
      const bv = b.value ?? 999;
      if (av !== bv) return av - bv;
      return a.label.localeCompare(b.label);
    });
  }, [room.initiatives]);

  const initiativesCountRef = useRef(sortedInitiatives.length);
  initiativesCountRef.current = sortedInitiatives.length;

  // Countdown tick engine (3 -> 2 -> 1 -> flip!)
  useEffect(() => {
    if (showdown.kind !== 'initiative_countdown') {
      lastTickRef.current = null;
      return;
    }

    const endAt = showdown.countdownEndAt ?? showdown.startedAt + 3200;

    const tick = () => {
      const remainingMs = endAt - Date.now();
      if (remainingMs <= 0) {
        setCountdownNum(0);
        if (revealFiredRef.current !== showdown.startedAt) {
          revealFiredRef.current = showdown.startedAt;
          audioEngine.playCardFlip();
          onMutate((prev) => {
            if (
              prev.showdown.kind !== 'initiative_countdown' ||
              prev.showdown.startedAt !== showdown.startedAt
            ) {
              return prev;
            }
            return {
              ...prev,
              initiativePhase: 'revealed',
              showdown: {
                kind: 'initiative_reveal',
                startedAt: Date.now(),
              },
            };
          });
        }
        return;
      }

      const num = Math.max(1, Math.min(3, Math.ceil(remainingMs / 1000)));
      setCountdownNum(num);
      if (lastTickRef.current !== num) {
        lastTickRef.current = num;
        audioEngine.playCountdownTick(num);
      }
    };

    tick();
    const timer = window.setInterval(tick, 120);
    return () => window.clearInterval(timer);
  }, [showdown.kind, showdown.countdownEndAt, showdown.startedAt, onMutate]);

  // Staggered 3D card flips on initiative_reveal
  useEffect(() => {
    if (showdown.kind !== 'initiative_reveal') {
      setFlippedCount(0);
      return;
    }

    setFlippedCount(0);
    const timers: number[] = [];
    const count = initiativesCountRef.current;
    for (let idx = 0; idx < count; idx += 1) {
      const t = window.setTimeout(() => {
        setFlippedCount((prev) => Math.max(prev, idx + 1));
        if (idx > 0) audioEngine.playCardFlip();
      }, 180 + idx * 180);
      timers.push(t);
    }
    return () => {
      for (const t of timers) window.clearTimeout(t);
    };
  }, [showdown.kind, showdown.startedAt]);

  // Vote tallies for MVP & Epic Fail reveal
  const voteTallies = useMemo(() => {
    const mvpCounts = new Map<string, number>();
    const failCounts = new Map<string, number>();
    const ballots = Object.values(room.votes);

    for (const ballot of ballots) {
      if (ballot.mvpPlayerId) {
        mvpCounts.set(ballot.mvpPlayerId, (mvpCounts.get(ballot.mvpPlayerId) ?? 0) + 1);
      }
      if (ballot.failPlayerId) {
        failCounts.set(ballot.failPlayerId, (failCounts.get(ballot.failPlayerId) ?? 0) + 1);
      }
    }

    const toSorted = (map: Map<string, number>) =>
      room.players
        .map((p) => ({ player: p, votes: map.get(p.id) ?? 0 }))
        .sort((a, b) => b.votes - a.votes);

    return {
      totalBallots: ballots.length,
      mvp: toSorted(mvpCounts),
      fail: toSorted(failCounts),
    };
  }, [room.votes, room.players]);

  const rankedLeaderboard = useMemo(
    () => rankPlayers(room.players),
    [room.players],
  );

  // Highlights for scenario_complete
  const highlights = useMemo(() => {
    const best = (fn: (p: Player) => number) =>
      [...room.players].sort((a, b) => fn(b) - fn(a))[0];

    const critKing = best((p) => p.stats.crits);
    const nullVictim = best((p) => p.stats.nulls);
    const lootGoblin = best((p) => p.stats.loot);
    const heavyHitter = best((p) => p.stats.biggestHit);
    const topSlayer = best((p) => p.stats.kills);
    const totalLoot = room.players.reduce((sum, p) => sum + p.stats.loot, 0);

    return { critKing, nullVictim, lootGoblin, heavyHitter, topSlayer, totalLoot };
  }, [room.players]);

  const triggerCountdown = () => {
    onUnlockAudio();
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
  };

  const triggerShowdown = (kind: RoomState['showdown']['kind'], extra?: Partial<RoomState['showdown']>) => {
    onUnlockAudio();
    onMutate((prev) => {
      if (kind === 'scenario_complete') {
        const outcome: ScenarioOutcome = extra?.winnerTitle?.toLowerCase().includes('defeat')
          ? 'defeat'
          : 'victory';
        const settled = settleOpenBets(prev, outcome);
        return {
          ...prev,
          scenarioActive: false,
          bets: settled.bets,
          players: settled.players,
          showdown: {
            kind,
            startedAt: Date.now(),
            ...extra,
          },
        };
      }
      return {
        ...prev,
        showdown: {
          kind,
          startedAt: Date.now(),
          ...extra,
        },
      };
    });
  };

  const isCurrentLogged = useMemo(() => {
    if (loggedShowdownAt === showdown.startedAt) return true;
    const isDefeat = showdown.winnerTitle?.toLowerCase().includes('defeat') ?? false;
    const candidate = buildScenarioSnapshot(room, isDefeat ? 'defeat' : 'victory', initialRecapNote);
    return hasMatchingHistoryEntry(room.history, candidate);
  }, [loggedShowdownAt, showdown.startedAt, showdown.winnerTitle, room, initialRecapNote]);

  const handleLogAndOutpost = () => {
    const isDefeat = showdown.winnerTitle?.toLowerCase().includes('defeat') ?? false;
    const outcome = isDefeat ? 'defeat' : 'victory';
    const shouldAdd = loggedAtRef.current !== showdown.startedAt;
    loggedAtRef.current = showdown.startedAt;
    setLoggedShowdownAt(showdown.startedAt);

    onMutate((prev) => {
      let nextHistory = prev.history;
      if (shouldAdd) {
        const snapshot = buildScenarioSnapshot(prev, outcome, initialRecapNote);
        if (!hasMatchingHistoryEntry(prev.history, snapshot)) {
          nextHistory = [snapshot, ...prev.history];
        }
      }
      return {
        ...prev,
        history: nextHistory,
        showdown: { kind: 'none', startedAt: Date.now() },
        tvMode: 'outpost',
      };
    });
    onClearRecapNote?.();
  };

  const handleLogAndSetupNext = () => {
    const isDefeat = showdown.winnerTitle?.toLowerCase().includes('defeat') ?? false;
    const outcome = isDefeat ? 'defeat' : 'victory';
    if (loggedAtRef.current !== showdown.startedAt && !isCurrentLogged) {
      loggedAtRef.current = showdown.startedAt;
      setLoggedShowdownAt(showdown.startedAt);
      onMutate((prev) => {
        const snapshot = buildScenarioSnapshot(prev, outcome, initialRecapNote);
        if (hasMatchingHistoryEntry(prev.history, snapshot)) {
          return prev;
        }
        return {
          ...prev,
          history: [snapshot, ...prev.history],
          activeToasts: [
            ...prev.activeToasts.slice(-5),
            {
              id: `toast-log-${Date.now().toString(36)}`,
              kind: 'system',
              title: `Scenario #${snapshot.scenarioNumber} Archived`,
              subtitle: `Saved to Chronicle (${snapshot.outcome})`,
              at: Date.now(),
            },
          ],
        };
      });
    }
    setSetupOpen(true);
  };

  // Back button shown in active showdown modes
  const TopReturnBar = (
    <div className="absolute inset-x-6 top-5 z-20 flex items-center justify-between">
      <button
        type="button"
        onClick={onDismissShowdown}
        className="fh-panel-sm fh-focus-ring flex items-center gap-2 px-4 py-2 text-xs font-bold uppercase tracking-wider backdrop-blur-md"
        style={{ backgroundColor: 'var(--fh-surface-glass)', color: 'var(--fh-text)' }}
      >
        <ArrowLeft className="h-4 w-4" />
        Back to Combat
      </button>
      <div
        className="fh-panel-sm px-4 py-2 text-xs font-bold uppercase tracking-[0.22em] backdrop-blur-md"
        style={{ backgroundColor: 'var(--fh-surface-glass)', color: 'var(--fh-accent)' }}
      >
        Scenario {room.scenarioNumber} &middot; Round {room.round}
      </div>
    </div>
  );

  // 1. Initiative Countdown (3-2-1)
  if (showdown.kind === 'initiative_countdown') {
    return (
      <div className="relative z-10 flex min-h-dvh w-full flex-col items-center justify-center px-6 text-center">
        {TopReturnBar}
        <p
          className="fh-display text-lg font-bold uppercase tracking-[0.38em] sm:text-2xl"
          style={{ color: 'var(--fh-accent)' }}
        >
          Revealing Turn Order
        </p>
        <div
          key={countdownNum}
          className="fh-pop-in fh-display fh-tabular fh-text-glow mt-4 text-[12rem] font-black leading-none sm:text-[18rem]"
          style={{
            color: 'var(--fh-text-heading)',
            textShadow: '0 0 60px var(--fh-accent-glow)',
          }}
        >
          {countdownNum > 0 ? countdownNum : 'GO'}
        </div>
        <div className="mt-6 flex items-center gap-3">
          {room.initiatives.map((entry) => (
            <div
              key={entry.ownerId}
              className="rounded-full border px-3.5 py-1 text-xs font-bold uppercase tracking-wider"
              style={{
                borderColor: entry.locked ? entry.color : 'var(--fh-border)',
                backgroundColor: entry.locked
                  ? `color-mix(in srgb, ${entry.color} 22%, var(--fh-surface))`
                  : 'var(--fh-surface-glass)',
                color: entry.locked ? entry.color : 'var(--fh-text-subtle)',
              }}
            >
              {entry.label}
            </div>
          ))}
        </div>
      </div>
    );
  }

  // 2. Initiative Reveal (Simultaneous 3D Card Flips)
  if (showdown.kind === 'initiative_reveal') {
    return (
      <div className="relative z-10 mx-auto flex min-h-dvh w-full max-w-[1600px] flex-col items-center justify-center gap-8 px-6 pb-24 pt-20">
        {TopReturnBar}

        <div className="text-center">
          <p
            className="text-xs font-bold uppercase tracking-[0.34em]"
            style={{ color: 'var(--fh-accent)' }}
          >
            Round {room.round}
          </p>
          <h1
            className="fh-display fh-text-glow mt-1 text-4xl font-black uppercase tracking-[0.1em] sm:text-6xl"
            style={{ color: 'var(--fh-text-heading)' }}
          >
            Initiative Revealed
          </h1>
        </div>

        <div className="grid w-full grid-cols-2 gap-5 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
          {sortedInitiatives.map((entry, idx) => {
            const isFlipped = idx < flippedCount;
            const player = entry.kind === 'player' ? playerMap.get(entry.ownerId) : undefined;
            const isFirst = idx === 0 && entry.value !== null;

            return (
              <div key={entry.ownerId} className="fh-flip-scene h-64 sm:h-72">
                <div className={`fh-flip-card ${isFlipped ? 'is-flipped' : ''}`}>
                  {/* Card Back (face-down) */}
                  <div
                    className="fh-flip-face fh-panel flex flex-col items-center justify-center gap-4 p-5"
                    style={{
                      borderColor: `color-mix(in srgb, ${entry.color} 55%, var(--fh-border))`,
                    }}
                  >
                    <FrosthavenCrest className="h-20 w-20 opacity-85" />
                    <span
                      className="fh-display text-lg font-bold"
                      style={{ color: 'var(--fh-text-heading)' }}
                    >
                      {entry.label}
                    </span>
                  </div>

                  {/* Card Front (revealed value) */}
                  <div
                    className="fh-flip-face fh-flip-back fh-panel flex flex-col items-center justify-between p-5 text-center"
                    style={{
                      borderColor: isFirst ? 'var(--fh-crit)' : entry.color,
                      background: `linear-gradient(180deg, color-mix(in srgb, ${entry.color} 30%, var(--fh-surface-2)) 0%, var(--fh-surface) 100%)`,
                      boxShadow: isFirst
                        ? '0 0 42px color-mix(in srgb, var(--fh-crit) 45%, transparent)'
                        : `0 0 28px color-mix(in srgb, ${entry.color} 35%, transparent)`,
                    }}
                  >
                    <div className="flex w-full items-center justify-between">
                      <span
                        className="fh-tabular rounded-md px-2 py-0.5 text-sm font-black"
                        style={{
                          backgroundColor: isFirst ? 'var(--fh-crit)' : entry.color,
                          color: '#07111a',
                        }}
                      >
                        #{idx + 1}
                      </span>
                      {isFirst && (
                        <Crown
                          className="h-6 w-6"
                          style={{ color: 'var(--fh-crit)' }}
                          aria-label="Acts first"
                        />
                      )}
                    </div>

                    <div
                      className="fh-display fh-tabular text-8xl font-black leading-none"
                      style={{
                        color: 'var(--fh-text-heading)',
                        textShadow: `0 0 28px color-mix(in srgb, ${entry.color} 55%, transparent)`,
                      }}
                    >
                      {entry.value !== null ? String(entry.value).padStart(2, '0') : '--'}
                    </div>

                    <div className="flex flex-col items-center gap-1">
                      <div className="flex items-center gap-2">
                        {player ? (
                          <ClassCrest iconId={player.iconId} color={player.color} size={24} />
                        ) : (
                          <Skull className="h-5 w-5" style={{ color: entry.color }} />
                        )}
                        <span
                          className="fh-display text-xl font-black"
                          style={{ color: entry.color }}
                        >
                          {entry.label}
                        </span>
                      </div>
                      {player && (
                        <span className="text-xs font-semibold uppercase tracking-wider" style={{ color: 'var(--fh-text-muted)' }}>
                          {player.classTitle}
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center justify-center gap-3">
          <button
            type="button"
            onClick={onDismissShowdown}
            className="fh-focus-ring rounded-lg px-7 py-3 text-sm font-black uppercase tracking-[0.16em]"
            style={{
              backgroundColor: 'var(--fh-accent)',
              color: 'var(--fh-accent-ink)',
              boxShadow: '0 0 24px var(--fh-accent-glow)',
            }}
          >
            Back to Combat War Room
          </button>
          <button
            type="button"
            onClick={triggerCountdown}
            className="fh-focus-ring flex items-center gap-2 rounded-lg border px-5 py-3 text-sm font-bold uppercase tracking-wider"
            style={{
              borderColor: 'var(--fh-border-strong)',
              backgroundColor: 'var(--fh-surface-glass)',
              color: 'var(--fh-text)',
            }}
          >
            <RotateCcw className="h-4 w-4" />
            Replay 3-2-1
          </button>
        </div>
      </div>
    );
  }

  // 3. Bet Reveal
  if (showdown.kind === 'bet_reveal') {
    const leaderSummary = formatLeaderSummary(rankedLeaderboard);
    const leaderColor = rankedLeaderboard.find((r) => r.isLeader)?.player.color ?? 'var(--fh-warning)';
    return (
      <div className="relative z-10 mx-auto flex min-h-dvh w-full max-w-6xl flex-col items-center justify-center gap-7 px-6 pb-24 pt-20">
        {TopReturnBar}
        <div className="fh-pop-in text-center">
          <Coins className="mx-auto mb-2 h-12 w-12" style={{ color: 'var(--fh-warning)' }} />
          <p className="text-xs font-bold uppercase tracking-[0.34em]" style={{ color: 'var(--fh-warning)' }}>
            Tavern Ledger Settled
          </p>
          <h1
            className="fh-display fh-text-glow mt-1 text-4xl font-black uppercase tracking-wider sm:text-6xl"
            style={{ color: 'var(--fh-text-heading)' }}
          >
            Side-Bets Showdown
          </h1>
          {leaderSummary && (
            <p className="mt-3 text-lg font-bold" style={{ color: leaderColor }}>
              {leaderSummary}
            </p>
          )}
        </div>

        <div className="grid w-full grid-cols-1 gap-5 md:grid-cols-2">
          <section className="fh-panel p-6">
            <h2
              className="fh-display mb-4 text-lg font-bold uppercase tracking-wider"
              style={{ color: 'var(--fh-text-heading)' }}
            >
              Scoreboard
            </h2>
            <div className="flex flex-col gap-3">
              {rankedLeaderboard.map((entry, i) => {
                const { player: p, score, rank, isLeader } = entry;
                return (
                  <div
                    key={p.id}
                    className="fh-pop-in flex items-center justify-between gap-3 rounded-lg border px-4 py-3"
                    style={{
                      borderColor: isLeader ? 'var(--fh-warning)' : 'var(--fh-border)',
                      backgroundColor: isLeader
                        ? 'color-mix(in srgb, var(--fh-warning) 10%, var(--fh-surface-2))'
                        : 'var(--fh-surface-2)',
                      animationDelay: `${i * 90}ms`,
                    }}
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      {isLeader ? (
                        <Crown className="h-6 w-6 shrink-0" style={{ color: 'var(--fh-warning)' }} />
                      ) : (
                        <span
                          className="fh-tabular w-6 shrink-0 text-center text-xl font-black"
                          style={{ color: 'var(--fh-text-subtle)' }}
                        >
                          {rank}
                        </span>
                      )}
                      <ClassCrest iconId={p.iconId} color={p.color} size={30} />
                      <div className="min-w-0">
                        <div className="fh-display truncate text-lg font-bold" style={{ color: 'var(--fh-text-heading)' }}>
                          {p.name}
                        </div>
                        <div className="truncate text-[0.7rem] font-medium" style={{ color: 'var(--fh-text-muted)' }}>
                          {formatScoreBreakdown(score)}
                        </div>
                      </div>
                    </div>
                    <span
                      className="fh-display fh-tabular shrink-0 text-3xl font-black"
                      style={{ color: 'var(--fh-warning)' }}
                    >
                      {score.total}
                    </span>
                  </div>
                );
              })}
            </div>
          </section>

          <section className="fh-panel p-6">
            <h2
              className="fh-display mb-4 text-lg font-bold uppercase tracking-wider"
              style={{ color: 'var(--fh-text-heading)' }}
            >
              Wagers ({room.bets.length})
            </h2>
            {room.bets.length === 0 ? (
              <p className="py-10 text-center text-sm" style={{ color: 'var(--fh-text-muted)' }}>
                No side-bets recorded yet.
              </p>
            ) : (
              <div className="flex max-h-80 flex-col gap-2 overflow-y-auto pr-1">
                {room.bets.map((bet) => {
                  const bettor = playerMap.get(bet.bettorId);
                  const cat = BET_CATEGORY_MAP[bet.category];
                  return (
                    <div
                      key={bet.id}
                      className="flex items-center justify-between gap-2 rounded-lg border px-3.5 py-2.5 text-sm"
                      style={{
                        borderColor:
                          bet.status === 'won'
                            ? 'var(--fh-success)'
                            : bet.status === 'lost'
                              ? 'var(--fh-danger)'
                              : 'var(--fh-border)',
                        backgroundColor: 'var(--fh-surface-2)',
                      }}
                    >
                      <div className="min-w-0">
                        <span className="font-bold" style={{ color: bettor?.color ?? 'var(--fh-text)' }}>
                          {bettor?.name ?? 'Player'}
                        </span>
                        <span className="mx-1.5" style={{ color: 'var(--fh-text-subtle)' }}>
                          &bull;
                        </span>
                        <span style={{ color: 'var(--fh-text)' }}>
                          {cat?.shortLabel ?? bet.category}: <strong>{bet.pickLabel}</strong>
                        </span>
                      </div>
                      <span
                        className="fh-tabular shrink-0 rounded px-2 py-0.5 text-xs font-black uppercase"
                        style={{
                          backgroundColor:
                            bet.status === 'won'
                              ? 'color-mix(in srgb, var(--fh-success) 22%, transparent)'
                              : bet.status === 'lost'
                                ? 'color-mix(in srgb, var(--fh-danger) 22%, transparent)'
                                : 'var(--fh-accent-soft)',
                          color:
                            bet.status === 'won'
                              ? 'var(--fh-success)'
                              : bet.status === 'lost'
                                ? 'var(--fh-danger)'
                                : 'var(--fh-accent)',
                        }}
                      >
                        {bet.status === 'won' ? `+${bet.points}` : bet.status}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>

        <button
          type="button"
          onClick={onDismissShowdown}
          className="fh-focus-ring rounded-lg px-7 py-3 text-sm font-black uppercase tracking-wider"
          style={{ backgroundColor: 'var(--fh-accent)', color: 'var(--fh-accent-ink)' }}
        >
          Done
        </button>
      </div>
    );
  }

  // 4. MVP & Epic Fail Reveal
  if (showdown.kind === 'mvp_reveal') {
    const topMvp = voteTallies.mvp[0];
    const topFail = voteTallies.fail[0];
    const maxMvpVotes = Math.max(1, topMvp?.votes ?? 1);
    const maxFailVotes = Math.max(1, topFail?.votes ?? 1);

    return (
      <div className="relative z-10 mx-auto flex min-h-dvh w-full max-w-6xl flex-col items-center justify-center gap-7 px-6 pb-24 pt-20">
        {TopReturnBar}
        <div className="fh-pop-in text-center">
          <Vote className="mx-auto mb-2 h-11 w-11" style={{ color: 'var(--fh-accent)' }} />
          <p className="text-xs font-bold uppercase tracking-[0.34em]" style={{ color: 'var(--fh-accent)' }}>
            {voteTallies.totalBallots} Anonymous Ballots Counted
          </p>
          <h1
            className="fh-display fh-text-glow mt-1 text-4xl font-black uppercase tracking-wider sm:text-6xl"
            style={{ color: 'var(--fh-text-heading)' }}
          >
            Party Verdict
          </h1>
        </div>

        <div className="grid w-full grid-cols-1 gap-6 md:grid-cols-2">
          {/* MVP Card */}
          <section
            className="fh-panel fh-pop-in p-6"
            style={{
              borderColor: 'var(--fh-crit)',
              boxShadow: '0 0 36px color-mix(in srgb, var(--fh-crit) 24%, transparent)',
            }}
          >
            <div className="mb-4 flex items-center gap-2.5">
              <Crown className="h-7 w-7" style={{ color: 'var(--fh-crit)' }} />
              <h2
                className="fh-display text-2xl font-black uppercase tracking-wider"
                style={{ color: 'var(--fh-crit)' }}
              >
                Hero MVP
              </h2>
            </div>

            <div className="mb-5 text-center">
              <div
                className="fh-display text-4xl font-black sm:text-5xl"
                style={{ color: 'var(--fh-text-heading)' }}
              >
                {showdown.winnerName || (topMvp && topMvp.votes > 0 ? topMvp.player.name : 'No Votes Yet')}
              </div>
            </div>

            <div className="flex flex-col gap-2.5">
              {voteTallies.mvp.map(({ player, votes }) => (
                <div key={player.id} className="flex flex-col gap-1">
                  <div className="flex justify-between text-xs font-bold">
                    <span style={{ color: player.color }}>{player.name}</span>
                    <span className="fh-tabular" style={{ color: 'var(--fh-text)' }}>
                      {votes} vote{votes === 1 ? '' : 's'}
                    </span>
                  </div>
                  <div
                    className="h-2.5 overflow-hidden rounded-full"
                    style={{ backgroundColor: 'var(--fh-bg)' }}
                  >
                    <div
                      className="h-full rounded-full transition-all duration-700"
                      style={{
                        width: `${votes > 0 ? (votes / maxMvpVotes) * 100 : 0}%`,
                        backgroundColor: 'var(--fh-crit)',
                      }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </section>

          {/* Epic Fail Card */}
          <section
            className="fh-panel fh-pop-in p-6"
            style={{
              borderColor: 'var(--fh-null)',
              animationDelay: '160ms',
              boxShadow: '0 0 36px color-mix(in srgb, var(--fh-null) 22%, transparent)',
            }}
          >
            <div className="mb-4 flex items-center gap-2.5">
              <Skull className="h-7 w-7" style={{ color: 'var(--fh-null)' }} />
              <h2
                className="fh-display text-2xl font-black uppercase tracking-wider"
                style={{ color: 'var(--fh-null)' }}
              >
                Epic Fail
              </h2>
            </div>

            <div className="mb-5 text-center">
              <div
                className="fh-display text-4xl font-black sm:text-5xl"
                style={{ color: 'var(--fh-text-heading)' }}
              >
                {showdown.failName || (topFail && topFail.votes > 0 ? topFail.player.name : 'No Votes Yet')}
              </div>
            </div>

            <div className="flex flex-col gap-2.5">
              {voteTallies.fail.map(({ player, votes }) => (
                <div key={player.id} className="flex flex-col gap-1">
                  <div className="flex justify-between text-xs font-bold">
                    <span style={{ color: player.color }}>{player.name}</span>
                    <span className="fh-tabular" style={{ color: 'var(--fh-text)' }}>
                      {votes} vote{votes === 1 ? '' : 's'}
                    </span>
                  </div>
                  <div
                    className="h-2.5 overflow-hidden rounded-full"
                    style={{ backgroundColor: 'var(--fh-bg)' }}
                  >
                    <div
                      className="h-full rounded-full transition-all duration-700"
                      style={{
                        width: `${votes > 0 ? (votes / maxFailVotes) * 100 : 0}%`,
                        backgroundColor: 'var(--fh-null)',
                      }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </section>
        </div>

        <button
          type="button"
          onClick={onDismissShowdown}
          className="fh-focus-ring rounded-lg px-7 py-3 text-sm font-black uppercase tracking-wider"
          style={{ backgroundColor: 'var(--fh-accent)', color: 'var(--fh-accent-ink)' }}
        >
          Back to Combat Board
        </button>
      </div>
    );
  }

  // 5. Scenario Complete (Victory / Defeat Banner)
  if (showdown.kind === 'scenario_complete') {
    const isDefeat = showdown.winnerTitle?.toLowerCase().includes('defeat') ?? false;
    const scenarioOutcome: ScenarioOutcome = isDefeat ? 'defeat' : 'victory';
    const accent = isDefeat ? 'var(--fh-danger)' : 'var(--fh-success)';
    const badgeEntries = room.players.flatMap((p) =>
      p.badges.map((badgeId) => ({ player: p, badgeId, def: getBadgeById(badgeId) })),
    );
    const wonCount = room.bets.filter((b) => b.status === 'won').length;
    const lostCount = room.bets.filter((b) => b.status === 'lost').length;
    const openCount = room.bets.filter((b) => b.status === 'open').length;

    return (
      <div className="relative z-10 mx-auto flex min-h-dvh w-full max-w-6xl flex-col items-center justify-center gap-7 px-6 pb-24 pt-20">
        {TopReturnBar}
        <div className="fh-pop-in text-center">
          <div
            className="mx-auto mb-3 flex h-20 w-20 items-center justify-center rounded-full border-2"
            style={{
              borderColor: accent,
              backgroundColor: `color-mix(in srgb, ${accent} 20%, transparent)`,
              boxShadow: `0 0 40px color-mix(in srgb, ${accent} 45%, transparent)`,
            }}
          >
            {isDefeat ? (
              <Skull className="h-10 w-10" style={{ color: accent }} />
            ) : (
              <Trophy className="h-10 w-10" style={{ color: accent }} />
            )}
          </div>
          <p className="text-xs font-bold uppercase tracking-[0.36em]" style={{ color: accent }}>
            Scenario {room.scenarioNumber} &middot; {room.round} Rounds
          </p>
          <h1
            className="fh-display fh-text-glow mt-1 text-5xl font-black uppercase tracking-[0.08em] sm:text-7xl"
            style={{ color: 'var(--fh-text-heading)' }}
          >
            {showdown.winnerTitle || (isDefeat ? 'Defeat' : 'Victory')}
          </h1>
          <p className="fh-display mt-2 text-xl font-bold" style={{ color: 'var(--fh-text-muted)' }}>
            {room.scenarioTitle}
          </p>
        </div>

        {/* Highlights Strip */}
        <div className="grid w-full grid-cols-2 gap-4 md:grid-cols-5">
          {[
            { label: 'Top Slayer', player: highlights.topSlayer, val: `${highlights.topSlayer?.stats.kills ?? 0} kills`, color: 'var(--fh-danger)' },
            { label: 'Crit Machine', player: highlights.critKing, val: `${highlights.critKing?.stats.crits ?? 0} crits`, color: 'var(--fh-crit)' },
            { label: 'Loot Hoarder', player: highlights.lootGoblin, val: `${highlights.lootGoblin?.stats.loot ?? 0} loot`, color: '#facc15' },
            { label: 'Biggest Hit', player: highlights.heavyHitter, val: `${highlights.heavyHitter?.stats.biggestHit ?? 0} dmg`, color: 'var(--fh-accent)' },
            { label: 'Null Curse', player: highlights.nullVictim, val: `${highlights.nullVictim?.stats.nulls ?? 0} nulls`, color: 'var(--fh-null)' },
          ].map((item) => (
            <div key={item.label} className="fh-panel-sm flex flex-col items-center gap-1.5 p-4 text-center">
              <span className="text-[0.62rem] font-bold uppercase tracking-[0.2em]" style={{ color: item.color }}>
                {item.label}
              </span>
              <span className="fh-display text-lg font-black" style={{ color: 'var(--fh-text-heading)' }}>
                {item.player?.name ?? '—'}
              </span>
              <span className="fh-tabular text-xs font-bold" style={{ color: 'var(--fh-text-muted)' }}>
                {item.val}
              </span>
            </div>
          ))}
        </div>

        {/* Side-Bet Results */}
        {room.bets.length > 0 && (
          <section className="fh-panel w-full p-5" aria-label="Side-bet results">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2.5">
                <Coins className="h-5 w-5" style={{ color: 'var(--fh-warning)' }} />
                <h2
                  className="fh-display text-base font-bold uppercase tracking-wider"
                  style={{ color: 'var(--fh-text-heading)' }}
                >
                  Side-Bet Results
                </h2>
                <span
                  className="fh-tabular rounded-full border px-2.5 py-0.5 text-[0.68rem] font-black uppercase tracking-wider"
                  style={{
                    borderColor: 'color-mix(in srgb, var(--fh-warning) 45%, var(--fh-border))',
                    backgroundColor: 'color-mix(in srgb, var(--fh-warning) 14%, var(--fh-surface-2))',
                    color: 'var(--fh-warning)',
                  }}
                >
                  {wonCount} Won &middot; {lostCount} Lost{openCount > 0 ? ` · ${openCount} Open` : ''}
                </span>
              </div>

              {/* Updated Party Leaderboard Pills */}
              <div className="flex flex-wrap items-center gap-1.5">
                {rankedLeaderboard.map((entry) => {
                  const { player: p, score, isLeader } = entry;
                  return (
                    <span
                      key={p.id}
                      className="fh-tabular flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[0.68rem] font-bold"
                      style={{
                        borderColor: isLeader ? 'var(--fh-warning)' : 'var(--fh-border)',
                        backgroundColor: isLeader
                          ? 'color-mix(in srgb, var(--fh-warning) 16%, var(--fh-surface-2))'
                          : 'var(--fh-surface-2)',
                        color: 'var(--fh-text-heading)',
                      }}
                      title={formatScoreBreakdown(score)}
                    >
                      {isLeader && (
                        <Crown className="h-3 w-3 shrink-0" style={{ color: 'var(--fh-warning)' }} />
                      )}
                      <span style={{ color: p.color }}>{p.name}</span>
                      <span className="text-[var(--fh-text-muted)]">&middot;</span>
                      <span>{score.total} pts</span>
                    </span>
                  );
                })}
              </div>
            </div>

            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
              {room.bets.map((bet) => {
                const bettor = playerMap.get(bet.bettorId);
                const catMeta = BET_CATEGORY_MAP[bet.category];
                const isWon = bet.status === 'won';
                const isLost = bet.status === 'lost';
                const statusColor = isWon
                  ? '#34d399'
                  : isLost
                    ? '#fb7185'
                    : 'var(--fh-warning)';

                return (
                  <div
                    key={bet.id}
                    className="flex flex-col justify-between gap-2 rounded-xl border p-3"
                    style={{
                      borderColor: isWon
                        ? 'rgba(52, 211, 153, 0.5)'
                        : isLost
                          ? 'rgba(244, 63, 94, 0.3)'
                          : 'var(--fh-border)',
                      backgroundColor: isWon
                        ? 'rgba(16, 185, 129, 0.08)'
                        : 'var(--fh-surface-2)',
                    }}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex min-w-0 items-center gap-2">
                        {bettor && (
                          <ClassCrest iconId={bettor.iconId} color={bettor.color} size={24} />
                        )}
                        <div className="min-w-0">
                          <div
                            className="truncate text-sm font-extrabold leading-tight"
                            style={{ color: 'var(--fh-text-heading)' }}
                          >
                            {bettor?.name ?? 'Hero'}
                          </div>
                          <div
                            className="truncate text-[0.65rem] font-bold uppercase tracking-wider"
                            style={{ color: 'var(--fh-text-muted)' }}
                          >
                            {catMeta?.shortLabel ?? bet.category}
                          </div>
                        </div>
                      </div>

                      <span
                        className="fh-tabular shrink-0 rounded-full border px-2 py-0.5 text-[0.64rem] font-black uppercase tracking-wider"
                        style={{
                          borderColor: isWon
                            ? 'rgba(52, 211, 153, 0.6)'
                            : isLost
                              ? 'rgba(251, 113, 133, 0.45)'
                              : 'var(--fh-border)',
                          backgroundColor: isWon
                            ? 'rgba(16, 185, 129, 0.2)'
                            : isLost
                              ? 'rgba(244, 63, 94, 0.14)'
                              : 'rgba(255,255,255,0.05)',
                          color: statusColor,
                        }}
                      >
                        {isWon ? `WON +${bet.points} pts` : isLost ? 'LOST' : 'OPEN'}
                      </span>
                    </div>

                    <div className="flex flex-col gap-0.5 text-xs">
                      <div className="truncate text-[var(--fh-text-heading)]">
                        <span className="font-semibold text-[var(--fh-text-muted)]">Pick: </span>
                        <span className="font-bold">{bet.pickLabel}</span>
                      </div>
                      <div className="truncate text-[var(--fh-text-muted)]">
                        <span className="font-semibold">Actual: </span>
                        <span className="font-bold text-[var(--fh-text-heading)]">
                          {describeBetOutcome(bet.category, room, scenarioOutcome)}
                        </span>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        )}

        {badgeEntries.length > 0 && (
          <section className="fh-panel w-full p-5">
            <div className="mb-3 flex items-center justify-center gap-2">
              <Award className="h-5 w-5" style={{ color: 'var(--fh-accent)' }} />
              <h2 className="fh-display text-base font-bold uppercase tracking-wider" style={{ color: 'var(--fh-text-heading)' }}>
                Badges Earned
              </h2>
            </div>
            <div className="flex flex-wrap items-center justify-center gap-2.5">
              {badgeEntries.map(({ player, badgeId, def }) => (
                <span
                  key={`${player.id}-${badgeId}`}
                  className="flex items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-bold"
                  style={{
                    borderColor: def?.color ?? 'var(--fh-accent)',
                    backgroundColor: `color-mix(in srgb, ${def?.color ?? 'var(--fh-accent)'} 18%, var(--fh-surface-2))`,
                    color: 'var(--fh-text-heading)',
                  }}
                >
                  <BadgeIcon badgeId={badgeId} size={18} />
                  <span style={{ color: player.color }}>{player.name}</span>
                  <span>&middot;</span>
                  <span>{def?.name ?? badgeId}</span>
                </span>
              ))}
            </div>
          </section>
        )}

        <div className="flex flex-wrap items-center justify-center gap-3">
          <button
            type="button"
            onClick={handleLogAndSetupNext}
            className="fh-focus-ring flex items-center gap-2 rounded-lg px-6 py-3 text-sm font-black uppercase tracking-wider transition-transform hover:scale-[1.03]"
            style={{
              backgroundColor: 'var(--fh-accent)',
              color: 'var(--fh-accent-ink)',
              boxShadow: '0 0 24px var(--fh-accent-glow)',
            }}
          >
            <Play className="h-4 w-4 fill-current" />
            {isCurrentLogged ? 'Setup Next Scenario' : 'Log & Setup Next Scenario'}
          </button>
          <button
            type="button"
            onClick={handleLogAndOutpost}
            className="fh-focus-ring flex items-center gap-2 rounded-lg px-5 py-3 text-sm font-black uppercase tracking-wider"
            style={{
              backgroundColor: accent,
              color: '#07111a',
            }}
          >
            {isCurrentLogged ? <Check className="h-4 w-4" /> : <ScrollText className="h-4 w-4" />}
            {isCurrentLogged ? 'Open Outpost' : 'Log & Open Outpost'}
            <Castle className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={onDismissShowdown}
            className="fh-focus-ring rounded-lg border px-5 py-3 text-sm font-bold uppercase tracking-wider"
            style={{
              borderColor: 'var(--fh-border-strong)',
              backgroundColor: 'var(--fh-surface-glass)',
              color: 'var(--fh-text)',
            }}
          >
            Return to Combat
          </button>
        </div>

        {isCurrentLogged && (
          <p
            className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-[0.18em]"
            style={{ color: 'var(--fh-success)' }}
          >
            <Check className="h-3.5 w-3.5" />
            Snapshot Saved to Chronicle
          </p>
        )}

        <SetupNextScenarioDialog
          open={setupOpen}
          onClose={() => setSetupOpen(false)}
          room={room}
          onMutate={onMutate}
          defaultSaveCurrent={false}
          defaultOutcome={isDefeat ? 'defeat' : 'victory'}
          defaultRecapNote={initialRecapNote}
          onStarted={() => onClearRecapNote?.()}
        />
      </div>
    );
  }

  // 6. Default Showdown Launcher Hub (when tvMode === 'showdown' & kind === 'none')
  return (
    <div className="relative z-10 mx-auto flex min-h-dvh w-full max-w-5xl flex-col items-center justify-center gap-8 px-6 pb-24 pt-12">
      <div className="text-center">
        <Sparkles className="mx-auto mb-2 h-10 w-10" style={{ color: 'var(--fh-accent)' }} />
        <p className="text-xs font-bold uppercase tracking-[0.34em]" style={{ color: 'var(--fh-accent)' }}>
          Big-Screen Dramatic Moments
        </p>
        <h1
          className="fh-display fh-text-glow mt-1 text-4xl font-black uppercase tracking-wider sm:text-5xl"
          style={{ color: 'var(--fh-text-heading)' }}
        >
          Showdown Stage
        </h1>
        <p className="mt-2 text-sm" style={{ color: 'var(--fh-text-muted)' }}>
          Trigger a full-screen theatrical reveal for the table — or launch them straight from any phone.
        </p>
      </div>

      <div className="grid w-full grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <button
          type="button"
          onClick={triggerCountdown}
          className="fh-panel fh-focus-ring flex flex-col items-start gap-3 p-6 text-left transition-transform hover:scale-[1.03]"
        >
          <Flame className="h-8 w-8" style={{ color: 'var(--fh-accent)' }} />
          <div>
            <h2 className="fh-display text-xl font-bold" style={{ color: 'var(--fh-text-heading)' }}>
              3-2-1 Initiative Flip
            </h2>
            <p className="mt-1 text-xs" style={{ color: 'var(--fh-text-muted)' }}>
              Pulsing countdown with audio ticks followed by synchronized 3D card reveals.
            </p>
          </div>
        </button>

        <button
          type="button"
          onClick={() => triggerShowdown('bet_reveal')}
          className="fh-panel fh-focus-ring flex flex-col items-start gap-3 p-6 text-left transition-transform hover:scale-[1.03]"
        >
          <Coins className="h-8 w-8" style={{ color: 'var(--fh-warning)' }} />
          <div>
            <h2 className="fh-display text-xl font-bold" style={{ color: 'var(--fh-text-heading)' }}>
              Side-Bets Reveal
            </h2>
            <p className="mt-1 text-xs" style={{ color: 'var(--fh-text-muted)' }}>
              Crown the table&rsquo;s top oracle and spotlight every settled wager.
            </p>
          </div>
        </button>

        <button
          type="button"
          onClick={() => triggerShowdown('mvp_reveal')}
          className="fh-panel fh-focus-ring flex flex-col items-start gap-3 p-6 text-left transition-transform hover:scale-[1.03]"
        >
          <Vote className="h-8 w-8" style={{ color: 'var(--fh-crit)' }} />
          <div>
            <h2 className="fh-display text-xl font-bold" style={{ color: 'var(--fh-text-heading)' }}>
              MVP &amp; Epic Fail Tally
            </h2>
            <p className="mt-1 text-xs" style={{ color: 'var(--fh-text-muted)' }}>
              Dramatic reveal of anonymous party ballots and vote bars.
            </p>
          </div>
        </button>

        <button
          type="button"
          onClick={() => triggerShowdown('scenario_complete', { winnerTitle: 'Victory!' })}
          className="fh-panel fh-focus-ring flex flex-col items-start gap-3 p-6 text-left transition-transform hover:scale-[1.03]"
        >
          <Trophy className="h-8 w-8" style={{ color: 'var(--fh-success)' }} />
          <div>
            <h2 className="fh-display text-xl font-bold" style={{ color: 'var(--fh-text-heading)' }}>
              Scenario Victory
            </h2>
            <p className="mt-1 text-xs" style={{ color: 'var(--fh-text-muted)' }}>
              Victory chord, highlights showcase, earned badges &amp; quick history logging.
            </p>
          </div>
        </button>

        <button
          type="button"
          onClick={() => triggerShowdown('scenario_complete', { winnerTitle: 'Defeat' })}
          className="fh-panel fh-focus-ring flex flex-col items-start gap-3 p-6 text-left transition-transform hover:scale-[1.03]"
        >
          <Skull className="h-8 w-8" style={{ color: 'var(--fh-danger)' }} />
          <div>
            <h2 className="fh-display text-xl font-bold" style={{ color: 'var(--fh-text-heading)' }}>
              Scenario Defeat
            </h2>
            <p className="mt-1 text-xs" style={{ color: 'var(--fh-text-muted)' }}>
              Show the retreat summary, notable stats, and log the attempt.
            </p>
          </div>
        </button>

        <button
          type="button"
          onClick={() => onSwitchMode('combat')}
          className="fh-panel-sm fh-focus-ring flex flex-col items-start justify-center gap-2 p-6 text-left transition-transform hover:scale-[1.03]"
        >
          <ArrowLeft className="h-6 w-6" style={{ color: 'var(--fh-text-muted)' }} />
          <span className="fh-display text-base font-bold" style={{ color: 'var(--fh-text-muted)' }}>
            Return to Combat War Room
          </span>
        </button>
      </div>
    </div>
  );
};
