/** Types for the sibling sharinganGeometry.mjs (see that file). */
export interface SharinganShapes {
  cx: number;
  cy: number;
  discR: number;
  outlineR: number;
  blades: [number, number][][];
  pupilBlackR: number;
  pupilR: number;
}
export declare const SHARINGAN: SharinganShapes;
export declare const SHARINGAN_PALETTE: Record<string, [number, number, number]>;
