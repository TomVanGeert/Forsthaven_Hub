import type { BadgeDef, BadgeUnlock, Player, RoomState } from '../types/room';

export const BADGES: BadgeDef[] = [
  {
    id: 'null_magnet',
    name: 'Null Magnet',
    description: 'Draw 3 or more cursed nulls in the campaign session.',
    color: '#f43f5e',
    icon: 'ban',
  },
  {
    id: 'crit_machine',
    name: 'Crit Machine',
    description: 'Land 3 or more devastating 2x critical strikes.',
    color: '#f59e0b',
    icon: 'zap',
  },
  {
    id: 'loot_goblin',
    name: 'Loot Goblin',
    description: 'Hoard 8 or more loot tokens before the snow settles.',
    color: '#facc15',
    icon: 'coins',
  },
  {
    id: 'breachmaster',
    name: 'Breachmaster',
    description: 'Kick open 3 or more sealed dungeon doors.',
    color: '#8b5cf6',
    icon: 'door-open',
  },
  {
    id: 'heavy_hitter',
    name: 'Heavy Hitter',
    description: 'Unleash a single blow dealing 10 or more damage.',
    color: '#38bdf8',
    icon: 'flame',
  },
  {
    id: 'iron_wall',
    name: 'Iron Wall',
    description: 'Endure deep into battle (Round 6+ or victory) with 0 exhausts.',
    color: '#10b981',
    icon: 'shield',
  },
  {
    id: 'first_to_fall',
    name: 'First to Fall',
    description: 'Claim the frostbite honor of exhausting in combat.',
    color: '#94a3b8',
    icon: 'heart-crack',
  },
  {
    id: 'slayer',
    name: 'Slayer',
    description: 'Send 5 or more foes back beneath the ice.',
    color: '#ef4444',
    icon: 'skull',
  },
  {
    id: 'oracle_bettor',
    name: 'Oracle Bettor',
    description: 'Call the chaos right — win 2 side bets or reach 20 bet points.',
    color: '#c084fc',
    icon: 'eye',
  },
  {
    id: 'frost_veteran',
    name: 'Frost Veteran',
    description: 'Weather 2 or more logged scenarios across the outpost.',
    color: '#22d3ee',
    icon: 'trophy',
  },
];

export const BADGE_MAP: Record<string, BadgeDef> = BADGES.reduce(
  (acc, badge) => {
    acc[badge.id] = badge;
    return acc;
  },
  {} as Record<string, BadgeDef>,
);

export function getBadgeById(id: string): BadgeDef | undefined {
  return BADGE_MAP[id];
}

function meetsBadgeCondition(
  badgeId: string,
  player: Player,
  room: RoomState,
  wonBetsCount: number,
): boolean {
  const { stats } = player;

  switch (badgeId) {
    case 'null_magnet':
      return stats.nulls >= 3;
    case 'crit_machine':
      return stats.crits >= 3;
    case 'loot_goblin':
      return stats.loot >= 8;
    case 'breachmaster':
      return stats.doors >= 3;
    case 'heavy_hitter':
      return stats.biggestHit >= 10;
    case 'iron_wall':
      return (
        stats.exhausts === 0 &&
        (room.round >= 6 || room.history.length >= 1) &&
        (stats.kills >= 1 || stats.loot >= 2 || stats.crits >= 1)
      );
    case 'first_to_fall':
      return stats.exhausts >= 1;
    case 'slayer':
      return stats.kills >= 5;
    case 'oracle_bettor':
      return wonBetsCount >= 2 || player.betPoints >= 20;
    case 'frost_veteran':
      return room.history.length >= 2;
    default:
      return false;
  }
}

/**
 * Pure evaluator returning newly unlocked badges for all players without mutating room state
 * or duplicating badges already recorded in `player.badges`.
 */
export function evaluateNewBadges(room: RoomState): BadgeUnlock[] {
  const wonBetsByPlayer = new Map<string, number>();
  for (const bet of room.bets) {
    if (bet.status === 'won') {
      wonBetsByPlayer.set(bet.bettorId, (wonBetsByPlayer.get(bet.bettorId) ?? 0) + 1);
    }
  }

  const unlocks: BadgeUnlock[] = [];

  for (const player of room.players) {
    const owned = new Set(player.badges);
    const wonBets = wonBetsByPlayer.get(player.id) ?? 0;

    for (const badge of BADGES) {
      if (owned.has(badge.id)) continue;
      if (meetsBadgeCondition(badge.id, player, room, wonBets)) {
        unlocks.push({ playerId: player.id, badge });
      }
    }
  }

  return unlocks;
}
