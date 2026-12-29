import React, { useState } from 'react';
import { Award, ChevronDown, ChevronUp, Crown, Edit3, Minus, Plus, Trophy } from 'lucide-react';
import type { Player, RoomState, StatKey } from '../../types/room';
import { BADGES } from '../../lib/badges';
import { STATS_META, uid } from '../../lib/constants';
import { formatScoreBreakdown, rankPlayers } from '../../lib/scoring';
import { BadgeIcon, ClassCrest } from '../Icons';
import { haptic, UndoItem } from './UndoToast';

export interface StatsTabProps {
  room: RoomState;
  activePlayer: Player;
  onMutate: (mutator: (prev: RoomState) => RoomState, evaluateBadges?: boolean) => void;
  onPushUndo: (item: UndoItem) => void;
  onOpenRoster: () => void;
}

function getProgressHint(badgeId: string, player: Player, room: RoomState): string {
  const { stats } = player;
  const wonBets = room.bets.filter((b) => b.bettorId === player.id && b.status === 'won').length;
  switch (badgeId) {
    case 'null_magnet':
      return `${stats.nulls}/3 nulls`;
    case 'crit_machine':
      return `${stats.crits}/3 crits`;
    case 'loot_goblin':
      return `${stats.loot}/8 loot`;
    case 'breachmaster':
      return `${stats.doors}/3 doors`;
    case 'heavy_hitter':
      return `Best ${stats.biggestHit}/10`;
    case 'iron_wall':
      return stats.exhausts > 0
        ? 'Exhausted this session'
        : `Round ${room.round}/12 (0 exhausts)`;
    case 'first_to_fall':
      return `${stats.exhausts}/1 exhaust`;
    case 'slayer':
      return `${stats.kills}/5 kills`;
    case 'oracle_bettor':
      return `${wonBets}/2 bets · ${player.betPoints}/20 pts`;
    case 'frost_veteran':
      return `${room.history.length}/2 scenarios`;
    default:
      return 'Keep fighting';
  }
}

export function StatsTab({
  room,
  activePlayer,
  onMutate,
  onPushUndo,
  onOpenRoster,
}: StatsTabProps): React.JSX.Element {
  const [expandedId, setExpandedId] = useState<string | null>(activePlayer.id);

  const rankedPlayers = rankPlayers(room.players);

  const adjustStat = (player: Player, key: StatKey, delta: number) => {
    const prevVal = player.stats[key];
    const nextVal = Math.max(0, Math.min(999, prevVal + delta));
    if (nextVal === prevVal) return;

    haptic(12);
    const meta = STATS_META.find((s) => s.key === key);

    onMutate((prev) => ({
      ...prev,
      players: prev.players.map((p) =>
        p.id === player.id
          ? {
              ...p,
              stats: {
                ...p.stats,
                [key]: nextVal,
              },
            }
          : p,
      ),
    }), true);

    onPushUndo({
      id: uid('undo'),
      label: `${player.name}: ${delta > 0 ? `+${delta}` : delta} ${meta?.shortLabel ?? key}`,
      detail: `${prevVal} → ${nextVal}`,
      color: meta?.color ?? 'var(--fh-accent)',
      createdAt: Date.now(),
      undo: () => {
        onMutate((prev) => ({
          ...prev,
          players: prev.players.map((p) =>
            p.id === player.id
              ? {
                  ...p,
                  stats: {
                    ...p.stats,
                    [key]: prevVal,
                  },
                }
              : p,
          ),
        }));
      },
    });
  };

  return (
    <div className="fh-scroll fh-bottom-nav-pad min-h-0 flex-1 overflow-y-auto px-3 pt-2">
      <div className="mx-auto flex w-full max-w-lg flex-col gap-3">
        {/* Header + Roster button */}
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="fh-display flex items-center gap-2 text-lg font-bold text-[var(--fh-text-heading)]">
              <Trophy className="h-5 w-5 text-[var(--fh-accent-2)]" />
              Party Leaderboard
            </h2>
            <p className="text-xs text-[var(--fh-text-muted)]">
              Tap any hero to correct stats (+/-)
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              haptic(12);
              onOpenRoster();
            }}
            className="fh-focus-ring flex min-h-[42px] items-center gap-1.5 rounded-xl border border-[var(--fh-border-strong)] bg-[var(--fh-accent-soft)] px-3 text-xs font-extrabold text-[var(--fh-accent-2)] active:scale-95"
          >
            <Edit3 className="h-3.5 w-3.5" />
            Edit Roster
          </button>
        </div>

        {/* Hero Cards */}
        <div className="flex flex-col gap-2.5">
          {rankedPlayers.map((entry) => {
            const { player, score, rank, isLeader } = entry;
            const isExpanded = expandedId === player.id;
            const isMe = player.id === activePlayer.id;

            return (
              <div
                key={player.id}
                className="overflow-hidden rounded-2xl border bg-[var(--fh-surface)] transition-colors"
                style={{
                  borderColor: isMe ? player.color : isLeader ? 'var(--fh-warning)' : 'var(--fh-border)',
                  boxShadow: isMe ? `0 0 18px ${player.color}28` : undefined,
                }}
              >
                <button
                  type="button"
                  onClick={() => {
                    haptic(10);
                    setExpandedId((curr) => (curr === player.id ? null : player.id));
                  }}
                  className="flex w-full items-center justify-between gap-2.5 px-3 py-2.5 text-left"
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    {isLeader ? (
                      <Crown className="h-4 w-4 shrink-0 text-amber-300" aria-label="Leader" />
                    ) : (
                      <span className="fh-tabular w-5 shrink-0 text-center text-sm font-black text-[var(--fh-text-subtle)]">
                        #{rank}
                      </span>
                    )}
                    <div
                      className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-white/15 bg-black/35"
                      style={{ boxShadow: `0 0 10px ${player.color}30` }}
                    >
                      <ClassCrest iconId={player.iconId} color={player.color} size={26} />
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="truncate text-sm font-black text-[var(--fh-text-heading)]">
                          {player.name}
                        </span>
                        {isMe && (
                          <span
                            className="rounded-md px-1.5 py-0.5 text-[9px] font-black uppercase tracking-wider text-black"
                            style={{ backgroundColor: player.color }}
                          >
                            YOU
                          </span>
                        )}
                      </div>
                      <div className="truncate text-[11px] text-[var(--fh-text-muted)]">
                        <span className="fh-tabular font-black text-amber-300">{score.total} pts</span>
                        {' · '}
                        {formatScoreBreakdown(score)}
                      </div>
                    </div>
                  </div>

                  <div className="flex shrink-0 items-center gap-2">
                    <div className="flex items-center -space-x-1">
                      {player.badges.slice(0, 3).map((bId) => (
                        <div key={bId} className="rounded-full bg-[#091119] p-0.5 ring-1 ring-white/15">
                          <BadgeIcon badgeId={bId} size={18} />
                        </div>
                      ))}
                      {player.badges.length > 3 && (
                        <span className="fh-tabular ml-1.5 text-[10px] font-bold text-[var(--fh-accent-2)]">
                          +{player.badges.length - 3}
                        </span>
                      )}
                    </div>
                    {isExpanded ? (
                      <ChevronUp className="h-4 w-4 text-[var(--fh-text-muted)]" />
                    ) : (
                      <ChevronDown className="h-4 w-4 text-[var(--fh-text-muted)]" />
                    )}
                  </div>
                </button>

                {/* Compact Live Stats Row */}
                <div className="grid grid-cols-7 gap-1 border-t border-white/5 bg-black/20 px-2 py-1.5 text-center">
                  {STATS_META.map((meta) => (
                    <div key={meta.key} className="flex flex-col items-center">
                      <span className="fh-tabular text-sm font-black leading-tight" style={{ color: meta.color }}>
                        {player.stats[meta.key]}
                      </span>
                      <span className="text-[9px] font-semibold uppercase tracking-wide text-[var(--fh-text-subtle)]">
                        {meta.shortLabel}
                      </span>
                    </div>
                  ))}
                </div>

                {/* Expandable +/- Quick Correction Panel */}
                {isExpanded && (
                  <div className="grid grid-cols-2 gap-1.5 border-t border-white/10 bg-[#0a121b] p-2.5">
                    {STATS_META.map((meta) => (
                      <div
                        key={meta.key}
                        className="flex items-center justify-between rounded-xl border border-white/10 bg-[var(--fh-surface-2)] px-2 py-1.5"
                      >
                        <button
                          type="button"
                          onClick={() => adjustStat(player, meta.key, -1)}
                          aria-label={`Decrease ${player.name} ${meta.label}`}
                          className="flex h-9 w-9 items-center justify-center rounded-lg border border-white/10 bg-black/30 text-[var(--fh-text-heading)] active:scale-90"
                        >
                          <Minus className="h-4 w-4" />
                        </button>
                        <div className="text-center">
                          <div className="fh-tabular text-sm font-black leading-none" style={{ color: meta.color }}>
                            {player.stats[meta.key]}
                          </div>
                          <div className="text-[9px] font-bold uppercase text-[var(--fh-text-muted)]">
                            {meta.shortLabel}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => adjustStat(player, meta.key, 1)}
                          aria-label={`Increase ${player.name} ${meta.label}`}
                          className="flex h-9 w-9 items-center justify-center rounded-lg border border-white/10 bg-black/30 text-[var(--fh-text-heading)] active:scale-90"
                        >
                          <Plus className="h-4 w-4" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {/* Full 10-Badge Showcase */}
        <div className="pt-1">
          <div className="mb-2 flex items-center justify-between">
            <h3 className="fh-display flex items-center gap-1.5 text-base font-bold text-[var(--fh-text-heading)]">
              <Award className="h-4 w-4 text-amber-300" />
              Achievement Badges ({activePlayer.badges.length}/{BADGES.length})
            </h3>
            <span className="text-[11px] font-semibold text-[var(--fh-text-muted)]">
              {activePlayer.name}
            </span>
          </div>

          <div className="grid grid-cols-2 gap-2">
            {BADGES.map((badge) => {
              const unlockedByMe = activePlayer.badges.includes(badge.id);
              const earners = room.players.filter((p) => p.badges.includes(badge.id));
              return (
                <div
                  key={badge.id}
                  className="flex flex-col gap-1.5 rounded-2xl border p-2.5 transition-all"
                  style={{
                    borderColor: unlockedByMe ? badge.color : 'rgba(255,255,255,0.1)',
                    background: unlockedByMe
                      ? `linear-gradient(155deg, ${badge.color}22, rgba(14,23,34,0.95))`
                      : 'rgba(14,23,34,0.65)',
                    boxShadow: unlockedByMe ? `0 0 14px ${badge.color}28` : undefined,
                  }}
                >
                  <div className="flex items-center gap-2">
                    <div
                      className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-white/10 bg-black/35"
                      style={{ opacity: unlockedByMe ? 1 : 0.4 }}
                    >
                      <BadgeIcon badgeId={badge.id} size={28} />
                    </div>
                    <div className="min-w-0">
                      <div className="truncate text-xs font-black text-[var(--fh-text-heading)]">
                        {badge.name}
                      </div>
                      <div
                        className="text-[10px] font-bold uppercase tracking-wide"
                        style={{ color: unlockedByMe ? badge.color : 'var(--fh-text-subtle)' }}
                      >
                        {unlockedByMe ? 'Unlocked!' : getProgressHint(badge.id, activePlayer, room)}
                      </div>
                    </div>
                  </div>
                  <p className="text-[11px] leading-snug text-[var(--fh-text-muted)]">
                    {badge.description}
                  </p>
                  {earners.length > 0 && (
                    <div className="flex flex-wrap gap-1 pt-0.5">
                      {earners.map((e) => (
                        <span
                          key={e.id}
                          className="rounded-md px-1.5 py-0.5 text-[9px] font-bold text-black"
                          style={{ backgroundColor: e.color }}
                        >
                          {e.name}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
