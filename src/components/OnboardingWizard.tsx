import React, { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import {
  ArrowLeft,
  ArrowRight,
  Castle,
  Check,
  Cloud,
  Copy,
  Link2,
  Plus,
  Rocket,
  Shield,
  Skull,
  Smartphone,
  Snowflake,
  Sparkles,
  Sun,
  Swords,
  Trash2,
  Users,
  Wifi,
  X,
} from 'lucide-react';
import type {
  BossCard,
  ClassIconId,
  OutpostState,
  Player,
  RoomState,
  Season,
  TVModeId,
  TVThemeId,
} from '../types/room';
import {
  CLASS_ICONS,
  PLAYER_COLORS,
  THEMES,
  createDefaultBosses,
  createEmptyStats,
  uid,
} from '../lib/constants';
import { ClassCrest, FrosthavenCrest } from './Icons';

export interface OnboardingWizardProps {
  open: boolean;
  room: RoomState;
  syncMode: 'cloud' | 'local';
  onComplete: (mutator: (prev: RoomState) => RoomState) => void;
  onSkip: () => void;
  onOpenPhoneHere?: () => void;
}

type StepIndex = 0 | 1 | 2 | 3;
type EnemySetupMode = 'clean' | 'sample' | 'custom';

const MAX_PLAYERS = 6;
const MIN_PLAYERS = 1;

const STEPS: Array<{ id: string; label: string; shortLabel: string }> = [
  { id: 'scenario', label: 'Scenario & Theme', shortLabel: 'Scenario' },
  { id: 'party', label: 'Party Roster', shortLabel: 'Party' },
  { id: 'outpost', label: 'Outpost Snapshot', shortLabel: 'Outpost' },
  { id: 'invite', label: 'Invite & Launch', shortLabel: 'Launch' },
];

function parseClampedInt(raw: string, fallback: number, min: number, max: number): number {
  const cleaned = raw.trim();
  if (!cleaned || cleaned === '-') return fallback;
  const parsed = Number.parseInt(cleaned, 10);
  if (!Number.isFinite(parsed)) return fallback;
  return Math.max(min, Math.min(max, Math.round(parsed)));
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

export const OnboardingWizard: React.FC<OnboardingWizardProps> = ({
  open,
  room,
  syncMode,
  onComplete,
  onSkip,
  onOpenPhoneHere,
}) => {
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const stepHeadingRef = useRef<HTMLHeadingElement | null>(null);
  const firstInvalidNameRef = useRef<HTMLInputElement | null>(null);
  const titleId = useId();
  const baseId = useId();
  const copyTimerRef = useRef<number | null>(null);
  const completedRef = useRef(false);

  const [step, setStep] = useState<StepIndex>(0);

  // Step 1: Scenario & Theme
  const [scenarioNumRaw, setScenarioNumRaw] = useState<string>(String(room.scenarioNumber));
  const [scenarioTitle, setScenarioTitle] = useState<string>('');
  const [selectedTheme, setSelectedTheme] = useState<TVThemeId>(room.theme);
  const [season, setSeason] = useState<Season>(room.outpost.season);
  const [weekRaw, setWeekRaw] = useState<string>(String(room.outpost.week));
  const [enemyMode, setEnemyMode] = useState<EnemySetupMode>('clean');
  const [customBossName, setCustomBossName] = useState<string>('');
  const [customBossHpRaw, setCustomBossHpRaw] = useState<string>('40');
  const [customBossShieldRaw, setCustomBossShieldRaw] = useState<string>('0');
  const [stepError, setStepError] = useState<string | null>(null);

  // Step 2: Party
  const [playersDraft, setPlayersDraft] = useState<Player[]>(() =>
    room.players.map((p) => ({ ...p, stats: { ...p.stats }, badges: [...p.badges] })),
  );
  const [invalidPlayerId, setInvalidPlayerId] = useState<string | null>(null);

  // Step 3: Outpost snapshot
  const [outpostDraft, setOutpostDraft] = useState({
    morale: String(room.outpost.morale),
    prosperity: String(room.outpost.prosperity),
    defense: String(room.outpost.defense),
    inspiration: String(room.outpost.inspiration),
    lumber: String(room.outpost.lumber),
    metal: String(room.outpost.metal),
    hide: String(room.outpost.hide),
    gold: String(room.outpost.gold),
  });

  // Step 4: Launch options
  const [initialTvMode, setInitialTvMode] = useState<Extract<TVModeId, 'combat' | 'outpost'>>(
    'combat',
  );
  const [copiedTarget, setCopiedTarget] = useState<'code' | 'link' | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const joinUrl = useMemo(() => {
    if (typeof window === 'undefined') {
      return `#/room/${encodeURIComponent(room.roomCode)}?role=phone`;
    }
    return `${window.location.origin}${window.location.pathname}#/room/${room.roomCode}?role=phone`;
  }, [room.roomCode]);

  // Reset form state whenever wizard opens for a room
  useEffect(() => {
    if (!open) return;
    completedRef.current = false;
    setStep(0);
    setSubmitting(false);
    setStepError(null);
    setInvalidPlayerId(null);
    setCopiedTarget(null);
    setScenarioNumRaw(String(room.scenarioNumber));
    setScenarioTitle('');
    setSelectedTheme(room.theme);
    setSeason(room.outpost.season);
    setWeekRaw(String(room.outpost.week));
    setEnemyMode('clean');
    setCustomBossName('');
    setCustomBossHpRaw('40');
    setCustomBossShieldRaw('0');
    setInitialTvMode('combat');
    setPlayersDraft(
      room.players.map((p) => ({
        ...p,
        stats: { ...p.stats },
        badges: [...p.badges],
      })),
    );
    setOutpostDraft({
      morale: String(room.outpost.morale),
      prosperity: String(room.outpost.prosperity),
      defense: String(room.outpost.defense),
      inspiration: String(room.outpost.inspiration),
      lumber: String(room.outpost.lumber),
      metal: String(room.outpost.metal),
      hide: String(room.outpost.hide),
      gold: String(room.outpost.gold),
    });
    // Only reset when `open` transitions to true or room code changes
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, room.roomCode]);

  // Live theme preview while wizard is open; restore saved room theme on skip/close
  useEffect(() => {
    if (!open) return;
    document.documentElement.dataset.theme = selectedTheme;
    return () => {
      if (!completedRef.current) {
        document.documentElement.dataset.theme = room.theme;
      }
    };
  }, [open, selectedTheme, room.theme]);

  // Declarative closedby="closerequest" so backdrop mis-clicks don't lose setup progress,
  // while Esc & mobile back gesture still dismiss cleanly.
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    dialog.setAttribute('closedby', 'closerequest');
  }, []);

  // Sync open prop with native showModal() / close()
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  // Move focus to the new step heading when navigating between steps
  const didMountStepRef = useRef(false);
  useEffect(() => {
    if (!open) {
      didMountStepRef.current = false;
      return;
    }
    if (!didMountStepRef.current) {
      didMountStepRef.current = true;
      return;
    }
    stepHeadingRef.current?.focus();
  }, [step, open]);

  // Focus first invalid hero name input after validation failure
  useEffect(() => {
    if (invalidPlayerId && firstInvalidNameRef.current) {
      firstInvalidNameRef.current.focus();
    }
  }, [invalidPlayerId]);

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
    if (open && !completedRef.current) {
      document.documentElement.dataset.theme = room.theme;
      onSkip();
    }
  }, [open, onSkip, room.theme]);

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

  const updatePlayer = (id: string, patch: Partial<Player>) => {
    setPlayersDraft((prev) => prev.map((p) => (p.id === id ? { ...p, ...patch } : p)));
    if (invalidPlayerId === id && typeof patch.name === 'string' && patch.name.trim()) {
      setInvalidPlayerId(null);
      setStepError(null);
    }
  };

  const handleAddHero = () => {
    setPlayersDraft((prev) => {
      if (prev.length >= MAX_PLAYERS) return prev;
      const usedColors = new Set(prev.map((p) => p.color.toLowerCase()));
      const usedIcons = new Set(prev.map((p) => p.iconId));
      const nextColor =
        PLAYER_COLORS.find((c) => !usedColors.has(c.toLowerCase())) ??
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
    setPlayersDraft((prev) => {
      if (prev.length <= MIN_PLAYERS) return prev;
      return prev.filter((p) => p.id !== id);
    });
    if (invalidPlayerId === id) {
      setInvalidPlayerId(null);
      setStepError(null);
    }
  };

  const validateCurrentStep = (targetStep: StepIndex): boolean => {
    if (targetStep === 0 && enemyMode === 'custom') {
      const hp = parseClampedInt(customBossHpRaw, 0, 0, 9999);
      if (!customBossName.trim()) {
        setStepError('Give your starting boss/enemy a name, or switch back to Clean board.');
        return false;
      }
      if (hp < 1) {
        setStepError('Starting boss HP must be at least 1.');
        return false;
      }
    }

    if (targetStep === 1) {
      const missing = playersDraft.find((p) => !p.name.trim());
      if (missing) {
        setInvalidPlayerId(missing.id);
        setStepError('Every hero needs a name before continuing.');
        return false;
      }
    }

    setStepError(null);
    setInvalidPlayerId(null);
    return true;
  };

  const goToStep = (next: StepIndex) => {
    if (next > step && !validateCurrentStep(step)) return;
    setStepError(null);
    setStep(next);
  };

  const handleStepSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    if (submitting) return;

    if (step < 3) {
      if (!validateCurrentStep(step)) return;
      setStep((step + 1) as StepIndex);
      return;
    }

    // Final validation pass before committing
    if (!validateCurrentStep(1)) {
      setStep(1);
      return;
    }

    setSubmitting(true);
    const parsedScenarioNum = parseClampedInt(scenarioNumRaw, room.scenarioNumber, 0, 999);
    const finalScenarioTitle = (
      scenarioTitle.trim() ||
      room.scenarioTitle.trim() ||
      `Scenario ${parsedScenarioNum}`
    ).slice(0, 120);
    const parsedWeek = parseClampedInt(weekRaw, room.outpost.week, 0, 999);

    const cleanedPlayers: Player[] = playersDraft.map((p) => ({
      ...p,
      name: p.name.trim().slice(0, 60),
      classTitle: (p.classTitle.trim() || 'Adventurer').slice(0, 60),
      stats: { ...p.stats },
      badges: [...p.badges],
    }));

    const nextBosses: BossCard[] =
      enemyMode === 'sample'
        ? createDefaultBosses()
        : enemyMode === 'custom'
          ? [
              {
                id: uid('boss'),
                name: customBossName.trim().slice(0, 80),
                rank: 'boss',
                maxHp: parseClampedInt(customBossHpRaw, 40, 1, 9999),
                hp: parseClampedInt(customBossHpRaw, 40, 1, 9999),
                shield: parseClampedInt(customBossShieldRaw, 0, 0, 99),
                retaliate: 0,
                conditions: [],
                initiative: null,
                color: '#ef4444',
                standee: 'BOSS',
              },
            ]
          : [];

    const now = Date.now();
    completedRef.current = true;

    onComplete((prev) => {
      const existingInitByOwner = new Map(
        prev.initiatives.filter((entry) => entry.kind === 'player').map((entry) => [entry.ownerId, entry]),
      );

      const nextOutpost: OutpostState = {
        ...prev.outpost,
        season,
        week: parsedWeek,
        morale: parseClampedInt(outpostDraft.morale, prev.outpost.morale, -10, 20),
        prosperity: parseClampedInt(outpostDraft.prosperity, prev.outpost.prosperity, 1, 9),
        defense: parseClampedInt(outpostDraft.defense, prev.outpost.defense, 0, 200),
        inspiration: parseClampedInt(outpostDraft.inspiration, prev.outpost.inspiration, 0, 99),
        lumber: parseClampedInt(outpostDraft.lumber, prev.outpost.lumber, 0, 9999),
        metal: parseClampedInt(outpostDraft.metal, prev.outpost.metal, 0, 9999),
        hide: parseClampedInt(outpostDraft.hide, prev.outpost.hide, 0, 9999),
        gold: parseClampedInt(outpostDraft.gold, prev.outpost.gold, 0, 999999),
      };

      const nextInitiatives = cleanedPlayers.map((player) => {
        const existing = existingInitByOwner.get(player.id);
        if (existing) {
          return {
            ...existing,
            label: player.name,
            color: player.color,
          };
        }
        return {
          ownerId: player.id,
          kind: 'player' as const,
          label: player.name,
          color: player.color,
          value: null,
          locked: false,
        };
      });

      return {
        ...prev,
        theme: selectedTheme,
        tvMode: initialTvMode,
        scenarioNumber: parsedScenarioNum,
        scenarioTitle: finalScenarioTitle,
        scenarioActive: true,
        round: 1,
        players: cleanedPlayers,
        initiatives: nextInitiatives,
        bosses: nextBosses,
        outpost: nextOutpost,
        activeToasts: [
          ...prev.activeToasts.slice(-5),
          {
            id: uid('toast'),
            kind: 'system',
            title: `War Room Ready — #${parsedScenarioNum}`,
            subtitle: `${finalScenarioTitle} · ${cleanedPlayers.length} ${cleanedPlayers.length === 1 ? 'hero' : 'heroes'}`,
            at: now,
          },
        ],
      };
    });
  };

  const adjustOutpostField = (
    field: keyof typeof outpostDraft,
    delta: number,
    min: number,
    max: number,
  ) => {
    setOutpostDraft((prev) => {
      const current = parseClampedInt(prev[field], min, min, max);
      const next = Math.max(min, Math.min(max, current + delta));
      return { ...prev, [field]: String(next) };
    });
  };

  const displayScenarioTitle = scenarioTitle.trim() || room.scenarioTitle || 'Whiteout Approach';
  const displayScenarioNum = parseClampedInt(scenarioNumRaw, room.scenarioNumber, 0, 999);
  const activeThemeMeta = THEMES.find((t) => t.id === selectedTheme) ?? THEMES[0];
  const connectedDevices = Math.max(1, room.memberUids.length);

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      onClose={handleNativeClose}
      className="m-auto w-[min(96vw,54rem)] max-h-[94dvh] border-0 bg-transparent p-0 text-inherit backdrop:overflow-hidden backdrop:overscroll-contain backdrop:bg-slate-950/80 backdrop:backdrop-blur-md"
    >
      <div className="fh-panel flex max-h-[92dvh] flex-col overflow-hidden">
        <form
          onSubmit={handleStepSubmit}
          noValidate
          className="relative z-10 flex min-h-0 flex-1 flex-col"
        >
          {/* Sticky Header + Progress Tracker */}
          <div className="shrink-0 border-b border-[var(--fh-border)] px-4 pb-3.5 pt-4 sm:px-6 sm:pt-5">
            <div className="flex items-start justify-between gap-3">
              <div className="flex min-w-0 items-center gap-3">
                <FrosthavenCrest className="h-9 w-9 shrink-0 drop-shadow-[0_0_12px_var(--fh-accent-glow)] sm:h-10 sm:w-10" />
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h1
                      id={titleId}
                      className="fh-display text-base font-bold uppercase tracking-[0.08em] text-[var(--fh-text-heading)] sm:text-xl"
                    >
                      New War Room Setup
                    </h1>
                    <span className="fh-tabular rounded-full border border-[var(--fh-border-strong)] bg-[var(--fh-accent-soft)] px-2.5 py-0.5 text-[11px] font-bold tracking-[0.14em] text-[var(--fh-accent-2)]">
                      {room.roomCode}
                    </span>
                  </div>
                  <p className="mt-0.5 text-xs text-[var(--fh-text-muted)]">
                    Configure your table in under a minute — or skip anytime and tweak later.
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={onSkip}
                aria-label="Skip room setup"
                className="fh-focus-ring flex min-h-[44px] min-w-[44px] shrink-0 cursor-pointer items-center justify-center rounded-lg border border-[var(--fh-border)] bg-[var(--fh-surface-2)]/75 text-[var(--fh-text-muted)] transition hover:border-[var(--fh-border-strong)] hover:text-[var(--fh-text-heading)]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Step progress indicator */}
            <nav aria-label="Setup progress" className="mt-3.5">
              <ol className="grid grid-cols-4 gap-1.5 sm:gap-2">
                {STEPS.map((s, idx) => {
                  const stepIdx = idx as StepIndex;
                  const active = step === stepIdx;
                  const done = step > stepIdx;
                  return (
                    <li key={s.id}>
                      <button
                        type="button"
                        onClick={() => goToStep(stepIdx)}
                        aria-current={active ? 'step' : undefined}
                        className={`fh-focus-ring flex min-h-[48px] w-full cursor-pointer flex-col items-center justify-center gap-1 rounded-lg border px-1 py-1.5 text-[10px] font-bold uppercase tracking-[0.02em] transition sm:min-h-[40px] sm:flex-row sm:justify-start sm:gap-1.5 sm:px-3 sm:text-[11px] sm:tracking-[0.06em] ${
                          active
                            ? 'border-[var(--fh-accent)] bg-[var(--fh-accent-soft)] text-[var(--fh-text-heading)] shadow-[0_0_12px_var(--fh-accent-glow)]'
                            : done
                              ? 'border-[var(--fh-success)]/45 bg-[var(--fh-success)]/12 text-[var(--fh-text-heading)] hover:border-[var(--fh-success)]/70'
                              : 'border-[var(--fh-border)] bg-[var(--fh-bg)]/40 text-[var(--fh-text-muted)] hover:border-[var(--fh-border-strong)]'
                        }`}
                      >
                        <span
                          className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[10px] font-black ${
                            active
                              ? 'bg-[var(--fh-accent)] text-[var(--fh-accent-ink)]'
                              : done
                                ? 'bg-[var(--fh-success)] text-slate-950'
                                : 'border border-[var(--fh-border-strong)] text-[var(--fh-text-muted)]'
                          }`}
                        >
                          {done ? <Check className="h-3 w-3 stroke-[3]" /> : idx + 1}
                        </span>
                        <span className="truncate hidden sm:inline">{s.label}</span>
                        <span className="leading-none sm:hidden">{s.shortLabel}</span>
                      </button>
                    </li>
                  );
                })}
              </ol>
            </nav>
          </div>

          {/* Scrollable Step Body */}
          <div className="fh-scroll min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 py-4 sm:px-6 sm:py-5">
            {stepError && (
              <div
                role="alert"
                id={`${baseId}-step-error`}
                className="mb-4 rounded-lg border border-[var(--fh-danger)]/55 bg-[var(--fh-danger)]/12 px-3.5 py-2.5 text-xs font-semibold text-[var(--fh-text-heading)]"
              >
                {stepError}
              </div>
            )}

            {/* STEP 1: SCENARIO & THEME */}
            <div hidden={step !== 0} className={step === 0 ? 'flex flex-col gap-5' : 'hidden'}>
              <div>
                <h2
                  ref={step === 0 ? stepHeadingRef : undefined}
                  tabIndex={-1}
                  className="fh-display text-base font-bold uppercase tracking-[0.08em] text-[var(--fh-text-heading)] outline-none sm:text-lg"
                >
                  Step 1 · Scenario &amp; Atmosphere
                </h2>
                <p className="mt-0.5 text-xs text-[var(--fh-text-muted)]">
                  Name tonight&apos;s scenario and preview how it looks on your TV.
                </p>
              </div>

              {/* Scenario Number & Title */}
              <div className="grid gap-3 sm:grid-cols-[7.5rem_1fr]">
                <div>
                  <label
                    htmlFor={`${baseId}-sc-num`}
                    className="mb-1.5 block text-[11px] font-bold uppercase tracking-[0.14em] text-[var(--fh-text-muted)]"
                  >
                    Scenario #
                  </label>
                  <input
                    id={`${baseId}-sc-num`}
                    name="scenarioNumber"
                    type="text"
                    inputMode="numeric"
                    enterKeyHint="next"
                    maxLength={3}
                    value={scenarioNumRaw}
                    onChange={(e) => {
                      const digits = e.target.value.replace(/[^\d]/g, '').slice(0, 3);
                      setScenarioNumRaw(digits);
                    }}
                    placeholder="1"
                    className="fh-tabular fh-focus-ring min-h-[48px] w-full rounded-lg border border-[var(--fh-border-strong)] bg-[var(--fh-bg)]/70 px-3 text-center text-base font-bold text-[var(--fh-text-heading)] placeholder:text-[var(--fh-text-subtle)]"
                  />
                </div>
                <div>
                  <label
                    htmlFor={`${baseId}-sc-title`}
                    className="mb-1.5 block text-[11px] font-bold uppercase tracking-[0.14em] text-[var(--fh-text-muted)]"
                  >
                    Scenario Title <span className="font-normal text-[var(--fh-text-subtle)]">(optional)</span>
                  </label>
                  <input
                    id={`${baseId}-sc-title`}
                    name="scenarioTitle"
                    type="text"
                    enterKeyHint="next"
                    maxLength={120}
                    autoFocus
                    value={scenarioTitle}
                    onChange={(e) => setScenarioTitle(e.target.value)}
                    placeholder={`e.g. Whiteout Approach`}
                    className="fh-focus-ring min-h-[48px] w-full rounded-lg border border-[var(--fh-border-strong)] bg-[var(--fh-bg)]/70 px-3.5 text-base font-semibold text-[var(--fh-text-heading)] placeholder:text-[var(--fh-text-subtle)]"
                  />
                </div>
              </div>

              {/* Theme Picker (live preview) */}
              <fieldset className="border-0 p-0">
                <legend className="mb-2 text-[11px] font-bold uppercase tracking-[0.14em] text-[var(--fh-text-muted)]">
                  TV Theme <span className="font-normal text-[var(--fh-text-subtle)]">(previews live)</span>
                </legend>
                <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                  {THEMES.map((theme) => {
                    const active = selectedTheme === theme.id;
                    return (
                      <label
                        key={theme.id}
                        className={`fh-focus-ring relative flex min-h-[68px] cursor-pointer flex-col justify-between rounded-lg border p-2.5 transition has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-[var(--fh-accent)] ${
                          active
                            ? 'border-[var(--fh-accent)] bg-[var(--fh-accent-soft)] shadow-[0_0_16px_var(--fh-accent-glow)]'
                            : 'border-[var(--fh-border)] bg-[var(--fh-bg)]/50 hover:border-[var(--fh-border-strong)]'
                        }`}
                      >
                        <input
                          type="radio"
                          name="onboardingTheme"
                          value={theme.id}
                          checked={active}
                          onChange={() => setSelectedTheme(theme.id)}
                          className="sr-only"
                        />
                        <div className="flex items-center justify-between gap-2">
                          <span
                            className="h-5 w-5 rounded-full border border-white/25"
                            style={{
                              background: `linear-gradient(135deg, ${theme.bgPreview} 15%, ${theme.accentSoft} 60%, ${theme.accent})`,
                            }}
                          />
                          {active && (
                            <span className="flex h-5 w-5 items-center justify-center rounded-full bg-[var(--fh-accent)] text-[var(--fh-accent-ink)]">
                              <Check className="h-3 w-3 stroke-[3]" />
                            </span>
                          )}
                        </div>
                        <div className="mt-2">
                          <div className="text-xs font-bold leading-tight text-[var(--fh-text-heading)]">
                            {theme.label}
                          </div>
                          <div className="mt-0.5 text-[10px] leading-tight text-[var(--fh-text-muted)]">
                            {theme.subtitle}
                          </div>
                        </div>
                      </label>
                    );
                  })}
                </div>
              </fieldset>

              {/* Season & Week */}
              <div className="grid gap-3 sm:grid-cols-[1fr_10rem]">
                <fieldset className="border-0 p-0">
                  <legend className="mb-1.5 text-[11px] font-bold uppercase tracking-[0.14em] text-[var(--fh-text-muted)]">
                    Current Season
                  </legend>
                  <div className="grid grid-cols-2 gap-2">
                    <label
                      className={`flex min-h-[48px] cursor-pointer items-center justify-center gap-2 rounded-lg border px-3 text-sm font-semibold transition has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-[var(--fh-accent)] ${
                        season === 'winter'
                          ? 'border-[var(--fh-accent)] bg-[var(--fh-accent-soft)] text-[var(--fh-text-heading)]'
                          : 'border-[var(--fh-border)] bg-[var(--fh-bg)]/50 text-[var(--fh-text-muted)] hover:border-[var(--fh-border-strong)]'
                      }`}
                    >
                      <input
                        type="radio"
                        name="onboardingSeason"
                        value="winter"
                        checked={season === 'winter'}
                        onChange={() => setSeason('winter')}
                        className="sr-only"
                      />
                      <Snowflake className="h-4 w-4 text-sky-400" />
                      Winter
                    </label>
                    <label
                      className={`flex min-h-[48px] cursor-pointer items-center justify-center gap-2 rounded-lg border px-3 text-sm font-semibold transition has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-[var(--fh-accent)] ${
                        season === 'summer'
                          ? 'border-[var(--fh-accent)] bg-[var(--fh-accent-soft)] text-[var(--fh-text-heading)]'
                          : 'border-[var(--fh-border)] bg-[var(--fh-bg)]/50 text-[var(--fh-text-muted)] hover:border-[var(--fh-border-strong)]'
                      }`}
                    >
                      <input
                        type="radio"
                        name="onboardingSeason"
                        value="summer"
                        checked={season === 'summer'}
                        onChange={() => setSeason('summer')}
                        className="sr-only"
                      />
                      <Sun className="h-4 w-4 text-amber-400" />
                      Summer
                    </label>
                  </div>
                </fieldset>

                <div>
                  <label
                    htmlFor={`${baseId}-week`}
                    className="mb-1.5 block text-[11px] font-bold uppercase tracking-[0.14em] text-[var(--fh-text-muted)]"
                  >
                    Campaign Week
                  </label>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      aria-label="Decrease week"
                      onClick={() =>
                        setWeekRaw((prev) => String(Math.max(0, parseClampedInt(prev, 1, 0, 999) - 1)))
                      }
                      className="fh-focus-ring flex min-h-[48px] min-w-[42px] cursor-pointer items-center justify-center rounded-lg border border-[var(--fh-border)] bg-[var(--fh-surface-2)]/75 text-base font-bold text-[var(--fh-text-heading)] hover:border-[var(--fh-border-strong)]"
                    >
                      -
                    </button>
                    <input
                      id={`${baseId}-week`}
                      name="week"
                      type="text"
                      inputMode="numeric"
                      maxLength={3}
                      value={weekRaw}
                      onChange={(e) => setWeekRaw(e.target.value.replace(/[^\d]/g, '').slice(0, 3))}
                      className="fh-tabular fh-focus-ring min-h-[48px] w-full min-w-0 rounded-lg border border-[var(--fh-border-strong)] bg-[var(--fh-bg)]/70 px-2 text-center text-base font-bold text-[var(--fh-text-heading)]"
                    />
                    <button
                      type="button"
                      aria-label="Increase week"
                      onClick={() =>
                        setWeekRaw((prev) => String(Math.min(999, parseClampedInt(prev, 1, 0, 999) + 1)))
                      }
                      className="fh-focus-ring flex min-h-[48px] min-w-[42px] cursor-pointer items-center justify-center rounded-lg border border-[var(--fh-border)] bg-[var(--fh-surface-2)]/75 text-base font-bold text-[var(--fh-text-heading)] hover:border-[var(--fh-border-strong)]"
                    >
                      +
                    </button>
                  </div>
                </div>
              </div>

              {/* Boss / Enemy starting state */}
              <fieldset className="border-0 p-0">
                <legend className="mb-2 text-[11px] font-bold uppercase tracking-[0.14em] text-[var(--fh-text-muted)]">
                  Starting Boss / Enemy Tracker
                </legend>
                <div className="grid gap-2 sm:grid-cols-3">
                  {(
                    [
                      {
                        id: 'clean' as const,
                        label: 'Clean Board',
                        desc: 'No demo boss card',
                        icon: <Sparkles className="h-4 w-4" />,
                      },
                      {
                        id: 'sample' as const,
                        label: 'Sample Boss',
                        desc: 'Rimeguard Captain (42 HP)',
                        icon: <Shield className="h-4 w-4" />,
                      },
                      {
                        id: 'custom' as const,
                        label: 'Add Boss Now',
                        desc: 'Set name & HP',
                        icon: <Skull className="h-4 w-4" />,
                      },
                    ]
                  ).map((opt) => {
                    const active = enemyMode === opt.id;
                    return (
                      <label
                        key={opt.id}
                        className={`flex min-h-[58px] cursor-pointer items-center gap-2.5 rounded-lg border p-2.5 transition has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-[var(--fh-accent)] ${
                          active
                            ? 'border-[var(--fh-accent)] bg-[var(--fh-accent-soft)] text-[var(--fh-text-heading)]'
                            : 'border-[var(--fh-border)] bg-[var(--fh-bg)]/50 text-[var(--fh-text-muted)] hover:border-[var(--fh-border-strong)]'
                        }`}
                      >
                        <input
                          type="radio"
                          name="enemySetupMode"
                          value={opt.id}
                          checked={active}
                          onChange={() => {
                            setEnemyMode(opt.id);
                            setStepError(null);
                          }}
                          className="sr-only"
                        />
                        <span className={active ? 'text-[var(--fh-accent-2)]' : ''}>{opt.icon}</span>
                        <span className="min-w-0">
                          <span className="block text-xs font-bold leading-tight text-[var(--fh-text-heading)]">
                            {opt.label}
                          </span>
                          <span className="block text-[10px] leading-tight text-[var(--fh-text-muted)]">
                            {opt.desc}
                          </span>
                        </span>
                      </label>
                    );
                  })}
                </div>

                {enemyMode === 'custom' && (
                  <div className="mt-3 grid gap-2.5 rounded-lg border border-[var(--fh-border)] bg-[var(--fh-bg)]/45 p-3 sm:grid-cols-[1fr_6.5rem_6rem]">
                    <div>
                      <label
                        htmlFor={`${baseId}-boss-name`}
                        className="mb-1 block text-[10px] font-bold uppercase tracking-[0.14em] text-[var(--fh-text-muted)]"
                      >
                        Boss / Enemy Name
                      </label>
                      <input
                        id={`${baseId}-boss-name`}
                        type="text"
                        maxLength={80}
                        value={customBossName}
                        onChange={(e) => {
                          setCustomBossName(e.target.value);
                          if (stepError) setStepError(null);
                        }}
                        placeholder="e.g. Glacial Warden"
                        className="fh-focus-ring min-h-[44px] w-full rounded-md border border-[var(--fh-border-strong)] bg-[var(--fh-bg)]/80 px-3 text-base font-semibold text-[var(--fh-text-heading)] placeholder:text-[var(--fh-text-subtle)]"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor={`${baseId}-boss-hp`}
                        className="mb-1 block text-[10px] font-bold uppercase tracking-[0.14em] text-[var(--fh-text-muted)]"
                      >
                        Max HP
                      </label>
                      <input
                        id={`${baseId}-boss-hp`}
                        type="text"
                        inputMode="numeric"
                        maxLength={4}
                        value={customBossHpRaw}
                        onChange={(e) => {
                          setCustomBossHpRaw(e.target.value.replace(/[^\d]/g, '').slice(0, 4));
                          if (stepError) setStepError(null);
                        }}
                        className="fh-tabular fh-focus-ring min-h-[44px] w-full rounded-md border border-[var(--fh-border-strong)] bg-[var(--fh-bg)]/80 px-2.5 text-center text-base font-bold text-[var(--fh-text-heading)]"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor={`${baseId}-boss-shield`}
                        className="mb-1 block text-[10px] font-bold uppercase tracking-[0.14em] text-[var(--fh-text-muted)]"
                      >
                        Shield
                      </label>
                      <input
                        id={`${baseId}-boss-shield`}
                        type="text"
                        inputMode="numeric"
                        maxLength={2}
                        value={customBossShieldRaw}
                        onChange={(e) =>
                          setCustomBossShieldRaw(e.target.value.replace(/[^\d]/g, '').slice(0, 2))
                        }
                        className="fh-tabular fh-focus-ring min-h-[44px] w-full rounded-md border border-[var(--fh-border-strong)] bg-[var(--fh-bg)]/80 px-2.5 text-center text-base font-bold text-[var(--fh-text-heading)]"
                      />
                    </div>
                  </div>
                )}
              </fieldset>
            </div>

            {/* STEP 2: PARTY ROSTER */}
            <div hidden={step !== 1} className={step === 1 ? 'flex flex-col gap-4' : 'hidden'}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2
                    ref={step === 1 ? stepHeadingRef : undefined}
                    tabIndex={-1}
                    className="fh-display text-base font-bold uppercase tracking-[0.08em] text-[var(--fh-text-heading)] outline-none sm:text-lg"
                  >
                    Step 2 · Your Party
                  </h2>
                  <p className="mt-0.5 text-xs text-[var(--fh-text-muted)]">
                    Rename your heroes, pick colors &amp; crests ({playersDraft.length}/{MAX_PLAYERS}).
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleAddHero}
                  disabled={playersDraft.length >= MAX_PLAYERS}
                  className="fh-focus-ring inline-flex min-h-[42px] cursor-pointer items-center gap-1.5 rounded-lg border border-[var(--fh-border-strong)] bg-[var(--fh-surface-2)]/85 px-3.5 text-xs font-bold uppercase tracking-[0.08em] text-[var(--fh-text-heading)] transition hover:bg-[var(--fh-accent-soft)] disabled:cursor-not-allowed disabled:opacity-45"
                >
                  <Plus className="h-4 w-4" />
                  Add Hero
                </button>
              </div>

              <div className="grid gap-3 md:grid-cols-2">
                {playersDraft.map((player, index) => {
                  const isInvalid = invalidPlayerId === player.id;
                  return (
                    <div
                      key={player.id}
                      className="fh-panel-sm flex flex-col gap-3 p-3.5"
                      style={{
                        borderColor: isInvalid ? 'var(--fh-danger)' : `${player.color}55`,
                      }}
                    >
                      <div className="relative z-10 flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2.5">
                          <div
                            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border bg-[var(--fh-bg)]/60"
                            style={{
                              borderColor: `${player.color}88`,
                              boxShadow: `0 0 12px ${player.color}33`,
                            }}
                          >
                            <ClassCrest iconId={player.iconId} color={player.color} size={24} />
                          </div>
                          <span className="text-[11px] font-bold uppercase tracking-[0.16em] text-[var(--fh-text-muted)]">
                            Hero {index + 1}
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleRemoveHero(player.id)}
                          disabled={playersDraft.length <= MIN_PLAYERS}
                          aria-label={`Remove ${player.name || `Hero ${index + 1}`}`}
                          className="fh-focus-ring flex min-h-[38px] min-w-[38px] cursor-pointer items-center justify-center rounded-md text-[var(--fh-text-subtle)] transition hover:bg-[var(--fh-danger)]/15 hover:text-[var(--fh-danger)] disabled:cursor-not-allowed disabled:opacity-35"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>

                      <div className="relative z-10 grid grid-cols-2 gap-2">
                        <div>
                          <label
                            htmlFor={`${baseId}-p-name-${player.id}`}
                            className="mb-1 block text-[10px] font-bold uppercase tracking-[0.14em] text-[var(--fh-text-muted)]"
                          >
                            Name
                          </label>
                          <input
                            ref={isInvalid ? firstInvalidNameRef : undefined}
                            id={`${baseId}-p-name-${player.id}`}
                            type="text"
                            maxLength={24}
                            aria-invalid={isInvalid || undefined}
                            aria-describedby={isInvalid ? `${baseId}-step-error` : undefined}
                            value={player.name}
                            onChange={(e) => updatePlayer(player.id, { name: e.target.value })}
                            placeholder="Hero name"
                            className={`fh-focus-ring min-h-[44px] w-full rounded-md border bg-[var(--fh-bg)]/70 px-2.5 text-base font-semibold text-[var(--fh-text-heading)] placeholder:text-[var(--fh-text-subtle)] ${
                              isInvalid ? 'border-[var(--fh-danger)]' : 'border-[var(--fh-border)]'
                            }`}
                          />
                        </div>
                        <div>
                          <label
                            htmlFor={`${baseId}-p-class-${player.id}`}
                            className="mb-1 block text-[10px] font-bold uppercase tracking-[0.14em] text-[var(--fh-text-muted)]"
                          >
                            Class / Role
                          </label>
                          <input
                            id={`${baseId}-p-class-${player.id}`}
                            type="text"
                            maxLength={32}
                            value={player.classTitle}
                            onChange={(e) => updatePlayer(player.id, { classTitle: e.target.value })}
                            placeholder="e.g. Drifter"
                            className="fh-focus-ring min-h-[44px] w-full rounded-md border border-[var(--fh-border)] bg-[var(--fh-bg)]/70 px-2.5 text-base text-[var(--fh-text-heading)] placeholder:text-[var(--fh-text-subtle)]"
                          />
                        </div>
                      </div>

                      <div className="relative z-10 flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap gap-1.5" role="group" aria-label={`Color for ${player.name || `Hero ${index + 1}`}`}>
                          {PLAYER_COLORS.map((swatch) => {
                            const selected = player.color.toLowerCase() === swatch.toLowerCase();
                            return (
                              <button
                                key={swatch}
                                type="button"
                                onClick={() => updatePlayer(player.id, { color: swatch })}
                                aria-label={`Select color ${swatch}`}
                                aria-pressed={selected}
                                className={`fh-focus-ring flex h-6 w-6 cursor-pointer items-center justify-center rounded-full border transition ${
                                  selected
                                    ? 'scale-110 border-white shadow-[0_0_10px_rgba(255,255,255,0.4)]'
                                    : 'border-black/30 opacity-80 hover:opacity-100'
                                }`}
                                style={{ backgroundColor: swatch }}
                              >
                                {selected && <Check className="h-3 w-3 stroke-[3] text-slate-950" />}
                              </button>
                            );
                          })}
                        </div>

                        <div className="flex flex-wrap gap-1" role="group" aria-label={`Crest for ${player.name || `Hero ${index + 1}`}`}>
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
                                className={`fh-focus-ring flex h-7 w-7 cursor-pointer items-center justify-center rounded border transition ${
                                  selected
                                    ? 'border-[var(--fh-accent)] bg-[var(--fh-accent-soft)]'
                                    : 'border-[var(--fh-border)] bg-[var(--fh-bg)]/45 hover:border-[var(--fh-border-strong)]'
                                }`}
                              >
                                <ClassCrest
                                  iconId={icon.id}
                                  color={selected ? player.color : 'var(--fh-text-muted)'}
                                  size={16}
                                />
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* STEP 3: OUTPOST SNAPSHOT */}
            <div hidden={step !== 2} className={step === 2 ? 'flex flex-col gap-4' : 'hidden'}>
              <div>
                <h2
                  ref={step === 2 ? stepHeadingRef : undefined}
                  tabIndex={-1}
                  className="fh-display text-base font-bold uppercase tracking-[0.08em] text-[var(--fh-text-heading)] outline-none sm:text-lg"
                >
                  Step 3 · Outpost Snapshot <span className="text-xs font-normal text-[var(--fh-text-muted)]">(optional)</span>
                </h2>
                <p className="mt-0.5 text-xs text-[var(--fh-text-muted)]">
                  Already mid-campaign? Punch in your current Outpost numbers now — or skip straight to Invite.
                </p>
              </div>

              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                {(
                  [
                    { key: 'morale', label: 'Morale', min: -10, max: 20, step: 1 },
                    { key: 'prosperity', label: 'Prosperity', min: 1, max: 9, step: 1 },
                    { key: 'defense', label: 'Defense', min: 0, max: 200, step: 5 },
                    { key: 'inspiration', label: 'Inspiration', min: 0, max: 99, step: 1 },
                    { key: 'lumber', label: 'Lumber', min: 0, max: 9999, step: 1 },
                    { key: 'metal', label: 'Metal', min: 0, max: 9999, step: 1 },
                    { key: 'hide', label: 'Hide', min: 0, max: 9999, step: 1 },
                    { key: 'gold', label: 'Gold', min: 0, max: 999999, step: 5 },
                  ] as const
                ).map((field) => {
                  const allowNegative = field.min < 0;
                  return (
                  <div
                    key={field.key}
                    className="fh-panel-sm flex flex-col gap-2 p-3"
                  >
                    <label
                      htmlFor={`${baseId}-op-${field.key}`}
                      className="relative z-10 text-[10px] font-bold uppercase tracking-[0.16em] text-[var(--fh-text-muted)]"
                    >
                      {field.label}
                    </label>
                    <div className="relative z-10 flex items-center gap-1">
                      <button
                        type="button"
                        aria-label={`Decrease ${field.label}`}
                        onClick={() => adjustOutpostField(field.key, -field.step, field.min, field.max)}
                        className="fh-focus-ring flex min-h-[42px] min-w-[36px] shrink-0 cursor-pointer items-center justify-center rounded-md border border-[var(--fh-border)] bg-[var(--fh-surface-2)]/80 text-sm font-bold text-[var(--fh-text-heading)] hover:border-[var(--fh-border-strong)]"
                      >
                        -
                      </button>
                      <input
                        id={`${baseId}-op-${field.key}`}
                        type="text"
                        inputMode={allowNegative ? 'text' : 'numeric'}
                        value={outpostDraft[field.key]}
                        onChange={(e) => {
                          const raw = e.target.value;
                          const cleaned = allowNegative
                            ? raw.replace(/[^\d-]/g, '').replace(/(?!^)-/g, '').slice(0, 4)
                            : raw.replace(/[^\d]/g, '').slice(0, 6);
                          setOutpostDraft((prev) => ({ ...prev, [field.key]: cleaned }));
                        }}
                        className="fh-tabular fh-focus-ring min-h-[42px] w-full min-w-0 rounded-md border border-[var(--fh-border-strong)] bg-[var(--fh-bg)]/75 px-1.5 text-center text-base font-bold text-[var(--fh-text-heading)]"
                      />
                      <button
                        type="button"
                        aria-label={`Increase ${field.label}`}
                        onClick={() => adjustOutpostField(field.key, field.step, field.min, field.max)}
                        className="fh-focus-ring flex min-h-[42px] min-w-[36px] shrink-0 cursor-pointer items-center justify-center rounded-md border border-[var(--fh-border)] bg-[var(--fh-surface-2)]/80 text-sm font-bold text-[var(--fh-text-heading)] hover:border-[var(--fh-border-strong)]"
                      >
                        +
                      </button>
                    </div>
                  </div>
                  );
                })}
              </div>
              <p className="text-[11px] text-[var(--fh-text-subtle)]">
                Herbs, soldiers, guards, and campaign chronicle can be updated anytime from the Outpost tab on your phone or TV.
              </p>
            </div>

            {/* STEP 4: INVITE PARTY & LAUNCH */}
            <div hidden={step !== 3} className={step === 3 ? 'flex flex-col gap-4' : 'hidden'}>
              <div>
                <h2
                  ref={step === 3 ? stepHeadingRef : undefined}
                  tabIndex={-1}
                  className="fh-display text-base font-bold uppercase tracking-[0.08em] text-[var(--fh-text-heading)] outline-none sm:text-lg"
                >
                  Step 4 · Invite Your Table &amp; Launch
                </h2>
                <p className="mt-0.5 text-xs text-[var(--fh-text-muted)]">
                  Everyone scans this QR seal with their phone camera to join right away.
                </p>
              </div>

              <div className="grid gap-4 sm:grid-cols-[auto_1fr] sm:items-center">
                {/* Live scannable QR */}
                <div className="flex flex-col items-center gap-2">
                  <div className="rounded-xl bg-white p-3 shadow-[0_0_28px_var(--fh-accent-glow)]">
                    <QRCodeSVG
                      value={joinUrl}
                      size={164}
                      level="M"
                      includeMargin={false}
                      bgColor="#ffffff"
                      fgColor="#07111a"
                    />
                  </div>
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-[var(--fh-text-muted)]">
                    {syncMode === 'cloud' ? (
                      <Cloud className="h-3.5 w-3.5 text-[var(--fh-accent)]" />
                    ) : (
                      <Wifi className="h-3.5 w-3.5 text-[var(--fh-success)]" />
                    )}
                    <span>{syncMode === 'cloud' ? 'Cloud Sync' : 'Local Live-Sync'}</span>
                  </div>
                </div>

                {/* Room code, share buttons, summary & launch mode */}
                <div className="flex min-w-0 flex-col gap-3">
                  <div className="fh-panel-sm flex flex-wrap items-center justify-between gap-2 p-3">
                    <div className="relative z-10 min-w-0">
                      <span className="block text-[10px] font-bold uppercase tracking-[0.16em] text-[var(--fh-text-muted)]">
                        Room Code
                      </span>
                      <span className="fh-tabular fh-display text-2xl font-black tracking-[0.16em] text-[var(--fh-text-heading)] sm:text-3xl">
                        {room.roomCode}
                      </span>
                    </div>
                    <div className="relative z-10 flex items-center gap-1.5 rounded-full border border-[var(--fh-success)]/40 bg-[var(--fh-success)]/12 px-2.5 py-1 text-[11px] font-bold text-[var(--fh-success)]">
                      <Users className="h-3.5 w-3.5" />
                      <span>
                        {connectedDevices} {connectedDevices === 1 ? 'device' : 'devices'}
                      </span>
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => handleCopy('code', room.roomCode)}
                      className="fh-focus-ring inline-flex min-h-[42px] flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-[var(--fh-border-strong)] bg-[var(--fh-surface-2)]/80 px-3 text-xs font-bold text-[var(--fh-text-heading)] transition hover:bg-[var(--fh-accent-soft)]"
                    >
                      {copiedTarget === 'code' ? (
                        <>
                          <Check className="h-3.5 w-3.5 text-[var(--fh-success)]" />
                          Code Copied
                        </>
                      ) : (
                        <>
                          <Copy className="h-3.5 w-3.5 text-[var(--fh-accent)]" />
                          Copy Code
                        </>
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleCopy('link', joinUrl)}
                      className="fh-focus-ring inline-flex min-h-[42px] flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-[var(--fh-border-strong)] bg-[var(--fh-surface-2)]/80 px-3 text-xs font-bold text-[var(--fh-text-heading)] transition hover:bg-[var(--fh-accent-soft)]"
                    >
                      {copiedTarget === 'link' ? (
                        <>
                          <Check className="h-3.5 w-3.5 text-[var(--fh-success)]" />
                          Link Copied
                        </>
                      ) : (
                        <>
                          <Link2 className="h-3.5 w-3.5 text-[var(--fh-accent)]" />
                          Copy Link
                        </>
                      )}
                    </button>
                    {onOpenPhoneHere && (
                      <button
                        type="button"
                        onClick={() => {
                          onSkip();
                          onOpenPhoneHere();
                        }}
                        className="fh-focus-ring inline-flex min-h-[42px] cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-[var(--fh-border)] bg-transparent px-3 text-xs font-semibold text-[var(--fh-text-muted)] transition hover:border-[var(--fh-border-strong)] hover:text-[var(--fh-text-heading)]"
                      >
                        <Smartphone className="h-3.5 w-3.5" />
                        Phone View
                      </button>
                    )}
                  </div>

                  {/* Summary chips */}
                  <div className="flex flex-wrap gap-1.5 text-[11px] font-semibold">
                    <span className="rounded-md border border-[var(--fh-border)] bg-[var(--fh-bg)]/55 px-2.5 py-1 text-[var(--fh-text-heading)]">
                      #{displayScenarioNum} {displayScenarioTitle}
                    </span>
                    <span className="rounded-md border border-[var(--fh-border)] bg-[var(--fh-bg)]/55 px-2.5 py-1 text-[var(--fh-text-muted)]">
                      {activeThemeMeta.label}
                    </span>
                    <span className="rounded-md border border-[var(--fh-border)] bg-[var(--fh-bg)]/55 px-2.5 py-1 text-[var(--fh-text-muted)]">
                      {playersDraft.length} {playersDraft.length === 1 ? 'hero' : 'heroes'}
                    </span>
                    <span className="rounded-md border border-[var(--fh-border)] bg-[var(--fh-bg)]/55 px-2.5 py-1 text-[var(--fh-text-muted)]">
                      Week {parseClampedInt(weekRaw, 1, 0, 999)} &middot;{' '}
                      {season === 'winter' ? 'Winter' : 'Summer'}
                    </span>
                  </div>

                  {/* Starting view toggle */}
                  <fieldset className="border-0 p-0">
                    <legend className="mb-1.5 text-[10px] font-bold uppercase tracking-[0.14em] text-[var(--fh-text-muted)]">
                      Open TV Straight Into
                    </legend>
                    <div className="grid grid-cols-2 gap-2">
                      <label
                        className={`flex min-h-[42px] cursor-pointer items-center justify-center gap-1.5 rounded-lg border px-3 text-xs font-bold transition has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-[var(--fh-accent)] ${
                          initialTvMode === 'combat'
                            ? 'border-[var(--fh-accent)] bg-[var(--fh-accent-soft)] text-[var(--fh-text-heading)]'
                            : 'border-[var(--fh-border)] bg-[var(--fh-bg)]/45 text-[var(--fh-text-muted)] hover:border-[var(--fh-border-strong)]'
                        }`}
                      >
                        <input
                          type="radio"
                          name="initialTvMode"
                          value="combat"
                          checked={initialTvMode === 'combat'}
                          onChange={() => setInitialTvMode('combat')}
                          className="sr-only"
                        />
                        <Swords className="h-3.5 w-3.5" />
                        Combat Board
                      </label>
                      <label
                        className={`flex min-h-[42px] cursor-pointer items-center justify-center gap-1.5 rounded-lg border px-3 text-xs font-bold transition has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-[var(--fh-accent)] ${
                          initialTvMode === 'outpost'
                            ? 'border-[var(--fh-accent)] bg-[var(--fh-accent-soft)] text-[var(--fh-text-heading)]'
                            : 'border-[var(--fh-border)] bg-[var(--fh-bg)]/45 text-[var(--fh-text-muted)] hover:border-[var(--fh-border-strong)]'
                        }`}
                      >
                        <input
                          type="radio"
                          name="initialTvMode"
                          value="outpost"
                          checked={initialTvMode === 'outpost'}
                          onChange={() => setInitialTvMode('outpost')}
                          className="sr-only"
                        />
                        <Castle className="h-3.5 w-3.5" />
                        Outpost Hall
                      </label>
                    </div>
                  </fieldset>
                </div>
              </div>
            </div>
          </div>

          {/* Sticky Footer Navigation */}
          <div className="flex shrink-0 flex-wrap items-center justify-between gap-2.5 border-t border-[var(--fh-border)] px-4 py-3.5 sm:px-6">
            <div className="flex items-center gap-2">
              {step > 0 ? (
                <button
                  type="button"
                  onClick={() => goToStep((step - 1) as StepIndex)}
                  enterKeyHint="previous"
                  className="fh-focus-ring inline-flex min-h-[44px] cursor-pointer items-center gap-1.5 rounded-lg border border-[var(--fh-border-strong)] bg-[var(--fh-surface-2)]/75 px-4 text-xs font-bold uppercase tracking-[0.08em] text-[var(--fh-text-heading)] transition hover:bg-[var(--fh-accent-soft)]"
                >
                  <ArrowLeft className="h-4 w-4" />
                  Back
                </button>
              ) : (
                <button
                  type="button"
                  onClick={onSkip}
                  className="fh-focus-ring inline-flex min-h-[44px] cursor-pointer items-center rounded-lg border border-[var(--fh-border)] bg-transparent px-3.5 text-xs font-semibold text-[var(--fh-text-muted)] transition hover:border-[var(--fh-border-strong)] hover:text-[var(--fh-text-heading)]"
                >
                  Skip Setup
                </button>
              )}
            </div>

            <div className="flex items-center gap-2">
              {step > 0 && step < 3 && (
                <button
                  type="button"
                  onClick={onSkip}
                  className="fh-focus-ring hidden min-h-[44px] cursor-pointer items-center rounded-lg px-3 text-xs font-semibold text-[var(--fh-text-muted)] transition hover:text-[var(--fh-text-heading)] sm:inline-flex"
                >
                  Skip Setup
                </button>
              )}

              {step < 3 ? (
                <button
                  type="submit"
                  enterKeyHint="next"
                  className="fh-focus-ring inline-flex min-h-[44px] cursor-pointer items-center gap-1.5 rounded-lg bg-[var(--fh-accent)] px-5 text-xs font-bold uppercase tracking-[0.1em] text-[var(--fh-accent-ink)] shadow-[0_0_18px_var(--fh-accent-glow)] transition hover:brightness-110 active:scale-[0.99]"
                >
                  <span>Next</span>
                  <ArrowRight className="h-4 w-4" />
                </button>
              ) : (
                <button
                  type="submit"
                  disabled={submitting}
                  enterKeyHint="done"
                  className="fh-focus-ring inline-flex min-h-[44px] cursor-pointer items-center gap-2 rounded-lg bg-[var(--fh-accent)] px-5 text-xs font-bold uppercase tracking-[0.1em] text-[var(--fh-accent-ink)] shadow-[0_0_20px_var(--fh-accent-glow)] transition hover:brightness-110 active:scale-[0.99] disabled:opacity-60"
                >
                  <Rocket className="h-4 w-4" />
                  <span>{submitting ? 'Launching…' : 'Launch War Room'}</span>
                </button>
              )}
            </div>
          </div>
        </form>
      </div>
    </dialog>
  );
};
