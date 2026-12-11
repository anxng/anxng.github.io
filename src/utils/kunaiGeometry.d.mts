/** Types for the sibling kunaiGeometry.mjs (see that file for provenance). */
export interface KunaiRing {
  cx: number;
  cy: number;
  rOut: number;
  rIn: number;
}
export interface KunaiShapes {
  bladeRight: [number, number][];
  bladeLeft: [number, number][];
  ridge: [number, number][];
  edgeHighlight: [number, number][];
  guard: [number, number][];
  collar: [number, number][];
  grip: [number, number][];
  wraps: [number, number][][];
  connector: [number, number][];
  ring: KunaiRing;
}
export declare const KUNAI: KunaiShapes;
export declare const KUNAI_RASTER_PALETTE: Record<string, [number, number, number]>;
