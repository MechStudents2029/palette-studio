/**
 * Gamut checks and CSS Color 4 gamut mapping.
 *
 * Mapping implements "Binary Search Gamut Mapping with Local MINDE" from
 * CSS Color Module Level 4, section 14.2.1:
 * https://www.w3.org/TR/css-color-4/#binsearch
 *
 * It reduces chroma at constant OKLCH lightness and hue. When the current
 * candidate is outside the gamut but its clipped version is within a just
 * noticeable difference (deltaEOK < 0.02), the clipped color is accepted,
 * which allows a small, imperceptible hue shift instead of losing chroma.
 */

import {
  deltaEOK,
  linearToRgb,
  oklabToLinearRgb,
  oklabToOklch,
  oklchToOklab,
  type OKLab,
  type OKLCH,
  type RGB,
  type RGBSpace,
  p3ToOklab,
  srgbToOklab,
} from "./color";

/** Tolerance for floating-point noise when deciding whether a channel is inside [0, 1]. */
export const GAMUT_EPSILON = 1e-6;

const clamp01 = (x: number) => Math.min(1, Math.max(0, x));

/** True when every linear-light channel lies in [0, 1] (within GAMUT_EPSILON). */
export function linearInGamut(c: RGB, epsilon = GAMUT_EPSILON): boolean {
  return (
    c.r >= -epsilon && c.r <= 1 + epsilon &&
    c.g >= -epsilon && c.g <= 1 + epsilon &&
    c.b >= -epsilon && c.b <= 1 + epsilon
  );
}

export function inGamutOklab(c: OKLab, space: RGBSpace = "srgb", epsilon = GAMUT_EPSILON): boolean {
  return linearInGamut(oklabToLinearRgb(c, space), epsilon);
}

export const inGamutOklch = (c: OKLCH, space: RGBSpace = "srgb", epsilon = GAMUT_EPSILON): boolean =>
  inGamutOklab(oklchToOklab(c), space, epsilon);

/** Clip each gamma-encoded channel to [0, 1]. Fast, but shifts hue and lightness. */
export function clipRgb(c: RGB): RGB {
  return { r: clamp01(c.r), g: clamp01(c.g), b: clamp01(c.b) };
}

export interface GamutMapResult {
  /** Mapped color in OKLCH. */
  oklch: OKLCH;
  /** Mapped color as gamma-encoded channels of the destination space, each in [0, 1]. */
  rgb: RGB;
  /** Whether the input was already inside the destination gamut. */
  wasInGamut: boolean;
  /** deltaEOK between the input and the mapped result. */
  deltaE: number;
  /** Number of binary-search iterations performed. */
  iterations: number;
}

export const GAMUT_MAP_JND = 0.02;
export const GAMUT_MAP_EPSILON = 0.0001;

function clipOklabToSpace(c: OKLab, space: RGBSpace): { rgb: RGB; lab: OKLab } {
  // clip() converts to the destination, clamps each component to its reference range,
  // and returns the result. Clamping happens on gamma-encoded channels, as in CSS.
  const encoded = linearToRgb(oklabToLinearRgb(c, space));
  const rgb = clipRgb(encoded);
  return { rgb, lab: rgbSpaceToOklab(rgb, space) };
}

function rgbSpaceToOklab(c: RGB, space: RGBSpace): OKLab {
  return space === "srgb" ? srgbToOklab(c) : p3ToOklab(c);
}

/**
 * Map an OKLCH color into the gamut of an RGB destination space using the
 * CSS Color 4 binary-search algorithm with local MINDE.
 */
export function gamutMapOklch(origin: OKLCH, space: RGBSpace = "srgb"): GamutMapResult {
  const originLab = oklchToOklab(origin);

  const finish = (lab: OKLab, rgb: RGB, wasInGamut: boolean, iterations: number): GamutMapResult => ({
    oklch: oklabToOklch(lab),
    rgb,
    wasInGamut,
    deltaE: deltaEOK(originLab, lab),
    iterations,
  });

  if (origin.L >= 1) {
    return finish({ L: 1, a: 0, b: 0 }, { r: 1, g: 1, b: 1 }, inGamutOklab(originLab, space), 0);
  }
  if (origin.L <= 0) {
    return finish({ L: 0, a: 0, b: 0 }, { r: 0, g: 0, b: 0 }, inGamutOklab(originLab, space), 0);
  }
  if (inGamutOklab(originLab, space, 0)) {
    const rgb = clipRgb(linearToRgb(oklabToLinearRgb(originLab, space)));
    return finish(originLab, rgb, true, 0);
  }

  let current = originLab;
  let clip = clipOklabToSpace(current, space);
  let E = deltaEOK(clip.lab, current);
  if (E < GAMUT_MAP_JND) return finish(clip.lab, clip.rgb, false, 0);

  let min = 0;
  let max = origin.C;
  let minInGamut = true;
  let iterations = 0;

  while (max - min > GAMUT_MAP_EPSILON) {
    iterations++;
    const chroma = (min + max) / 2;
    current = oklchToOklab({ L: origin.L, C: chroma, h: origin.h });
    if (minInGamut && inGamutOklab(current, space, 0)) {
      min = chroma;
      continue;
    }
    clip = clipOklabToSpace(current, space);
    E = deltaEOK(clip.lab, current);
    if (E < GAMUT_MAP_JND) {
      if (GAMUT_MAP_JND - E < GAMUT_MAP_EPSILON) break;
      minInGamut = false;
      min = chroma;
    } else {
      max = chroma;
    }
  }
  return finish(clip.lab, clip.rgb, false, iterations);
}

/**
 * Largest chroma that stays inside the destination gamut at lightness L and hue h,
 * found by bisection. Used to draw gamut boundaries and to scale ramp chroma.
 */
export function maxChroma(L: number, h: number, space: RGBSpace = "srgb", iterations = 24): number {
  if (L <= 0 || L >= 1) return 0;
  let lo = 0;
  let hi = 0.5;
  for (let i = 0; i < iterations; i++) {
    const mid = (lo + hi) / 2;
    if (inGamutOklch({ L, C: mid, h }, space, 0)) lo = mid;
    else hi = mid;
  }
  return lo;
}
