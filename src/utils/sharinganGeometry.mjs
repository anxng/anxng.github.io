/**
 * Canonical title-logo geometry: the original green Sharingan-eye design,
 * recreated from code (the old assets/sharingan-shisui.svg was never
 * committed; its shipped favicons are the reference, sampled in-place).
 *
 * The pattern is Shisui Uchiha's Mangekyo: four black sickle blades
 * spiral out from the pupil, sweeping counter-clockwise and tapering to
 * hooked tips that point tangentially near (but not touching) the rim —
 * no radial star points. Each blade is the region between two spirals
 * offset from a centerline; angular width shrinks root-to-tip, and the
 * root is hidden under the pupil disc.
 *
 * Consumed by src/components/Sharingan.tsx (live <canvas> brand mark) and
 * scripts/generate-kunai-assets.mjs (favicon rasters).
 */
const polar = (deg, r) => {
  const rad = (deg * Math.PI) / 180;
  return [50 + r * Math.cos(rad), 50 + r * Math.sin(rad)];
};

function blade(baseDeg) {
  const N = 26;
  const SWEEP = -135; // counter-clockwise, as in Shisui's pattern
  const centerline = (t) => ({
    // r grows with t^1.5: late motion is mostly tangential, hooking the tip
    r: 5 + 36 * Math.pow(t, 1.5),
    deg: baseDeg + SWEEP * t,
    halfWidthDeg: 44 * Math.pow(1 - t, 0.85),
  });
  const forward = [];
  const back = [];
  for (let i = 0; i <= N; i++) {
    const { r, deg, halfWidthDeg } = centerline(i / N);
    forward.push(polar(deg + halfWidthDeg, r));
    back.push(polar(deg - halfWidthDeg, r));
  }
  return [...forward, ...back.reverse()];
}

// Roots at -45deg + k*90deg put the hooked tips at the cardinal points.

export const SHARINGAN = {
  cx: 50,
  cy: 50,
  outlineR: 50.5,
  discR: 49,
  blades: [0, 1, 2, 3].map((k) => blade(-45 + k * 90)),
  pupilBlackR: 9.2,
  pupilR: 3,
};

/** Sampled from the original favicon-192.png (flat fills; the original's
 *  subtle radial green gradient is approximated in the canvas component). */
export const SHARINGAN_PALETTE = {
  green: [26, 225, 0], // #1ae100
  greenDark: [25, 214, 0], // #19d600, gradient center in the original
  black: [0, 0, 0],
  red: [179, 0, 0], // #b30000 pupil
};
