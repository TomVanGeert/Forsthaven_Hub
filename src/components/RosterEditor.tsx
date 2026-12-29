import React, { useCallback, useEffect, useId, useRef, useState } from 'react';
import { Check, Plus, Trash2, Users, X } from 'lucide-react';
import type { ClassIconId, Player } from '../types/room';
import {
  CLASS_ICONS,
  PLAYER_COLORS,
  createEmptyStats,
  uid,
} from '../lib/constants';
import { ClassCrest } from './Icons';

export interface RosterEditorProps {
  open: boolean;
  onClose: () => void;
  players: Player[];
  onSave: (nextPlayers: Player[]) => void;
}

const MAX_PLAYERS = 6;
const MIN_PLAYERS = 1;

/** Accessible native modal dialog for editing the party roster (1–6 heroes). */
export const RosterEditor: React.FC<RosterEditorProps> = ({
  open,
  onClose,
  players,
  onSave,
}) => {
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const titleId = useId();
  const [draft, setDraft] = useState<Player[]>([]);
  const [validationError, setValidationError] = useState<string | null>(null);

  // Clone incoming players each time dialog opens so edits stay isolated until Save.
  useEffect(() => {
    if (open) {
      setDraft(
        players.map((p) => ({
          ...p,
          stats: { ...p.stats },
          badges: [...p.badges],
        })),
      );
      setValidationError(null);
    }
  }, [open, players]);

  // Declarative closedby="any" + pointerdown/pointerup fallback for browsers without support.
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

  // Synchronize open prop with native showModal() / close().
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (open && !dialog.open) {
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  const handleNativeClose = useCallback(() => {
    const dialog = dialogRef.current;
    if (dialog) {
      dialog.returnValue = '';
    }
    if (open) {
      onClose();
    }
  }, [open, onClose]);

  const updatePlayer = (id: string, patch: Partial<Player>) => {
    setDraft((prev) => prev.map((p) => (p.id === id ? { ...p, ...patch } : p)));
    if (validationError) setValidationError(null);
  };

  const handleAddHero = () => {
    setDraft((prev) => {
      if (prev.length >= MAX_PLAYERS) return prev;
      const usedColors = new Set(prev.map((p) => p.color));
      const usedIcons = new Set(prev.map((p) => p.iconId));
      const nextColor =
        PLAYER_COLORS.find((c) => !usedColors.has(c)) ??
        PLAYER_COLORS[prev.length % PLAYER_COLORS.length];
      const nextIcon: ClassIconId =
        CLASS_ICONS.find((icon) => !usedIcons.has(icon.id))?.id ??
        CLASS_ICONS[prev.length % CLASS_ICONS.length].id;

      return [
        ...prev,
        {
          id: uid('p'),
          name: `Hero ${prev.length + 1}`,
          classTitle: 'Wanderer',
          color: nextColor,
          iconId: nextIcon,
          stats: createEmptyStats(),
          badges: [],
          betPoints: 0,
        },
      ];
    });
  };

  const handleRemoveHero = (id: string) => {
    setDraft((prev) => {
      if (prev.length <= MIN_PLAYERS) return prev;
      return prev.filter((p) => p.id !== id);
    });
  };

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    const cleaned = draft.map((p) => ({
      ...p,
      name: p.name.trim(),
      classTitle: p.classTitle.trim() || 'Adventurer',
    }));
    if (cleaned.some((p) => !p.name)) {
      setValidationError('Every hero needs a name before saving.');
      return;
    }
    onSave(cleaned);
    onClose();
  };

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      onClose={handleNativeClose}
      className="m-auto w-[min(94vw,54rem)] max-h-[92dvh] overflow-y-auto overscroll-contain border-0 bg-transparent p-0 text-inherit backdrop:overflow-hidden backdrop:overscroll-contain backdrop:bg-slate-950/75 backdrop:backdrop-blur-md"
    >
      <div className="fh-panel relative p-5 sm:p-7">
        <form onSubmit={handleSubmit} className="relative z-10 flex flex-col gap-5">
          {/* Header */}
          <div className="flex items-start justify-between gap-4">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-[var(--fh-border-strong)] bg-[var(--fh-accent-soft)] text-[var(--fh-accent-2)]">
                <Users className="h-5 w-5" />
              </div>
              <div>
                <h1
                  id={titleId}
                  className="fh-display text-lg font-bold uppercase tracking-[0.08em] text-[var(--fh-text-heading)] sm:text-xl"
                >
                  Edit Party Roster
                </h1>
                <p className="mt-0.5 text-xs text-[var(--fh-text-muted)]">
                  Customize names, titles, colors, and spoiler-free crests ({draft.length} /{' '}
                  {MAX_PLAYERS} heroes).
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label="Close roster editor"
              className="fh-focus-ring cursor-pointer rounded-lg border border-[var(--fh-border)] bg-[var(--fh-surface-2)]/80 p-2 text-[var(--fh-text-muted)] transition hover:border-[var(--fh-border-strong)] hover:text-[var(--fh-text-heading)]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {validationError && (
            <div
              role="alert"
              className="rounded-lg border border-[var(--fh-danger)]/50 bg-[var(--fh-danger)]/10 px-3.5 py-2.5 text-xs font-medium text-[var(--fh-text-heading)]"
            >
              {validationError}
            </div>
          )}

          {/* Hero Cards */}
          <div className="grid gap-4 md:grid-cols-2">
            {draft.map((player, index) => (
              <div
                key={player.id}
                className="fh-panel-sm flex flex-col gap-3.5 p-4"
                style={{ borderColor: `${player.color}55` }}
              >
                <div className="relative z-10 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <div
                      className="flex h-12 w-12 shrink-0 items-center justify-center rounded-lg border bg-[var(--fh-bg)]/60"
                      style={{
                        borderColor: `${player.color}88`,
                        boxShadow: `0 0 14px ${player.color}33`,
                      }}
                    >
                      <ClassCrest iconId={player.iconId} color={player.color} size={30} />
                    </div>
                    <span className="text-[11px] font-bold uppercase tracking-[0.18em] text-[var(--fh-text-muted)]">
                      Hero {index + 1}
                    </span>
                  </div>

                  <button
                    type="button"
                    onClick={() => handleRemoveHero(player.id)}
                    disabled={draft.length <= MIN_PLAYERS}
                    aria-label={`Remove ${player.name || `Hero ${index + 1}`}`}
                    title={
                      draft.length <= MIN_PLAYERS
                        ? 'At least 1 hero is required'
                        : 'Remove hero'
                    }
                    className="fh-focus-ring cursor-pointer rounded-md p-1.5 text-[var(--fh-text-subtle)] transition hover:bg-[var(--fh-danger)]/15 hover:text-[var(--fh-danger)] disabled:cursor-not-allowed disabled:opacity-35"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>

                <div className="relative z-10 grid grid-cols-2 gap-2.5">
                  <label className="flex flex-col gap-1">
                    <span className="text-[10px] font-bold uppercase tracking-[0.14em] text-[var(--fh-text-muted)]">
                      Name
                    </span>
                    <input
                      type="text"
                      maxLength={24}
                      required
                      value={player.name}
                      onChange={(e) => updatePlayer(player.id, { name: e.target.value })}
                      placeholder="Hero name"
                      className="fh-focus-ring rounded-md border border-[var(--fh-border)] bg-[var(--fh-bg)]/70 px-2.5 py-2 text-sm font-semibold text-[var(--fh-text-heading)] placeholder:text-[var(--fh-text-subtle)]"
                    />
                  </label>
                  <label className="flex flex-col gap-1">
                    <span className="text-[10px] font-bold uppercase tracking-[0.14em] text-[var(--fh-text-muted)]">
                      Class Title
                    </span>
                    <input
                      type="text"
                      maxLength={32}
                      value={player.classTitle}
                      onChange={(e) => updatePlayer(player.id, { classTitle: e.target.value })}
                      placeholder="e.g. Frostblade"
                      className="fh-focus-ring rounded-md border border-[var(--fh-border)] bg-[var(--fh-bg)]/70 px-2.5 py-2 text-sm text-[var(--fh-text-heading)] placeholder:text-[var(--fh-text-subtle)]"
                    />
                  </label>
                </div>

                {/* Color swatches */}
                <div className="relative z-10">
                  <span className="mb-1.5 block text-[10px] font-bold uppercase tracking-[0.14em] text-[var(--fh-text-muted)]">
                    Accent Color
                  </span>
                  <div className="flex flex-wrap gap-2">
                    {PLAYER_COLORS.map((swatch) => {
                      const selected = player.color.toLowerCase() === swatch.toLowerCase();
                      return (
                        <button
                          key={swatch}
                          type="button"
                          onClick={() => updatePlayer(player.id, { color: swatch })}
                          aria-label={`Select color ${swatch}`}
                          aria-pressed={selected}
                          className={`fh-focus-ring flex h-7 w-7 cursor-pointer items-center justify-center rounded-full border transition ${
                            selected
                              ? 'scale-110 border-white shadow-[0_0_12px_rgba(255,255,255,0.4)]'
                              : 'border-black/30 opacity-80 hover:opacity-100'
                          }`}
                          style={{ backgroundColor: swatch }}
                        >
                          {selected && <Check className="h-3.5 w-3.5 stroke-[3] text-slate-950" />}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Spoiler-free class crest picker */}
                <div className="relative z-10">
                  <span className="mb-1.5 block text-[10px] font-bold uppercase tracking-[0.14em] text-[var(--fh-text-muted)]">
                    Class Crest
                  </span>
                  <div className="grid grid-cols-4 gap-1.5 sm:grid-cols-8 md:grid-cols-4 lg:grid-cols-8">
                    {CLASS_ICONS.map((icon) => {
                      const selected = player.iconId === icon.id;
                      return (
                        <button
                          key={icon.id}
                          type="button"
                          onClick={() => updatePlayer(player.id, { iconId: icon.id })}
                          aria-label={`${icon.label} crest`}
                          aria-pressed={selected}
                          title={icon.label}
                          className={`fh-focus-ring flex cursor-pointer items-center justify-center rounded-md border p-1.5 transition ${
                            selected
                              ? 'border-[var(--fh-accent)] bg-[var(--fh-accent-soft)]'
                              : 'border-[var(--fh-border)] bg-[var(--fh-bg)]/45 hover:border-[var(--fh-border-strong)]'
                          }`}
                        >
                          <ClassCrest
                            iconId={icon.id}
                            color={selected ? player.color : 'var(--fh-text-muted)'}
                            size={20}
                          />
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            ))}
          </div>

          {/* Footer actions */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--fh-border)] pt-4">
            <button
              type="button"
              onClick={handleAddHero}
              disabled={draft.length >= MAX_PLAYERS}
              className="fh-focus-ring inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[var(--fh-border-strong)] bg-[var(--fh-surface-2)]/80 px-3.5 py-2 text-xs font-bold uppercase tracking-[0.1em] text-[var(--fh-text-heading)] transition hover:bg-[var(--fh-accent-soft)] disabled:cursor-not-allowed disabled:opacity-45"
            >
              <Plus className="h-4 w-4" />
              Add Hero ({draft.length}/{MAX_PLAYERS})
            </button>

            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={onClose}
                className="fh-focus-ring cursor-pointer rounded-lg border border-[var(--fh-border)] bg-transparent px-4 py-2 text-xs font-semibold text-[var(--fh-text-muted)] transition hover:border-[var(--fh-border-strong)] hover:text-[var(--fh-text-heading)]"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="fh-focus-ring inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-[var(--fh-accent)] px-5 py-2 text-xs font-bold uppercase tracking-[0.12em] text-[var(--fh-accent-ink)] shadow-[0_0_16px_var(--fh-accent-glow)] transition hover:brightness-110"
              >
                <Check className="h-4 w-4 stroke-[2.5]" />
                Save Roster
              </button>
            </div>
          </div>
        </form>
      </div>
    </dialog>
  );
};
