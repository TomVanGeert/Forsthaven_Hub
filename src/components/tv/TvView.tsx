import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Cloud, Volume2, Wifi } from 'lucide-react';
import type { AudioSettings, RoomState, TVModeId, TVThemeId } from '../../types/room';
import { audioEngine } from '../../lib/audio';
import { AtmosphereCanvas } from '../AtmosphereCanvas';
import { CombatWarRoom } from './CombatWarRoom';
import { BossFocusMode } from './BossFocusMode';
import { OutpostHearthMode } from './OutpostHearthMode';
import { AmbientCinemaMode } from './AmbientCinemaMode';
import { ShowdownStage } from './ShowdownStage';
import { TvDock } from './TvDock';
import { TvToasts } from './TvToasts';

export interface TvViewProps {
  room: RoomState;
  syncMode: 'cloud' | 'local';
  currentUid: string;
  onMutate: (mutator: (prev: RoomState) => RoomState) => void;
  onOpenQr: () => void;
  onOpenRoster: () => void;
  onSwitchRole: (role: 'phone') => void;
  onLeaveRoom: () => void;
  onExportJson: () => void;
}

export function TvView({
  room,
  syncMode,
  onMutate,
  onOpenQr,
  onOpenRoster,
  onSwitchRole,
  onLeaveRoom,
  onExportJson,
}: TvViewProps): React.JSX.Element {
  const [audioUnlocked, setAudioUnlocked] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [overriddenShowdownAt, setOverriddenShowdownAt] = useState<number | null>(null);
  const [endRecapNote, setEndRecapNote] = useState('');

  const initialSfxSeenRef = useRef(false);
  const lastSfxIdRef = useRef<string | null>(null);
  const lastSfxPlayedAtRef = useRef<Map<string, number>>(new Map());
  const initialShowdownSeenRef = useRef(false);
  const lastShowdownKeyRef = useRef<string>('');

  const handleUnlockAudio = useCallback(() => {
    audioEngine.unlock();
    audioEngine.setSettings(room.audio);
    setAudioUnlocked(true);
  }, [room.audio]);

  // Keep Web Audio settings synced with room.audio
  useEffect(() => {
    audioEngine.setSettings(room.audio);
  }, [room.audio]);

  // Unlock audio cleanly on first user gesture anywhere on the TV screen
  useEffect(() => {
    if (audioUnlocked) return;
    const onGesture = () => {
      audioEngine.unlock();
      audioEngine.setSettings(room.audio);
      setAudioUnlocked(true);
    };
    window.addEventListener('pointerdown', onGesture, { once: true, passive: true });
    window.addEventListener('keydown', onGesture, { once: true });
    return () => {
      window.removeEventListener('pointerdown', onGesture);
      window.removeEventListener('keydown', onGesture);
    };
  }, [audioUnlocked, room.audio]);

  // Watch lastSfx.id (skipping initial mount so reload doesn't blast sound) & enforce cooldown
  useEffect(() => {
    const sfxId = room.lastSfx?.id ?? null;
    if (!initialSfxSeenRef.current) {
      initialSfxSeenRef.current = true;
      lastSfxIdRef.current = sfxId;
      return;
    }
    if (sfxId && sfxId !== lastSfxIdRef.current && room.lastSfx) {
      lastSfxIdRef.current = sfxId;
      const cooldownMs = Math.max(0, room.audio.sfxCooldownSec) * 1000;
      const now = Date.now();
      const prevPlayed = lastSfxPlayedAtRef.current.get(room.lastSfx.sfxId) ?? 0;
      if (cooldownMs > 0 && now - prevPlayed < cooldownMs) {
        return;
      }
      lastSfxPlayedAtRef.current.set(room.lastSfx.sfxId, now);
      audioEngine.playSfx(room.lastSfx.sfxId);
    }
  }, [room.lastSfx, room.audio.sfxCooldownSec]);

  // Play victory chord when entering scenario_complete (skipping initial mount)
  useEffect(() => {
    const key = `${room.showdown.kind}:${room.showdown.startedAt}`;
    if (!initialShowdownSeenRef.current) {
      initialShowdownSeenRef.current = true;
      lastShowdownKeyRef.current = key;
      return;
    }
    if (key !== lastShowdownKeyRef.current) {
      lastShowdownKeyRef.current = key;
      if (room.showdown.kind === 'scenario_complete') {
        audioEngine.playVictoryChord();
      }
    }
  }, [room.showdown.kind, room.showdown.startedAt]);

  // Track fullscreen status
  useEffect(() => {
    const onChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener('fullscreenchange', onChange);
    return () => document.removeEventListener('fullscreenchange', onChange);
  }, []);

  const handleToggleFullscreen = useCallback(() => {
    if (typeof document === 'undefined') return;
    if (document.fullscreenElement) {
      void document.exitFullscreen?.().catch(() => {});
    } else {
      void document.documentElement.requestFullscreen?.().catch(() => {});
    }
  }, []);

  const handleChangeMode = useCallback(
    (mode: TVModeId) => {
      if (room.showdown.kind !== 'none' && mode !== 'showdown') {
        setOverriddenShowdownAt(room.showdown.startedAt);
      } else if (mode === 'showdown') {
        setOverriddenShowdownAt(null);
      }
      onMutate((prev) => ({ ...prev, tvMode: mode }));
    },
    [onMutate, room.showdown.kind, room.showdown.startedAt],
  );

  const handleChangeTheme = useCallback(
    (theme: TVThemeId) => {
      onMutate((prev) => ({ ...prev, theme }));
    },
    [onMutate],
  );

  const handleToggleSeason = useCallback(() => {
    onMutate((prev) => ({
      ...prev,
      outpost: {
        ...prev.outpost,
        season: prev.outpost.season === 'winter' ? 'summer' : 'winter',
      },
    }));
  }, [onMutate]);

  const handleUpdateAudio = useCallback(
    (patch: Partial<AudioSettings>) => {
      onMutate((prev) => ({
        ...prev,
        audio: {
          ...prev.audio,
          ...patch,
          ambientVolumes: patch.ambientVolumes ?? prev.audio.ambientVolumes,
        },
      }));
    },
    [onMutate],
  );

  const handleToggleAutoSwitch = useCallback(() => {
    onMutate((prev) => ({ ...prev, autoSwitchModes: !prev.autoSwitchModes }));
  }, [onMutate]);

  const handleDismissShowdown = useCallback(() => {
    setOverriddenShowdownAt(null);
    onMutate((prev) => ({
      ...prev,
      tvMode: 'combat',
      showdown: { kind: 'none', startedAt: Date.now() },
    }));
  }, [onMutate]);

  // Effective TV Mode: auto-show ShowdownStage when showdown is active unless manually overridden
  const showAutoShowdown =
    room.autoSwitchModes &&
    room.showdown.kind !== 'none' &&
    overriddenShowdownAt !== room.showdown.startedAt;

  const effectiveMode: TVModeId = showAutoShowdown ? 'showdown' : room.tvMode;

  const isCinema = effectiveMode === 'cinema';

  return (
    <div
      className={`fh-ambient-bg relative w-full ${
        isCinema ? 'h-dvh overflow-hidden' : 'min-h-dvh overflow-x-hidden'
      }`}
      style={{ color: 'var(--fh-text)' }}
    >
      {/* Dynamic Weather & Ambient Canvas */}
      <AtmosphereCanvas
        season={room.outpost.season}
        theme={room.theme}
        intensity={isCinema ? 1.35 : 0.9}
      />

      {/* Subtle sync badge tucked bottom-left (wrapped outside .fh-panel-sm so position:fixed wins) */}
      <div className="pointer-events-none fixed bottom-4 left-4 z-30 hidden lg:block">
        <div
          className="fh-panel-sm flex items-center gap-1.5 px-2.5 py-1.5 text-[0.6rem] font-bold uppercase tracking-[0.14em] opacity-75 backdrop-blur-md"
          style={{
            backgroundColor: 'var(--fh-surface-glass)',
            color: 'var(--fh-text-muted)',
          }}
        >
          {syncMode === 'cloud' ? (
            <Cloud className="h-3 w-3" style={{ color: 'var(--fh-success)' }} />
          ) : (
            <Wifi className="h-3 w-3" style={{ color: 'var(--fh-accent)' }} />
          )}
          <span>{syncMode === 'cloud' ? 'Cloud Sync' : 'Local Sync'}</span>
        </div>
      </div>

      {/* Compact audio unlock chip tucked bottom-right until first interaction */}
      {!audioUnlocked && (
        <div className="fixed bottom-4 right-4 z-30">
          <button
            type="button"
            onClick={handleUnlockAudio}
            className="fh-panel-sm fh-focus-ring fh-rune-pulse flex items-center gap-1.5 px-3 py-1.5 text-[0.65rem] font-bold uppercase tracking-wider backdrop-blur-md"
            style={{
              backgroundColor: 'var(--fh-surface-glass)',
              borderColor: 'var(--fh-accent)',
              color: 'var(--fh-text-heading)',
            }}
          >
            <Volume2 className="h-3.5 w-3.5" style={{ color: 'var(--fh-accent)' }} />
            <span>Enable Audio</span>
          </button>
        </div>
      )}

      {/* Active TV Viewing Mode */}
      <main className={`relative z-10 w-full ${isCinema ? 'h-dvh overflow-hidden' : 'min-h-dvh'}`}>
        {effectiveMode === 'combat' && (
          <CombatWarRoom
            room={room}
            onMutate={onMutate}
            onSwitchMode={handleChangeMode}
            onOpenQr={onOpenQr}
            onEndScenarioRecap={setEndRecapNote}
          />
        )}
        {effectiveMode === 'boss' && (
          <BossFocusMode room={room} onMutate={onMutate} />
        )}
        {effectiveMode === 'outpost' && (
          <OutpostHearthMode room={room} onMutate={onMutate} />
        )}
        {effectiveMode === 'cinema' && (
          <AmbientCinemaMode
            room={room}
            onMutate={onMutate}
            onOpenQr={onOpenQr}
            onUnlockAudio={handleUnlockAudio}
          />
        )}
        {effectiveMode === 'showdown' && (
          <ShowdownStage
            room={room}
            onMutate={onMutate}
            onSwitchMode={handleChangeMode}
            onDismissShowdown={handleDismissShowdown}
            onUnlockAudio={handleUnlockAudio}
            initialRecapNote={endRecapNote}
            onClearRecapNote={() => setEndRecapNote('')}
          />
        )}
      </main>

      {/* Corner Toast Stack */}
      <TvToasts toasts={room.activeToasts} />

      {/* Auto-Hiding Floating TV Dock */}
      <TvDock
        activeMode={effectiveMode}
        activeTheme={room.theme}
        season={room.outpost.season}
        audio={room.audio}
        audioUnlocked={audioUnlocked}
        autoSwitchModes={room.autoSwitchModes}
        isFullscreen={isFullscreen}
        onUnlockAudio={handleUnlockAudio}
        onChangeMode={handleChangeMode}
        onChangeTheme={handleChangeTheme}
        onToggleSeason={handleToggleSeason}
        onUpdateAudio={handleUpdateAudio}
        onToggleAutoSwitch={handleToggleAutoSwitch}
        onOpenQr={onOpenQr}
        onOpenRoster={onOpenRoster}
        onToggleFullscreen={handleToggleFullscreen}
        onExportJson={onExportJson}
        onSwitchToPhone={() => onSwitchRole('phone')}
        onLeaveRoom={onLeaveRoom}
      />
    </div>
  );
}
