import { memo, useEffect, useRef } from 'react';
import { SHARINGAN, SHARINGAN_PALETTE as PAL } from '../utils/sharinganGeometry.mjs';

/**
 * The title logo, code-drawn: the original green Sharingan-eye design
 * (green disc, four black spiral blades, ringed red pupil) rendered on
 * <canvas> from the same geometry that generates the favicons — see
 * src/utils/sharinganGeometry.mjs and scripts/generate-kunai-assets.mjs.
 *
 * Brand colors are fixed (they are the logo, in both themes), so unlike
 * Kunai this needs no theme watching: one draw per size/DPR change.
 * Decorative by default (`aria-hidden`); pass `label` for role="img".
 */

const rgb = ([r, g, b]: [number, number, number]) => `rgb(${r} ${g} ${b})`;

function traceCircle(ctx: CanvasRenderingContext2D, r: number) {
  ctx.beginPath();
  ctx.arc(SHARINGAN.cx, SHARINGAN.cy, r, 0, Math.PI * 2);
}

function drawSharingan(ctx: CanvasRenderingContext2D, cssSize: number, dpr: number) {
  ctx.save();
  ctx.clearRect(0, 0, cssSize, cssSize);
  ctx.scale(dpr, dpr);
  ctx.scale(cssSize / 100, cssSize / 100);

  // Black rim outline first (the original logo carries one; it also
  // separates the green disc from light page backgrounds), then the
  // green disc with its faint radial gradient (bright rim).
  traceCircle(ctx, SHARINGAN.outlineR);
  ctx.fillStyle = rgb(PAL.black);
  ctx.fill();
  traceCircle(ctx, SHARINGAN.discR);
  const gradient = ctx.createRadialGradient(50, 50, 8, 50, 50, SHARINGAN.discR);
  gradient.addColorStop(0, rgb(PAL.greenDark));
  gradient.addColorStop(1, rgb(PAL.green));
  ctx.fillStyle = gradient;
  ctx.fill();

  ctx.save();
  traceCircle(ctx, SHARINGAN.discR);
  ctx.clip();
  ctx.fillStyle = rgb(PAL.black);
  for (const blade of SHARINGAN.blades) {
    ctx.beginPath();
    blade.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();

  // Pupil: black disc the blades spiral out from, dark-red core (the
  // original logo's center accent, kept at pupil scale).
  traceCircle(ctx, SHARINGAN.pupilBlackR);
  ctx.fillStyle = rgb(PAL.black);
  ctx.fill();
  traceCircle(ctx, SHARINGAN.pupilR);
  ctx.fillStyle = rgb(PAL.red);
  ctx.fill();

  ctx.restore();
}

export interface SharinganProps {
  /** CSS pixel size (square). Default 24. */
  size?: number;
  className?: string;
  /** Accessible name. Omit when surrounding text carries the meaning. */
  label?: string;
}

const MAX_DPR = 2;

export const Sharingan = memo<SharinganProps>(function Sharingan({
  size = 24,
  className,
  label,
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let raf = 0;
    const draw = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, MAX_DPR);
      const px = Math.round(size * dpr);
      if (canvas.width !== px || canvas.height !== px) {
        canvas.width = px;
        canvas.height = px;
      }
      drawSharingan(ctx, size, dpr);
    };
    draw();

    // DPR changes (browser zoom, moving across monitors): repaint at most
    // once per frame, and only when the effective ratio actually changed.
    let lastDpr = Math.min(window.devicePixelRatio || 1, MAX_DPR);
    const onResize = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        const next = Math.min(window.devicePixelRatio || 1, MAX_DPR);
        if (next !== lastDpr) {
          lastDpr = next;
          draw();
        }
      });
    };
    window.addEventListener('resize', onResize, { passive: true });
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', onResize);
    };
  }, [size]);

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
