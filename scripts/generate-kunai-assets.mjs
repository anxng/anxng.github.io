/**
 * Regenerate the shipped PNG artwork from code — no Inkscape, no hand-made
 * artwork (the old assets/*.svg originals were never committed).
 *
 *   node scripts/generate-kunai-assets.mjs   (npm run assets:kunai)
 *
 * Rasterizes the shared geometry with a tiny supersampling rasterizer +
 * PNG encoder built only on node:zlib. Two designs, one geometry each:
 *   - Kunai (src/utils/kunaiGeometry.mjs): the cursor.
 *       public/kunai.png  36x36, transparent, blade NW
 *   - Sharingan title logo (src/utils/sharinganGeometry.mjs): the original
 *     green eye design, recreated in code — green disc, black spiral
 *     blades, ringed red pupil — for the favicons:
 *       public/favicon-32.png, favicon-180.png, favicon-192.png
 */
import { deflateSync } from 'node:zlib';
import { writeFileSync } from 'node:fs';
import { KUNAI, KUNAI_RASTER_PALETTE as PAL } from '../src/utils/kunaiGeometry.mjs';
import { SHARINGAN, SHARINGAN_PALETTE as SPAL } from '../src/utils/sharinganGeometry.mjs';

const SS = 4; // supersamples per axis -> 16 taps/pixel, blended

// ---------------------------------------------------------------- shapes ---
function polygon(points, color) {
  const xs = points.map((p) => p[0]);
  const ys = points.map((p) => p[1]);
  return {
    color,
    bbox: [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)],
    inside(x, y) {
      let inside = false;
      for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
        const [xi, yi] = points[i];
        const [xj, yj] = points[j];
        if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
      }
      return inside;
    },
    edgeDist(x, y) {
      let best = Infinity;
      for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
        best = Math.min(best, segDist(x, y, points[j], points[i]));
      }
      return best;
    },
  };
}

function segDist(px, py, [ax, ay], [bx, by]) {
  const dx = bx - ax;
  const dy = by - ay;
  const len2 = dx * dx + dy * dy;
  const t = len2 === 0 ? 0 : Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / len2));
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
}

function annulus({ cx, cy, rOut, rIn }, color) {
  return {
    color,
    bbox: [cx - rOut, cy - rOut, cx + rOut, cy + rOut],
    inside(x, y) {
      const d = Math.hypot(x - cx, y - cy);
      return d >= rIn && d <= rOut;
    },
    edgeDist(x, y) {
      const d = Math.hypot(x - cx, y - cy);
      return Math.min(Math.abs(d - rOut), Math.abs(d - rIn));
    },
  };
}

function disc(cx, cy, r, color) {
  return {
    color,
    bbox: [cx - r, cy - r, cx + r, cy + r],
    inside: (x, y) => Math.hypot(x - cx, y - cy) <= r,
    edgeDist: (x, y) => Math.abs(Math.hypot(x - cx, y - cy) - r),
  };
}

// Painter order: later shapes win.
const KUNAI_SHAPES = [
  annulus(KUNAI.ring, PAL.ring),
  polygon(KUNAI.connector, PAL.connector),
  polygon(KUNAI.grip, PAL.grip),
  ...KUNAI.wraps.map((w) => polygon(w, PAL.wrap)),
  polygon(KUNAI.collar, PAL.collar),
  polygon(KUNAI.guard, PAL.guard),
  polygon(KUNAI.bladeRight, PAL.bladeRight),
  polygon(KUNAI.bladeLeft, PAL.bladeLeft),
  polygon(KUNAI.ridge, PAL.ridge),
  polygon(KUNAI.edgeHighlight, PAL.edgeHighlight),
];

const SHARINGAN_SHAPES = [
  annulus(
    { cx: SHARINGAN.cx, cy: SHARINGAN.cy, rOut: SHARINGAN.outlineR, rIn: SHARINGAN.discR },
    SPAL.black,
  ),
  disc(SHARINGAN.cx, SHARINGAN.cy, SHARINGAN.discR, SPAL.green),
  ...SHARINGAN.blades.map((b) => polygon(b, SPAL.black)),
  disc(SHARINGAN.cx, SHARINGAN.cy, SHARINGAN.pupilBlackR, SPAL.black),
  disc(SHARINGAN.cx, SHARINGAN.cy, SHARINGAN.pupilR, SPAL.red),
];

// ------------------------------------------------------------ transform ----
/** Fit the shapes (rotated by `angle`) into a `box`x`box` px canvas. */
function fitTransform(angle, box, padFrac, shapes) {
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  const rot = ([x, y]) => {
    const dx = x - 50;
    const dy = y - 50;
    return [dx * cos - dy * sin, dx * sin + dy * cos];
  };
  const pts = shapes.flatMap((s) => [
    rot([s.bbox[0], s.bbox[1]]),
    rot([s.bbox[2], s.bbox[1]]),
    rot([s.bbox[0], s.bbox[3]]),
    rot([s.bbox[2], s.bbox[3]]),
  ]);
  const minX = Math.min(...pts.map((p) => p[0]));
  const maxX = Math.max(...pts.map((p) => p[0]));
  const minY = Math.min(...pts.map((p) => p[1]));
  const maxY = Math.max(...pts.map((p) => p[1]));
  const avail = box * (1 - padFrac * 2);
  const s = Math.min(avail / (maxX - minX), avail / (maxY - minY));
  const rc = [(minX + maxX) / 2, (minY + maxY) / 2];
  return {
    s,
    cos,
    sin,
    rc,
    toPx([x, y]) {
      const [rx, ry] = rot([x, y]);
      return [(rx - rc[0]) * s + box / 2, (ry - rc[1]) * s + box / 2];
    },
    toUnit(px, py) {
      const rx = (px - box / 2) / s + rc[0];
      const ry = (py - box / 2) / s + rc[1];
      // inverse rotation (transpose), then back from center-relative
      return [rx * cos + ry * sin + 50, -rx * sin + ry * cos + 50];
    },
  };
}

// ------------------------------------------------------------- rendering ---
function render({ size, angle, padFrac, background, shapes, outline }) {
  const tr = fitTransform(angle, size, padFrac, shapes);
  const margin = 1.1 / tr.s + 0.5; // bbox slack in unit space
  const rgba = new Uint8Array(size * size * 4);

  for (let py = 0; py < size; py++) {
    for (let px = 0; px < size; px++) {
      let r = 0;
      let g = 0;
      let b = 0;
      let a = 0;
      for (let sy = 0; sy < SS; sy++) {
        for (let sx = 0; sx < SS; sx++) {
          const cx = px + (sx + 0.5) / SS;
          const cy = py + (sy + 0.5) / SS;
          const [ux, uy] = tr.toUnit(cx, cy);
          const [cr, cg, cb, ca] = sample(ux, uy, tr, margin, background, shapes, outline);
          r += cr * ca;
          g += cg * ca;
          b += cb * ca;
          a += ca;
        }
      }
      const n = SS * SS;
      const alpha = a / n;
      const i = (py * size + px) * 4;
      rgba[i] = alpha > 0 ? r / a : 0;
      rgba[i + 1] = alpha > 0 ? g / a : 0;
      rgba[i + 2] = alpha > 0 ? b / a : 0;
      rgba[i + 3] = alpha * 255;
    }
  }
  return { rgba, tip: tr.toPx([50, 2]) };
}

function sample(ux, uy, tr, margin, background, shapes, outline) {
  const outlineUnit = 1.1 / tr.s;
  let nearEdge = false;
  for (let i = shapes.length - 1; i >= 0; i--) {
    const shape = shapes[i];
    const [x0, y0, x1, y1] = shape.bbox;
    if (ux < x0 - margin || ux > x1 + margin || uy < y0 - margin || uy > y1 + margin) continue;
    if (shape.inside(ux, uy)) return [...shape.color, 1];
    if (!nearEdge && outline && shape.edgeDist(ux, uy) <= outlineUnit) nearEdge = true;
  }
  if (nearEdge) return [...outline, 1];
  return background();
}

const transparentBg = () => [0, 0, 0, 0];
const blackBg = () => [...SPAL.black, 1]; // apple-touch-icon ground (see below)

// ------------------------------------------------------------------- PNG ---
const CRC_TABLE = (() => {
  const table = new Int32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c;
  }
  return table;
})();

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const out = Buffer.alloc(12 + data.length);
  out.writeUInt32BE(data.length, 0);
  out.write(type, 4, 'ascii');
  data.copy(out, 8);
  out.writeUInt32BE(crc32(out.subarray(4, 8 + data.length)), 8 + data.length);
  return out;
}

function encodePng(rgba, size) {
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  const raw = Buffer.alloc(size * (1 + size * 4));
  for (let y = 0; y < size; y++) {
    const rowStart = y * (1 + size * 4);
    raw[rowStart] = 0; // filter: none
    Buffer.from(rgba.buffer, y * size * 4, size * 4).copy(raw, rowStart + 1);
  }
  return Buffer.concat([
    signature,
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

// ------------------------------------------------------------------ main ---
const cursor = render({
  size: 36,
  angle: -Math.PI / 4,
  padFrac: 0.03,
  background: transparentBg,
  shapes: KUNAI_SHAPES,
  outline: PAL.outline,
});
writeFileSync(new URL('../public/kunai.png', import.meta.url), encodePng(cursor.rgba, 36));
console.log(`kunai.png 36x36 (tip at ${cursor.tip.map((n) => n.toFixed(1)).join(', ')})`);

for (const size of [32, 180, 192]) {
  const { rgba } = render({
    size,
    angle: 0,
    padFrac: 0.005, // original disc bleeds to the canvas edge
    // Web-tab icons (32/192) keep the original's transparency outside the
    // disc. The 180px apple-touch icon stays on opaque black: iOS
    // composites transparency onto black anyway, so explicit black is
    // deterministic there.
    background: size === 180 ? blackBg : transparentBg,
    shapes: SHARINGAN_SHAPES,
    outline: SPAL.black,
  });
  writeFileSync(new URL(`../public/favicon-${size}.png`, import.meta.url), encodePng(rgba, size));
  console.log(`favicon-${size}.png ${size}x${size} (sharingan logo)`);
}
