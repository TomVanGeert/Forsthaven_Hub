import React, { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { Check, Cloud, Copy, Link2, Smartphone, Wifi, X } from 'lucide-react';
import { FrosthavenCrest } from './Icons';

export interface QrModalProps {
  open: boolean;
  onClose: () => void;
  roomCode: string;
  onOpenPhoneHere?: () => void;
  modeLabel?: 'Cloud Sync (Firebase)' | 'Local Live-Sync';
  scenarioTitle?: string;
}

async function copyText(text: string): Promise<boolean> {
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

/** Accessible native modal dialog for joining a Frosthaven War Room via QR code or room code. */
export const QrModal: React.FC<QrModalProps> = ({
  open,
  onClose,
  roomCode,
  onOpenPhoneHere,
  modeLabel,
  scenarioTitle,
}) => {
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const titleId = useId();
  const [copiedTarget, setCopiedTarget] = useState<'code' | 'link' | null>(null);
  const copyTimerRef = useRef<number | null>(null);

  const joinUrl = useMemo(() => {
    if (typeof window === 'undefined') {
      return `#/room/${encodeURIComponent(roomCode)}?role=phone`;
    }
    return `${window.location.origin}${window.location.pathname}#/room/${roomCode}?role=phone`;
  }, [roomCode]);

  // Declarative closedby="any" + mandatory pointerdown/pointerup fallback for browsers without support
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    dialog.setAttribute('closedby', 'any');

    if ('closedBy' in HTMLDialogElement.prototype) {
      return;
    }

    const isOutside = (event: PointerEvent) => {
      const rect = dialog.getBoundingClientRect();
      return (
        event.clientX < rect.left ||
        event.clientX > rect.right ||
        event.clientY < rect.top ||
        event.clientY > rect.bottom
      );
    };

    let pressedOutside = false;
    const handlePointerDown = (event: PointerEvent) => {
      pressedOutside = isOutside(event);
    };
    const handlePointerUp = (event: PointerEvent) => {
      if (pressedOutside && isOutside(event)) {
        dialog.close();
      }
      pressedOutside = false;
    };

    dialog.addEventListener('pointerdown', handlePointerDown);
    dialog.addEventListener('pointerup', handlePointerUp);
    return () => {
      dialog.removeEventListener('pointerdown', handlePointerDown);
      dialog.removeEventListener('pointerup', handlePointerUp);
    };
  }, []);

  // Synchronize open prop with native showModal() / close()
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (open && !dialog.open) {
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  const handleNativeClose = useCallback(() => {
    const dialog = dialogRef.current;
    if (dialog) {
      dialog.returnValue = '';
    }
    setCopiedTarget(null);
    if (open) {
      onClose();
    }
  }, [open, onClose]);

  const handleCopy = useCallback(async (target: 'code' | 'link', value: string) => {
    const ok = await copyText(value);
    if (!ok) return;
    setCopiedTarget(target);
    if (copyTimerRef.current !== null) {
      window.clearTimeout(copyTimerRef.current);
    }
    copyTimerRef.current = window.setTimeout(() => {
      setCopiedTarget(null);
      copyTimerRef.current = null;
    }, 2000);
  }, []);

  const isCloud = modeLabel === 'Cloud Sync (Firebase)';

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      onClose={handleNativeClose}
      className="m-auto w-[min(92vw,29rem)] max-h-[90dvh] overflow-y-auto overscroll-contain border-0 bg-transparent p-0 text-inherit backdrop:overflow-hidden backdrop:overscroll-contain backdrop:bg-slate-950/75 backdrop:backdrop-blur-md"
    >
      <div className="fh-panel relative p-6 sm:p-7">
        <div className="relative z-10">
          {/* Header */}
          <div className="flex items-start justify-between gap-4">
            <div className="flex items-center gap-3">
              <FrosthavenCrest className="h-10 w-10 shrink-0" />
              <div>
                <h1
                  id={titleId}
                  className="fh-display text-lg font-bold tracking-[0.08em] uppercase leading-tight text-[var(--fh-text-heading)]"
                >
                  Join War Room
                </h1>
                {scenarioTitle ? (
                  <p className="mt-0.5 text-xs text-[var(--fh-text-muted)] truncate max-w-[16rem]">
                    {scenarioTitle}
                  </p>
                ) : (
                  <p className="mt-0.5 text-xs text-[var(--fh-text-muted)]">
                    Scan with any party phone
                  </p>
                )}
              </div>
            </div>

            <form method="dialog">
              <button
                type="submit"
                aria-label="Close join dialog"
                className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-md border border-[var(--fh-border)] bg-[var(--fh-surface-2)] text-[var(--fh-text)] transition hover:border-[var(--fh-border-strong)] hover:bg-[var(--fh-accent-soft)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--fh-accent)]"
              >
                <X className="h-4 w-4" />
              </button>
            </form>
          </div>

          {/* Sync Mode Badge */}
          {modeLabel && (
            <div className="mt-4 flex justify-center">
              <span
                className="inline-flex items-center gap-2 rounded-full border px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.1em]"
                style={{
                  borderColor: isCloud
                    ? 'color-mix(in srgb, var(--fh-success, #34d399) 45%, transparent)'
                    : 'color-mix(in srgb, var(--fh-warning, #fbbf24) 45%, transparent)',
                  backgroundColor: isCloud
                    ? 'color-mix(in srgb, var(--fh-success, #34d399) 14%, transparent)'
                    : 'color-mix(in srgb, var(--fh-warning, #fbbf24) 14%, transparent)',
                  color: isCloud
                    ? 'var(--fh-success, #34d399)'
                    : 'var(--fh-warning, #fbbf24)',
                }}
              >
                {isCloud ? <Cloud className="h-3.5 w-3.5" /> : <Wifi className="h-3.5 w-3.5" />}
                <span
                  className="h-1.5 w-1.5 rounded-full"
                  style={{
                    backgroundColor: isCloud
                      ? 'var(--fh-success, #34d399)'
                      : 'var(--fh-warning, #fbbf24)',
                  }}
                  aria-hidden="true"
                />
                {modeLabel}
              </span>
            </div>
          )}

          {/* Scannable QR Code */}
          <div className="mt-5 flex flex-col items-center">
            <div
              className="rounded-xl border bg-white p-4"
              style={{
                boxShadow: '0 0 32px var(--fh-accent-glow, rgba(56, 189, 248, 0.22))',
                borderColor: 'var(--fh-border)',
              }}
            >
              <QRCodeSVG
                value={joinUrl}
                size={204}
                level="M"
                includeMargin={false}
                bgColor="#ffffff"
                fgColor="#07111a"
                title={`QR code to join room ${roomCode}`}
              />
            </div>

            {/* Large Tabular Room Code */}
            <div className="mt-5 w-full rounded-lg border border-[var(--fh-border)] bg-[var(--fh-surface-2)]/80 px-4 py-3 text-center">
              <div className="text-[10px] font-semibold uppercase tracking-[0.22em] text-[var(--fh-text-subtle)]">
                Room Code
              </div>
              <div className="fh-display fh-tabular mt-1 text-3xl sm:text-4xl font-black tracking-[0.22em] text-[var(--fh-accent-2)] select-all">
                {roomCode}
              </div>
            </div>

            {/* Join URL preview */}
            <p
              className="mt-2.5 w-full truncate text-center text-[11px] text-[var(--fh-text-subtle)]"
              title={joinUrl}
            >
              {joinUrl}
            </p>
          </div>

          {/* Action Buttons */}
          <div className="mt-5 grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => handleCopy('code', roomCode)}
              className="flex cursor-pointer items-center justify-center gap-2 rounded-lg border border-[var(--fh-border)] bg-[var(--fh-surface-2)] px-3 py-2.5 text-xs font-semibold uppercase tracking-[0.08em] text-[var(--fh-text)] transition hover:border-[var(--fh-border-strong)] hover:bg-[var(--fh-surface-3)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--fh-accent)]"
            >
              {copiedTarget === 'code' ? (
                <>
                  <Check className="h-4 w-4 text-[var(--fh-success)]" />
                  <span>Code Copied</span>
                </>
              ) : (
                <>
                  <Copy className="h-4 w-4" />
                  <span>Copy Code</span>
                </>
              )}
            </button>

            <button
              type="button"
              autoFocus
              onClick={() => handleCopy('link', joinUrl)}
              className="flex cursor-pointer items-center justify-center gap-2 rounded-lg border border-[var(--fh-border-strong)] bg-[var(--fh-accent-soft)] px-3 py-2.5 text-xs font-semibold uppercase tracking-[0.08em] text-[var(--fh-accent-2)] transition hover:brightness-110 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--fh-accent)]"
            >
              {copiedTarget === 'link' ? (
                <>
                  <Check className="h-4 w-4 text-[var(--fh-success)]" />
                  <span>Link Copied</span>
                </>
              ) : (
                <>
                  <Link2 className="h-4 w-4" />
                  <span>Copy Join Link</span>
                </>
              )}
            </button>
          </div>

          {/* Optional switch to Phone Controller */}
          {onOpenPhoneHere && (
            <button
              type="button"
              onClick={() => {
                dialogRef.current?.close();
                onOpenPhoneHere();
              }}
              className="mt-2.5 flex w-full cursor-pointer items-center justify-center gap-2 rounded-lg border border-[var(--fh-border)] bg-[var(--fh-surface-2)]/70 px-4 py-2.5 text-xs font-semibold uppercase tracking-[0.1em] text-[var(--fh-text)] transition hover:border-[var(--fh-border-strong)] hover:bg-[var(--fh-surface-3)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--fh-accent)]"
            >
              <Smartphone className="h-4 w-4 text-[var(--fh-accent-2)]" />
              <span>Open Phone Controller Here</span>
            </button>
          )}

          {/* Screen-reader live region for copy feedback */}
          <span className="sr-only" aria-live="polite">
            {copiedTarget === 'code'
              ? `Room code ${roomCode} copied to clipboard.`
              : copiedTarget === 'link'
                ? 'Join link copied to clipboard.'
                : ''}
          </span>
        </div>
      </div>
    </dialog>
  );
};
