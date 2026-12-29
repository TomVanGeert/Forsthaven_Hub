import React, { useEffect, useRef, useState } from 'react';
import { RotateCcw, X } from 'lucide-react';

export interface UndoItem {
  id: string;
  label: string;
  detail?: string;
  color?: string;
  createdAt: number;
  undo: () => void;
}

export const UNDO_DURATION_MS = 5000;

/**
 * Lightweight tactile haptic pulse guarded for unsupported browsers (e.g., iOS Safari).
 */
export function haptic(pattern: number | number[] = 18): void {
  if (typeof navigator === 'undefined') return;
  if (typeof navigator.vibrate !== 'function') return;
  try {
    navigator.vibrate(pattern);
  } catch {
    // Ignore vibration errors in restricted contexts.
  }
}

/**
 * Helper to generate inline style custom properties for .fh-slider active fill sync.
 */
export function sliderFillStyle(
  value: number,
  min: number,
  max: number,
  accentColor?: string,
): React.CSSProperties {
  const vars: Record<string, string> = {
    '--control-value': String(value),
    '--attr-min': String(min),
    '--attr-max': String(max),
  };
  if (accentColor) {
    vars['--slider-fill-color'] = accentColor;
    vars['--slider-thumb-color'] = accentColor;
  }
  return vars as React.CSSProperties;
}

/**
 * Declarative closedby="any" + pointerdown/pointerup bounds fallback for browsers without support.
 */
export function useDialogLightDismiss(
  dialogRef: React.RefObject<HTMLDialogElement | null>,
  onClose: () => void,
): void {
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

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
        onCloseRef.current();
      }
      pressedOutside = false;
    };

    dialog.addEventListener('pointerdown', handlePointerDown);
    dialog.addEventListener('pointerup', handlePointerUp);
    return () => {
      dialog.removeEventListener('pointerdown', handlePointerDown);
      dialog.removeEventListener('pointerup', handlePointerUp);
    };
  }, [dialogRef]);
}

export interface UndoToastProps {
  item: UndoItem | null;
  onUndo: (item: UndoItem) => void;
  onDismiss: () => void;
}

export function UndoToast({ item, onUndo, onDismiss }: UndoToastProps): React.JSX.Element | null {
  const [remainingPct, setRemainingPct] = useState(100);

  useEffect(() => {
    if (!item) return;
    setRemainingPct(100);

    const startAt = item.createdAt;
    const deadline = startAt + UNDO_DURATION_MS;

    const timerId = window.setTimeout(() => {
      onDismiss();
    }, UNDO_DURATION_MS);

    let rafId = 0;
    const tick = () => {
      const left = Math.max(0, deadline - Date.now());
      setRemainingPct((left / UNDO_DURATION_MS) * 100);
      if (left > 0) {
        rafId = window.requestAnimationFrame(tick);
      }
    };
    rafId = window.requestAnimationFrame(tick);

    return () => {
      window.clearTimeout(timerId);
      window.cancelAnimationFrame(rafId);
    };
  }, [item, onDismiss]);

  if (!item) return null;

  const barColor = item.color ?? 'var(--fh-accent)';

  return (
    <div
      className="fh-toast-in pointer-events-none fixed inset-x-0 z-40 flex justify-center px-3"
      style={{
        bottom: 'calc(4.75rem + env(safe-area-inset-bottom, 0px))',
      }}
      role="status"
      aria-live="polite"
    >
      <div
        className="pointer-events-auto relative flex w-full max-w-md items-center gap-2.5 overflow-hidden rounded-2xl border border-[var(--fh-border-strong)] bg-[color-mix(in_srgb,var(--fh-surface)_95%,black)] py-2 pl-3.5 pr-2 shadow-[0_14px_34px_rgba(0,0,0,0.65)] backdrop-blur-md"
        style={{
          boxShadow: `0 12px 30px rgba(0,0,0,0.65), 0 0 18px color-mix(in srgb, ${barColor} 22%, transparent)`,
        }}
      >
        <span
          className="h-2.5 w-2.5 shrink-0 rounded-full"
          style={{
            backgroundColor: barColor,
            boxShadow: `0 0 10px ${barColor}`,
          }}
        />
        <div className="min-w-0 flex-1 py-0.5">
          <div className="text-[13px] font-bold leading-snug text-[var(--fh-text-heading)] break-words">
            {item.label}
          </div>
          {item.detail && (
            <div className="text-[11px] leading-tight text-[var(--fh-text-muted)] break-words">
              {item.detail}
            </div>
          )}
        </div>

        <button
          type="button"
          onClick={() => {
            haptic([12, 24, 12]);
            onUndo(item);
          }}
          className="fh-focus-ring flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-xl border border-[var(--fh-accent)] bg-[var(--fh-accent-soft)] px-3.5 text-sm font-extrabold tracking-wide text-[var(--fh-accent-2)] transition-transform active:scale-95"
        >
          <RotateCcw className="h-4 w-4" />
          UNDO
        </button>

        <button
          type="button"
          onClick={onDismiss}
          aria-label="Dismiss notification"
          className="fh-focus-ring flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-[var(--fh-text-muted)] transition-colors hover:bg-white/10 hover:text-[var(--fh-text-heading)] active:scale-95"
        >
          <X className="h-4 w-4" />
        </button>

        {/* Shrinking 5-second countdown bar */}
        <div className="absolute inset-x-0 bottom-0 h-[3px] bg-white/10">
          <div
            className="h-full origin-left transition-none"
            style={{
              width: `${remainingPct}%`,
              backgroundColor: barColor,
            }}
          />
        </div>
      </div>
    </div>
  );
}
