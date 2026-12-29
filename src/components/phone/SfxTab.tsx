import React, { useId } from 'react';
import {
  Ban,
  Bell,
  Coins,
  DoorOpen,
  Droplets,
  Drum,
  Flame,
  Hammer,
  Sun,
  Trophy,
  Volume2,
  VolumeX,
  Wind,
  Zap,
} from 'lucide-react';
import type { AmbientId, RoomState, SfxId } from '../../types/room';
import { AMBIENTS, SFX_LIST } from '../../lib/constants';
import { haptic, sliderFillStyle } from './UndoToast';

export interface SfxTabProps {
  room: RoomState;
  onMutate: (mutator: (prev: RoomState) => RoomState) => void;
  onTriggerSfx: (sfxId: SfxId, opts?: { force?: boolean; silentIfCooling?: boolean }) => boolean;
  getSfxCooldownLeft: (sfxId: SfxId) => number;
}

function getSfxIcon(name: string): React.JSX.Element {
  switch (name) {
    case 'zap':
      return <Zap className="h-6 w-6" />;
    case 'ban':
      return <Ban className="h-6 w-6" />;
    case 'door-open':
      return <DoorOpen className="h-6 w-6" />;
    case 'coins':
      return <Coins className="h-6 w-6" />;
    case 'bell':
      return <Bell className="h-6 w-6" />;
    case 'flame':
      return <Flame className="h-6 w-6" />;
    case 'hammer':
      return <Hammer className="h-6 w-6" />;
    case 'trophy':
      return <Trophy className="h-6 w-6" />;
    default:
      return <Volume2 className="h-6 w-6" />;
  }
}

function getAmbientIcon(name: string): React.JSX.Element {
  switch (name) {
    case 'wind':
      return <Wind className="h-4 w-4" />;
    case 'flame':
      return <Flame className="h-4 w-4" />;
    case 'droplets':
      return <Droplets className="h-4 w-4" />;
    case 'drum':
      return <Drum className="h-4 w-4" />;
    case 'sun':
      return <Sun className="h-4 w-4" />;
    default:
      return <Volume2 className="h-4 w-4" />;
  }
}

export function SfxTab({
  room,
  onMutate,
  onTriggerSfx,
  getSfxCooldownLeft,
}: SfxTabProps): React.JSX.Element {
  const masterId = useId();
  const sfxVolId = useId();
  const { audio } = room;

  const setAudio = (patch: Partial<RoomState['audio']>) => {
    onMutate((prev) => ({
      ...prev,
      audio: {
        ...prev.audio,
        ...patch,
      },
    }));
  };

  const setAmbientVol = (id: AmbientId, value: number) => {
    onMutate((prev) => ({
      ...prev,
      audio: {
        ...prev.audio,
        ambientVolumes: {
          ...prev.audio.ambientVolumes,
          [id]: value,
        },
      },
    }));
  };

  return (
    <div className="fh-scroll fh-bottom-nav-pad min-h-0 flex-1 overflow-y-auto px-3 pt-2">
      <div className="mx-auto flex w-full max-w-lg flex-col gap-3">
        {/* Header */}
        <div className="flex items-center justify-between">
          <div>
            <h2 className="fh-display text-lg font-bold text-[var(--fh-text-heading)]">
              TV Soundboard
            </h2>
            <p className="text-xs text-[var(--fh-text-muted)]">
              Instant remote SFX &amp; ambient mixer for the TV
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              haptic(14);
              setAudio({ muted: !audio.muted });
            }}
            aria-pressed={audio.muted}
            className={`fh-focus-ring flex min-h-[44px] items-center gap-1.5 rounded-xl border px-3 text-xs font-extrabold uppercase tracking-wider active:scale-95 ${
              audio.muted
                ? 'border-rose-400 bg-rose-500/20 text-rose-200'
                : 'border-[var(--fh-accent)] bg-[var(--fh-accent-soft)] text-[var(--fh-accent-2)]'
            }`}
          >
            {audio.muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
            {audio.muted ? 'Muted' : 'Live'}
          </button>
        </div>

        {/* 2×4 Jumbo SFX Soundboard */}
        <div className="grid grid-cols-2 gap-2">
          {SFX_LIST.map((sfx) => {
            const cool = getSfxCooldownLeft(sfx.id);
            const cooling = cool > 0;
            const cooldownMax = Math.max(1, audio.sfxCooldownSec || 3);
            const coolPct = cooling ? Math.min(100, (cool / cooldownMax) * 100) : 0;

            return (
              <button
                key={sfx.id}
                type="button"
                disabled={cooling}
                onClick={() => onTriggerSfx(sfx.id, { force: true })}
                className="fh-focus-ring relative flex min-h-[82px] select-none flex-col items-start justify-between overflow-hidden rounded-2xl border p-3 text-left transition-transform active:scale-95 disabled:opacity-75"
                style={{
                  borderColor: cooling ? 'rgba(255,255,255,0.14)' : `${sfx.color}80`,
                  background: `linear-gradient(155deg, ${sfx.color}2a 0%, rgba(14,23,34,0.96) 72%)`,
                  boxShadow: cooling ? undefined : `0 6px 16px rgba(0,0,0,0.35), 0 0 14px ${sfx.color}26`,
                }}
              >
                <div className="flex w-full items-center justify-between">
                  <span style={{ color: sfx.color }}>{getSfxIcon(sfx.icon)}</span>
                  {cooling && (
                    <span className="fh-tabular rounded-full bg-black/55 px-2 py-0.5 text-xs font-black text-white ring-1 ring-white/20">
                      {cool}s
                    </span>
                  )}
                </div>

                <div>
                  <div className="fh-display text-sm font-black leading-tight text-white">
                    {sfx.label}
                  </div>
                  <div className="line-clamp-1 text-[10px] text-white/65">
                    {sfx.description}
                  </div>
                </div>

                {cooling && (
                  <div className="absolute inset-x-0 bottom-0 h-1 bg-black/40">
                    <div
                      className="h-full transition-all duration-200"
                      style={{
                        width: `${coolPct}%`,
                        backgroundColor: sfx.color,
                      }}
                    />
                  </div>
                )}
              </button>
            );
          })}
        </div>

        {/* Master & SFX Volume */}
        <div className="flex flex-col gap-2 rounded-2xl border border-[var(--fh-border)] bg-[var(--fh-surface)] p-3">
          <h3 className="fh-display text-sm font-bold text-[var(--fh-text-heading)]">
            TV Audio Levels
          </h3>

          <div>
            <div className="flex items-center justify-between text-xs font-semibold text-[var(--fh-text-muted)]">
              <label htmlFor={masterId}>Master Volume</label>
              <span className="fh-tabular font-black text-[var(--fh-accent-2)]">
                {Math.round(audio.masterVolume * 100)}%
              </span>
            </div>
            <input
              id={masterId}
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={audio.masterVolume}
              aria-valuetext={`${Math.round(audio.masterVolume * 100)}%`}
              onChange={(e) => setAudio({ masterVolume: Number(e.target.value) })}
              className="fh-slider"
              style={sliderFillStyle(audio.masterVolume, 0, 1)}
            />
          </div>

          <div>
            <div className="flex items-center justify-between text-xs font-semibold text-[var(--fh-text-muted)]">
              <label htmlFor={sfxVolId}>SFX Punch</label>
              <span className="fh-tabular font-black text-amber-300">
                {Math.round(audio.sfxVolume * 100)}%
              </span>
            </div>
            <input
              id={sfxVolId}
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={audio.sfxVolume}
              aria-valuetext={`${Math.round(audio.sfxVolume * 100)}%`}
              onChange={(e) => setAudio({ sfxVolume: Number(e.target.value) })}
              className="fh-slider"
              style={sliderFillStyle(audio.sfxVolume, 0, 1, '#f59e0b')}
            />
          </div>
        </div>

        {/* 5 Ambient Mixer Sliders */}
        <div className="flex flex-col gap-2 rounded-2xl border border-[var(--fh-border)] bg-[var(--fh-surface)] p-3">
          <h3 className="fh-display text-sm font-bold text-[var(--fh-text-heading)]">
            Ambient Soundscapes
          </h3>
          {AMBIENTS.map((amb) => {
            const val = audio.ambientVolumes[amb.id] ?? 0;
            return (
              <div key={amb.id} className="rounded-xl border border-white/5 bg-black/20 px-3 pt-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="flex items-center gap-1.5 font-bold text-[var(--fh-text-heading)]">
                    <span style={{ color: amb.color }}>{getAmbientIcon(amb.icon)}</span>
                    {amb.label}
                  </span>
                  <span className="fh-tabular font-black" style={{ color: amb.color }}>
                    {Math.round(val * 100)}%
                  </span>
                </div>
                <input
                  type="range"
                  aria-label={`${amb.label} volume`}
                  aria-valuetext={`${Math.round(val * 100)}%`}
                  min={0}
                  max={1}
                  step={0.05}
                  value={val}
                  onChange={(e) => setAmbientVol(amb.id, Number(e.target.value))}
                  className="fh-slider"
                  style={sliderFillStyle(val, 0, 1, amb.color)}
                />
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
