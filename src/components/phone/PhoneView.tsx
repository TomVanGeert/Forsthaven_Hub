import React, { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import {
  Castle,
  ChevronDown,
  Dice5,
  Skull,
  Swords,
  Trophy,
  Tv,
  Volume2,
  X,
} from 'lucide-react';
import type { RoomState, SfxId } from '../../types/room';
import { audioEngine } from '../../lib/audio';
import { SFX_MAP, uid } from '../../lib/constants';
import { ClassCrest } from '../Icons';
import { BattleCockpit } from './BattleCockpit';
import { BetsTab } from './BetsTab';
import { BossDrawer } from './BossDrawer';
import { InitiativePicker } from './InitiativePicker';
import { OutpostTab } from './OutpostTab';
import { RemoteTvDrawer } from './RemoteTvDrawer';
import { SfxTab } from './SfxTab';
import { StatsTab } from './StatsTab';
import { haptic, UndoItem, UndoToast, useDialogLightDismiss } from './UndoToast';

export interface PhoneViewProps {
  room: RoomState;
  syncMode: 'cloud' | 'local';
  currentUid: string;
  activePlayerId: string;
  onSelectPlayer: (playerId: string) => void;
  onMutate: (mutator: (prev: RoomState) => RoomState) => void;
  onOpenQr: () => void;
  onOpenRoster: () => void;
  onSwitchRole: (role: 'tv') => void;
  onLeaveRoom: () => void;
}

type PhoneTab = 'battle' | 'stats' | 'bets' | 'sfx' | 'outpost';

const NAV_ITEMS: Array<{ id: PhoneTab; label: string; icon: React.ReactNode }> = [
  { id: 'battle', label: 'Battle', icon: <Swords className="h-5 w-5" /> },
  { id: 'stats', label: 'Stats', icon: <Trophy className="h-5 w-5" /> },
  { id: 'bets', label: 'Bets', icon: <Dice5 className="h-5 w-5" /> },
  { id: 'sfx', label: 'SFX', icon: <Volume2 className="h-5 w-5" /> },
  { id: 'outpost', label: 'Outpost', icon: <Castle className="h-5 w-5" /> },
];

export function PhoneView({
  room,
  syncMode,
  activePlayerId,
  onSelectPlayer,
  onMutate,
  currentUid,
  onOpenQr,
  onOpenRoster,
  onSwitchRole,
  onLeaveRoom,
}: PhoneViewProps): React.JSX.Element {
  const [tab, setTab] = useState<PhoneTab>('battle');
  const [initOpen, setInitOpen] = useState(false);
  const [bossOpen, setBossOpen] = useState(false);
  const [tvOpen, setTvOpen] = useState(false);
  const [switcherOpen, setSwitcherOpen] = useState(false);
  const [undoItem, setUndoItem] = useState<UndoItem | null>(null);
  const [sfxCooldowns, setSfxCooldowns] = useState<Partial<Record<SfxId, number>>>({});
  const [, setClockTick] = useState(0);

  useEffect(() => {
    const key = `frosthaven:claim-prompted:${room.roomCode}`;
    if (room.players.some((p) => p.uid === currentUid) || room.players.length === 0) return;
    if (localStorage.getItem(key)) return;
    localStorage.setItem(key, '1');
    setSwitcherOpen(true);
  }, [room.roomCode, room.players, currentUid]);

  const switcherRef = useRef<HTMLDialogElement>(null);
  const switcherTitleId = useId();

  const activePlayer = useMemo(
    () => room.players.find((p) => p.id === activePlayerId) ?? room.players[0],
    [room.players, activePlayerId],
  );

  const myInitEntry = useMemo(
    () => (activePlayer ? room.initiatives.find((e) => e.ownerId === activePlayer.id) : undefined),
    [room.initiatives, activePlayer],
  );

  // Sync cooldown countdown UI while any SFX is cooling down
  useEffect(() => {
    const now = Date.now();
    const hasActiveCooldown = Object.values(sfxCooldowns).some((until) => (until ?? 0) > now);
    if (!hasActiveCooldown) return;
    const id = window.setInterval(() => {
      const curr = Date.now();
      setSfxCooldowns((prev) => {
        const next: Partial<Record<SfxId, number>> = {};
        let anyLeft = false;
        for (const [k, v] of Object.entries(prev)) {
          if ((v ?? 0) > curr) {
            next[k as SfxId] = v;
            anyLeft = true;
          }
        }
        return anyLeft ? next : {};
      });
      setClockTick((t) => t + 1);
    }, 250);
    return () => window.clearInterval(id);
  }, [sfxCooldowns]);

  useEffect(() => {
    const dialog = switcherRef.current;
    if (!dialog) return;
    if (switcherOpen) {
      if (!dialog.open) dialog.showModal();
    } else if (dialog.open) {
      dialog.close();
    }
  }, [switcherOpen]);

  useDialogLightDismiss(switcherRef, () => setSwitcherOpen(false));

  const mutateWithBadges = useCallback(
    (mutator: (prev: RoomState) => RoomState, _shouldEvaluateBadges = false) => {
      onMutate(mutator);
    },
    [onMutate],
  );

  const pushUndo = useCallback((item: UndoItem) => {
    setUndoItem(item);
  }, []);

  const handleUndo = useCallback((item: UndoItem) => {
    item.undo();
    setUndoItem(null);
  }, []);

  const dismissUndo = useCallback(() => {
    setUndoItem(null);
  }, []);

  const getSfxCooldownLeft = useCallback(
    (sfxId: SfxId): number => {
      const until = sfxCooldowns[sfxId] ?? 0;
      const diff = until - Date.now();
      return diff > 0 ? Math.ceil(diff / 1000) : 0;
    },
    [sfxCooldowns],
  );

  const triggerSfx = useCallback(
    (sfxId: SfxId, opts?: { force?: boolean; silentIfCooling?: boolean }): boolean => {
      const now = Date.now();
      const cooldownMs = Math.max(1, room.audio.sfxCooldownSec || 3) * 1000;
      const until = sfxCooldowns[sfxId] ?? 0;
      if (until > now) {
        return false;
      }

      if (!opts?.silentIfCooling || opts?.force) {
        haptic([16, 18]);
      }

      // Play subtle local tap blip on phone; full SFX plays on TV audio output.
      audioEngine.unlock();
      audioEngine.playTap();

      setSfxCooldowns((prev) => ({ ...prev, [sfxId]: now + cooldownMs }));

      const meta = SFX_MAP[sfxId];
      const byName = activePlayer?.name ?? 'Phone';
      onMutate((prev) => ({
        ...prev,
        lastSfx: {
          id: uid('sfx'),
          sfxId,
          triggeredBy: byName,
          at: now,
        },
        activeToasts: [
          ...prev.activeToasts.slice(-11),
          {
            id: uid('toast'),
            kind: 'sfx',
            title: meta.shortLabel,
            subtitle: `Triggered by ${byName}`,
            color: meta.color,
            at: now,
          },
        ],
      }));

      return true;
    },
    [room.audio.sfxCooldownSec, sfxCooldowns, activePlayer?.name, onMutate],
  );

  const handleLockInitiative = useCallback(
    (value: number) => {
      if (!activePlayer) return;
      const prevInitiatives = room.initiatives.map((e) => ({ ...e }));
      const prevPhase = room.initiativePhase;

      onMutate((prev) => {
        const exists = prev.initiatives.some((e) => e.ownerId === activePlayer.id);
        const updated = exists
          ? prev.initiatives.map((e) =>
              e.ownerId === activePlayer.id
                ? {
                    ...e,
                    label: activePlayer.name,
                    color: activePlayer.color,
                    value,
                    locked: true,
                  }
                : e,
            )
          : [
              ...prev.initiatives,
              {
                ownerId: activePlayer.id,
                kind: 'player' as const,
                label: activePlayer.name,
                color: activePlayer.color,
                value,
                locked: true,
              },
            ];
        return {
          ...prev,
          initiatives: updated,
        };
      });

      pushUndo({
        id: uid('undo'),
        label: `Initiative locked · ${activePlayer.name}`,
        detail: 'Hidden on TV until flip',
        color: activePlayer.color,
        createdAt: Date.now(),
        undo: () => {
          onMutate((prev) => ({
            ...prev,
            initiatives: prevInitiatives,
            initiativePhase: prevPhase,
          }));
        },
      });
    },
    [activePlayer, room.initiatives, room.initiativePhase, onMutate, pushUndo],
  );

  const handleUnlockInitiative = useCallback(() => {
    if (!activePlayer) return;
    const prevInitiatives = room.initiatives.map((e) => ({ ...e }));

    onMutate((prev) => ({
      ...prev,
      initiatives: prev.initiatives.map((e) =>
        e.ownerId === activePlayer.id ? { ...e, locked: false, value: null } : e,
      ),
    }));

    pushUndo({
      id: uid('undo'),
      label: `Initiative unlocked · ${activePlayer.name}`,
      color: '#94a3b8',
      createdAt: Date.now(),
      undo: () => {
        onMutate((prev) => ({
          ...prev,
          initiatives: prevInitiatives,
        }));
      },
    });
  }, [activePlayer, room.initiatives, onMutate, pushUndo]);

  const openBetsCount = room.bets.filter((b) => b.status === 'open').length;
  const voteOpenDot = room.votePhase === 'open';
  const aliveBossCount = room.bosses.filter((b) => b.hp > 0).length;

  if (!activePlayer) {
    return (
      <div
        data-surface="phone"
        className="fh-ambient-bg flex h-[100dvh] w-full flex-col items-center justify-center gap-4 p-6 text-center text-[var(--fh-text)]"
      >
        <p className="text-sm text-[var(--fh-text-muted)]">No players configured in this room.</p>
        <button
          type="button"
          onClick={onOpenRoster}
          className="min-h-[48px] rounded-xl bg-[var(--fh-accent)] px-5 text-sm font-black text-[var(--fh-accent-ink)]"
        >
          Configure Roster
        </button>
      </div>
    );
  }

  return (
    <div
      data-surface="phone"
      className="fh-ambient-bg fh-safe-x relative flex h-[100dvh] w-full flex-col overflow-hidden text-[var(--fh-text)]"
    >
      {/* Persistent Slim Top Bar */}
      <header className="fh-safe-top flex shrink-0 items-center justify-between gap-1.5 border-b border-[var(--fh-border)] bg-[color-mix(in_srgb,var(--fh-surface)_90%,black)] px-2 pb-1.5 pt-1.5 backdrop-blur-md sm:gap-2 sm:px-2.5">
        <button
          type="button"
          onClick={() => {
            haptic(12);
            setSwitcherOpen(true);
          }}
          aria-label={`Switch active hero (${activePlayer.name})`}
          className="fh-focus-ring flex min-h-[40px] min-w-0 max-w-[50%] items-center gap-1.5 rounded-full border bg-black/35 py-1 pl-1 pr-2 transition-transform active:scale-95 sm:min-h-[42px] sm:gap-2 sm:pl-1.5 sm:pr-2.5"
          style={{ borderColor: `${activePlayer.color}88` }}
        >
          <span
            className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-white/15 bg-black/50 sm:h-7 sm:w-7"
            style={{ boxShadow: `0 0 10px ${activePlayer.color}44` }}
          >
            <ClassCrest iconId={activePlayer.iconId} color={activePlayer.color} size={17} />
          </span>
          <span className="truncate text-xs font-extrabold text-[var(--fh-text-heading)] sm:text-sm">
            {activePlayer.name}
          </span>
          <ChevronDown className="h-3.5 w-3.5 shrink-0 text-[var(--fh-text-muted)]" />
        </button>

        <div className="flex shrink-0 items-center gap-1 sm:gap-1.5">
          <div className="fh-tabular flex min-h-[36px] items-center rounded-full border border-[var(--fh-border)] bg-[var(--fh-surface-2)] px-2 text-[11px] font-black tracking-wide text-[var(--fh-accent-2)] sm:min-h-[38px] sm:px-2.5 sm:text-xs">
            R{room.round}
          </div>

          <button
            type="button"
            onClick={() => {
              haptic(14);
              setBossOpen(true);
            }}
            aria-label="Open Bosses and Foes drawer"
            className="fh-focus-ring relative flex h-[38px] w-[38px] items-center justify-center rounded-full border border-rose-500/45 bg-rose-500/15 text-rose-200 transition-transform active:scale-90 sm:h-[42px] sm:w-[42px]"
          >
            <Skull className="h-[17px] w-[17px] sm:h-[18px] sm:w-[18px]" />
            {aliveBossCount > 0 && (
              <span className="fh-tabular absolute -right-0.5 -top-0.5 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-rose-500 px-1 text-[9px] font-black text-white">
                {aliveBossCount}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => {
              haptic(14);
              setTvOpen(true);
            }}
            aria-label="Open TV Remote Control drawer"
            className="fh-focus-ring flex h-[38px] w-[38px] items-center justify-center rounded-full border border-[var(--fh-accent)] bg-[var(--fh-accent-soft)] text-[var(--fh-accent-2)] transition-transform active:scale-90 sm:h-[42px] sm:w-[42px]"
          >
            <Tv className="h-[17px] w-[17px] sm:h-[18px] sm:w-[18px]" />
          </button>
        </div>
      </header>

      {/* Main Content Area */}
      <main className="fh-scroll flex min-h-0 flex-1 flex-col overflow-y-auto overflow-x-hidden overscroll-contain">
        {tab === 'battle' && (
          <BattleCockpit
            room={room}
            activePlayer={activePlayer}
            onMutate={mutateWithBadges}
            onPushUndo={pushUndo}
            onOpenInitiative={() => setInitOpen(true)}
            onTriggerSfx={triggerSfx}
            getSfxCooldownLeft={getSfxCooldownLeft}
          />
        )}

        {tab === 'stats' && (
          <StatsTab
            room={room}
            activePlayer={activePlayer}
            onMutate={mutateWithBadges}
            onPushUndo={pushUndo}
            onOpenRoster={onOpenRoster}
          />
        )}

        {tab === 'bets' && (
          <BetsTab
            room={room}
            activePlayer={activePlayer}
            onMutate={mutateWithBadges}
            onPushUndo={pushUndo}
          />
        )}

        {tab === 'sfx' && (
          <SfxTab
            room={room}
            onMutate={onMutate}
            onTriggerSfx={triggerSfx}
            getSfxCooldownLeft={getSfxCooldownLeft}
          />
        )}

        {tab === 'outpost' && (
          <OutpostTab
            room={room}
            onMutate={mutateWithBadges}
            onPushUndo={pushUndo}
          />
        )}
      </main>

      {/* 5-second Floating Undo Toast */}
      <UndoToast item={undoItem} onUndo={handleUndo} onDismiss={dismissUndo} />

      {/* Persistent Bottom Navigation Bar (Thumb Zone) */}
      <nav
        aria-label="Phone cockpit navigation"
        className="fh-safe-bottom z-30 grid shrink-0 grid-cols-5 border-t border-[var(--fh-border)] bg-[color-mix(in_srgb,var(--fh-surface)_95%,black)] backdrop-blur-lg"
      >
        {NAV_ITEMS.map((item) => {
          const active = tab === item.id;
          const showDot = item.id === 'bets' && (voteOpenDot || openBetsCount > 0);
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                haptic(10);
                setTab(item.id);
              }}
              aria-current={active ? 'page' : undefined}
              className="fh-focus-ring relative flex min-h-[60px] select-none flex-col items-center justify-center gap-1 px-1 py-1.5 transition-colors active:scale-95"
              style={{
                color: active ? 'var(--fh-accent-2)' : 'var(--fh-text-muted)',
              }}
            >
              {active && (
                <span
                  className="absolute inset-x-3 top-0 h-[3px] rounded-b-full bg-[var(--fh-accent)]"
                  style={{ boxShadow: '0 0 12px var(--fh-accent-glow)' }}
                  aria-hidden="true"
                />
              )}
              <span className="relative">
                {item.icon}
                {showDot && (
                  <span
                    className={`absolute -right-1.5 -top-1 h-2 w-2 rounded-full ${
                      voteOpenDot ? 'bg-amber-400 fh-rune-pulse' : 'bg-purple-400'
                    }`}
                  />
                )}
              </span>
              <span className={`text-[11px] leading-none ${active ? 'font-black' : 'font-semibold'}`}>
                {item.label}
              </span>
            </button>
          );
        })}
      </nav>

      {/* Sheets & Modals */}
      <InitiativePicker
        open={initOpen}
        player={activePlayer}
        entry={myInitEntry}
        onClose={() => setInitOpen(false)}
        onLock={handleLockInitiative}
        onUnlock={handleUnlockInitiative}
      />

      <BossDrawer
        open={bossOpen}
        room={room}
        onClose={() => setBossOpen(false)}
        onMutate={onMutate}
        onPushUndo={pushUndo}
      />

      <RemoteTvDrawer
        open={tvOpen}
        room={room}
        syncMode={syncMode}
        onClose={() => setTvOpen(false)}
        onMutate={onMutate}
        onOpenQr={onOpenQr}
        onSwitchRole={onSwitchRole}
        onLeaveRoom={onLeaveRoom}
      />

      {/* Quick Hero Switcher Dialog */}
      <dialog
        ref={switcherRef}
        aria-labelledby={switcherTitleId}
        onClose={() => setSwitcherOpen(false)}
        className="fh-safe-bottom m-0 mt-auto max-h-[80dvh] w-full max-w-none overflow-y-auto overscroll-contain rounded-t-[28px] border border-b-0 border-[var(--fh-border-strong)] bg-[#0b131d] p-0 text-[var(--fh-text)] shadow-[0_-18px_50px_rgba(0,0,0,0.85)] [&::backdrop]:overflow-hidden [&::backdrop]:overscroll-contain [&::backdrop]:bg-black/75 [&::backdrop]:backdrop-blur-[3px]"
      >
        <div className="mx-auto flex w-full max-w-md flex-col gap-3 px-4 pb-6 pt-2.5">
          <div className="mx-auto h-1.5 w-12 rounded-full bg-white/20" aria-hidden="true" />
          <div className="flex items-center justify-between">
            <h2 id={switcherTitleId} className="fh-display text-base font-bold text-[var(--fh-text-heading)]">
              Select Your Hero
            </h2>
            <button
              type="button"
              onClick={() => setSwitcherOpen(false)}
              aria-label="Close hero switcher"
              className="flex h-10 w-10 items-center justify-center rounded-xl border border-[var(--fh-border)] bg-[var(--fh-surface-2)] text-[var(--fh-text-muted)]"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
          <div className="grid grid-cols-2 gap-2">
            {room.players.map((p) => {
              const selected = p.id === activePlayer.id;
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => {
                    haptic(14);
                    if (p.uid && p.uid !== currentUid && !window.confirm(`${p.name} is claimed by another phone. Take over?`)) return;
                    onSelectPlayer(p.id);
                    onMutate((prev) => ({
                      ...prev,
                      players: prev.players.map((x) =>
                        x.id === p.id ? { ...x, uid: currentUid } : x.uid === currentUid ? { ...x, uid: undefined } : x,
                      ),
                    }));
                    setSwitcherOpen(false);
                  }}
                  className="flex min-h-[68px] flex-col items-start justify-center gap-1 rounded-2xl border p-3 text-left transition-transform active:scale-95"
                  style={{
                    borderColor: selected ? p.color : 'rgba(255,255,255,0.12)',
                    background: selected ? `${p.color}24` : 'rgba(14,23,34,0.9)',
                    boxShadow: selected ? `0 0 18px ${p.color}30` : undefined,
                  }}
                >
                  <div className="flex items-center gap-2">
                    <ClassCrest iconId={p.iconId} color={p.color} size={26} />
                    <span className="truncate text-sm font-black text-[var(--fh-text-heading)]">
                      {p.name}
                    </span>
                  </div>
                  <span className="truncate text-[11px] text-[var(--fh-text-muted)]">
                    {p.classTitle}
                  </span>
                  <span className="text-[10px] font-bold uppercase tracking-wider" style={{ color: p.uid ? (p.uid === currentUid ? '#7ee787' : '#f0b86e') : 'var(--fh-text-muted)' }}>
                    {p.uid ? (p.uid === currentUid ? 'Claimed by you' : 'Claimed') : 'Available'}
                  </span>
                </button>
              );
            })}
          </div>
          <button
            type="button"
            onClick={() => {
              setSwitcherOpen(false);
              onOpenRoster();
            }}
            className="min-h-[46px] w-full rounded-xl border border-[var(--fh-border)] bg-[var(--fh-surface-2)] text-xs font-bold uppercase tracking-wider text-[var(--fh-text-muted)]"
          >
            Edit Party Roster
          </button>
        </div>
      </dialog>
    </div>
  );
}
