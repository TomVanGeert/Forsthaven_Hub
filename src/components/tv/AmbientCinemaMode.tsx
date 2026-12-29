import React, { useId, useMemo, useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import {
  Droplets,
  Drum,
  Flame,
  SlidersHorizontal,
  Snowflake,
  Sun,
  Wind,
  X,
} from 'lucide-react';
import type { AmbientId, AudioSettings, ElementId, RoomState } from '../../types/room';
import { AMBIENTS, ELEMENTS, cycleElementState } from '../../lib/constants';
import { ElementRune, FrosthavenCrest } from '../Icons';

export interface AmbientCinemaModeProps {
  room: RoomState;
  onMutate: (mutator: (prev: RoomState) => RoomState) => void;
  onOpenQr: () => void;
  onUnlockAudio: () => void;
}

const AMBIENT_ICON_MAP: Record<AmbientId, React.ComponentType<{ className?: string }>> = {
  blizzard: Wind,
  hearth: Flame,
  cavern: Droplets,
  war_drums: Drum,
  meadow: Sun,
};

export const AmbientCinemaMode: React.FC<AmbientCinemaModeProps> = ({
  room,
  onMutate,
  onOpenQr,
  onUnlockAudio,
}) => {
  const [mixerOpen, setMixerOpen] = useState(false);
  const mixerId = useId();

  const joinUrl = useMemo(() => {
    if (typeof window === 'undefined') {
      return `#/room/${encodeURIComponent(room.roomCode)}?role=phone`;
    }
    return `${window.location.origin}${window.location.pathname}#/room/${room.roomCode}?role=phone`;
  }, [room.roomCode]);

  const handleCycleElement = (elId: ElementId) => {
    onMutate((prev) => ({
      ...prev,
      elements: {
        ...prev.elements,
        [elId]: cycleElementState(prev.elements[elId] ?? 'inert'),
      },
    }));
  };

  const handleAmbientVolume = (id: AmbientId, value: number) => {
    onUnlockAudio();
    onMutate((prev) => {
      const nextAudio: AudioSettings = {
        ...prev.audio,
        ambientVolumes: {
          ...prev.audio.ambientVolumes,
          [id]: value,
        },
      };
      return { ...prev, audio: nextAudio };
    });
  };

  const isCartography = room.theme === 'cartography';

  return (
    <div className="relative flex h-dvh w-full flex-col items-center justify-center overflow-hidden px-6 pb-20 pt-10">
      {/* Subtle radial crest halo */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute left-1/2 top-1/2 h-[32rem] w-[32rem] -translate-x-1/2 -translate-y-1/2 rounded-full blur-3xl"
        style={{
          background:
            room.outpost.season === 'winter'
              ? 'radial-gradient(circle, var(--fh-accent-glow) 0%, transparent 68%)'
              : 'radial-gradient(circle, rgba(245, 158, 11, 0.24) 0%, transparent 68%)',
          opacity: isCartography ? 0.5 : 0.72,
        }}
      />

      {/* Top-left metadata & ambient mix toggle (leaving top-right clean for QR card) */}
      <div className="absolute left-6 top-6 z-20 flex flex-wrap items-center gap-2.5">
        <div
          className="fh-panel-sm flex items-center gap-2.5 px-3.5 py-2 backdrop-blur-md"
          style={{ backgroundColor: 'var(--fh-surface-glass)' }}
        >
          {room.outpost.season === 'winter' ? (
            <Snowflake className="h-4 w-4 text-sky-400" aria-hidden="true" />
          ) : (
            <Sun className="h-4 w-4 text-amber-400" aria-hidden="true" />
          )}
          <span
            className="text-xs font-bold uppercase tracking-[0.2em]"
            style={{ color: 'var(--fh-text-muted)' }}
          >
            {room.outpost.season} &middot; Week{' '}
            <span className="fh-tabular" style={{ color: 'var(--fh-text-heading)' }}>
              {room.outpost.week}
            </span>
          </span>
        </div>

        <button
          type="button"
          onClick={() => setMixerOpen((v) => !v)}
          aria-expanded={mixerOpen}
          aria-controls={mixerId}
          className="fh-panel-sm fh-focus-ring flex items-center gap-2 px-3.5 py-2 text-xs font-bold uppercase tracking-[0.16em] backdrop-blur-md transition-transform hover:scale-[1.03]"
          style={{
            backgroundColor: 'var(--fh-surface-glass)',
            color: mixerOpen ? 'var(--fh-accent)' : 'var(--fh-text)',
            borderColor: mixerOpen ? 'var(--fh-accent)' : 'var(--fh-border)',
          }}
        >
          <SlidersHorizontal className="h-4 w-4" aria-hidden="true" />
          <span>Ambient Mix</span>
        </button>
      </div>

      {/* Quick ambient mixer overlay (wrapped so .fh-panel doesn't override absolute) */}
      {mixerOpen && (
        <div className="absolute left-6 top-20 z-30 w-[min(22rem,calc(100vw-3rem))]">
          <div
            id={mixerId}
            role="region"
            aria-label="Cinema ambient mixer"
            className="fh-panel fh-toast-in p-4 backdrop-blur-xl"
            style={{ backgroundColor: 'var(--fh-surface-glass)' }}
          >
            <div className="mb-3 flex items-center justify-between">
              <span
                className="fh-display text-sm font-bold uppercase tracking-wider"
                style={{ color: 'var(--fh-text-heading)' }}
              >
                Ambient Atmosphere
              </span>
              <button
                type="button"
                onClick={() => setMixerOpen(false)}
                aria-label="Close ambient mixer"
                className="fh-focus-ring flex h-7 w-7 items-center justify-center rounded border"
                style={{
                  borderColor: 'var(--fh-border)',
                  color: 'var(--fh-text-muted)',
                }}
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
            <div className="flex flex-col gap-2">
              {AMBIENTS.map((amb) => {
                const Icon = AMBIENT_ICON_MAP[amb.id];
                const value = room.audio.ambientVolumes[amb.id] ?? 0;
                const inputId = `${mixerId}-${amb.id}`;
                return (
                  <div key={amb.id} className="rounded-lg px-2 py-1">
                    <div className="flex items-center justify-between text-xs font-medium">
                      <label
                        htmlFor={inputId}
                        className="flex items-center gap-1.5"
                        style={{ color: 'var(--fh-text)' }}
                      >
                        <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                        {amb.label}
                      </label>
                      <span className="fh-tabular" style={{ color: amb.color }}>
                        {Math.round(value * 100)}%
                      </span>
                    </div>
                    <input
                      id={inputId}
                      type="range"
                      min={0}
                      max={1}
                      step={0.05}
                      value={value}
                      aria-valuetext={`${Math.round(value * 100)} percent`}
                      style={
                        {
                          '--control-value': String(value),
                          '--attr-min': '0',
                          '--attr-max': '1',
                          '--slider-track-size': '0.5rem',
                          '--slider-thumb-size': '1.2rem',
                          '--slider-fill-color': amb.color,
                          '--slider-thumb-color': amb.color,
                          height: '1.8rem',
                        } as React.CSSProperties
                      }
                      onChange={(e) => handleAmbientVolume(amb.id, Number(e.target.value))}
                      className="fh-slider"
                    />
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Compact QR Corner Card anchored top-right (clear of elements & dock) */}
      <div className="absolute right-6 top-6 z-20 hidden md:block">
        <button
          type="button"
          onClick={onOpenQr}
          aria-label={`Open full QR code for room ${room.roomCode}`}
          className="fh-panel-sm fh-focus-ring flex items-center gap-3 p-2.5 text-left backdrop-blur-md transition-transform hover:scale-[1.03]"
          style={{ backgroundColor: 'var(--fh-surface-glass)' }}
        >
          <div className="rounded-md bg-white p-1.5 shadow-sm">
            <QRCodeSVG
              value={joinUrl}
              size={52}
              level="M"
              fgColor="#07111a"
              bgColor="#ffffff"
            />
          </div>
          <div className="pr-1">
            <div
              className="text-[0.58rem] font-bold uppercase tracking-[0.2em]"
              style={{ color: 'var(--fh-text-muted)' }}
            >
              Scan to Join
            </div>
            <div
              className="fh-display fh-tabular mt-0.5 text-base font-black tracking-[0.12em]"
              style={{ color: 'var(--fh-text-heading)' }}
            >
              {room.roomCode}
            </div>
          </div>
        </button>
      </div>

      {/* Hero Centerpiece */}
      <div className="relative z-10 flex max-w-5xl flex-col items-center text-center">
        <div
          className="fh-rune-pulse rounded-full p-2"
          style={{
            background:
              'radial-gradient(circle, var(--fh-accent-soft) 0%, transparent 72%)',
          }}
        >
          <FrosthavenCrest className="h-24 w-24 sm:h-28 sm:w-28 md:h-32 md:w-32" />
        </div>

        <p
          className="mt-3 text-xs font-bold uppercase tracking-[0.38em] sm:text-sm"
          style={{ color: 'var(--fh-accent)' }}
        >
          Frosthaven &middot; Scenario{' '}
          <span className="fh-tabular">{room.scenarioNumber}</span>
        </p>

        <h1
          className="fh-display fh-text-glow mt-1.5 text-3xl font-black uppercase leading-tight tracking-[0.08em] sm:text-5xl md:text-6xl"
          style={{ color: 'var(--fh-text-heading)' }}
        >
          {room.scenarioTitle || 'Frozen Frontier'}
        </h1>

        <div
          className="my-3.5 h-px w-52 sm:w-72"
          style={{
            background:
              'linear-gradient(90deg, transparent 0%, var(--fh-border-strong) 50%, transparent 100%)',
          }}
        />

        {/* Large Round Badge */}
        <div
          className="fh-panel-sm fh-panel-accent flex items-baseline gap-3 px-6 py-2 backdrop-blur-md"
          style={{ backgroundColor: 'var(--fh-surface-glass)' }}
        >
          <span
            className="text-xs font-bold uppercase tracking-[0.28em]"
            style={{ color: 'var(--fh-text-muted)' }}
          >
            Round
          </span>
          <span
            className="fh-display fh-tabular text-4xl font-black leading-none sm:text-5xl"
            style={{ color: 'var(--fh-text-heading)' }}
          >
            {room.round}
          </span>
        </div>

        {/* Floating 6 Elements Strip */}
        <div
          className="mt-5 flex flex-wrap items-center justify-center gap-3 sm:gap-5"
          role="group"
          aria-label="Active elemental infusions"
        >
          {ELEMENTS.map((el) => {
            const state = room.elements[el.id] ?? 'inert';
            return (
              <button
                key={el.id}
                type="button"
                onClick={() => handleCycleElement(el.id)}
                title={`${el.label}: ${state} (click to cycle)`}
                className="fh-focus-ring group flex flex-col items-center gap-1 rounded-xl p-1.5 transition-transform hover:scale-110"
              >
                <div
                  className="transition-opacity"
                  style={{ opacity: state === 'inert' ? 0.58 : 1 }}
                >
                  <ElementRune element={el.id} state={state} size={48} />
                </div>
                <span
                  className="text-[0.65rem] font-bold uppercase tracking-[0.18em]"
                  style={{
                    color: state === 'inert' ? 'var(--fh-text-muted)' : el.color,
                  }}
                >
                  {el.label}
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};
