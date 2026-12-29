import React, { useEffect, useMemo, useState } from 'react';
import {
  Check,
  Crown,
  Dice5,
  Eye,
  RotateCcw,
  Skull,
  Trash2,
  Trophy,
  Vote,
} from 'lucide-react';
import type { BetCategory, Player, RoomState, ScenarioOutcome, SideBet } from '../../types/room';
import {
  BET_CATEGORIES,
  BET_CATEGORY_MAP,
  OUTCOME_OPTIONS,
  ROUND_BRACKET_OPTIONS,
  uid,
} from '../../lib/constants';
import { ClassCrest } from '../Icons';
import { haptic, UndoItem } from './UndoToast';

export interface BetsTabProps {
  room: RoomState;
  activePlayer: Player;
  onMutate: (mutator: (prev: RoomState) => RoomState, evaluateBadges?: boolean) => void;
  onPushUndo: (item: UndoItem) => void;
}

function getRoundBracket(round: number): string {
  if (round <= 6) return '1-6';
  if (round <= 10) return '7-10';
  if (round <= 14) return '11-14';
  return '15+';
}

function computeTopIds(players: Player[], getVal: (p: Player) => number): string[] {
  const max = Math.max(0, ...players.map(getVal));
  if (max === 0) return [];
  return players.filter((p) => getVal(p) === max).map((p) => p.id);
}

export function BetsTab({
  room,
  activePlayer,
  onMutate,
  onPushUndo,
}: BetsTabProps): React.JSX.Element {
  const [section, setSection] = useState<'bets' | 'vote'>('bets');
  const [category, setCategory] = useState<BetCategory>('most_loot');
  const [selectedPick, setSelectedPick] = useState<string>(room.players[0]?.id ?? '');
  const [settleOpen, setSettleOpen] = useState(false);
  const [settleOutcome, setSettleOutcome] = useState<ScenarioOutcome>('victory');
  const [firstExhaustWinner, setFirstExhaustWinner] = useState<string>('');

  const [mvpPick, setMvpPick] = useState<string>(
    room.votes[activePlayer.id]?.mvpPlayerId ?? '',
  );
  const [failPick, setFailPick] = useState<string>(
    room.votes[activePlayer.id]?.failPlayerId ?? '',
  );

  useEffect(() => {
    const ballot = room.votes[activePlayer.id];
    setMvpPick(ballot?.mvpPlayerId ?? '');
    setFailPick(ballot?.failPlayerId ?? '');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activePlayer.id, room.votePhase]);

  const catMeta = BET_CATEGORY_MAP[category];
  const openBets = useMemo(() => room.bets.filter((b) => b.status === 'open'), [room.bets]);
  const settledBets = useMemo(() => room.bets.filter((b) => b.status !== 'open'), [room.bets]);
  const betLeaderboard = useMemo(
    () => [...room.players].sort((a, b) => b.betPoints - a.betPoints),
    [room.players],
  );

  const voteCount = Object.keys(room.votes).length;
  const myBallot = room.votes[activePlayer.id];

  const handleCategorySelect = (nextCat: BetCategory) => {
    haptic(10);
    setCategory(nextCat);
    const meta = BET_CATEGORY_MAP[nextCat];
    if (meta.pickKind === 'player') {
      setSelectedPick(room.players[0]?.id ?? '');
    } else if (meta.pickKind === 'round_bracket') {
      setSelectedPick('7-10');
    } else {
      setSelectedPick('victory');
    }
  };

  const getPickLabel = (cat: BetCategory, pick: string): string => {
    const meta = BET_CATEGORY_MAP[cat];
    if (meta.pickKind === 'player') {
      return room.players.find((p) => p.id === pick)?.name ?? 'Hero';
    }
    if (meta.pickKind === 'round_bracket') {
      return ROUND_BRACKET_OPTIONS.find((o) => o.value === pick)?.label ?? pick;
    }
    return OUTCOME_OPTIONS.find((o) => o.value === pick)?.label ?? pick;
  };

  const handlePlaceBet = () => {
    if (!selectedPick) return;
    haptic([18, 22]);
    const prevBets = room.bets.map((b) => ({ ...b }));
    const pickLabel = getPickLabel(category, selectedPick);

    const newBet: SideBet = {
      id: uid('bet'),
      category,
      bettorId: activePlayer.id,
      pick: selectedPick,
      pickLabel,
      status: 'open',
      points: catMeta.points,
      createdAt: Date.now(),
    };

    onMutate((prev) => {
      const filtered = prev.bets.filter(
        (b) => !(b.status === 'open' && b.bettorId === activePlayer.id && b.category === category),
      );
      return {
        ...prev,
        bets: [...filtered, newBet],
        activeToasts: [
          ...prev.activeToasts.slice(-11),
          {
            id: uid('toast'),
            kind: 'bet',
            title: `${activePlayer.name} placed a bet`,
            subtitle: `${catMeta.shortLabel}: ${pickLabel}`,
            color: '#c084fc',
            at: Date.now(),
          },
        ],
      };
    });

    onPushUndo({
      id: uid('undo'),
      label: `Bet locked: ${catMeta.shortLabel}`,
      detail: `Pick: ${pickLabel}`,
      color: '#c084fc',
      createdAt: Date.now(),
      undo: () => {
        onMutate((prev) => ({ ...prev, bets: prevBets }));
      },
    });
  };

  const handleRemoveBet = (bet: SideBet) => {
    haptic(14);
    const prevBets = room.bets.map((b) => ({ ...b }));
    onMutate((prev) => ({
      ...prev,
      bets: prev.bets.filter((b) => b.id !== bet.id),
    }));
    onPushUndo({
      id: uid('undo'),
      label: `Removed bet: ${BET_CATEGORY_MAP[bet.category].shortLabel}`,
      color: '#94a3b8',
      createdAt: Date.now(),
      undo: () => {
        onMutate((prev) => ({ ...prev, bets: prevBets }));
      },
    });
  };

  const handleSettleBets = () => {
    haptic([24, 32, 42]);
    const now = Date.now();
    const roundBracket = getRoundBracket(room.round);
    const mostLoot = computeTopIds(room.players, (p) => p.stats.loot);
    const mostNulls = computeTopIds(room.players, (p) => p.stats.nulls);
    const mostKills = computeTopIds(room.players, (p) => p.stats.kills);
    const exhaustFallback =
      firstExhaustWinner ||
      room.players.find((p) => p.stats.exhausts > 0)?.id ||
      '';

    const pointsAdded = new Map<string, number>();

    onMutate((prev) => {
      const nextBets: SideBet[] = prev.bets.map((bet) => {
        if (bet.status !== 'open') return bet;
        let won = false;
        switch (bet.category) {
          case 'first_exhaust':
            won = Boolean(exhaustFallback && bet.pick === exhaustFallback);
            break;
          case 'most_loot':
            won = mostLoot.includes(bet.pick);
            break;
          case 'most_nulls':
            won = mostNulls.includes(bet.pick);
            break;
          case 'most_kills':
            won = mostKills.includes(bet.pick);
            break;
          case 'round_bracket':
            won = bet.pick === roundBracket;
            break;
          case 'scenario_outcome':
            won = bet.pick === settleOutcome;
            break;
        }
        if (won) {
          pointsAdded.set(bet.bettorId, (pointsAdded.get(bet.bettorId) ?? 0) + bet.points);
        }
        return { ...bet, status: won ? 'won' : 'lost' };
      });

      const nextPlayers = prev.players.map((p) => {
        const gain = pointsAdded.get(p.id) ?? 0;
        return gain > 0 ? { ...p, betPoints: p.betPoints + gain } : p;
      });

      const topWinner = [...nextPlayers].sort((a, b) => b.betPoints - a.betPoints)[0];

      return {
        ...prev,
        bets: nextBets,
        players: nextPlayers,
        tvMode: prev.autoSwitchModes ? 'showdown' : prev.tvMode,
        showdown: {
          kind: 'bet_reveal',
          startedAt: now,
          winnerTitle: 'BET SHOWDOWN',
          winnerName: topWinner ? `${topWinner.name} (${topWinner.betPoints} pts)` : 'Settled',
        },
        activeToasts: [
          ...prev.activeToasts.slice(-11),
          {
            id: uid('toast'),
            kind: 'bet',
            title: 'Side-Bets Settled!',
            subtitle: topWinner ? `Leader: ${topWinner.name} · ${topWinner.betPoints} pts` : 'Results on TV',
            color: '#c084fc',
            at: now,
          },
        ],
      };
    }, true);

    setSettleOpen(false);
  };

  const handleOpenVoting = () => {
    haptic(16);
    onMutate((prev) => ({
      ...prev,
      votePhase: 'open',
      activeToasts: [
        ...prev.activeToasts.slice(-11),
        {
          id: uid('toast'),
          kind: 'system',
          title: 'Anonymous Voting Open!',
          subtitle: 'Cast your MVP & Epic Fail ballot on phones',
          color: '#f59e0b',
          at: Date.now(),
        },
      ],
    }));
  };

  const handleSubmitBallot = () => {
    if (!mvpPick || !failPick) return;
    haptic([20, 26]);
    onMutate((prev) => ({
      ...prev,
      votePhase: prev.votePhase === 'closed' ? 'open' : prev.votePhase,
      votes: {
        ...prev.votes,
        [activePlayer.id]: {
          voterId: activePlayer.id,
          mvpPlayerId: mvpPick,
          failPlayerId: failPick,
          submittedAt: Date.now(),
        },
      },
    }));
  };

  const handleRevealVotes = () => {
    haptic([24, 34, 48]);
    const now = Date.now();
    const ballots = Object.values(room.votes);
    const mvpTally = new Map<string, number>();
    const failTally = new Map<string, number>();
    for (const b of ballots) {
      mvpTally.set(b.mvpPlayerId, (mvpTally.get(b.mvpPlayerId) ?? 0) + 1);
      failTally.set(b.failPlayerId, (failTally.get(b.failPlayerId) ?? 0) + 1);
    }

    const pickWinnerName = (tally: Map<string, number>) => {
      let bestId = '';
      let bestCount = -1;
      for (const [id, count] of tally.entries()) {
        if (count > bestCount) {
          bestCount = count;
          bestId = id;
        }
      }
      return room.players.find((p) => p.id === bestId)?.name ?? 'No Votes';
    };

    const mvpName = pickWinnerName(mvpTally);
    const failName = pickWinnerName(failTally);

    onMutate((prev) => ({
      ...prev,
      votePhase: 'revealed',
      tvMode: prev.autoSwitchModes ? 'showdown' : prev.tvMode,
      lastSfx: {
        id: uid('sfx'),
        sfxId: 'victory_fanfare',
        triggeredBy: activePlayer.name,
        at: now,
      },
      showdown: {
        kind: 'mvp_reveal',
        startedAt: now,
        winnerTitle: 'MVP & EPIC FAIL',
        winnerName: mvpName,
        failName,
      },
      activeToasts: [
        ...prev.activeToasts.slice(-11),
        {
          id: uid('toast'),
          kind: 'system',
          title: `MVP: ${mvpName}`,
          subtitle: `Epic Fail: ${failName}`,
          color: '#f59e0b',
          at: now,
        },
      ],
    }));
  };

  const handleResetVote = () => {
    haptic(16);
    onMutate((prev) => ({
      ...prev,
      votePhase: 'closed',
      votes: {},
    }));
    setMvpPick('');
    setFailPick('');
  };

  const mvpTallySummary = useMemo(() => {
    if (room.votePhase !== 'revealed') return [];
    const counts = new Map<string, { mvp: number; fail: number }>();
    for (const p of room.players) counts.set(p.id, { mvp: 0, fail: 0 });
    for (const b of Object.values(room.votes)) {
      const m = counts.get(b.mvpPlayerId);
      if (m) m.mvp += 1;
      const f = counts.get(b.failPlayerId);
      if (f) f.fail += 1;
    }
    return room.players.map((p) => ({
      player: p,
      ...(counts.get(p.id) ?? { mvp: 0, fail: 0 }),
    }));
  }, [room.votePhase, room.votes, room.players]);

  return (
    <div className="fh-scroll fh-bottom-nav-pad min-h-0 flex-1 overflow-y-auto px-3 pt-2">
      <div className="mx-auto flex w-full max-w-lg flex-col gap-3">
        {/* Segmented toggle */}
        <div className="grid grid-cols-2 gap-1.5 rounded-2xl border border-[var(--fh-border)] bg-[var(--fh-surface)] p-1">
          <button
            type="button"
            onClick={() => {
              haptic(10);
              setSection('bets');
            }}
            className={`flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl text-sm font-extrabold transition-all ${
              section === 'bets'
                ? 'bg-[var(--fh-accent)] text-[var(--fh-accent-ink)] shadow-[0_0_14px_var(--fh-accent-glow)]'
                : 'text-[var(--fh-text-muted)]'
            }`}
          >
            <Dice5 className="h-4 w-4" />
            Side-Bets ({openBets.length})
          </button>
          <button
            type="button"
            onClick={() => {
              haptic(10);
              setSection('vote');
            }}
            className={`flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl text-sm font-extrabold transition-all ${
              section === 'vote'
                ? 'bg-amber-400 text-slate-950 shadow-[0_0_14px_rgba(245,158,11,0.4)]'
                : 'text-[var(--fh-text-muted)]'
            }`}
          >
            <Vote className="h-4 w-4" />
            MVP Vote ({voteCount}/{room.players.length})
          </button>
        </div>

        {section === 'bets' ? (
          <>
            {/* Place a Side-Bet */}
            <div className="flex flex-col gap-3 rounded-2xl border border-[var(--fh-border-strong)] bg-[var(--fh-surface)] p-3">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="fh-display text-base font-bold text-[var(--fh-text-heading)]">
                    Place a Side-Bet
                  </h2>
                  <p className="text-xs text-[var(--fh-text-muted)]">
                    {catMeta.description}
                  </p>
                </div>
                <span className="fh-tabular rounded-lg border border-purple-400/40 bg-purple-500/20 px-2 py-1 text-xs font-black text-purple-200">
                  +{catMeta.points} pts
                </span>
              </div>

              {/* Category Pills */}
              <div className="grid grid-cols-3 gap-1.5">
                {BET_CATEGORIES.map((cat) => {
                  const active = category === cat.id;
                  return (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => handleCategorySelect(cat.id)}
                      className={`min-h-[42px] rounded-xl border px-1.5 text-[11px] font-extrabold transition-transform active:scale-95 ${
                        active
                          ? 'border-purple-400 bg-purple-500/25 text-purple-100'
                          : 'border-[var(--fh-border)] bg-black/25 text-[var(--fh-text-muted)]'
                      }`}
                    >
                      {cat.shortLabel}
                    </button>
                  );
                })}
              </div>

              {/* Target Picker */}
              {catMeta.pickKind === 'player' ? (
                <div className="grid grid-cols-2 gap-1.5">
                  {room.players.map((p) => {
                    const active = selectedPick === p.id;
                    return (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => {
                          haptic(10);
                          setSelectedPick(p.id);
                        }}
                        className="flex min-h-[48px] items-center gap-2 rounded-xl border px-2.5 text-left transition-transform active:scale-95"
                        style={{
                          borderColor: active ? p.color : 'rgba(255,255,255,0.12)',
                          backgroundColor: active ? `${p.color}24` : 'rgba(0,0,0,0.28)',
                        }}
                      >
                        <ClassCrest iconId={p.iconId} color={p.color} size={22} />
                        <span className="truncate text-sm font-bold text-[var(--fh-text-heading)]">
                          {p.name}
                        </span>
                      </button>
                    );
                  })}
                </div>
              ) : catMeta.pickKind === 'round_bracket' ? (
                <div className="grid grid-cols-2 gap-1.5">
                  {ROUND_BRACKET_OPTIONS.map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => {
                        haptic(10);
                        setSelectedPick(opt.value);
                      }}
                      className={`min-h-[46px] rounded-xl border px-3 text-sm font-extrabold active:scale-95 ${
                        selectedPick === opt.value
                          ? 'border-[var(--fh-accent)] bg-[var(--fh-accent-soft)] text-[var(--fh-accent-2)]'
                          : 'border-[var(--fh-border)] bg-black/25 text-[var(--fh-text-muted)]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              ) : (
                <div className="grid grid-cols-2 gap-2">
                  {OUTCOME_OPTIONS.map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => {
                        haptic(10);
                        setSelectedPick(opt.value);
                      }}
                      className={`min-h-[48px] rounded-xl border text-sm font-black uppercase tracking-wider active:scale-95 ${
                        selectedPick === opt.value
                          ? opt.value === 'victory'
                            ? 'border-emerald-400 bg-emerald-500/25 text-emerald-100'
                            : 'border-rose-400 bg-rose-500/25 text-rose-100'
                          : 'border-[var(--fh-border)] bg-black/25 text-[var(--fh-text-muted)]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              )}

              <button
                type="button"
                onClick={handlePlaceBet}
                disabled={!selectedPick}
                className="fh-focus-ring flex min-h-[52px] items-center justify-center gap-2 rounded-2xl border border-purple-300 bg-purple-500 text-sm font-black uppercase tracking-wider text-white shadow-[0_0_20px_rgba(168,85,247,0.4)] active:scale-[0.97] disabled:opacity-40"
              >
                <Dice5 className="h-5 w-5" />
                Lock Bet for {activePlayer.name}
              </button>
            </div>

            {/* Active Open Bets */}
            <div className="flex flex-col gap-2 rounded-2xl border border-[var(--fh-border)] bg-[var(--fh-surface)] p-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-extrabold text-[var(--fh-text-heading)]">
                  Open Bets ({openBets.length})
                </h3>
                {openBets.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setSettleOpen((v) => !v)}
                    className="rounded-xl border border-amber-400/50 bg-amber-500/15 px-3 py-1.5 text-xs font-extrabold text-amber-200 active:scale-95"
                  >
                    Settle &amp; Reveal on TV
                  </button>
                )}
              </div>

              {settleOpen && (
                <div className="flex flex-col gap-2 rounded-xl border border-amber-400/40 bg-black/35 p-2.5">
                  <div className="text-[11px] font-bold uppercase tracking-wider text-amber-200">
                    Confirm Outcome &amp; Reveal
                  </div>
                  <div className="grid grid-cols-2 gap-1.5">
                    {(['victory', 'defeat'] as ScenarioOutcome[]).map((out) => (
                      <button
                        key={out}
                        type="button"
                        onClick={() => setSettleOutcome(out)}
                        className={`min-h-[40px] rounded-lg border text-xs font-black uppercase ${
                          settleOutcome === out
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
                  <label className="flex flex-col gap-1 text-[11px] text-[var(--fh-text-muted)]">
                    First Exhaust (optional override)
                    <select
                      value={firstExhaustWinner}
                      onChange={(e) => setFirstExhaustWinner(e.target.value)}
                      className="min-h-[40px] rounded-lg border border-white/15 bg-[#0b131d] px-2.5 text-xs font-semibold text-white"
                    >
                      <option value="">None / auto-detect</option>
                      {room.players.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name}
                        </option>
                      ))}
                    </select>
                  </label>
                  <button
                    type="button"
                    onClick={handleSettleBets}
                    className="min-h-[46px] rounded-xl bg-amber-400 text-sm font-black uppercase tracking-wider text-slate-950 active:scale-95"
                  >
                    Settle &amp; Fire TV Reveal
                  </button>
                </div>
              )}

              {openBets.length === 0 ? (
                <p className="py-3 text-center text-xs text-[var(--fh-text-subtle)]">
                  No open bets yet. Call your shots before the door opens!
                </p>
              ) : (
                <div className="flex flex-col gap-1.5">
                  {openBets.map((bet) => {
                    const bettor = room.players.find((p) => p.id === bet.bettorId);
                    return (
                      <div
                        key={bet.id}
                        className="flex items-center justify-between gap-2 rounded-xl border border-white/10 bg-black/25 px-3 py-2"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 text-xs font-bold text-[var(--fh-text-heading)]">
                            <span
                              className="h-2 w-2 rounded-full"
                              style={{ backgroundColor: bettor?.color ?? '#94a3b8' }}
                            />
                            <span>{bettor?.name ?? 'Hero'}</span>
                            <span className="text-[var(--fh-text-subtle)]">→</span>
                            <span className="text-purple-300">{bet.pickLabel}</span>
                          </div>
                          <div className="text-[11px] text-[var(--fh-text-muted)]">
                            {BET_CATEGORY_MAP[bet.category].label} · +{bet.points} pts
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleRemoveBet(bet)}
                          aria-label="Remove bet"
                          className="flex h-9 w-9 items-center justify-center rounded-lg text-[var(--fh-text-muted)] hover:bg-rose-500/20 hover:text-rose-200"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Live Bet Leaderboard */}
            <div className="rounded-2xl border border-[var(--fh-border)] bg-[var(--fh-surface)] p-3">
              <h3 className="fh-display mb-2 flex items-center gap-1.5 text-sm font-bold text-[var(--fh-text-heading)]">
                <Trophy className="h-4 w-4 text-amber-300" />
                Bet Leaderboard
              </h3>
              <div className="flex flex-col gap-1.5">
                {betLeaderboard.map((p, idx) => (
                  <div
                    key={p.id}
                    className="flex items-center justify-between rounded-xl border border-white/5 bg-black/25 px-3 py-2"
                  >
                    <div className="flex items-center gap-2">
                      <span className="fh-tabular w-5 text-xs font-black text-[var(--fh-text-subtle)]">
                        #{idx + 1}
                      </span>
                      <ClassCrest iconId={p.iconId} color={p.color} size={22} />
                      <span className="text-sm font-bold text-[var(--fh-text-heading)]">{p.name}</span>
                    </div>
                    <span className="fh-tabular text-base font-black text-amber-300">
                      {p.betPoints} pts
                    </span>
                  </div>
                ))}
              </div>
              {settledBets.length > 0 && (
                <div className="mt-2.5 flex flex-col gap-1 border-t border-white/10 pt-2">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-[var(--fh-text-subtle)]">
                    Recent Settled ({settledBets.length})
                  </div>
                  {settledBets.slice(-4).reverse().map((b) => {
                    const bettor = room.players.find((p) => p.id === b.bettorId);
                    return (
                      <div key={b.id} className="flex items-center justify-between text-xs">
                        <span className="truncate text-[var(--fh-text-muted)]">
                          {bettor?.name}: {BET_CATEGORY_MAP[b.category].shortLabel} ({b.pickLabel})
                        </span>
                        <span
                          className={`font-black uppercase ${
                            b.status === 'won' ? 'text-emerald-300' : 'text-rose-400'
                          }`}
                        >
                          {b.status === 'won' ? `+${b.points}` : 'LOST'}
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </>
        ) : (
          /* Post-Scenario Anonymous Voting */
          <div className="flex flex-col gap-3">
            {/* Progress Header */}
            <div className="rounded-2xl border border-amber-400/40 bg-[var(--fh-surface)] p-3">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="fh-display text-base font-bold text-[var(--fh-text-heading)]">
                    Post-Scenario Secret Vote
                  </h2>
                  <p className="text-xs text-[var(--fh-text-muted)]">
                    {room.votePhase === 'revealed'
                      ? 'Winners revealed on TV!'
                      : room.votePhase === 'open'
                        ? 'Ballots are anonymous until revealed'
                        : 'Open voting after finishing the scenario'}
                  </p>
                </div>
                <span className="fh-tabular rounded-xl border border-amber-400/40 bg-amber-500/15 px-2.5 py-1 text-sm font-black text-amber-200">
                  {voteCount}/{room.players.length}
                </span>
              </div>
              <div className="mt-2.5 h-2.5 w-full overflow-hidden rounded-full bg-black/45">
                <div
                  className="h-full bg-gradient-to-r from-amber-500 to-yellow-300 transition-all duration-300"
                  style={{
                    width: `${room.players.length > 0 ? Math.min(100, (voteCount / room.players.length) * 100) : 0}%`,
                  }}
                />
              </div>
              {room.votePhase === 'closed' && (
                <button
                  type="button"
                  onClick={handleOpenVoting}
                  className="mt-3 flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl border border-amber-300 bg-amber-400 text-sm font-black uppercase tracking-wider text-slate-950 active:scale-95"
                >
                  <Vote className="h-4 w-4" />
                  Open Anonymous Voting
                </button>
              )}
            </div>

            {room.votePhase !== 'revealed' ? (
              <div className="flex flex-col gap-3 rounded-2xl border border-[var(--fh-border)] bg-[var(--fh-surface)] p-3">
                {/* MVP Picks */}
                <div>
                  <div className="mb-1.5 flex items-center gap-1.5 text-xs font-black uppercase tracking-wider text-emerald-300">
                    <Crown className="h-4 w-4" />
                    Pick Scenario MVP
                  </div>
                  <div className="grid grid-cols-2 gap-1.5">
                    {room.players.map((p) => {
                      const active = mvpPick === p.id;
                      return (
                        <button
                          key={p.id}
                          type="button"
                          onClick={() => {
                            haptic(12);
                            setMvpPick(p.id);
                          }}
                          className="flex min-h-[52px] items-center gap-2 rounded-xl border px-3 text-left transition-transform active:scale-95"
                          style={{
                            borderColor: active ? '#34d399' : 'rgba(255,255,255,0.12)',
                            backgroundColor: active ? 'rgba(52,211,153,0.2)' : 'rgba(0,0,0,0.28)',
                          }}
                        >
                          <ClassCrest iconId={p.iconId} color={p.color} size={24} />
                          <span className="truncate text-sm font-bold text-[var(--fh-text-heading)]">
                            {p.name}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Epic Fail Picks */}
                <div>
                  <div className="mb-1.5 flex items-center gap-1.5 text-xs font-black uppercase tracking-wider text-rose-300">
                    <Skull className="h-4 w-4" />
                    Pick Epic Fail
                  </div>
                  <div className="grid grid-cols-2 gap-1.5">
                    {room.players.map((p) => {
                      const active = failPick === p.id;
                      return (
                        <button
                          key={p.id}
                          type="button"
                          onClick={() => {
                            haptic(12);
                            setFailPick(p.id);
                          }}
                          className="flex min-h-[52px] items-center gap-2 rounded-xl border px-3 text-left transition-transform active:scale-95"
                          style={{
                            borderColor: active ? '#fb7185' : 'rgba(255,255,255,0.12)',
                            backgroundColor: active ? 'rgba(251,113,133,0.2)' : 'rgba(0,0,0,0.28)',
                          }}
                        >
                          <ClassCrest iconId={p.iconId} color={p.color} size={24} />
                          <span className="truncate text-sm font-bold text-[var(--fh-text-heading)]">
                            {p.name}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <button
                  type="button"
                  disabled={!mvpPick || !failPick}
                  onClick={handleSubmitBallot}
                  className="flex min-h-[54px] items-center justify-center gap-2 rounded-2xl border border-amber-300 bg-amber-400 text-sm font-black uppercase tracking-wider text-slate-950 shadow-[0_0_20px_rgba(245,158,11,0.35)] active:scale-[0.97] disabled:opacity-40"
                >
                  <Check className="h-5 w-5" />
                  {myBallot ? 'Update Anonymous Ballot' : 'Submit Anonymous Ballot'}
                </button>

                {voteCount > 0 && (
                  <button
                    type="button"
                    onClick={handleRevealVotes}
                    className="flex min-h-[50px] items-center justify-center gap-2 rounded-2xl border border-[var(--fh-accent)] bg-[var(--fh-accent-soft)] text-sm font-black uppercase tracking-wider text-[var(--fh-accent-2)] active:scale-95"
                  >
                    <Eye className="h-5 w-5" />
                    Reveal Winners on TV
                  </button>
                )}
              </div>
            ) : (
              <div className="flex flex-col gap-2.5 rounded-2xl border border-amber-400/50 bg-[var(--fh-surface)] p-3">
                <div className="grid grid-cols-2 gap-2">
                  <div className="rounded-xl border border-emerald-400/40 bg-emerald-500/15 p-3 text-center">
                    <div className="text-[10px] font-bold uppercase tracking-wider text-emerald-300">
                      MVP Winner
                    </div>
                    <div className="fh-display mt-1 text-xl font-black text-white">
                      {room.showdown.winnerName || '—'}
                    </div>
                  </div>
                  <div className="rounded-xl border border-rose-400/40 bg-rose-500/15 p-3 text-center">
                    <div className="text-[10px] font-bold uppercase tracking-wider text-rose-300">
                      Epic Fail
                    </div>
                    <div className="fh-display mt-1 text-xl font-black text-white">
                      {room.showdown.failName || '—'}
                    </div>
                  </div>
                </div>

                <div className="flex flex-col gap-1.5">
                  {mvpTallySummary.map(({ player, mvp, fail }) => (
                    <div
                      key={player.id}
                      className="flex items-center justify-between rounded-xl border border-white/10 bg-black/25 px-3 py-2 text-xs"
                    >
                      <span className="font-bold text-white">{player.name}</span>
                      <div className="fh-tabular flex gap-3 font-bold">
                        <span className="text-emerald-300">MVP: {mvp}</span>
                        <span className="text-rose-300">Fail: {fail}</span>
                      </div>
                    </div>
                  ))}
                </div>

                <button
                  type="button"
                  onClick={handleResetVote}
                  className="flex min-h-[46px] items-center justify-center gap-1.5 rounded-xl border border-[var(--fh-border)] bg-[var(--fh-surface-2)] text-xs font-bold uppercase tracking-wider text-[var(--fh-text-muted)]"
                >
                  <RotateCcw className="h-4 w-4" />
                  Reset Vote for Next Scenario
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
