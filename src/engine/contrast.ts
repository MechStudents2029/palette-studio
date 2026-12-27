/**
 * Contrast metrics.
 *
 * WCAG 2.x: relative luminance and contrast ratio,
 * https://www.w3.org/TR/WCAG22/#dfn-relative-luminance and
 * https://www.w3.org/TR/WCAG22/#dfn-contrast-ratio.
 *
 * APCA: Advanced Perceptual Contrast Algorithm, version 0.0.98G-4g constants
 * (the "W3 compatible" constants published in Myndex/apca-w3). APCA models
 * lightness contrast for text and returns a signed Lc: positive for dark text
 * on a light background, negative for light text on a dark background.
 */

import { srgbToLinear, type RGB } from "./color";

const clamp01 = (x: number) => Math.min(1, Math.max(0, x));

/** WCAG 2.x relative luminance of a gamma-encoded sRGB color (channels clipped to [0, 1]). */
export function relativeLuminance(c: RGB): number {
  return 0.2126 * srgbToLinear(clamp01(c.r)) + 0.7152 * srgbToLinear(clamp01(c.g)) + 0.0722 * srgbToLinear(clamp01(c.b));
}

/** WCAG 2.x contrast ratio, from 1 (identical) to 21 (black on white). Symmetric. */
export function wcagContrast(a: RGB, b: RGB): number {
  const la = relativeLuminance(a);
  const lb = relativeLuminance(b);
  const [hi, lo] = la >= lb ? [la, lb] : [lb, la];
  return (hi + 0.05) / (lo + 0.05);
}

export type WcagLevel = "AAA" | "AA" | "AA large" | "fail";

/** WCAG 2.x conformance for normal and large text at a given ratio. */
export function wcagLevel(ratio: number): { normal: WcagLevel; large: WcagLevel; ui: boolean } {
  return {
    normal: ratio >= 7 ? "AAA" : ratio >= 4.5 ? "AA" : "fail",
    large: ratio >= 4.5 ? "AAA" : ratio >= 3 ? "AA large" : "fail",
    ui: ratio >= 3,
  };
}

/** SAPC / APCA 0.0.98G-4g constants. */
export const APCA = {
  mainTRC: 2.4,
  sRco: 0.2126729,
  sGco: 0.7151522,
  sBco: 0.072175,
  normBG: 0.56,
  normTXT: 0.57,
  revTXT: 0.62,
  revBG: 0.65,
  blkThrs: 0.022,
  blkClmp: 1.414,
  scaleBoW: 1.14,
  scaleWoB: 1.14,
  loBoWoffset: 0.027,
  loWoBoffset: 0.027,
  deltaYmin: 0.0005,
  loClip: 0.1,
} as const;

/**
 * APCA screen luminance Ys. Unlike WCAG, APCA uses a simple 2.4 power curve
 * on the encoded channels and slightly different coefficients.
 */
export function apcaLuminance(c: RGB): number {
  const e = (x: number) => clamp01(x) ** APCA.mainTRC;
  return APCA.sRco * e(c.r) + APCA.sGco * e(c.g) + APCA.sBco * e(c.b);
}

/**
 * APCA lightness contrast Lc for text on a background, from luminances Y.
 * Signed: about +106 for black on white, about -108 for white on black.
 */
export function apcaContrastFromY(txtY: number, bgY: number): number {
  if (!Number.isFinite(txtY) || !Number.isFinite(bgY) || Math.min(txtY, bgY) < 0 || Math.max(txtY, bgY) > 1.1) return 0;
  const soft = (y: number) => (y > APCA.blkThrs ? y : y + (APCA.blkThrs - y) ** APCA.blkClmp);
  const t = soft(txtY);
  const b = soft(bgY);
  if (Math.abs(b - t) < APCA.deltaYmin) return 0;
  if (b > t) {
    const sapc = (b ** APCA.normBG - t ** APCA.normTXT) * APCA.scaleBoW;
    return (sapc < APCA.loClip ? 0 : sapc - APCA.loBoWoffset) * 100;
  }
  const sapc = (b ** APCA.revBG - t ** APCA.revTXT) * APCA.scaleWoB;
  return (sapc > -APCA.loClip ? 0 : sapc + APCA.loWoBoffset) * 100;
}

/** APCA Lc of `text` on `background` (gamma-encoded sRGB). */
export function apcaContrast(text: RGB, background: RGB): number {
  return apcaContrastFromY(apcaLuminance(text), apcaLuminance(background));
}

/**
 * Coarse reading of |Lc| against the APCA readability guidelines (bronze level),
 * for display only. Thresholds are indicative, not a conformance claim.
 */
export function apcaUse(lc: number): string {
  const a = Math.abs(lc);
  if (a >= 90) return "body text, any size";
  if (a >= 75) return "body text, 18px+";
  if (a >= 60) return "content text, 24px+ or bold";
  if (a >= 45) return "large or heavy text";
  if (a >= 30) return "large headlines, non-text";
  if (a >= 15) return "non-text only";
  return "invisible";
}
