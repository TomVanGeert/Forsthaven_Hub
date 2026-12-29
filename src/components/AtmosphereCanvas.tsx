import React, { useEffect, useRef } from 'react';

export interface AtmosphereCanvasProps {
  season: 'winter' | 'summer';
  theme: 'glacial' | 'hearth' | 'cartography' | 'nightfall';
  /** Visual density/energy multiplier (e.g. 1.0 normal, 1.6 cinema mode). */
  intensity?: number;
  className?: string;
}

interface Particle {
  x: number;
  y: number;
  size: number;
  speedY: number;
  speedX: number;
  phase: number;
  phaseSpeed: number;
  alpha: number;
  depth: number;
  kind: 'primary' | 'mote' | 'glint';
}

interface WindStreak {
  x: number;
  y: number;
  length: number;
  speed: number;
  alpha: number;
  thickness: number;
}

interface Palette {
  snowColors: string[];
  streakColor: string;
  glintColor: string;
  emberColors: string[];
  moteColor: string;
  floorGlow: string;
  floorGlowSecondary: string;
  isParchment: boolean;
}

function getPalette(theme: AtmosphereCanvasProps['theme']): Palette {
  switch (theme) {
    case 'cartography':
      return {
        snowColors: ['rgba(94, 71, 43, 1)', 'rgba(130, 102, 62, 1)', 'rgba(255, 248, 231, 1)'],
        streakColor: 'rgba(110, 84, 48, 1)',
        glintColor: 'rgba(154, 116, 50, 1)',
        emberColors: ['rgba(180, 83, 9, 1)', 'rgba(217, 119, 6, 1)', 'rgba(154, 116, 50, 1)'],
        moteColor: 'rgba(154, 116, 50, 1)',
        floorGlow: 'rgba(180, 126, 48, 0.14)',
        floorGlowSecondary: 'rgba(217, 155, 68, 0.08)',
        isParchment: true,
      };
    case 'hearth':
      return {
        snowColors: ['rgba(241, 245, 249, 1)', 'rgba(254, 235, 200, 1)', 'rgba(186, 230, 253, 1)'],
        streakColor: 'rgba(226, 232, 240, 1)',
        glintColor: 'rgba(253, 224, 171, 1)',
        emberColors: ['rgba(251, 146, 60, 1)', 'rgba(245, 158, 11, 1)', 'rgba(254, 240, 138, 1)'],
        moteColor: 'rgba(253, 224, 71, 1)',
        floorGlow: 'rgba(234, 88, 12, 0.24)',
        floorGlowSecondary: 'rgba(245, 158, 11, 0.12)',
        isParchment: false,
      };
    case 'nightfall':
      return {
        snowColors: ['rgba(226, 246, 255, 1)', 'rgba(34, 211, 238, 1)', 'rgba(165, 243, 252, 1)'],
        streakColor: 'rgba(34, 211, 238, 1)',
        glintColor: 'rgba(207, 250, 254, 1)',
        emberColors: ['rgba(251, 146, 60, 1)', 'rgba(250, 204, 21, 1)', 'rgba(249, 115, 22, 1)'],
        moteColor: 'rgba(251, 191, 36, 1)',
        floorGlow: 'rgba(217, 119, 6, 0.16)',
        floorGlowSecondary: 'rgba(251, 146, 60, 0.08)',
        isParchment: false,
      };
    case 'glacial':
    default:
      return {
        snowColors: ['rgba(240, 249, 255, 1)', 'rgba(125, 211, 252, 1)', 'rgba(186, 230, 253, 1)'],
        streakColor: 'rgba(125, 211, 252, 1)',
        glintColor: 'rgba(224, 242, 254, 1)',
        emberColors: ['rgba(251, 146, 60, 1)', 'rgba(245, 158, 11, 1)', 'rgba(254, 240, 138, 1)'],
        moteColor: 'rgba(253, 224, 71, 1)',
        floorGlow: 'rgba(245, 158, 11, 0.18)',
        floorGlowSecondary: 'rgba(251, 146, 60, 0.09)',
        isParchment: false,
      };
  }
}

function createParticles(
  width: number,
  height: number,
  season: AtmosphereCanvasProps['season'],
  intensity: number
): { particles: Particle[]; streaks: WindStreak[] } {
  const areaScale = Math.min(1.6, Math.max(0.55, (width * height) / (1280 * 720)));
  const clampedIntensity = Math.min(2.4, Math.max(0.3, intensity));
  const baseCount = season === 'winter' ? 78 : 54;
  const count = Math.round(baseCount * areaScale * clampedIntensity);

  const particles: Particle[] = [];
  for (let i = 0; i < count; i++) {
    const depth = Math.random();
    const roll = Math.random();
    const kind: Particle['kind'] =
      season === 'winter'
        ? roll > 0.9
          ? 'glint'
          : 'primary'
        : roll > 0.68
          ? 'mote'
          : 'primary';

    particles.push({
      x: Math.random() * width,
      y: Math.random() * height,
      size:
        kind === 'glint'
          ? 2.2 + depth * 3.2
          : season === 'winter'
            ? 0.9 + depth * 2.8
            : kind === 'mote'
              ? 1.6 + depth * 3.1
              : 1.0 + depth * 2.1,
      speedY:
        season === 'winter'
          ? (18 + depth * 52) * (kind === 'glint' ? 0.5 : 1)
          : -(14 + depth * 44) * (kind === 'mote' ? 0.48 : 1),
      speedX:
        season === 'winter'
          ? 12 + depth * 34
          : (Math.random() - 0.5) * 16,
      phase: Math.random() * Math.PI * 2,
      phaseSpeed: 0.7 + Math.random() * 1.5,
      alpha: 0.18 + depth * 0.52,
      depth,
      kind,
    });
  }

  const streakCount =
    season === 'winter' ? Math.round(9 * areaScale * Math.min(1.8, clampedIntensity)) : 0;
  const streaks: WindStreak[] = [];
  for (let i = 0; i < streakCount; i++) {
    streaks.push({
      x: Math.random() * width,
      y: Math.random() * height,
      length: 70 + Math.random() * 150,
      speed: 140 + Math.random() * 220,
      alpha: 0.04 + Math.random() * 0.08,
      thickness: 0.7 + Math.random() * 1.1,
    });
  }

  return { particles, streaks };
}

function drawFourPointGlint(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  alpha: number,
  color: string
) {
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.translate(x, y);
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(0, -r * 1.8);
  ctx.lineTo(r * 0.35, -r * 0.35);
  ctx.lineTo(r * 1.8, 0);
  ctx.lineTo(r * 0.35, r * 0.35);
  ctx.lineTo(0, r * 1.8);
  ctx.lineTo(-r * 0.35, r * 0.35);
  ctx.lineTo(-r * 1.8, 0);
  ctx.lineTo(-r * 0.35, -r * 0.35);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

/** Full-bleed dynamic season & theme atmospheric canvas (snow/wind or embers/hearth warmth). */
export const AtmosphereCanvas: React.FC<AtmosphereCanvasProps> = ({
  season,
  theme,
  intensity = 1,
  className = '',
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const palette = getPalette(theme);
    const clampedIntensity = Math.min(2.4, Math.max(0.3, intensity));
    const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    let prefersReduced = motionQuery.matches;

    let width = Math.max(1, window.innerWidth);
    let height = Math.max(1, window.innerHeight);
    let dpr = Math.min(window.devicePixelRatio || 1, 2);
    let rafId: number | null = null;
    let lastTime = 0;
    let elapsed = 0;
    let state = createParticles(width, height, season, clampedIntensity);

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      width = Math.max(1, rect.width || window.innerWidth);
      height = Math.max(1, rect.height || window.innerHeight);
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      state = createParticles(width, height, season, clampedIntensity);
    };

    const drawFrame = (dt: number, animate: boolean) => {
      if (animate) elapsed += dt;
      ctx.clearRect(0, 0, width, height);

      if (season === 'summer') {
        // Gentle flickering amber hearth warmth along the bottom horizon
        const flicker = 0.88 + Math.sin(elapsed * 2.1) * 0.08 + Math.sin(elapsed * 5.3) * 0.04;
        const glowRadius = Math.max(width, height) * 0.62;
        const baseGrad = ctx.createRadialGradient(
          width * 0.5,
          height * 1.06,
          height * 0.04,
          width * 0.5,
          height * 1.02,
          glowRadius
        );
        baseGrad.addColorStop(0, palette.floorGlow);
        baseGrad.addColorStop(0.45, palette.floorGlowSecondary);
        baseGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
        ctx.save();
        ctx.globalAlpha = Math.min(1, flicker * (0.75 + clampedIntensity * 0.25));
        ctx.fillStyle = baseGrad;
        ctx.fillRect(0, 0, width, height);
        ctx.restore();
      } else {
        // Subtle frost veil along top edge for winter scenes
        const frostGrad = ctx.createLinearGradient(0, 0, 0, height * 0.34);
        frostGrad.addColorStop(
          0,
          palette.isParchment ? 'rgba(130, 102, 62, 0.08)' : 'rgba(56, 189, 248, 0.06)'
        );
        frostGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
        ctx.fillStyle = frostGrad;
        ctx.fillRect(0, 0, width, height * 0.34);

        // Soft diagonal frost wind streaks
        ctx.save();
        ctx.lineCap = 'round';
        ctx.strokeStyle = palette.streakColor;
        for (const streak of state.streaks) {
          if (animate) {
            streak.x += streak.speed * dt;
            streak.y += streak.speed * 0.3 * dt;
            if (streak.x - streak.length > width + 40 || streak.y - streak.length * 0.3 > height + 40) {
              streak.x = -streak.length - Math.random() * 140;
              streak.y = Math.random() * height * 0.9 - height * 0.15;
            }
          }
          ctx.globalAlpha = streak.alpha * (palette.isParchment ? 0.65 : 0.95) * Math.min(1.4, clampedIntensity);
          ctx.lineWidth = streak.thickness;
          ctx.beginPath();
          ctx.moveTo(streak.x, streak.y);
          ctx.lineTo(streak.x - streak.length, streak.y - streak.length * 0.3);
          ctx.stroke();
        }
        ctx.restore();
      }

      // Layered particles (snow/glints or embers/motes)
      for (let i = 0; i < state.particles.length; i++) {
        const p = state.particles[i];
        if (animate) {
          p.phase += p.phaseSpeed * dt;
          const sway = Math.sin(p.phase) * (season === 'winter' ? 18 : 22) * (0.4 + p.depth * 0.6);
          p.x += (p.speedX + sway * 0.35) * dt;
          p.y += p.speedY * dt;

          if (season === 'winter') {
            if (p.y > height + 16) {
              p.y = -12;
              p.x = Math.random() * width;
            }
            if (p.x > width + 18) p.x = -14;
            if (p.x < -18) p.x = width + 14;
          } else {
            if (p.y < -20) {
              p.y = height + 12 + Math.random() * 30;
              p.x = Math.random() * width;
            }
            if (p.x > width + 18) p.x = -14;
            if (p.x < -18) p.x = width + 14;
          }
        }

        const twinkle = 0.62 + 0.38 * Math.sin(p.phase * 1.4);
        if (season === 'winter') {
          if (p.kind === 'glint') {
            const glintAlpha = p.alpha * twinkle * (palette.isParchment ? 0.5 : 0.88);
            drawFourPointGlint(ctx, p.x, p.y, p.size, glintAlpha, palette.glintColor);
          } else {
            const color = palette.snowColors[i % palette.snowColors.length];
            const alpha =
              p.alpha * (palette.isParchment ? 0.42 : 0.78) * Math.min(1.25, 0.7 + clampedIntensity * 0.3);
            ctx.save();
            ctx.globalAlpha = Math.min(0.9, alpha);
            ctx.fillStyle = color;
            ctx.beginPath();
            if (palette.isParchment && i % 3 === 0) {
              // Delicate diamond ink/frost fleck on aged cartography parchment
              ctx.moveTo(p.x, p.y - p.size * 1.2);
              ctx.lineTo(p.x + p.size * 0.9, p.y);
              ctx.lineTo(p.x, p.y + p.size * 1.2);
              ctx.lineTo(p.x - p.size * 0.9, p.y);
              ctx.closePath();
            } else {
              ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
            }
            ctx.fill();
            ctx.restore();
          }
        } else {
          // Rising summer embers fade near the top of the screen
          const heightRatio = Math.max(0, Math.min(1, p.y / height));
          const fade = Math.min(1, heightRatio * 1.5) * Math.min(1, (1 - heightRatio) * 5 + 0.15);
          const color =
            p.kind === 'mote'
              ? palette.moteColor
              : palette.emberColors[i % palette.emberColors.length];
          const alpha =
            p.alpha * fade * twinkle * (palette.isParchment ? 0.5 : 0.95) * Math.min(1.25, clampedIntensity);

          ctx.save();
          ctx.globalAlpha = Math.min(0.95, alpha);
          if (p.kind === 'mote' || p.depth > 0.6) {
            const rad = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, p.size * 3.1);
            rad.addColorStop(0, color);
            rad.addColorStop(1, 'rgba(0, 0, 0, 0)');
            ctx.fillStyle = rad;
            ctx.beginPath();
            ctx.arc(p.x, p.y, p.size * 3.1, 0, Math.PI * 2);
            ctx.fill();
          }
          ctx.fillStyle = color;
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }
      }
    };

    const stopLoop = () => {
      if (rafId !== null) {
        cancelAnimationFrame(rafId);
        rafId = null;
      }
    };

    const tick = (now: number) => {
      if (document.hidden || prefersReduced) {
        stopLoop();
        return;
      }
      if (!lastTime) lastTime = now;
      const dt = Math.min(0.05, Math.max(0, (now - lastTime) / 1000));
      lastTime = now;
      drawFrame(dt, true);
      rafId = requestAnimationFrame(tick);
    };

    const startLoop = () => {
      stopLoop();
      if (prefersReduced) {
        drawFrame(0, false);
        return;
      }
      if (!document.hidden) {
        lastTime = 0;
        rafId = requestAnimationFrame(tick);
      }
    };

    const handleVisibility = () => {
      if (document.hidden) {
        stopLoop();
      } else {
        startLoop();
      }
    };

    const handleMotionChange = (e: MediaQueryListEvent) => {
      prefersReduced = e.matches;
      startLoop();
    };

    resize();
    startLoop();

    window.addEventListener('resize', resize, { passive: true });
    document.addEventListener('visibilitychange', handleVisibility);
    motionQuery.addEventListener('change', handleMotionChange);

    return () => {
      stopLoop();
      window.removeEventListener('resize', resize);
      document.removeEventListener('visibilitychange', handleVisibility);
      motionQuery.removeEventListener('change', handleMotionChange);
    };
  }, [season, theme, intensity]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className={`pointer-events-none fixed inset-0 h-full w-full ${className}`.trim()}
    />
  );
};
