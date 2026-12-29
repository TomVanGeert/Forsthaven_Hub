import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Flame, Sparkles, Trophy, Volume2, X } from 'lucide-react';
import type { ToastEvent } from '../../types/room';
import { BADGES } from '../../lib/badges';
import { BadgeIcon } from '../Icons';

export interface TvToastsProps {
  toasts: ToastEvent[];
  onDismiss?: (id: string) => void;
}

const FADE_AFTER_MS = 5500;
const HIDE_AFTER_MS = 6300;
const MAX_VISIBLE = 4;

function findBadgeIdForToast(toast: ToastEvent): string | null {
  if (toast.kind !== 'badge') return null;
  const hay = `${toast.title} ${toast.subtitle}`.toLowerCase();
  const match = BADGES.find((b) => hay.includes(b.name.toLowerCase()) || hay.includes(b.id));
  return match?.id ?? 'frost_veteran';
}

export const TvToasts: React.FC<TvToastsProps> = ({ toasts, onDismiss }) => {
  const [now, setNow] = useState(() => Date.now());
  const [dismissedIds, setDismissedIds] = useState<Set<string>>(() => new Set());
  const [paused, setPaused] = useState(false);
  const announcedIdRef = useRef<string | null>(null);
  const [announcement, setAnnouncement] = useState('');

  // Tick only while recent non-dismissed toasts exist
  const hasRecent = useMemo(
    () =>
      toasts.some(
        (t) => !dismissedIds.has(t.id) && now - t.at < HIDE_AFTER_MS + 1000,
      ),
    [toasts, dismissedIds, now],
  );

  useEffect(() => {
    if (!hasRecent || paused) return;
    const timer = window.setInterval(() => {
      setNow(Date.now());
    }, 350);
    return () => window.clearInterval(timer);
  }, [hasRecent, paused]);

  // Prune dismissed IDs that are no longer in room.activeToasts
  useEffect(() => {
    const activeSet = new Set(toasts.map((t) => t.id));
    setDismissedIds((prev) => {
      let changed = false;
      const next = new Set<string>();
      for (const id of prev) {
        if (activeSet.has(id)) {
          next.add(id);
        } else {
          changed = true;
        }
      }
      return changed ? next : prev;
    });
  }, [toasts]);

  const visibleToasts = useMemo(() => {
    const sorted = [...toasts]
      .filter((t) => !dismissedIds.has(t.id))
      .filter((t) => paused || now - t.at < HIDE_AFTER_MS)
      .sort((a, b) => b.at - a.at)
      .slice(0, MAX_VISIBLE);
    return sorted;
  }, [toasts, dismissedIds, now, paused]);

  // Announce newest toast via hidden polite live region
  useEffect(() => {
    const newest = visibleToasts[0];
    if (!newest) return;
    if (announcedIdRef.current === null) {
      announcedIdRef.current = newest.id;
      return;
    }
    if (announcedIdRef.current !== newest.id) {
      announcedIdRef.current = newest.id;
      setAnnouncement(`${newest.title}. ${newest.subtitle}`);
    }
  }, [visibleToasts]);

  const handleDismiss = (id: string) => {
    setDismissedIds((prev) => {
      const next = new Set(prev);
      next.add(id);
      return next;
    });
    onDismiss?.(id);
  };

  return (
    <>
      <div className="sr-only" role="status" aria-live="polite" aria-atomic="true">
        {announcement}
      </div>

      {visibleToasts.length > 0 && (
        <div
          role="region"
          aria-label="Notifications"
          onMouseEnter={() => setPaused(true)}
          onMouseLeave={() => {
            setPaused(false);
            setNow(Date.now());
          }}
          onFocus={() => setPaused(true)}
          onBlur={(e) => {
            if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
              setPaused(false);
              setNow(Date.now());
            }
          }}
          className="pointer-events-none fixed right-6 top-20 z-40 flex w-[min(26rem,calc(100vw-3rem))] flex-col gap-3"
        >
          {visibleToasts.map((toast) => {
            const age = Math.max(0, now - toast.at);
            const isFading = !paused && age >= FADE_AFTER_MS;
            const accent = toast.color || 'var(--fh-accent)';
            const badgeId = findBadgeIdForToast(toast);

            return (
              <article
                key={toast.id}
                className={`fh-panel-sm fh-toast-in pointer-events-auto relative overflow-hidden p-4 transition-all duration-500 ${
                  isFading ? 'translate-x-4 opacity-0' : 'translate-x-0 opacity-100'
                }`}
                style={{
                  borderColor: `color-mix(in srgb, ${accent} 58%, var(--fh-border))`,
                  boxShadow:
                    toast.kind === 'badge'
                      ? `0 0 28px color-mix(in srgb, ${accent} 34%, transparent), inset 0 1px 0 var(--fh-bevel-top)`
                      : undefined,
                }}
              >
                {/* Accent rail */}
                <div
                  aria-hidden="true"
                  className="absolute inset-y-0 left-0 w-1.5"
                  style={{ backgroundColor: accent }}
                />

                {toast.kind === 'badge' && (
                  <div
                    aria-hidden="true"
                    className="fh-shimmer pointer-events-none absolute inset-0 opacity-60"
                  />
                )}

                <div className="relative flex items-start gap-3.5 pl-1.5">
                  <div
                    className="flex h-12 w-12 shrink-0 items-center justify-center rounded-lg border"
                    style={{
                      backgroundColor: `color-mix(in srgb, ${accent} 18%, var(--fh-surface-2))`,
                      borderColor: `color-mix(in srgb, ${accent} 48%, var(--fh-border))`,
                      color: accent,
                    }}
                  >
                    {badgeId ? (
                      <BadgeIcon badgeId={badgeId} size={30} />
                    ) : toast.kind === 'sfx' ? (
                      <Volume2 className="h-6 w-6" aria-hidden="true" />
                    ) : toast.kind === 'bet' ? (
                      <Trophy className="h-6 w-6" aria-hidden="true" />
                    ) : toast.kind === 'stat' ? (
                      <Flame className="h-6 w-6" aria-hidden="true" />
                    ) : (
                      <Sparkles className="h-6 w-6" aria-hidden="true" />
                    )}
                  </div>

                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span
                        className="text-[0.65rem] font-bold uppercase tracking-[0.16em]"
                        style={{ color: accent }}
                      >
                        {toast.kind === 'badge'
                          ? 'Badge Unlocked'
                          : toast.kind === 'sfx'
                            ? 'Sound Cue'
                            : toast.kind === 'bet'
                              ? 'Side Bet'
                              : toast.kind === 'stat'
                                ? 'Combat Highlight'
                                : 'War Room'}
                      </span>
                    </div>
                    <h3
                      className="fh-display mt-0.5 truncate text-base font-bold leading-snug"
                      style={{ color: 'var(--fh-text-heading)' }}
                    >
                      {toast.title}
                    </h3>
                    {toast.subtitle && (
                      <p
                        className="mt-0.5 text-sm leading-snug"
                        style={{ color: 'var(--fh-text-muted)' }}
                      >
                        {toast.subtitle}
                      </p>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() => handleDismiss(toast.id)}
                    aria-label={`Dismiss notification: ${toast.title}`}
                    className="fh-focus-ring flex h-8 w-8 shrink-0 items-center justify-center rounded-md border transition-colors"
                    style={{
                      borderColor: 'var(--fh-border)',
                      color: 'var(--fh-text-muted)',
                      backgroundColor: 'var(--fh-surface-2)',
                    }}
                  >
                    <X className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </>
  );
};
