import React, { useCallback, useEffect, useRef, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  AlertTriangle,
  ArrowRight,
  Check,
  ChevronDown,
  Clock,
  Cloud,
  Copy,
  LogIn,
  LogOut,
  Monitor,
  Plus,
  RefreshCw,
  Smartphone,
  Trash2,
  Upload,
  Wifi,
  X,
} from 'lucide-react';
import type { TVThemeId } from '../types/room';
import { THEMES } from '../lib/constants';
import { isFirebaseConfigured } from '../lib/firebase';
import { canonicalizeJoinCode, normalizeRoomCode, type RecentRoom } from '../lib/roomStore';
import { AtmosphereCanvas } from './AtmosphereCanvas';
import { FrosthavenCrest } from './Icons';

export interface AppErrorDisplay {
  title: string;
  message: string;
  hint?: string;
  details?: string;
  code?: string;
  path?: string;
  isPermissionDenied?: boolean;
}

export interface ErrorAlertCardProps {
  error: AppErrorDisplay;
  onDismiss: () => void;
  showLocalSyncAction?: boolean;
  onUseLocal?: () => void;
  onRetry?: () => void;
  className?: string;
}

async function copyErrorDetails(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fall back to legacy execCommand copy below
  }
  try {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', '');
    textarea.style.position = 'fixed';
    textarea.style.opacity = '0';
    textarea.style.pointerEvents = 'none';
    document.body.appendChild(textarea);
    textarea.focus();
    textarea.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(textarea);
    return ok;
  } catch {
    return false;
  }
}

export const ErrorAlertCard: React.FC<ErrorAlertCardProps> = ({
  error,
  onDismiss,
  showLocalSyncAction = false,
  onUseLocal,
  onRetry,
  className = '',
}) => {
  const [copied, setCopied] = useState(false);
  const copyTimerRef = useRef<number | null>(null);

  useEffect(() => {
    setCopied(false);
  }, [error]);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  const handleCopy = useCallback(async () => {
    if (!error.details) return;
    const ok = await copyErrorDetails(error.details);
    if (!ok) return;
    setCopied(true);
    if (copyTimerRef.current !== null) {
      window.clearTimeout(copyTimerRef.current);
    }
    copyTimerRef.current = window.setTimeout(() => {
      setCopied(false);
      copyTimerRef.current = null;
    }, 2000);
  }, [error.details]);

  return (
    <div
      role="alert"
      className={`fh-panel-sm p-4 text-sm text-[var(--fh-text)] backdrop-blur-md ${className}`}
      style={{
        borderColor: 'color-mix(in srgb, var(--fh-danger) 58%, var(--fh-border))',
        boxShadow:
          'inset 3px 0 0 var(--fh-danger), inset 0 1px 0 var(--fh-bevel-top), 0 14px 32px rgba(0,0,0,0.34)',
      }}
    >
      <div className="relative z-10 flex items-start justify-between gap-3">
        <div className="flex min-w-0 flex-1 items-start gap-3">
          <div
            className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border"
            style={{
              backgroundColor: 'color-mix(in srgb, var(--fh-danger) 14%, var(--fh-surface))',
              borderColor: 'color-mix(in srgb, var(--fh-danger) 42%, transparent)',
              color: 'var(--fh-danger)',
            }}
          >
            <AlertTriangle className="h-4 w-4" />
          </div>

          <div className="min-w-0 flex-1">
            <h3 className="text-sm font-bold leading-snug text-[var(--fh-text-heading)]">
              {error.title}
            </h3>
            <p className="mt-1 break-words text-xs leading-relaxed text-[var(--fh-text)] sm:text-[13px]">
              {error.message}
            </p>
            {error.hint && (
              <p className="mt-1.5 text-xs leading-relaxed text-[var(--fh-text-muted)]">
                {error.hint}
              </p>
            )}

            {/* Action row */}
            {(error.details || (showLocalSyncAction && onUseLocal) || onRetry) && (
              <div className="mt-3 flex flex-wrap items-center gap-2">
                {showLocalSyncAction && onUseLocal && (
                  <button
                    type="button"
                    onClick={onUseLocal}
                    className="fh-focus-ring inline-flex cursor-pointer items-center gap-1.5 rounded-md bg-[var(--fh-accent)] px-3 py-1.5 text-xs font-bold text-[var(--fh-accent-ink)] shadow-[0_0_12px_var(--fh-accent-glow)] transition hover:brightness-110"
                  >
                    <Wifi className="h-3.5 w-3.5" />
                    Use Local Sync
                  </button>
                )}

                {onRetry && (
                  <button
                    type="button"
                    onClick={onRetry}
                    className="fh-focus-ring inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-[var(--fh-border-strong)] bg-[var(--fh-surface-2)]/85 px-3 py-1.5 text-xs font-semibold text-[var(--fh-text-heading)] transition hover:bg-[var(--fh-accent-soft)]"
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                    Retry
                  </button>
                )}

                {error.details && (
                  <button
                    type="button"
                    onClick={handleCopy}
                    className="fh-focus-ring inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-[var(--fh-border)] bg-[var(--fh-surface-2)]/80 px-3 py-1.5 text-xs font-medium text-[var(--fh-text-heading)] transition hover:border-[var(--fh-border-strong)]"
                  >
                    {copied ? (
                      <>
                        <Check className="h-3.5 w-3.5 text-[var(--fh-success)]" />
                        <span>Copied!</span>
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5 text-[var(--fh-text-muted)]" />
                        <span>Copy details</span>
                      </>
                    )}
                  </button>
                )}
              </div>
            )}

            {/* Collapsible technical details */}
            {error.details && (
              <details className="group mt-3">
                <summary className="fh-focus-ring inline-flex cursor-pointer list-none items-center gap-1 rounded py-0.5 text-[11px] font-semibold uppercase tracking-[0.12em] text-[var(--fh-text-muted)] transition hover:text-[var(--fh-text-heading)] [&::-webkit-details-marker]:hidden">
                  <ChevronDown className="h-3.5 w-3.5 transition-transform group-open:rotate-180" />
                  <span>Technical details</span>
                </summary>
                <pre
                  className="fh-scroll mt-2 max-h-40 overflow-auto rounded-md border border-[var(--fh-border)] p-2.5 font-mono text-[11px] leading-relaxed text-[var(--fh-text)]"
                  style={{
                    backgroundColor: 'color-mix(in srgb, var(--fh-bg) 88%, var(--fh-surface))',
                  }}
                >
                  {error.details}
                </pre>
              </details>
            )}
          </div>
        </div>

        <button
          type="button"
          onClick={onDismiss}
          aria-label="Dismiss error"
          className="fh-focus-ring shrink-0 cursor-pointer rounded-md p-1.5 text-[var(--fh-text-muted)] transition hover:bg-white/10 hover:text-[var(--fh-text-heading)]"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
};

export interface LobbyProps {
  lobbyTheme: TVThemeId;
  onSelectTheme: (theme: TVThemeId) => void;
  user: User | null;
  authReady: boolean;
  preferLocal: boolean;
  onTogglePreferLocal: (preferLocal: boolean) => void;
  onSignInGoogle: () => Promise<void>;
  onSignOut: () => Promise<void>;
  recentRooms: RecentRoom[];
  busyAction: string | null;
  errorState: AppErrorDisplay | null;
  onDismissError: () => void;
  onRetryError?: () => void;
  onCreateRoom: (role: 'tv' | 'phone') => Promise<void>;
  onJoinRoom: (roomCode: string, role: 'tv' | 'phone') => Promise<void>;
  onImportJson: (jsonText: string, role: 'tv' | 'phone') => Promise<void>;
  onDeleteLocalRoom?: (roomCode: string) => void;
}

function formatRelativeTime(timestamp: number): string {
  const diffSec = Math.max(0, Math.floor((Date.now() - timestamp) / 1000));
  if (diffSec < 60) return 'Just now';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDays = Math.floor(diffHr / 24);
  if (diffDays === 1) return 'Yesterday';
  if (diffDays < 30) return `${diffDays}d ago`;
  return new Date(timestamp).toLocaleDateString();
}

export const Lobby: React.FC<LobbyProps> = ({
  lobbyTheme,
  onSelectTheme,
  user,
  authReady,
  preferLocal,
  onTogglePreferLocal,
  onSignInGoogle,
  onSignOut,
  recentRooms,
  busyAction,
  errorState,
  onDismissError,
  onRetryError,
  onCreateRoom,
  onJoinRoom,
  onImportJson,
  onDeleteLocalRoom,
}) => {
  const [joinCode, setJoinCode] = useState('');
  const [joinRole, setJoinRole] = useState<'tv' | 'phone'>(() =>
    typeof window !== 'undefined' && window.innerWidth < 768 ? 'phone' : 'tv',
  );
  const [joinError, setJoinError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const cloudActive = isFirebaseConfigured && !preferLocal;
  const isBusy = busyAction !== null;

  const handleJoinSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    const code = canonicalizeJoinCode(joinCode, cloudActive);
    setJoinCode(code);
    if (cloudActive) {
      if (!/^FH-[23456789ABCDEFGHJKLMNPQRSTUVWXYZ]{6}$/.test(code)) {
        setJoinError('Enter a valid room code like FH-M8AWPM (or just the 6 characters after FH-).');
        return;
      }
    } else if (!/^[A-Z0-9-]{4,16}$/.test(code)) {
      setJoinError('Enter a valid 4–16 character room code (e.g. FH-K7P9M2).');
      return;
    }
    setJoinError(null);
    await onJoinRoom(code, joinRole);
  };

  const handleFileChange = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    try {
      const text = await file.text();
      await onImportJson(text, 'tv');
    } catch {
      // Handled upstream by onImportJson error banner
    }
  };

  return (
    <div className="fh-ambient-bg relative min-h-dvh w-full overflow-x-hidden text-[var(--fh-text)]">
      <AtmosphereCanvas season="winter" theme={lobbyTheme} intensity={0.9} />

      <div className="relative z-10 mx-auto flex min-h-dvh w-full max-w-5xl flex-col px-4 pb-10 pt-5 sm:px-6 sm:pt-7">
        {/* Top bar: 4-theme preview swatch bar */}
        <header className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.2em] text-[var(--fh-text-muted)]">
            <span className="inline-block h-2 w-2 rounded-full bg-[var(--fh-accent)] shadow-[0_0_10px_var(--fh-accent)]" />
            <span>Tabletop Companion</span>
          </div>

          <div
            role="group"
            aria-label="Preview war room theme"
            className="fh-panel-sm flex items-center gap-1 p-1"
          >
            {THEMES.map((theme) => {
              const active = lobbyTheme === theme.id;
              const shortLabel =
                theme.id === 'glacial'
                  ? 'Glacial'
                  : theme.id === 'hearth'
                    ? 'Hearth'
                    : theme.id === 'cartography'
                      ? 'Cartography'
                      : 'Nightfall';
              return (
                <button
                  key={theme.id}
                  type="button"
                  onClick={() => onSelectTheme(theme.id)}
                  aria-pressed={active}
                  title={`${theme.label} — ${theme.subtitle}`}
                  className={`fh-focus-ring relative z-10 flex cursor-pointer items-center gap-1.5 rounded-[5px] px-2.5 py-1.5 text-xs font-medium transition ${
                    active
                      ? 'bg-[var(--fh-accent-soft)] text-[var(--fh-text-heading)] ring-1 ring-[var(--fh-accent)]'
                      : 'text-[var(--fh-text-muted)] hover:bg-white/5 hover:text-[var(--fh-text-heading)]'
                  }`}
                >
                  <span
                    className="h-2.5 w-2.5 shrink-0 rounded-full border border-black/30"
                    style={{
                      background: `linear-gradient(135deg, ${theme.accentSoft}, ${theme.accent})`,
                    }}
                  />
                  <span className="hidden sm:inline">{shortLabel}</span>
                </button>
              );
            })}
          </div>
        </header>

        {/* Hero Branding */}
        <main className="flex flex-1 flex-col justify-center py-7 sm:py-10">
          <section className="mb-8 flex flex-col items-center text-center sm:mb-9">
            <FrosthavenCrest className="h-20 w-20 drop-shadow-[0_0_26px_var(--fh-accent-glow)] sm:h-24 sm:w-24" />
            <h1 className="fh-display fh-text-glow mt-4 text-4xl font-black uppercase tracking-[0.14em] text-[var(--fh-text-heading)] sm:text-6xl">
              Frosthaven
            </h1>
            <div className="mt-1 flex items-center gap-3">
              <span className="h-px w-10 bg-gradient-to-r from-transparent to-[var(--fh-accent)] sm:w-16" />
              <p className="fh-display text-sm font-bold uppercase tracking-[0.38em] text-[var(--fh-accent-2)] sm:text-base">
                War Room
              </p>
              <span className="h-px w-10 bg-gradient-to-l from-transparent to-[var(--fh-accent)] sm:w-16" />
            </div>
            <p className="mt-4 max-w-xl text-sm leading-relaxed text-[var(--fh-text-muted)] sm:text-base">
              Turn your TV into a living battle display and every phone into a tactile controller —
              initiative reveals, elements, boss HP, outpost ledger, and ambient soundscapes.
            </p>
          </section>

          {/* Non-blocking error banner */}
          {errorState && (
            <ErrorAlertCard
              error={errorState}
              onDismiss={onDismissError}
              showLocalSyncAction={isFirebaseConfigured && !preferLocal}
              onUseLocal={() => {
                onDismissError();
                onTogglePreferLocal(true);
              }}
              onRetry={onRetryError}
              className="mb-5"
            />
          )}

          {/* Sync Mode Indicator Card */}
          <section className="fh-panel-sm mb-6 p-4 sm:p-5">
            <div className="relative z-10 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-start gap-3">
                <div
                  className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border ${
                    cloudActive
                      ? 'border-[var(--fh-accent)]/40 bg-[var(--fh-accent-soft)] text-[var(--fh-accent)]'
                      : 'border-[var(--fh-success)]/40 bg-[var(--fh-success)]/12 text-[var(--fh-success)]'
                  }`}
                >
                  {cloudActive ? <Cloud className="h-4 w-4" /> : <Wifi className="h-4 w-4" />}
                </div>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-sm font-semibold text-[var(--fh-text-heading)]">
                      {cloudActive
                        ? 'Cloud Sync (Firebase + Google Sign-In)'
                        : 'Local Live-Sync Ready'}
                    </h2>
                    <span
                      className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider ${
                        cloudActive
                          ? 'bg-[var(--fh-accent-soft)] text-[var(--fh-accent-2)]'
                          : 'bg-[var(--fh-success)]/15 text-[var(--fh-success)]'
                      }`}
                    >
                      <span
                        className={`h-1.5 w-1.5 rounded-full ${
                          cloudActive ? 'bg-[var(--fh-accent)]' : 'bg-[var(--fh-success)]'
                        }`}
                      />
                      {cloudActive ? (user ? 'Connected' : 'Sign in needed') : 'Browser Sync'}
                    </span>
                  </div>
                  <p className="mt-0.5 text-xs text-[var(--fh-text-muted)]">
                    {isFirebaseConfigured
                      ? preferLocal
                        ? 'Running in browser-only Local Live-Sync. Switch back to Cloud Sync anytime for cross-device phones.'
                        : user
                          ? 'TV and party phones stay synced in real time across the internet.'
                          : 'Sign in with Google to host or join rooms across devices, or switch to Local Live-Sync.'
                      : 'Firebase is not configured yet — TV and Phone tabs sync instantly in this browser.'}
                  </p>
                </div>
              </div>

              <div className="flex shrink-0 flex-wrap items-center gap-2">
                {isFirebaseConfigured && (
                  <>
                    {!preferLocal && authReady && user && (
                      <div className="flex items-center gap-2 rounded-lg border border-[var(--fh-border)] bg-[var(--fh-surface)]/80 py-1 pl-1.5 pr-2.5">
                        {user.photoURL ? (
                          <img
                            src={user.photoURL}
                            alt=""
                            className="h-6 w-6 rounded-full object-cover"
                            referrerPolicy="no-referrer"
                          />
                        ) : (
                          <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[var(--fh-accent)] text-xs font-bold text-[var(--fh-accent-ink)]">
                            {(user.displayName || user.email || 'U')[0].toUpperCase()}
                          </span>
                        )}
                        <span className="max-w-[9rem] truncate text-xs font-medium text-[var(--fh-text-heading)]">
                          {user.displayName || user.email}
                        </span>
                        <button
                          type="button"
                          onClick={onSignOut}
                          disabled={isBusy}
                          title="Sign out"
                          className="fh-focus-ring cursor-pointer rounded p-1 text-[var(--fh-text-muted)] hover:text-[var(--fh-text-heading)] disabled:opacity-50"
                        >
                          <LogOut className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    )}

                    {!preferLocal && authReady && !user && (
                      <button
                        type="button"
                        onClick={onSignInGoogle}
                        disabled={isBusy}
                        className="fh-focus-ring inline-flex cursor-pointer items-center gap-2 rounded-lg bg-[var(--fh-accent)] px-3.5 py-2 text-xs font-bold text-[var(--fh-accent-ink)] shadow-[0_0_16px_var(--fh-accent-glow)] transition hover:brightness-110 disabled:opacity-60"
                      >
                        <LogIn className="h-3.5 w-3.5" />
                        {busyAction === 'signin' ? 'Signing in…' : 'Sign in with Google'}
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => onTogglePreferLocal(!preferLocal)}
                      disabled={isBusy}
                      className="fh-focus-ring inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[var(--fh-border)] bg-[var(--fh-surface-2)]/70 px-3 py-2 text-xs font-medium text-[var(--fh-text-heading)] transition hover:border-[var(--fh-border-strong)] disabled:opacity-60"
                    >
                      {preferLocal ? <Cloud className="h-3.5 w-3.5" /> : <Wifi className="h-3.5 w-3.5" />}
                      {preferLocal ? 'Use Cloud Sync' : 'Use Local Sync'}
                    </button>
                  </>
                )}
              </div>
            </div>
          </section>

          {/* Primary Actions: Create + Join */}
          <div className="grid gap-5 md:grid-cols-2">
            {/* Create War Room Card */}
            <section className="fh-panel fh-panel-accent flex flex-col justify-between p-6 sm:p-7">
              <div className="relative z-10">
                <div className="flex items-center gap-2 text-[var(--fh-accent-2)]">
                  <Monitor className="h-5 w-5" />
                  <span className="text-xs font-bold uppercase tracking-[0.2em]">Host Session</span>
                </div>
                <h2 className="fh-display mt-2 text-2xl font-bold text-[var(--fh-text-heading)]">
                  Start a War Room
                </h2>
                <p className="mt-2 text-sm text-[var(--fh-text-muted)]">
                  Forge a shareable room code, then walk through a quick setup for your scenario,
                  party, outpost &amp; QR seal.
                </p>
              </div>

              <div className="relative z-10 mt-6 flex flex-col gap-2.5">
                <button
                  type="button"
                  onClick={() => onCreateRoom('tv')}
                  disabled={isBusy}
                  className="fh-focus-ring flex w-full cursor-pointer items-center justify-center gap-2 rounded-lg bg-[var(--fh-accent)] px-5 py-3.5 text-sm font-bold uppercase tracking-[0.12em] text-[var(--fh-accent-ink)] shadow-[0_0_24px_var(--fh-accent-glow)] transition hover:brightness-110 active:scale-[0.99] disabled:opacity-60"
                >
                  <Plus className="h-4 w-4 stroke-[2.6]" />
                  {busyAction === 'create-tv' ? 'Forging Room…' : 'Create New War Room'}
                </button>

                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => onCreateRoom('phone')}
                    disabled={isBusy}
                    className="fh-focus-ring flex cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-[var(--fh-border)] bg-[var(--fh-surface-2)]/75 px-3 py-2.5 text-xs font-semibold text-[var(--fh-text-heading)] transition hover:border-[var(--fh-border-strong)] disabled:opacity-60"
                  >
                    <Smartphone className="h-3.5 w-3.5 text-[var(--fh-accent)]" />
                    {busyAction === 'create-phone' ? 'Opening…' : 'Open as Phone'}
                  </button>

                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    disabled={isBusy}
                    className="fh-focus-ring flex cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-[var(--fh-border)] bg-[var(--fh-surface-2)]/75 px-3 py-2.5 text-xs font-semibold text-[var(--fh-text-heading)] transition hover:border-[var(--fh-border-strong)] disabled:opacity-60"
                  >
                    <Upload className="h-3.5 w-3.5 text-[var(--fh-accent)]" />
                    {busyAction === 'import' ? 'Importing…' : 'Import Backup JSON'}
                  </button>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept=".json,application/json"
                    onChange={handleFileChange}
                    className="hidden"
                    aria-hidden="true"
                    tabIndex={-1}
                  />
                </div>

                <p className="mt-1 text-center text-[11px] tracking-wide text-[var(--fh-text-subtle)]">
                  1. Host on TV &middot; 2. Scan QR Seal &middot; 3. Sync Every Tap
                </p>
              </div>
            </section>

            {/* Join Room Card */}
            <section className="fh-panel flex flex-col justify-between p-6 sm:p-7">
              <div className="relative z-10">
                <div className="flex items-center gap-2 text-[var(--fh-accent-2)]">
                  <Smartphone className="h-5 w-5" />
                  <span className="text-xs font-bold uppercase tracking-[0.2em]">Join Table</span>
                </div>
                <h2 className="fh-display mt-2 text-2xl font-bold text-[var(--fh-text-heading)]">
                  Join Room by Code
                </h2>
                <p className="mt-2 text-sm text-[var(--fh-text-muted)]">
                  Enter the room code displayed on the host TV screen and choose your seat role.
                </p>
              </div>

              <form onSubmit={handleJoinSubmit} className="relative z-10 mt-6 flex flex-col gap-3">
                <div>
                  <label
                    htmlFor="fh-join-code"
                    className="mb-1.5 block text-[11px] font-bold uppercase tracking-[0.18em] text-[var(--fh-text-muted)]"
                  >
                    Room Code
                  </label>
                  <input
                    id="fh-join-code"
                    type="text"
                    inputMode="text"
                    autoCapitalize="characters"
                    autoComplete="off"
                    spellCheck={false}
                    maxLength={160}
                    placeholder="FH-K7P9M2"
                    value={joinCode}
                    onChange={(e) => {
                      const raw = e.target.value;
                      if (/\/room\//i.test(raw)) {
                        setJoinCode(normalizeRoomCode(raw));
                      } else {
                        setJoinCode(
                          raw
                            .toUpperCase()
                            .replace(/[\s_]+/g, '-')
                            .replace(/[^A-Z0-9-]/g, '')
                            .replace(/-{2,}/g, '-')
                            .slice(0, 16),
                        );
                      }
                      if (joinError) setJoinError(null);
                    }}
                    className="fh-tabular fh-focus-ring w-full rounded-lg border border-[var(--fh-border-strong)] bg-[var(--fh-bg)]/70 px-4 py-3 text-center text-xl font-bold uppercase tracking-[0.24em] text-[var(--fh-text-heading)] placeholder:text-[var(--fh-text-subtle)]"
                  />
                  {joinError && (
                    <p role="alert" className="mt-1.5 text-xs font-medium text-[var(--fh-danger)]">
                      {joinError}
                    </p>
                  )}
                </div>

                {/* Role selector toggle */}
                <div
                  role="radiogroup"
                  aria-label="Join as role"
                  className="grid grid-cols-2 gap-1 rounded-lg border border-[var(--fh-border)] bg-[var(--fh-bg)]/50 p-1"
                >
                  <button
                    type="button"
                    role="radio"
                    aria-checked={joinRole === 'tv'}
                    onClick={() => setJoinRole('tv')}
                    className={`fh-focus-ring flex cursor-pointer items-center justify-center gap-1.5 rounded-md px-3 py-2 text-xs font-semibold transition ${
                      joinRole === 'tv'
                        ? 'bg-[var(--fh-accent-soft)] text-[var(--fh-text-heading)] ring-1 ring-[var(--fh-accent)]'
                        : 'text-[var(--fh-text-muted)] hover:text-[var(--fh-text-heading)]'
                    }`}
                  >
                    <Monitor className="h-3.5 w-3.5" />
                    TV Screen
                  </button>
                  <button
                    type="button"
                    role="radio"
                    aria-checked={joinRole === 'phone'}
                    onClick={() => setJoinRole('phone')}
                    className={`fh-focus-ring flex cursor-pointer items-center justify-center gap-1.5 rounded-md px-3 py-2 text-xs font-semibold transition ${
                      joinRole === 'phone'
                        ? 'bg-[var(--fh-accent-soft)] text-[var(--fh-text-heading)] ring-1 ring-[var(--fh-accent)]'
                        : 'text-[var(--fh-text-muted)] hover:text-[var(--fh-text-heading)]'
                    }`}
                  >
                    <Smartphone className="h-3.5 w-3.5" />
                    Phone Controller
                  </button>
                </div>

                <button
                  type="submit"
                  disabled={isBusy}
                  className="fh-focus-ring flex w-full cursor-pointer items-center justify-center gap-2 rounded-lg border border-[var(--fh-border-strong)] bg-[var(--fh-surface-3)] px-5 py-3 text-sm font-bold uppercase tracking-[0.12em] text-[var(--fh-text-heading)] transition hover:bg-[var(--fh-accent-soft)] active:scale-[0.99] disabled:opacity-60"
                >
                  {busyAction === 'join' ? 'Joining…' : 'Join Room'}
                  <ArrowRight className="h-4 w-4" />
                </button>
              </form>
            </section>
          </div>

          {/* Recent Rooms for 1-tap resume on Day 2 */}
          {recentRooms.length > 0 && (
            <section className="mt-7">
              <div className="mb-2.5 flex items-center gap-2 text-xs font-bold uppercase tracking-[0.18em] text-[var(--fh-text-muted)]">
                <Clock className="h-3.5 w-3.5 text-[var(--fh-accent)]" />
                <span>Recent Rooms — Resume Campaign</span>
              </div>
              <div className="flex flex-wrap gap-2.5">
                {recentRooms.map((item) => {
                  const isLocalEntry = item.mode === 'local';
                  return (
                    <div
                      key={item.roomCode}
                      className="fh-panel-sm group flex items-center gap-1 p-1 pr-1.5 transition hover:border-[var(--fh-border-strong)]"
                    >
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => onJoinRoom(item.roomCode, joinRole)}
                        className="fh-focus-ring relative z-10 flex cursor-pointer items-center gap-2.5 rounded px-2.5 py-1.5 text-left disabled:opacity-60"
                      >
                        <span className="fh-tabular rounded bg-[var(--fh-accent-soft)] px-2 py-0.5 text-xs font-bold tracking-wider text-[var(--fh-accent-2)]">
                          {item.roomCode}
                        </span>
                        <span className="max-w-[11rem] truncate text-xs font-semibold text-[var(--fh-text-heading)]">
                          {item.scenarioTitle || 'War Room'}
                        </span>
                        <span className="hidden items-center gap-1 text-[10px] font-medium text-[var(--fh-text-subtle)] sm:inline-flex">
                          {isLocalEntry ? (
                            <Wifi className="h-3 w-3 text-[var(--fh-success)]" />
                          ) : (
                            <Cloud className="h-3 w-3 text-[var(--fh-accent)]" />
                          )}
                          {formatRelativeTime(item.lastVisitedAt)}
                        </span>
                      </button>
                      {isLocalEntry && onDeleteLocalRoom && (
                        <button
                          type="button"
                          onClick={() => onDeleteLocalRoom(item.roomCode)}
                          title={`Remove local room ${item.roomCode}`}
                          aria-label={`Remove local room ${item.roomCode}`}
                          className="fh-focus-ring relative z-10 cursor-pointer rounded p-1.5 text-[var(--fh-text-subtle)] opacity-70 transition hover:bg-[var(--fh-danger)]/15 hover:text-[var(--fh-danger)] hover:opacity-100"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            </section>
          )}
        </main>

        <footer className="mt-auto pt-6 text-center text-xs text-[var(--fh-text-subtle)]">
          Fan-made tabletop companion &middot; Spoiler-free crests &amp; icons &middot; Works on TV,
          tablet &amp; phone
        </footer>
      </div>
    </div>
  );
};
