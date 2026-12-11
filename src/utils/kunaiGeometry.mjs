/**
 * Canonical kunai geometry in a 100x100 unit space, kunai pointing up
 * (tip at top, pommel ring at bottom).
 *
 * Single source of truth for every code-drawn kunai on the site:
 *  - `src/components/Kunai.tsx` renders these shapes on <canvas> for the
 *    header/footer brand marks and the empty-state accent.
 *  - `scripts/generate-kunai-assets.mjs` rasterizes the same shapes into
 *    the shipped PNGs (cursor + favicons) with no image editor involved.
 *
 * Polygons are [x, y] point pairs. `ring` is an annulus: a point is inside
 * when rIn <= distance-to-center <= rOut.
 */
export const KUNAI = {
  // Blade split along the center ridge into two facets so a flat fill still
  // reads as bevelled steel. Right edge bows out, then tucks to the shoulder.
  bladeRight: [
    [50, 2], [54, 14], [58, 26], [60.5, 38], [59, 46], [50, 46],
  ],
  bladeLeft: [
    [50, 2], [46, 14], [42, 26], [39.5, 38], [41, 46], [50, 46],
  ],
  // Fuller: the dark groove down the middle of the blade.
  ridge: [
    [50, 9], [52.5, 25], [50, 42], [47.5, 25],
  ],
  // Thin bright strip just inside the left cutting edge (anime edge light).
  edgeHighlight: [
    [50, 2], [46, 14], [42, 26], [39.5, 38], [41, 46], [44, 45], [43, 36], [45.5, 25], [48.5, 13],
  ],
  // Guard: tapered hex bar where blade meets grip.
  guard: [
    [33, 46], [67, 46], [69, 49], [67, 52], [33, 52], [31, 49],
  ],
  // Collar between guard and grip wrap.
  collar: [
    [44, 52], [56, 52], [55, 57], [45, 57],
  ],
  grip: [
    [45, 57], [55, 57], [54, 81], [46, 81],
  ],
  // Diagonal grip-wrap bands, climbing left-to-right.
  wraps: [63, 70, 77].map((y) => [
    [45.7, y], [54.3, y - 3.2], [54.1, y - 0.6], [45.9, y + 2.6],
  ]),
  connector: [
    [47, 81], [53, 81], [53, 86], [47, 86],
  ],
  ring: { cx: 50, cy: 90, rOut: 8.5, rIn: 4.8 },
};
/**
 * Fixed dark-green-terminal palette for the raster assets (cursor and
 * favicons), where theme CSS variables are unavailable. Tuned to the site
 * tokens in src/index.css `.dark` (canvas #080b0a, accent #7ee787,
 * fg #d6e4dc) and the brief's #050a07 / #0a140e pair.
 */
export const KUNAI_RASTER_PALETTE = {
  bg: [5, 10, 7], // #050a07 favicon ground
  discRing: [30, 58, 42], // #1e3a2a hairline ring on the favicon
  bladeLeft: [214, 228, 220], // #d6e4dc
  bladeRight: [126, 158, 140], // muted sage facet
  ridge: [46, 84, 62], // groove shadow
  edgeHighlight: [234, 255, 242],
  guard: [63, 174, 95], // #3fae5f
  collar: [214, 228, 220],
  grip: [22, 48, 34], // deep green, light enough to separate from #050a07
  wrap: [126, 231, 135], // #7ee787 dark accent
  ring: [126, 231, 135],
  connector: [63, 174, 95],
  outline: [3, 6, 5], // keeps the pale blade legible on a light page (cursor)
};
