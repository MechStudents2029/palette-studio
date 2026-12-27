/**
 * Color math written from the published definitions.
 *
 * - sRGB transfer function: IEC 61966-2-1, extended to negative values by odd symmetry
 *   as CSS Color 4 does (https://www.w3.org/TR/css-color-4/#color-conversion-code).
 * - OKLab: Björn Ottosson, "A perceptual color space for image processing" (2020),
 *   https://bottosson.github.io/posts/oklab/.
 * - Display P3 <-> XYZ D65: CSS Color 4 sample conversions, exact rational matrices.
 *
 * Conventions: RGB triples are gamma-encoded channel values in [0, 1] when in gamut
 * (values outside [0, 1] are kept, not clipped, so out-of-gamut colors survive a round trip).
 * OKLCH hue is in degrees, normalised to [0, 360).
 */

export type Vec3 = readonly [number, number, number];

export interface RGB { r: number; g: number; b: number }
export interface OKLab { L: number; a: number; b: number }
export interface OKLCH { L: number; C: number; h: number }

export type RGBSpace = "srgb" | "display-p3";

type Mat3 = readonly [Vec3, Vec3, Vec3];

export function mulMat3(m: Mat3, v: Vec3): [number, number, number] {
  return [
    m[0][0] * v[0] + m[0][1] * v[1] + m[0][2] * v[2],
    m[1][0] * v[0] + m[1][1] * v[1] + m[1][2] * v[2],
    m[2][0] * v[0] + m[2][1] * v[1] + m[2][2] * v[2],
  ];
}

// ---------------------------------------------------------------------------
// Transfer functions
// ---------------------------------------------------------------------------

/** Gamma-encoded sRGB (or Display P3) channel -> linear light. */
export function srgbToLinear(c: number): number {
  const abs = Math.abs(c);
  if (abs <= 0.04045) return c / 12.92;
  return Math.sign(c) * ((abs + 0.055) / 1.055) ** 2.4;
}

/** Linear-light channel -> gamma-encoded sRGB (or Display P3). */
export function linearToSrgb(c: number): number {
  const abs = Math.abs(c);
  if (abs <= 0.0031308) return c * 12.92;
  return Math.sign(c) * (1.055 * abs ** (1 / 2.4) - 0.055);
}

export const rgbToLinear = (c: RGB): RGB => ({ r: srgbToLinear(c.r), g: srgbToLinear(c.g), b: srgbToLinear(c.b) });
export const linearToRgb = (c: RGB): RGB => ({ r: linearToSrgb(c.r), g: linearToSrgb(c.g), b: linearToSrgb(c.b) });

// ---------------------------------------------------------------------------
// Linear sRGB <-> OKLab (Ottosson)
// ---------------------------------------------------------------------------

const LINEAR_SRGB_TO_LMS: Mat3 = [
  [0.4122214708, 0.5363325363, 0.0514459929],
  [0.2119034982, 0.6806995451, 0.1073969566],
  [0.0883024619, 0.2817188376, 0.6299787005],
];

const LMS_TO_OKLAB: Mat3 = [
  [0.2104542553, 0.7936177850, -0.0040720468],
  [1.9779984951, -2.4285922050, 0.4505937099],
  [0.0259040371, 0.7827717662, -0.8086757660],
];

const OKLAB_TO_LMS: Mat3 = [
  [1.0, 0.3963377774, 0.2158037573],
  [1.0, -0.1055613458, -0.0638541728],
  [1.0, -0.0894841775, -1.2914855480],
];

const LMS_TO_LINEAR_SRGB: Mat3 = [
  [4.0767416621, -3.3077115913, 0.2309699292],
  [-1.2684380046, 2.6097574011, -0.3413193965],
  [-0.0041960863, -0.7034186147, 1.7076147010],
];

/** Linear-light sRGB -> OKLab. */
export function linearSrgbToOklab(c: RGB): OKLab {
  const [l, m, s] = mulMat3(LINEAR_SRGB_TO_LMS, [c.r, c.g, c.b]);
  const [L, a, b] = mulMat3(LMS_TO_OKLAB, [Math.cbrt(l), Math.cbrt(m), Math.cbrt(s)]);
  return { L, a, b };
}

/** OKLab -> linear-light sRGB (may be outside [0, 1] when the color is outside sRGB). */
export function oklabToLinearSrgb(c: OKLab): RGB {
  const [l_, m_, s_] = mulMat3(OKLAB_TO_LMS, [c.L, c.a, c.b]);
  const [r, g, b] = mulMat3(LMS_TO_LINEAR_SRGB, [l_ ** 3, m_ ** 3, s_ ** 3]);
  return { r, g, b };
}

/** Gamma-encoded sRGB -> OKLab. */
export const srgbToOklab = (c: RGB): OKLab => linearSrgbToOklab(rgbToLinear(c));

/** OKLab -> gamma-encoded sRGB (unclipped). */
export const oklabToSrgb = (c: OKLab): RGB => linearToRgb(oklabToLinearSrgb(c));

// ---------------------------------------------------------------------------
// OKLab <-> OKLCH
// ---------------------------------------------------------------------------

/** Chroma below which hue is treated as powerless (achromatic). */
export const ACHROMATIC_CHROMA = 1e-6;

export function oklabToOklch(c: OKLab): OKLCH {
  const C = Math.hypot(c.a, c.b);
  if (C < ACHROMATIC_CHROMA) return { L: c.L, C, h: 0 };
  let h = (Math.atan2(c.b, c.a) * 180) / Math.PI;
  if (h < 0) h += 360;
  return { L: c.L, C, h };
}

export function oklchToOklab(c: OKLCH): OKLab {
  const rad = (c.h * Math.PI) / 180;
  return { L: c.L, a: c.C * Math.cos(rad), b: c.C * Math.sin(rad) };
}

export const srgbToOklch = (c: RGB): OKLCH => oklabToOklch(srgbToOklab(c));
export const oklchToSrgb = (c: OKLCH): RGB => oklabToSrgb(oklchToOklab(c));

/** Euclidean distance in OKLab, the deltaEOK color difference used by CSS Color 4. */
export function deltaEOK(x: OKLab, y: OKLab): number {
  return Math.hypot(x.L - y.L, x.a - y.a, x.b - y.b);
}

// ---------------------------------------------------------------------------
// Display P3
// ---------------------------------------------------------------------------

// CSS Color 4, "Sample code for Color Conversions": linear Display P3 <-> XYZ D65,
// and XYZ D65 <-> linear sRGB, as exact rationals.
const LIN_P3_TO_XYZ: Mat3 = [
  [608311 / 1250200, 189793 / 714400, 198249 / 1000160],
  [35783 / 156275, 247089 / 357200, 198249 / 2500400],
  [0, 32229 / 714400, 5220557 / 5000800],
];
const XYZ_TO_LIN_P3: Mat3 = [
  [446124 / 178915, -333277 / 357830, -72051 / 178915],
  [-14852 / 17905, 63121 / 35810, 423 / 17905],
  [11844 / 330415, -50337 / 660830, 316169 / 330415],
];
const LIN_SRGB_TO_XYZ: Mat3 = [
  [506752 / 1228815, 87881 / 245763, 12673 / 70218],
  [87098 / 409605, 175762 / 245763, 12673 / 175545],
  [7918 / 409605, 87881 / 737289, 1001167 / 1053270],
];
const XYZ_TO_LIN_SRGB: Mat3 = [
  [12831 / 3959, -329 / 214, -1974 / 3959],
  [-851781 / 878810, 1648619 / 878810, 36519 / 878810],
  [705 / 12673, -2585 / 12673, 705 / 667],
];

const toRgb = (v: Vec3): RGB => ({ r: v[0], g: v[1], b: v[2] });

/** Linear-light Display P3 -> linear-light sRGB. */
export const linearP3ToLinearSrgb = (c: RGB): RGB => toRgb(mulMat3(XYZ_TO_LIN_SRGB, mulMat3(LIN_P3_TO_XYZ, [c.r, c.g, c.b])));
/** Linear-light sRGB -> linear-light Display P3. */
export const linearSrgbToLinearP3 = (c: RGB): RGB => toRgb(mulMat3(XYZ_TO_LIN_P3, mulMat3(LIN_SRGB_TO_XYZ, [c.r, c.g, c.b])));

/** Gamma-encoded Display P3 -> gamma-encoded sRGB (unclipped; Display P3 uses the sRGB transfer curve). */
export const p3ToSrgb = (c: RGB): RGB => linearToRgb(linearP3ToLinearSrgb(rgbToLinear(c)));
/** Gamma-encoded sRGB -> gamma-encoded Display P3 (unclipped). */
export const srgbToP3 = (c: RGB): RGB => linearToRgb(linearSrgbToLinearP3(rgbToLinear(c)));

/** Gamma-encoded Display P3 -> OKLab. */
export const p3ToOklab = (c: RGB): OKLab => linearSrgbToOklab(linearP3ToLinearSrgb(rgbToLinear(c)));
/** OKLab -> gamma-encoded Display P3 (unclipped). */
export const oklabToP3 = (c: OKLab): RGB => linearToRgb(linearSrgbToLinearP3(oklabToLinearSrgb(c)));
export const oklchToP3 = (c: OKLCH): RGB => oklabToP3(oklchToOklab(c));

/** Linear-light coordinates of an OKLab color in an RGB destination space. */
export function oklabToLinearRgb(c: OKLab, space: RGBSpace): RGB {
  const lin = oklabToLinearSrgb(c);
  return space === "srgb" ? lin : linearSrgbToLinearP3(lin);
}

/** Gamma-encoded coordinates of an OKLab color in an RGB destination space (unclipped). */
export const oklabToRgbSpace = (c: OKLab, space: RGBSpace): RGB => linearToRgb(oklabToLinearRgb(c, space));

// ---------------------------------------------------------------------------
// Hex
// ---------------------------------------------------------------------------

const HEX_RE = /^#?([0-9a-f]{3}|[0-9a-f]{4}|[0-9a-f]{6}|[0-9a-f]{8})$/i;

/**
 * Parse #rgb, #rgba, #rrggbb or #rrggbbaa (leading # optional, case-insensitive).
 * Returns null for anything else. Alpha is returned separately in [0, 1].
 */
export function parseHex(input: string): { rgb: RGB; alpha: number } | null {
  const m = HEX_RE.exec(input.trim());
  if (!m) return null;
  let h = m[1]!.toLowerCase();
  if (h.length <= 4) h = [...h].map((ch) => ch + ch).join("");
  const byte = (i: number) => parseInt(h.slice(i, i + 2), 16) / 255;
  return {
    rgb: { r: byte(0), g: byte(2), b: byte(4) },
    alpha: h.length === 8 ? byte(6) : 1,
  };
}

const clamp01 = (x: number) => Math.min(1, Math.max(0, x));

/** Format as #rrggbb, clipping channels to [0, 1] and rounding to 8 bits. */
export function formatHex(c: RGB, alpha?: number): string {
  const byte = (x: number) => Math.round(clamp01(x) * 255).toString(16).padStart(2, "0");
  const base = `#${byte(c.r)}${byte(c.g)}${byte(c.b)}`;
  return alpha === undefined || alpha >= 1 ? base : `${base}${byte(alpha)}`;
}

/** CSS `oklch()` string, e.g. `oklch(62.8% 0.2577 29.23)`. */
export function formatOklch(c: OKLCH, digits = 4): string {
  const trim = (x: number, d: number) => Number(x.toFixed(d)).toString();
  return `oklch(${trim(c.L * 100, 2)}% ${trim(c.C, digits)} ${trim(c.h, 2)})`;
}
