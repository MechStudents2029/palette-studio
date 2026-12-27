/**
 * Perceptually even tonal ramps in OKLCH.
 *
 * Given a seed color, an 11-step ramp (50..950) is built at fixed OKLCH
 * lightness stops, so every hue gets the same lightness ladder and ramps of
 * different hues line up. Chroma follows the seed's chroma, eased down toward
 * the light and dark ends where the sRGB gamut narrows, and each step is
 * gamut mapped with the CSS Color 4 algorithm.
 */

import {
  formatHex,
  srgbToOklch,
  type OKLCH,
  type RGB,
  type RGBSpace,
  p3ToSrgb,
} from "./color";
import { apcaContrast, wcagContrast } from "./contrast";
import { gamutMapOklch, inGamutOklch, maxChroma } from "./gamut";

export const RAMP_STEPS = [50, 100, 200, 300, 400, 500, 600, 700, 800, 900, 950] as const;
export type RampStep = (typeof RAMP_STEPS)[number];

/**
 * Lightness ladder. Nearly linear in OKLCH L between 0.971 (50) and 0.235 (950),
 * with slightly tighter spacing at the light end so tints stay distinguishable.
 */
export const LIGHTNESS_STOPS: Readonly<Record<RampStep, number>> = {
  50: 0.971,
  100: 0.936,
  200: 0.885,
  300: 0.818,
  400: 0.746,
  500: 0.672,
  600: 0.596,
  700: 0.517,
  800: 0.434,
  900: 0.352,
  950: 0.235,
};

export interface RampColor {
  step: RampStep;
  /** Requested OKLCH color before gamut mapping. */
  requested: OKLCH;
  /** Displayed OKLCH color after gamut mapping. */
  oklch: OKLCH;
  /** Gamma-encoded channels in the destination space, in [0, 1]. */
  rgb: RGB;
  /** Hex of the displayed color (for sRGB; for Display P3, the P3 channel hex). */
  hex: string;
  /** True when the requested color was outside the destination gamut and had to be mapped. */
  mapped: boolean;
  /** deltaEOK introduced by gamut mapping. */
  mapDeltaE: number;
  /** Chroma of the displayed color divided by the largest in-gamut chroma at this lightness and hue. */
  gamutUsage: number;
  wcagOnWhite: number;
  wcagOnBlack: number;
  apcaOnWhite: number;
  apcaOnBlack: number;
}

export interface Ramp {
  seed: OKLCH;
  hue: number;
  /** Peak chroma target, taken from the seed and capped to a usable range. */
  peakChroma: number;
  space: RGBSpace;
  colors: RampColor[];
}

export interface RampOptions {
  space?: RGBSpace;
  /** Multiplies the seed chroma before easing. 1 keeps the seed's chroma as the peak. */
  chromaScale?: number;
}

const WHITE: RGB = { r: 1, g: 1, b: 1 };
const BLACK: RGB = { r: 0, g: 0, b: 0 };

/**
 * Chroma envelope over the ramp index t in [0, 1] (50 -> 950).
 * A raised cosine bell centred slightly toward the dark half, floored so the
 * ends keep a hint of the hue instead of turning grey.
 */
export function chromaEnvelope(t: number): number {
  const centre = 0.52;
  const d = t < centre ? (centre - t) / centre : (t - centre) / (1 - centre);
  const bell = 0.5 + 0.5 * Math.cos(Math.PI * Math.min(1, d));
  const floor = 0.12;
  return floor + (1 - floor) * bell;
}

export function generateRamp(seed: OKLCH, options: RampOptions = {}): Ramp {
  const space = options.space ?? "srgb";
  const hue = seed.C < 1e-6 ? 0 : ((seed.h % 360) + 360) % 360;
  const peakChroma = Math.max(0, seed.C * (options.chromaScale ?? 1));

  const colors = RAMP_STEPS.map((step, i): RampColor => {
    const t = i / (RAMP_STEPS.length - 1);
    const L = LIGHTNESS_STOPS[step];
    const requested: OKLCH = { L, C: peakChroma * chromaEnvelope(t), h: hue };
    const mapped = gamutMapOklch(requested, space);
    // Contrast is defined on sRGB. For a Display P3 ramp, convert the displayed P3 color to sRGB first.
    const srgb = space === "srgb" ? mapped.rgb : p3DisplayToSrgb(mapped.rgb);
    const limit = maxChroma(mapped.oklch.L, hue, space);
    return {
      step,
      requested,
      oklch: mapped.oklch,
      rgb: mapped.rgb,
      hex: formatHex(mapped.rgb),
      mapped: !mapped.wasInGamut,
      mapDeltaE: mapped.deltaE,
      gamutUsage: limit > 0 ? Math.min(1, mapped.oklch.C / limit) : 0,
      wcagOnWhite: wcagContrast(srgb, WHITE),
      wcagOnBlack: wcagContrast(srgb, BLACK),
      apcaOnWhite: apcaContrast(srgb, WHITE),
      apcaOnBlack: apcaContrast(srgb, BLACK),
    };
  });

  return { seed, hue, peakChroma, space, colors };
}

function p3DisplayToSrgb(c: RGB): RGB {
  const s = p3ToSrgb(c);
  return { r: Math.min(1, Math.max(0, s.r)), g: Math.min(1, Math.max(0, s.g)), b: Math.min(1, Math.max(0, s.b)) };
}

/** Seed from a gamma-encoded sRGB color. */
export const seedFromSrgb = (c: RGB): OKLCH => srgbToOklch(c);

export interface ContrastCell {
  wcag: number;
  apca: number;
}

/**
 * Contrast matrix of ramp steps: cell [i][j] is step i used as text on step j
 * as background. WCAG is symmetric; APCA is not, because polarity matters.
 */
export function contrastMatrix(ramp: Ramp): ContrastCell[][] {
  const srgbs = ramp.colors.map((c) => (ramp.space === "srgb" ? c.rgb : p3DisplayToSrgb(c.rgb)));
  return srgbs.map((fg) => srgbs.map((bg) => ({ wcag: wcagContrast(fg, bg), apca: apcaContrast(fg, bg) })));
}

/** Index of the ramp step whose lightness is closest to the seed's lightness. */
export function nearestStepIndex(ramp: Ramp): number {
  let best = 0;
  ramp.colors.forEach((c, i) => {
    if (Math.abs(c.requested.L - ramp.seed.L) < Math.abs(ramp.colors[best]!.requested.L - ramp.seed.L)) best = i;
  });
  return best;
}

export const isRequestedInGamut = (c: OKLCH, space: RGBSpace = "srgb") => inGamutOklch(c, space);
