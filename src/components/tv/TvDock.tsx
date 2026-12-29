import React, { useCallback, useEffect, useId, useRef, useState } from 'react';
import {
  Castle,
  Download,
  Droplets,
  Drum,
  Flame,
  LogOut,
  Maximize2,
  Minimize2,
  QrCode,
  Skull,
  SlidersHorizontal,
  Smartphone,
  Snowflake,
  Sparkles,
  Sun,
  Swords,
  Trophy,
  Users,
  Volume2,
  VolumeX,
  Wind,
  X,
} from 'lucide-react';
import type { AmbientId, AudioSettings, Season, TVModeId, TVThemeId } from '../../types/room';
import { AMBIENTS, THEMES, TV_MODES } from '../../lib/constants';

export interface TvDockProps {
  activeMode: TVModeId;
  activeTheme: TVThemeId;
  season: Season;
  audio: AudioSettings;
  audioUnlocked: boolean;
  autoSwitchModes: boolean;
  isFullscreen: boolean;
  onUnlockAudio: () => void;
  onChangeMode: (mode: TVModeId) => void;
  onChangeTheme: (theme: TVThemeId) => void;
  onToggleSeason: () => void;
  onUpdateAudio: (patch: Partial<AudioSettings>) => void;
  onToggleAutoSwitch: () => void;
  onOpenQr: () => void;
  onOpenRoster: () => void;
  onToggleFullscreen: () => void;
  onExportJson: () => void;
  onSwitchToPhone: () => void;
  onLeaveRoom: () => void;
}

const MODE_ICON_MAP: Record<TVModeId, React.ComponentType<{ className?: string }>> = {
  combat: Swords,
  boss: Skull,
  outpost: Castle,
  cinema: Sparkles,
  showdown: Trophy,
};

const AMBIENT_ICON_MAP: Record<AmbientId, React.ComponentType<{ className?: string }>> = {
  blizzard: Wind,
  hearth: Flame,
  cavern: Droplets,
  war_drums: Drum,
  meadow: Sun,
};

const IDLE_HIDE_MS = 3500;

function sliderStyle(value: number, min = 0, max = 1): React.CSSProperties {
  return {
    '--control-value': String(value),
    '--attr-min': String(min),
    '--attr-max': String(max),
    '--slider-track-size': '0.55rem',
    '--slider-thumb-size': '1.35rem',
    height: '2rem',
  } as React.CSSProperties;
}

export const TvDock: React.FC<TvDockProps> = ({
  activeMode,
  activeTheme,
  season,
  audio,
  audioUnlocked,
  autoSwitchModes,
  isFullscreen,
  onUnlockAudio,
  onChangeMode,
  onChangeTheme,
  onToggleSeason,
  onUpdateAudio,
  onToggleAutoSwitch,
  onOpenQr,
  onOpenRoster,
  onToggleFullscreen,
  onExportJson,
  onSwitchToPhone,
  onLeaveRoom,
}) => {
  const [visible, setVisible] = useState(true);
  const [hovering, setHovering] = useState(false);
  const [focusedWithin, setFocusedWithin] = useState(false);
  const [mixerOpen, setMixerOpen] = useState(false);
  const [confirmLeave, setConfirmLeave] = useState(false);
  const hideTimerRef = useRef<number | null>(null);
  const leaveTimerRef = useRef<number | null>(null);
  const mixerId = useId();

  const clearHideTimer = useCallback(() => {
    if (hideTimerRef.current !== null) {
      window.clearTimeout(hideTimerRef.current);
      hideTimerRef.current = null;
    }
  }, []);

  const revealDock = useCallback(() => {
    setVisible(true);
    clearHideTimer();
    if (!hovering && !focusedWithin && !mixerOpen) {
      hideTimerRef.current = window.setTimeout(() => {
        setVisible(false);
        setConfirmLeave(false);
      }, IDLE_HIDE_MS);
    }
  }, [clearHideTimer, hovering, focusedWithin, mixerOpen]);

  // Schedule initial auto-hide and update whenever hold conditions change
  useEffect(() => {
    if (hovering || focusedWithin || mixerOpen) {
      setVisible(true);
      clearHideTimer();
      return;
    }
    clearHideTimer();
    hideTimerRef.current = window.setTimeout(() => {
      setVisible(false);
      setConfirmLeave(false);
    }, IDLE_HIDE_MS);
    return clearHideTimer;
  }, [hovering, focusedWithin, mixerOpen, clearHideTimer]);

  // Global mouse/touch/keyboard wake triggers
  useEffect(() => {
    const onActivity = () => revealDock();
    window.addEventListener('pointermove', onActivity, { passive: true });
    window.addEventListener('keydown', onActivity);
    window.addEventListener('touchstart', onActivity, { passive: true });
    return () => {
      window.removeEventListener('pointermove', onActivity);
      window.removeEventListener('keydown', onActivity);
      window.removeEventListener('touchstart', onActivity);
    };
  }, [revealDock]);

  useEffect(() => {
    return () => {
      clearHideTimer();
      if (leaveTimerRef.current !== null) {
        window.clearTimeout(leaveTimerRef.current);
      }
    };
  }, [clearHideTimer]);

  const handleLeaveClick = () => {
    if (!confirmLeave) {
      setConfirmLeave(true);
      if (leaveTimerRef.current !== null) window.clearTimeout(leaveTimerRef.current);
      leaveTimerRef.current = window.setTimeout(() => setConfirmLeave(false), 4000);
      return;
    }
    setConfirmLeave(false);
    onLeaveRoom();
  };

  const handleAmbientChange = (id: AmbientId, value: number) => {
    onUnlockAudio();
    onUpdateAudio({
      ambientVolumes: {
        ...audio.ambientVolumes,
        [id]: value,
      },
    });
  };

  const isOpen = visible || hovering || focusedWithin || mixerOpen;

  return (
    <>
      {/* Subtle bottom hover/tap wake zone when dock is hidden */}
      <div
        aria-hidden="true"
        onPointerEnter={() => revealDock()}
        onPointerDown={() => revealDock()}
        className="fixed inset-x-0 bottom-0 z-30 h-6"
      />

      <div
        className="pointer-events-none fixed inset-x-0 bottom-4 z-40 flex flex-col items-center gap-3 px-4 transition-all duration-300"
        style={{
          opacity: isOpen ? 1 : 0,
          transform: isOpen ? 'translateY(0)' : 'translateY(1.25rem)',
        }}
      >
        {/* Audio Mixer Popover */}
        {mixerOpen && (
          <div
            id={mixerId}
            role="region"
            aria-label="Audio mixer controls"
            onMouseEnter={() => setHovering(true)}
            onMouseLeave={() => setHovering(false)}
            className="fh-panel pointer-events-auto w-[min(36rem,calc(100vw-2rem))] p-5 backdrop-blur-xl"
            style={{ backgroundColor: 'var(--fh-surface-glass)' }}
          >
            <div className="mb-4 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <SlidersHorizontal
                  className="h-5 w-5"
                  style={{ color: 'var(--fh-accent)' }}
                  aria-hidden="true"
                />
                <h2
                  className="fh-display text-base font-bold uppercase tracking-wider"
                  style={{ color: 'var(--fh-text-heading)' }}
                >
                  TV Sound &amp; Ambient Mixer
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setMixerOpen(false)}
                aria-label="Close audio mixer"
                className="fh-focus-ring flex h-8 w-8 items-center justify-center rounded-md border"
                style={{
                  borderColor: 'var(--fh-border)',
                  backgroundColor: 'var(--fh-surface-2)',
                  color: 'var(--fh-text-muted)',
                }}
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            {!audioUnlocked && (
              <button
                type="button"
                onClick={onUnlockAudio}
                className="fh-focus-ring mb-4 flex w-full items-center justify-center gap-2 rounded-lg border px-4 py-2.5 text-sm font-semibold"
                style={{
                  borderColor: 'var(--fh-accent)',
                  backgroundColor: 'var(--fh-accent-soft)',
                  color: 'var(--fh-text-heading)',
                }}
              >
                <Volume2 className="h-4 w-4" style={{ color: 'var(--fh-accent)' }} />
                Tap to Enable Browser Audio Output
              </button>
            )}

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div
                className="rounded-lg border px-3 py-2"
                style={{
                  borderColor: 'var(--fh-border)',
                  backgroundColor: 'var(--fh-surface-2)',
                }}
              >
                <div className="flex items-center justify-between text-xs font-semibold">
                  <label htmlFor={`${mixerId}-master`} style={{ color: 'var(--fh-text)' }}>
                    Master Volume
                  </label>
                  <span className="fh-tabular" style={{ color: 'var(--fh-accent)' }}>
                    {Math.round(audio.masterVolume * 100)}%
                  </span>
                </div>
                <input
                  id={`${mixerId}-master`}
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={audio.masterVolume}
                  aria-valuetext={`${Math.round(audio.masterVolume * 100)} percent`}
                  style={sliderStyle(audio.masterVolume)}
                  onChange={(e) => {
                    onUnlockAudio();
                    onUpdateAudio({ masterVolume: Number(e.target.value) });
                  }}
                  className="fh-slider"
                />
              </div>

              <div
                className="rounded-lg border px-3 py-2"
                style={{
                  borderColor: 'var(--fh-border)',
                  backgroundColor: 'var(--fh-surface-2)',
                }}
              >
                <div className="flex items-center justify-between text-xs font-semibold">
                  <label htmlFor={`${mixerId}-sfx`} style={{ color: 'var(--fh-text)' }}>
                    SFX Volume
                  </label>
                  <span className="fh-tabular" style={{ color: 'var(--fh-accent)' }}>
                    {Math.round(audio.sfxVolume * 100)}%
                  </span>
                </div>
                <input
                  id={`${mixerId}-sfx`}
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={audio.sfxVolume}
                  aria-valuetext={`${Math.round(audio.sfxVolume * 100)} percent`}
                  style={sliderStyle(audio.sfxVolume)}
                  onChange={(e) => {
                    onUnlockAudio();
                    onUpdateAudio({ sfxVolume: Number(e.target.value) });
                  }}
                  className="fh-slider"
                />
              </div>
            </div>

            <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              {AMBIENTS.map((amb) => {
                const Icon = AMBIENT_ICON_MAP[amb.id];
                const val = audio.ambientVolumes[amb.id] ?? 0;
                const inputId = `${mixerId}-amb-${amb.id}`;
                return (
                  <div
                    key={amb.id}
                    className="rounded-lg border px-3 py-1.5"
                    style={{
                      borderColor:
                        val > 0
                          ? `color-mix(in srgb, ${amb.color} 45%, var(--fh-border))`
                          : 'var(--fh-border)',
                      backgroundColor: 'var(--fh-surface)',
                    }}
                  >
                    <div className="flex items-center justify-between gap-2 text-xs font-medium">
                      <label
                        htmlFor={inputId}
                        className="flex items-center gap-1.5"
                        style={{ color: 'var(--fh-text)' }}
                      >
                        <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>{amb.label}</span>
                      </label>
                      <span className="fh-tabular" style={{ color: amb.color }}>
                        {Math.round(val * 100)}%
                      </span>
                    </div>
                    <input
                      id={inputId}
                      type="range"
                      min={0}
                      max={1}
                      step={0.05}
                      value={val}
                      aria-valuetext={`${Math.round(val * 100)} percent`}
                      style={
                        {
                          ...sliderStyle(val),
                          '--slider-fill-color': amb.color,
                          '--slider-thumb-color': amb.color,
                        } as React.CSSProperties
                      }
                      onChange={(e) => handleAmbientChange(amb.id, Number(e.target.value))}
                      className="fh-slider"
                    />
                  </div>
                );
              })}

              <div
                className="flex flex-col justify-center gap-2 rounded-lg border px-3 py-2"
                style={{
                  borderColor: 'var(--fh-border)',
                  backgroundColor: 'var(--fh-surface)',
                }}
              >
                <div className="flex items-center justify-between text-xs">
                  <span style={{ color: 'var(--fh-text-muted)' }}>Auto-switch Showdown</span>
                  <button
                    type="button"
                    onClick={onToggleAutoSwitch}
                    className="fh-focus-ring rounded border px-2 py-0.5 text-[0.68rem] font-bold uppercase tracking-wider"
                    style={{
                      borderColor: autoSwitchModes ? 'var(--fh-accent)' : 'var(--fh-border)',
                      backgroundColor: autoSwitchModes
                        ? 'var(--fh-accent-soft)'
                        : 'var(--fh-surface-2)',
                      color: autoSwitchModes ? 'var(--fh-accent)' : 'var(--fh-text-muted)',
                    }}
                  >
                    {autoSwitchModes ? 'On' : 'Off'}
                  </button>
                </div>
                <div className="flex items-center justify-between text-xs">
                  <span style={{ color: 'var(--fh-text-muted)' }}>SFX Cooldown</span>
                  <div className="flex items-center gap-1">
                    {[0, 2, 3, 5].map((sec) => (
                      <button
                        key={sec}
                        type="button"
                        onClick={() => onUpdateAudio({ sfxCooldownSec: sec })}
                        className="fh-focus-ring fh-tabular rounded border px-1.5 py-0.5 text-[0.68rem] font-semibold"
                        style={{
                          borderColor:
                            audio.sfxCooldownSec === sec
                              ? 'var(--fh-accent)'
                              : 'var(--fh-border)',
                          backgroundColor:
                            audio.sfxCooldownSec === sec
                              ? 'var(--fh-accent-soft)'
                              : 'var(--fh-surface-2)',
                          color:
                            audio.sfxCooldownSec === sec
                              ? 'var(--fh-accent)'
                              : 'var(--fh-text-muted)',
                        }}
                      >
                        {sec}s
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Main Floating Dock Bar */}
        <nav
          aria-label="TV War Room controls"
          onMouseEnter={() => setHovering(true)}
          onMouseLeave={() => setHovering(false)}
          onFocus={() => setFocusedWithin(true)}
          onBlur={(e) => {
            if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
              setFocusedWithin(false);
            }
          }}
          className={`fh-panel-sm flex max-w-[calc(100vw-2rem)] flex-wrap items-center justify-center gap-1 px-2.5 py-1.5 backdrop-blur-xl md:flex-nowrap md:gap-1.5 md:px-3 md:py-2 ${
            isOpen ? 'pointer-events-auto' : 'pointer-events-none'
          }`}
          style={{ backgroundColor: 'var(--fh-surface-glass)' }}
        >
          {/* 5 TV Modes */}
          <div className="flex shrink-0 items-center gap-0.5 md:gap-1" role="group" aria-label="TV Viewing Modes">
            {TV_MODES.map((mode) => {
              const Icon = MODE_ICON_MAP[mode.id];
              const active = activeMode === mode.id;
              return (
                <button
                  key={mode.id}
                  type="button"
                  onClick={() => onChangeMode(mode.id)}
                  aria-pressed={active}
                  title={mode.description}
                  className="fh-focus-ring flex shrink-0 items-center gap-1 rounded-md border px-2 py-1.5 text-xs font-semibold transition-all md:px-2.5"
                  style={{
                    borderColor: active ? 'var(--fh-accent)' : 'transparent',
                    backgroundColor: active ? 'var(--fh-accent)' : 'transparent',
                    color: active ? 'var(--fh-accent-ink)' : 'var(--fh-text)',
                    boxShadow: active ? '0 0 16px var(--fh-accent-glow)' : 'none',
                  }}
                >
                  <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span className="hidden sm:inline">{mode.shortLabel}</span>
                </button>
              );
            })}
          </div>

          <div
            aria-hidden="true"
            className="mx-0.5 hidden h-5 w-px shrink-0 md:block"
            style={{ backgroundColor: 'var(--fh-border)' }}
          />

          {/* 4 Theme Swatches */}
          <div className="flex shrink-0 items-center gap-1.5" role="group" aria-label="Theme selector">
            {THEMES.map((theme) => {
              const active = activeTheme === theme.id;
              return (
                <button
                  key={theme.id}
                  type="button"
                  onClick={() => onChangeTheme(theme.id)}
                  aria-label={`Theme: ${theme.label}`}
                  aria-pressed={active}
                  title={`${theme.label} — ${theme.subtitle}`}
                  className="fh-focus-ring flex h-6 w-6 shrink-0 items-center justify-center rounded-full border-2 transition-transform hover:scale-110"
                  style={{
                    borderColor: active ? 'var(--fh-accent)' : 'var(--fh-border)',
                    background: `linear-gradient(135deg, ${theme.bgPreview} 48%, ${theme.accent} 52%)`,
                    boxShadow: active ? '0 0 12px var(--fh-accent-glow)' : 'none',
                  }}
                />
              );
            })}
          </div>

          <div
            aria-hidden="true"
            className="mx-0.5 hidden h-5 w-px shrink-0 md:block"
            style={{ backgroundColor: 'var(--fh-border)' }}
          />

          {/* Season + Audio Controls */}
          <div className="flex shrink-0 items-center gap-1">
            <button
              type="button"
              onClick={onToggleSeason}
              title={`Switch to ${season === 'winter' ? 'Summer' : 'Winter'}`}
              aria-label={`Current season: ${season}. Toggle season`}
              className="fh-focus-ring flex shrink-0 items-center gap-1 rounded-md border px-2 py-1.5 text-xs font-semibold"
              style={{
                borderColor: 'var(--fh-border)',
                backgroundColor: 'var(--fh-surface-2)',
                color: season === 'winter' ? '#38bdf8' : '#f59e0b',
              }}
            >
              {season === 'winter' ? (
                <Snowflake className="h-3.5 w-3.5" aria-hidden="true" />
              ) : (
                <Sun className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              <span className="hidden capitalize xl:inline">{season}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                onUnlockAudio();
                onUpdateAudio({ muted: !audio.muted });
              }}
              aria-label={audio.muted ? 'Unmute audio' : 'Mute audio'}
              aria-pressed={audio.muted}
              title={audio.muted ? 'Unmute TV Audio' : 'Mute TV Audio'}
              className="fh-focus-ring flex h-8 w-8 shrink-0 items-center justify-center rounded-md border"
              style={{
                borderColor: audio.muted ? 'var(--fh-danger)' : 'var(--fh-border)',
                backgroundColor: audio.muted
                  ? 'color-mix(in srgb, var(--fh-danger) 16%, var(--fh-surface-2))'
                  : 'var(--fh-surface-2)',
                color: audio.muted ? 'var(--fh-danger)' : 'var(--fh-text)',
              }}
            >
              {audio.muted ? (
                <VolumeX className="h-4 w-4" aria-hidden="true" />
              ) : (
                <Volume2 className="h-4 w-4" aria-hidden="true" />
              )}
            </button>

            <button
              type="button"
              onClick={() => setMixerOpen((prev) => !prev)}
              aria-expanded={mixerOpen}
              aria-controls={mixerId}
              title="Open Audio Mixer"
              className="fh-focus-ring flex h-8 shrink-0 items-center gap-1 rounded-md border px-2 text-xs font-semibold"
              style={{
                borderColor: mixerOpen ? 'var(--fh-accent)' : 'var(--fh-border)',
                backgroundColor: mixerOpen ? 'var(--fh-accent-soft)' : 'var(--fh-surface-2)',
                color: mixerOpen ? 'var(--fh-accent)' : 'var(--fh-text)',
              }}
            >
              <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="hidden xl:inline">Mixer</span>
            </button>
          </div>

          <div
            aria-hidden="true"
            className="mx-0.5 hidden h-5 w-px shrink-0 md:block"
            style={{ backgroundColor: 'var(--fh-border)' }}
          />

          {/* Utility Buttons */}
          <div className="flex shrink-0 items-center gap-1">
            <button
              type="button"
              onClick={onOpenQr}
              title="Join via QR Code"
              aria-label="Open QR Join Code"
              className="fh-focus-ring flex h-8 shrink-0 items-center gap-1 rounded-md border px-2 text-xs font-semibold"
              style={{
                borderColor: 'var(--fh-border)',
                backgroundColor: 'var(--fh-surface-2)',
                color: 'var(--fh-text)',
              }}
            >
              <QrCode className="h-3.5 w-3.5" style={{ color: 'var(--fh-accent)' }} />
              <span className="hidden lg:inline">QR</span>
            </button>

            <button
              type="button"
              onClick={onOpenRoster}
              title="Edit Party Roster"
              aria-label="Edit Party Roster"
              className="fh-focus-ring flex h-8 w-8 shrink-0 items-center justify-center rounded-md border"
              style={{
                borderColor: 'var(--fh-border)',
                backgroundColor: 'var(--fh-surface-2)',
                color: 'var(--fh-text)',
              }}
            >
              <Users className="h-3.5 w-3.5" aria-hidden="true" />
            </button>

            <button
              type="button"
              onClick={onToggleFullscreen}
              title={isFullscreen ? 'Exit Fullscreen' : 'Enter Fullscreen'}
              aria-label={isFullscreen ? 'Exit Fullscreen' : 'Enter Fullscreen'}
              className="fh-focus-ring flex h-8 w-8 shrink-0 items-center justify-center rounded-md border"
              style={{
                borderColor: 'var(--fh-border)',
                backgroundColor: 'var(--fh-surface-2)',
                color: 'var(--fh-text)',
              }}
            >
              {isFullscreen ? (
                <Minimize2 className="h-3.5 w-3.5" aria-hidden="true" />
              ) : (
                <Maximize2 className="h-3.5 w-3.5" aria-hidden="true" />
              )}
            </button>

            <button
              type="button"
              onClick={onExportJson}
              title="Export Room JSON Backup"
              aria-label="Export JSON Backup"
              className="fh-focus-ring flex h-8 w-8 shrink-0 items-center justify-center rounded-md border"
              style={{
                borderColor: 'var(--fh-border)',
                backgroundColor: 'var(--fh-surface-2)',
                color: 'var(--fh-text)',
              }}
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
            </button>

            <button
              type="button"
              onClick={onSwitchToPhone}
              title="Switch to Phone Remote View"
              aria-label="Switch to Phone Remote"
              className="fh-focus-ring flex h-8 shrink-0 items-center gap-1 rounded-md border px-2 text-xs font-semibold"
              style={{
                borderColor: 'var(--fh-border)',
                backgroundColor: 'var(--fh-surface-2)',
                color: 'var(--fh-text)',
              }}
            >
              <Smartphone className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="hidden xl:inline">Phone</span>
            </button>

            <button
              type="button"
              onClick={handleLeaveClick}
              title={confirmLeave ? 'Click again to leave room' : 'Leave Room'}
              aria-label={confirmLeave ? 'Confirm leave room' : 'Leave Room'}
              className="fh-focus-ring flex h-8 shrink-0 items-center gap-1 rounded-md border px-2 text-xs font-semibold transition-colors"
              style={{
                borderColor: confirmLeave ? 'var(--fh-danger)' : 'var(--fh-border)',
                backgroundColor: confirmLeave
                  ? 'var(--fh-danger)'
                  : 'var(--fh-surface-2)',
                color: confirmLeave ? '#fff' : 'var(--fh-text-muted)',
              }}
            >
              <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
              {confirmLeave && <span>Leave?</span>}
            </button>
          </div>
        </nav>
      </div>
    </>
  );
};
