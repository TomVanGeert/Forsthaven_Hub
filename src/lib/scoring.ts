import type { Player } from '../types/room';

export interface ScoreBreakdown {
  total: number;
  betPoints: number;
  combatPoints: number;
  badgePoints: number;
  bigHitBonus: number;
}

export interface RankedPlayer {
  player: Player;
  score: ScoreBreakdown;
  rank: number; // standard competition rank: 1, 1, 3, 4 for ties
  isTied: boolean; // true if another player shares the exact same total
  isLeader: boolean; // true if rank === 1 && score.total > 0
}

/**
 * Computes a hero's total Frosthaven War Room score:
 * - Side-bet points (main driver)
 * - Minimal personal combat points (kills +1, crits +1, loot +1/2, doors +1, big-hit bonus, nulls -1/3, exhausts -2)
 * - Badge bonus (+3 per earned badge)
 */
export function computePlayerScore(player: Player): ScoreBreakdown {
  const s = player.stats;
  const bigHitBonus = s.biggestHit >= 15 ? 3 : s.biggestHit >= 10 ? 2 : 0;
  const combatPoints =
    s.kills +
    s.crits +
    Math.floor(s.loot / 2) +
    s.doors +
    bigHitBonus -
    Math.floor(s.nulls / 3) -
    s.exhausts * 2;
  const badgePoints = player.badges.length * 3;
  const betPoints = player.betPoints;

  return {
    total: betPoints + combatPoints + badgePoints,
    betPoints,
    combatPoints,
    badgePoints,
    bigHitBonus,
  };
}

/**
 * Ranks players by total score descending using standard competition ranking (1, 1, 3, 4).
 * Never arbitrarily breaks a tie for rank or leader crown.
 */
export function rankPlayers(players: Player[]): RankedPlayer[] {
  const entries = players.map((player) => ({
    player,
    score: computePlayerScore(player),
  }));

  entries.sort((a, b) => b.score.total - a.score.total);

  const countByTotal = new Map<number, number>();
  for (const entry of entries) {
    countByTotal.set(entry.score.total, (countByTotal.get(entry.score.total) ?? 0) + 1);
  }

  let currentRank = 1;
  return entries.map((entry, idx) => {
    if (idx > 0 && entry.score.total !== entries[idx - 1].score.total) {
      currentRank = idx + 1;
    }
    const isTied = (countByTotal.get(entry.score.total) ?? 0) > 1;
    const isLeader = currentRank === 1 && entry.score.total > 0;
    return {
      player: entry.player,
      score: entry.score,
      rank: currentRank,
      isTied,
      isLeader,
    };
  });
}

export function formatLeaderSummary(ranked: RankedPlayer[]): string | null {
  const leaders = ranked.filter((r) => r.isLeader);
  if (leaders.length === 0) return null;
  const pts = leaders[0].score.total;
  if (leaders.length === 1) {
    return `Leader: ${leaders[0].player.name} (${pts} pts)`;
  }
  return `Tied Leaders: ${leaders.map((l) => l.player.name).join(' & ')} (${pts} pts)`;
}

export function formatScoreBreakdown(score: ScoreBreakdown): string {
  const combatStr = score.combatPoints >= 0 ? `+${score.combatPoints}` : `${score.combatPoints}`;
  const base = `${score.betPoints} bet · ${combatStr} combat`;
  return score.badgePoints > 0 ? `${base} · +${score.badgePoints} badge` : base;
}
