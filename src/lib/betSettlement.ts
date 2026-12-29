import type { BetCategory, Player, RoomState, ScenarioOutcome, SideBet } from '../types/room';

export type RoundBracket = '1-6' | '7-10' | '11-14' | '15+';

export interface BetSettlementResult {
  bets: SideBet[];
  players: Player[];
  settledCount: number;
  wonCount: number;
  lostCount: number;
  pointsAdded: Map<string, number>;
}

export function getRoundBracket(round: number): RoundBracket {
  if (round <= 6) return '1-6';
  if (round <= 10) return '7-10';
  if (round <= 14) return '11-14';
  return '15+';
}

export function computeTopIds(players: Player[], getVal: (p: Player) => number): string[] {
  const max = Math.max(0, ...players.map(getVal));
  if (max === 0) return [];
  return players.filter((p) => getVal(p) === max).map((p) => p.id);
}

/**
 * Settles all open side-bets against the current room stats, round count, and scenario outcome.
 * Returns the original arrays unchanged when there are no open bets (idempotent).
 */
export function settleOpenBets(
  room: RoomState,
  outcome: ScenarioOutcome,
  firstExhaustWinner?: string,
): BetSettlementResult {
  const openCount = room.bets.filter((b) => b.status === 'open').length;
  const pointsAdded = new Map<string, number>();

  if (openCount === 0) {
    return {
      bets: room.bets,
      players: room.players,
      settledCount: 0,
      wonCount: 0,
      lostCount: 0,
      pointsAdded,
    };
  }

  const roundBracket = getRoundBracket(room.round);
  const mostLoot = computeTopIds(room.players, (p) => p.stats.loot);
  const mostNulls = computeTopIds(room.players, (p) => p.stats.nulls);
  const mostKills = computeTopIds(room.players, (p) => p.stats.kills);
  const exhaustWinner =
    firstExhaustWinner ||
    room.players.find((p) => p.stats.exhausts > 0)?.id ||
    '';

  let wonCount = 0;
  let lostCount = 0;

  const bets: SideBet[] = room.bets.map((bet) => {
    if (bet.status !== 'open') return bet;
    let won = false;
    switch (bet.category) {
      case 'first_exhaust':
        won = Boolean(exhaustWinner && bet.pick === exhaustWinner);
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
        won = bet.pick === outcome;
        break;
    }

    if (won) {
      wonCount += 1;
      pointsAdded.set(bet.bettorId, (pointsAdded.get(bet.bettorId) ?? 0) + bet.points);
    } else {
      lostCount += 1;
    }

    return { ...bet, status: won ? 'won' : 'lost' };
  });

  const players: Player[] =
    pointsAdded.size === 0
      ? room.players
      : room.players.map((p) => {
          const gain = pointsAdded.get(p.id) ?? 0;
          return gain > 0 ? { ...p, betPoints: p.betPoints + gain } : p;
        });

  return {
    bets,
    players,
    settledCount: openCount,
    wonCount,
    lostCount,
    pointsAdded,
  };
}

/**
 * Formats the actual scenario result for a bet category so the TV can show why a bet won or lost.
 */
export function describeBetOutcome(
  category: BetCategory,
  room: RoomState,
  outcome: ScenarioOutcome,
): string {
  const formatLeaders = (
    getVal: (p: Player) => number,
    unitSingular: string,
    unitPlural: string,
    emptyText: string,
  ): string => {
    const ids = computeTopIds(room.players, getVal);
    if (ids.length === 0) return emptyText;
    const leaders = room.players.filter((p) => ids.includes(p.id));
    const maxVal = getVal(leaders[0]);
    const names = leaders.map((p) => p.name).join(' & ');
    return `${names} (${maxVal} ${maxVal === 1 ? unitSingular : unitPlural})`;
  };

  switch (category) {
    case 'scenario_outcome':
      return outcome === 'victory' ? 'Victory' : 'Defeat';
    case 'round_bracket':
      return `Round ${room.round} (${getRoundBracket(room.round)})`;
    case 'most_loot':
      return formatLeaders((p) => p.stats.loot, 'loot', 'loot', 'No loot recorded');
    case 'most_nulls':
      return formatLeaders((p) => p.stats.nulls, 'null', 'nulls', 'No nulls drawn');
    case 'most_kills':
      return formatLeaders((p) => p.stats.kills, 'kill', 'kills', 'No kills recorded');
    case 'first_exhaust': {
      const exhausted = room.players.filter((p) => p.stats.exhausts > 0);
      if (exhausted.length === 0) return 'Nobody exhausted';
      return exhausted.map((p) => p.name).join(', ');
    }
  }
}
