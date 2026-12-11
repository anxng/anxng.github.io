import { memo, useEffect, useRef } from 'react';
import { KUNAI } from '../utils/kunaiGeometry.mjs';

/**
 * Code-drawn kunai (blade + fuller, guard, wrapped grip, pommel ring) on a
 * single <canvas> — the live counterpart of the raster cursor/favicons
 * generated from the same geometry in src/utils/kunaiGeometry.mjs.
 *
 * Static by default (brand marks): one draw, then only on theme/size/DPR
 * change. `animated` adds a slow sway + blade glint for decorative accents;
 * it never starts under `prefers-reduced-motion`, and pauses offscreen or
 * while the tab is hidden. All observers/listeners/rAF are torn down on
 * unmount. Colors come from the site's CSS tokens (--c-accent etc.), read
 * as R G B triplets, so light/dark switching needs no re-render of parents.
 */

type Rgb = [number, number, number];

interface KunaiPalette {
  bladeHi: string;
  bladeLo: string;
  bladeFacet: string;
  ridge: string;
  edge: string;
  guard: string;
  collar: string;
  grip: string;
  wrap: string;
  ring: string;
  outline: string;
}

const FALLBACKS = {
  accent: [126, 231, 135] as Rgb, // .dark --c-accent
  accentStrong: [154, 240, 168] as Rgb,
  accentSoft: [26, 48, 37] as Rgb,
  fg: [214, 228, 220] as Rgb,
  fgMuted: [138, 158, 148] as Rgb,
  borderStrong: [49, 66, 59] as Rgb,
};

function triplet(raw: string, fallback: Rgb): Rgb {
  const parts = raw.trim().split(/\s+/).map(Number);
  return parts.length === 3 && parts.every(Number.isFinite) ? (parts as Rgb) : fallback;
}

function rgba([r, g, b]: Rgb, alpha = 1): string {
  return alpha >= 1 ? `rgb(${r} ${g} ${b})` : `rgb(${r} ${g} ${b} / ${alpha})`;
}

function readPalette(): KunaiPalette {
  const styles = getComputedStyle(document.documentElement);
  const token = (name: string, fallback: Rgb) =>
    triplet(styles.getPropertyValue(name), fallback);
  const accent = token('--c-accent', FALLBACKS.accent);
  const fg = token('--c-fg', FALLBACKS.fg);
  const fgMuted = token('--c-fg-muted', FALLBACKS.fgMuted);
  return {
    bladeHi: rgba(fg),
    bladeLo: rgba(fgMuted),
    bladeFacet: rgba(fgMuted, 0.72),
    ridge: rgba(accent, 0.5),
    edge: rgba(token('--c-accent-strong', FALLBACKS.accentStrong)),
    guard: rgba(accent),
    collar: rgba(token('--c-border-strong', FALLBACKS.borderStrong)),
    grip: rgba(token('--c-accent-soft', FALLBACKS.accentSoft)),
    wrap: rgba(accent),
    ring: rgba(accent),
    outline: rgba(fg, 0.3),
  };
}

type Point = [number, number];

function tracePath(ctx: CanvasRenderingContext2D, points: Point[]) {
  ctx.beginPath();
  points.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
  ctx.closePath();
}

function fillShape(
  ctx: CanvasRenderingContext2D,
  points: Point[],
  fill: string | CanvasGradient,
  palette: KunaiPalette,
  lineWidth = 2,
) {
  tracePath(ctx, points);
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.strokeStyle = palette.outline;
  ctx.lineWidth = lineWidth;
  ctx.stroke();
}

/** Draws one frame. `t` only matters when `animated` (sway + glint phase). */
function drawKunai(
  ctx: CanvasRenderingContext2D,
  cssSize: number,
  dpr: number,
  palette: KunaiPalette,
  animated: boolean,
  t = 0,
) {
  ctx.save();
  ctx.clearRect(0, 0, cssSize, cssSize);
  ctx.scale(dpr, dpr);
  ctx.translate(cssSize / 2, cssSize / 2);
  if (animated) {
    ctx.rotate(Math.sin(t * 0.0011) * 0.05);
    ctx.translate(0, Math.sin(t * 0.0016) * cssSize * 0.02);
  }
  ctx.scale(cssSize / 100, cssSize / 100);
  ctx.translate(-50, -50);

  // Blade: bevelled facets, fuller groove, bright cutting edge.
  fillShape(ctx, KUNAI.bladeRight, palette.bladeFacet, palette);
  const bladeGradient = ctx.createLinearGradient(41, 2, 50, 46);
  bladeGradient.addColorStop(0, palette.bladeHi);
  bladeGradient.addColorStop(1, palette.bladeLo);
  fillShape(ctx, KUNAI.bladeLeft, bladeGradient, palette);
  tracePath(ctx, KUNAI.ridge);
  ctx.fillStyle = palette.ridge;
  ctx.fill();
  ctx.save();
  tracePath(ctx, KUNAI.edgeHighlight);
  ctx.fillStyle = palette.edge;
  ctx.fill();
  ctx.restore();

  if (animated) {
    // Glint sweeping the blade, clipped to the blade silhouette.
    ctx.save();
    tracePath(ctx, KUNAI.bladeLeft);
    ctx.clip();
    tracePath(ctx, KUNAI.bladeRight);
    ctx.clip();
    const bandX = ((t * 0.045) % 170) - 35;
    ctx.translate(bandX, 0);
    ctx.rotate(0.35);
    ctx.fillStyle = palette.edge;
    ctx.globalAlpha = 0.18;
    ctx.fillRect(-9, -20, 18, 90);
    ctx.restore();
  }

  fillShape(ctx, KUNAI.guard, palette.guard, palette);
  fillShape(ctx, KUNAI.collar, palette.collar, palette);
  fillShape(ctx, KUNAI.grip, palette.grip, palette);
  for (const wrap of KUNAI.wraps) {
    tracePath(ctx, wrap);
    ctx.fillStyle = palette.wrap;
    ctx.fill();
  }
  fillShape(ctx, KUNAI.connector, palette.guard, palette);

  // Pommel ring (annulus via even-odd fill).
  const { cx, cy, rOut, rIn } = KUNAI.ring;
  ctx.beginPath();
  ctx.arc(cx, cy, rOut, 0, Math.PI * 2);
  ctx.arc(cx, cy, rIn, 0, Math.PI * 2);
  ctx.fillStyle = palette.ring;
  ctx.fill('evenodd');
  ctx.strokeStyle = palette.outline;
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.restore();
}

export interface KunaiProps {
  /** CSS pixel size (square). Default 24. */
  size?: number;
  className?: string;
  /**
   * Slow sway + glint loop for decorative use. Off (static single frame) by
   * default, and forced off under prefers-reduced-motion.
   */
  animated?: boolean;
  /**
   * Accessible name. Omit for decoration: the canvas is then aria-hidden
   * and any surrounding link/button text carries the meaning.
   */
  label?: string;
}

const MAX_DPR = 2;

export const Kunai = memo<KunaiProps>(function Kunai({
  size = 24,
  className,
  animated = false,
  label,
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
    const animate = animated && !reducedMotion.matches;
    let palette = readPalette();
    let raf = 0;
    let running = false;
    let visible = true;
    let resizeRaf = 0;

    const syncBackingStore = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, MAX_DPR);
      const px = Math.round(size * dpr);
      if (canvas.width !== px || canvas.height !== px) {
        canvas.width = px;
        canvas.height = px;
      }
      return dpr;
    };
    let dpr = syncBackingStore();
    const drawStatic = () => drawKunai(ctx, size, dpr, palette, false);

    const frame = (t: number) => {
      drawKunai(ctx, size, dpr, palette, true, t);
      raf = requestAnimationFrame(frame);
    };
    const start = () => {
      if (!animate || running || !visible || document.hidden) return;
      running = true;
      raf = requestAnimationFrame(frame);
    };
    const stop = () => {
      running = false;
      cancelAnimationFrame(raf);
    };

    if (!animate) drawStatic();
    else start();

    // Theme toggle flips a class on <html> (see index.html boot script):
    // refresh the cached palette and repaint, no parent re-render needed.
    const themeObserver = new MutationObserver(() => {
      palette = readPalette();
      if (!animate) drawStatic();
    });
    themeObserver.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['class'],
    });

    const onResize = () => {
      cancelAnimationFrame(resizeRaf);
      resizeRaf = requestAnimationFrame(() => {
        const next = syncBackingStore();
        if (next !== dpr) {
          dpr = next;
          if (!animate) drawStatic();
        }
      });
    };
    window.addEventListener('resize', onResize, { passive: true });

    const onVisibility = () => (document.hidden ? stop() : start());
    document.addEventListener('visibilitychange', onVisibility);

    let intersection: IntersectionObserver | undefined;
    if (animate) {
      intersection = new IntersectionObserver(
        ([entry]) => {
          visible = entry.isIntersecting;
          if (visible) start();
          else stop();
        },
        { threshold: 0 },
      );
      intersection.observe(canvas);
    }

    const onMotionChange = () => {
      if (reducedMotion.matches) {
        stop();
        drawStatic();
      } else if (animated) {
        start();
      }
    };
    reducedMotion.addEventListener('change', onMotionChange);

    return () => {
      stop();
      cancelAnimationFrame(resizeRaf);
      themeObserver.disconnect();
      intersection?.disconnect();
      window.removeEventListener('resize', onResize);
      document.removeEventListener('visibilitychange', onVisibility);
      reducedMotion.removeEventListener('change', onMotionChange);
    };
  }, [size, animated]);

  return (
    <canvas
      ref={canvasRef}
      width={size}
      height={size}
      style={{ width: size, height: size }}
      className={className}
      {...(label
        ? { role: 'img', 'aria-label': label }
        : { 'aria-hidden': true, focusable: false })}
    />
  );
});
