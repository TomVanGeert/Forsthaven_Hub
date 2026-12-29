import React, { useEffect, useId, useRef, useState } from 'react';
import { Check, Delete, Lock, Unlock, X } from 'lucide-react';
import type { InitiativeEntry, Player } from '../../types/room';
import { ClassCrest } from '../Icons';
import { haptic, sliderFillStyle, useDialogLightDismiss } from './UndoToast';

export interface InitiativePickerProps {
  open: boolean;
  player: Player;
  entry: InitiativeEntry | undefined;
  onClose: () => void;
  onLock: (value: number) => void;
  onUnlock: () => void;
}

const KEYPAD_KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'CLR', '0', 'DEL'] as const;

function clampInitiative(num: number): number {
  return Math.max(1, Math.min(99, Math.round(num)));
}

export function InitiativePicker({
  open,
  player,
  entry,
  onClose,
  onLock,
  onUnlock,
}: InitiativePickerProps): React.JSX.Element {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const sliderId = useId();

  useDialogLightDismiss(dialogRef, onClose);

  const [value, setValue] = useState<number>(entry?.value ?? 50);
  const [hasValue, setHasValue] = useState<boolean>(entry?.value != null);
  const [digitBuffer, setDigitBuffer] = useState<string>('');

  useEffect(() => {
    if (!open) return;
    const initial = entry?.value ?? 50;
    setValue(clampInitiative(initial));
    setHasValue(entry?.value != null);
    setDigitBuffer('');
  }, [open, entry?.value, player.id]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open) {
      if (!dialog.open) {
        dialog.showModal();
      }
    } else if (dialog.open) {
      dialog.close();
    }
  }, [open]);

  const handleDigit = (key: string) => {
    haptic(14);
    if (key === 'CLR') {
      setDigitBuffer('');
      setHasValue(false);
      return;
    }
    if (key === 'DEL') {
      if (digitBuffer.length > 0) {
        const nextBuf = digitBuffer.slice(0, -1);
        setDigitBuffer(nextBuf);
        if (nextBuf.length === 0) {
          setHasValue(false);
        } else {
          setValue(clampInitiative(Number(nextBuf)));
          setHasValue(true);
        }
      } else {
        setHasValue(false);
      }
      return;
    }

    const nextBuf = digitBuffer.length >= 2 ? key : `${digitBuffer}${key}`;
    const parsed = Number(nextBuf);
    const clamped = nextBuf === '0' ? 1 : nextBuf === '00' ? 1 : clampInitiative(parsed);
    setDigitBuffer(nextBuf);
    setValue(clamped);
    setHasValue(true);
  };

  const applyNudge = (delta: number) => {
    haptic(12);
    setDigitBuffer('');
    setValue((prev) => clampInitiative((hasValue ? prev : 50) + delta));
    setHasValue(true);
  };

  const handleSliderChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const next = clampInitiative(Number(e.target.value));
    setDigitBuffer('');
    setValue(next);
    setHasValue(true);
  };

  const handleConfirmLock = () => {
    if (!hasValue) return;
    haptic([24, 30, 36]);
    onLock(clampInitiative(value));
    onClose();
  };

  const handleUnlock = () => {
    haptic(18);
    onUnlock();
    onClose();
  };

  const displayText = hasValue
    ? digitBuffer.length === 1
      ? digitBuffer
      : String(clampInitiative(value)).padStart(2, '0')
    : '--';

  const numericForSlider = hasValue ? clampInitiative(value) : 50;

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      onClose={onClose}
      className="fh-safe-bottom m-0 mt-auto max-h-[96dvh] w-full max-w-none overflow-y-auto overscroll-contain rounded-t-[28px] border border-b-0 border-[var(--fh-border-strong)] bg-[#0b131d] p-0 text-[var(--fh-text)] shadow-[0_-18px_50px_rgba(0,0,0,0.85)] [&::backdrop]:overflow-hidden [&::backdrop]:overscroll-contain [&::backdrop]:bg-black/75 [&::backdrop]:backdrop-blur-[3px]"
    >
      <div className="mx-auto flex w-full max-w-lg flex-col gap-3 px-4 pb-5 pt-2.5">
        {/* Grab handle */}
        <div className="mx-auto h-1.5 w-12 rounded-full bg-white/20" aria-hidden="true" />

        {/* Header */}
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div
              className="flex h-10 w-10 items-center justify-center rounded-xl border border-white/15 bg-black/35"
              style={{ boxShadow: `0 0 14px ${player.color}33` }}
            >
              <ClassCrest iconId={player.iconId} color={player.color} size={26} />
            </div>
            <div>
              <h2
                id={titleId}
                className="fh-display text-base font-bold leading-tight text-[var(--fh-text-heading)]"
              >
                Secret Initiative
              </h2>
              <p className="text-xs text-[var(--fh-text-muted)]">
                {player.name} · stays hidden on TV until flip
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close initiative picker"
            className="fh-focus-ring flex h-11 w-11 items-center justify-center rounded-xl border border-[var(--fh-border)] bg-[var(--fh-surface-2)] text-[var(--fh-text-muted)] active:scale-95"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Jumbo Readout */}
        <div
          className="relative flex items-center justify-between overflow-hidden rounded-2xl border px-4 py-2.5"
          style={{
            borderColor: hasValue ? 'var(--fh-accent)' : 'var(--fh-border)',
            background: hasValue
              ? 'linear-gradient(135deg, color-mix(in srgb, var(--fh-accent) 18%, #0e1722), #0a121c)'
              : '#0e1722',
            boxShadow: hasValue ? 'inset 0 0 28px var(--fh-accent-soft)' : undefined,
          }}
        >
          <div className="flex flex-col gap-0.5">
            <span className="text-[11px] font-bold uppercase tracking-[0.16em] text-[var(--fh-text-muted)]">
              {entry?.locked ? 'Currently Locked' : 'Selected Card'}
            </span>
            <span className="text-xs text-[var(--fh-text-subtle)]">
              {hasValue
                ? value <= 20
                  ? 'Lightning Fast'
                  : value <= 45
                    ? 'Early Turn'
                    : value <= 70
                      ? 'Mid Round'
                      : 'Late / Patient'
                : 'Tap keypad or drag slider'}
            </span>
          </div>

          <div
            className="fh-display fh-tabular text-5xl font-black leading-none tracking-wider"
            style={{
              color: hasValue ? 'var(--fh-text-heading)' : 'var(--fh-text-subtle)',
              textShadow: hasValue ? '0 0 24px var(--fh-accent-glow)' : undefined,
            }}
          >
            {displayText}
          </div>
        </div>

        {/* BOTH visible side-by-side: Calculator Keypad + Nudgers & Slider */}
        <div className="grid grid-cols-[1.18fr_0.92fr] gap-2.5">
          {/* Left: Jumbo Calculator Keypad */}
          <div className="grid grid-cols-3 gap-1.5" role="group" aria-label="Initiative keypad">
            {KEYPAD_KEYS.map((key) => {
              const isAction = key === 'CLR' || key === 'DEL';
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => handleDigit(key)}
                  aria-label={key === 'CLR' ? 'Clear' : key === 'DEL' ? 'Backspace' : key}
                  className={`fh-focus-ring fh-tabular flex min-h-[54px] select-none items-center justify-center rounded-xl border text-xl font-extrabold transition-transform active:scale-95 ${
                    isAction
                      ? 'border-[var(--fh-border)] bg-[var(--fh-surface)] text-sm tracking-wider text-[var(--fh-text-muted)]'
                      : 'border-[var(--fh-border)] bg-[var(--fh-surface-2)] text-[var(--fh-text-heading)] hover:border-[var(--fh-border-strong)]'
                  }`}
                >
                  {key === 'DEL' ? <Delete className="h-5 w-5" /> : key}
                </button>
              );
            })}
          </div>

          {/* Right: Nudgers & Quick Brackets */}
          <div className="flex flex-col justify-between gap-2">
            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                onClick={() => applyNudge(-5)}
                className="fh-focus-ring fh-tabular flex min-h-[54px] select-none items-center justify-center rounded-xl border border-[var(--fh-border)] bg-[var(--fh-surface-2)] text-lg font-extrabold text-sky-300 transition-transform active:scale-95"
              >
                -5
              </button>
              <button
                type="button"
                onClick={() => applyNudge(5)}
                className="fh-focus-ring fh-tabular flex min-h-[54px] select-none items-center justify-center rounded-xl border border-[var(--fh-border)] bg-[var(--fh-surface-2)] text-lg font-extrabold text-amber-300 transition-transform active:scale-95"
              >
                +5
              </button>
              <button
                type="button"
                onClick={() => applyNudge(-1)}
                className="fh-focus-ring fh-tabular flex min-h-[54px] select-none items-center justify-center rounded-xl border border-[var(--fh-border)] bg-[var(--fh-surface-2)] text-lg font-extrabold text-[var(--fh-text-heading)] transition-transform active:scale-95"
              >
                -1
              </button>
              <button
                type="button"
                onClick={() => applyNudge(1)}
                className="fh-focus-ring fh-tabular flex min-h-[54px] select-none items-center justify-center rounded-xl border border-[var(--fh-border)] bg-[var(--fh-surface-2)] text-lg font-extrabold text-[var(--fh-text-heading)] transition-transform active:scale-95"
              >
                +1
              </button>
            </div>

            <div className="rounded-xl border border-[var(--fh-border)] bg-[var(--fh-surface)] p-2">
              <div className="mb-1.5 text-center text-[10px] font-bold uppercase tracking-[0.14em] text-[var(--fh-text-muted)]">
                Quick Jump
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                {[10, 25, 50, 80].map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => {
                      haptic(12);
                      setDigitBuffer('');
                      setValue(preset);
                      setHasValue(true);
                    }}
                    className={`fh-focus-ring fh-tabular flex min-h-[38px] items-center justify-center rounded-lg border text-sm font-bold transition-transform active:scale-95 ${
                      hasValue && value === preset
                        ? 'border-[var(--fh-accent)] bg-[var(--fh-accent-soft)] text-[var(--fh-accent-2)]'
                        : 'border-white/10 bg-black/25 text-[var(--fh-text-muted)]'
                    }`}
                  >
                    {preset}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>

        {/* Full-Width Tactile 01–99 Range Slider */}
        <div className="rounded-2xl border border-[var(--fh-border)] bg-[var(--fh-surface)] px-3.5 pb-1.5 pt-2.5">
          <div className="flex items-center justify-between text-[11px] font-bold uppercase tracking-[0.14em] text-[var(--fh-text-muted)]">
            <label htmlFor={sliderId}>Slide 01–99</label>
            <span className="fh-tabular text-[var(--fh-accent-2)]">
              {hasValue ? `${String(clampInitiative(value)).padStart(2, '0')} / 99` : 'Move to pick'}
            </span>
          </div>
          <input
            id={sliderId}
            type="range"
            min={1}
            max={99}
            step={1}
            value={numericForSlider}
            aria-valuetext={hasValue ? `Initiative ${clampInitiative(value)}` : 'Not selected'}
            onChange={handleSliderChange}
            className="fh-slider"
            style={sliderFillStyle(numericForSlider, 1, 99)}
          />
          <div className="-mt-2 flex justify-between text-[10px] font-semibold text-[var(--fh-text-subtle)] fh-tabular">
            <span>01 FAST</span>
            <span>50</span>
            <span>99 SLOW</span>
          </div>
        </div>

        {/* Action Row */}
        <div className="flex items-center gap-2 pt-0.5">
          {entry?.locked ? (
            <button
              type="button"
              onClick={handleUnlock}
              className="fh-focus-ring flex min-h-[58px] shrink-0 items-center justify-center gap-1.5 rounded-2xl border border-rose-500/50 bg-rose-500/15 px-4 text-sm font-bold text-rose-200 transition-transform active:scale-95"
            >
              <Unlock className="h-4 w-4" />
              Unlock
            </button>
          ) : (
            <button
              type="button"
              onClick={onClose}
              className="fh-focus-ring flex min-h-[58px] shrink-0 items-center justify-center rounded-2xl border border-[var(--fh-border)] bg-[var(--fh-surface-2)] px-4 text-sm font-bold text-[var(--fh-text-muted)] transition-transform active:scale-95"
            >
              Cancel
            </button>
          )}

          <button
            type="button"
            disabled={!hasValue}
            onClick={handleConfirmLock}
            className="fh-focus-ring flex min-h-[58px] flex-1 items-center justify-center gap-2 rounded-2xl border border-[var(--fh-accent-2)] bg-[var(--fh-accent)] px-5 text-base font-black uppercase tracking-wider text-[var(--fh-accent-ink)] shadow-[0_0_24px_var(--fh-accent-glow)] transition-transform active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-40 disabled:shadow-none"
          >
            {entry?.locked ? <Check className="h-5 w-5 stroke-[2.5]" /> : <Lock className="h-5 w-5 stroke-[2.5]" />}
            LOCK IN SECRET
          </button>
        </div>
      </div>
    </dialog>
  );
}
