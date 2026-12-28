/**
 * Semantic light & dark theme tokens derived from a generated OKLCH tonal ramp.
 *
 * Produces a harmonized neutral scale lightly tinted by the seed hue, picks
 * accessible ink/surface pairings using measured WCAG contrast, and optionally
 * routes every token through the CVD simulator so the live editorial preview
 * reflects how the theme reads under protan, deutan, tritan or achromatopsia.
 */

import { formatHex, type RGB } from "./color";
import { wcagContrast } from "./contrast";
import { simulateCvd, type CvdType } from "./cvd";
import { generateRamp, type Ramp, type RampStep } from "./palette";

export interface ThemeTokens {
  bg: string;
  surface: string;
  surface2: string;
  ink: string;
  inkMuted: string;
  border: string;
  borderStrong: string;
  accent: string;
  accentHover: string;
  accentInk: string;
  accentSoft: string;
  accentSoftInk: string;
  badgeBg: string;
  badgeInk: string;
  inputBg: string;
  focusRing: string;
  okBg: string;
  okInk: string;
  okBorder: string;
  warnBg: string;
  warnInk: string;
  warnBorder: string;
  errBg: string;
  errInk: string;
  errBorder: string;
  chart1: string;
  chart2: string;
  chart3: string;
  chart4: string;
  /** Measured WCAG contrast of accentInk on accent (in unmodified vision). */
  accentContrast: number;
  /** Measured WCAG contrast of ink on surface (in unmodified vision). */
  bodyContrast: number;
}

export interface StudioThemePair {
  light: ThemeTokens;
  dark: ThemeTokens;
}

const WHITE: RGB = { r: 1, g: 1, b: 1 };
const NEAR_BLACK: RGB = { r: 0.06, g: 0.06, b: 0.07 };

function stepRgb(ramp: Ramp, step: RampStep): RGB {
  const found = ramp.colors.find((c) => c.step === step);
  return found ? found.rgb : ramp.colors[5]!.rgb;
}

function bestInkOn(bg: RGB): { rgb: RGB; contrast: number } {
  const onWhite = wcagContrast(WHITE, bg);
  const onDark = wcagContrast(NEAR_BLACK, bg);
  return onWhite >= onDark
    ? { rgb: WHITE, contrast: onWhite }
    : { rgb: NEAR_BLACK, contrast: onDark };
}

/**
 * Derive side-by-side light and dark semantic theme tokens from a primary ramp.
 * All returned hex colors are passed through `simulateCvd` when `cvd !== "none"`.
 */
export function buildThemeTokens(
  ramp: Ramp,
  cvd: CvdType = "none",
  severity = 1,
): StudioThemePair {
  // Subtle hue-tinted neutral ramp so surfaces feel related to the primary seed
  const neutralChroma = Math.min(0.014, ramp.seed.C * 0.09);
  const neutral = generateRamp({ L: 0.5, C: neutralChroma, h: ramp.hue });

  // Semantic status ramps at canonical hues so alerts can be evaluated under CVD
  const okRamp = generateRamp({ L: 0.58, C: 0.145, h: 148 });
  const warnRamp = generateRamp({ L: 0.72, C: 0.145, h: 78 });
  const errRamp = generateRamp({ L: 0.56, C: 0.185, h: 25 });

  const out = (rgb: RGB): string => formatHex(simulateCvd(rgb, cvd, severity));

  // Light mode
  const lBg = stepRgb(neutral, 50);
  const lSurface: RGB = { r: 1, g: 1, b: 1 };
  const lSurface2 = stepRgb(neutral, 100);
  const lInk = stepRgb(neutral, 950);
  const lInkMuted = stepRgb(neutral, 700);
  const lBorder = stepRgb(neutral, 200);
  const lBorderStrong = stepRgb(neutral, 300);
  const lAccent600 = stepRgb(ramp, 600);
  const lPick600 = bestInkOn(lAccent600);
  const useStep700 = lPick600.contrast < 4.5;
  const lAccent = useStep700 ? stepRgb(ramp, 700) : lAccent600;
  const lAccentHover = useStep700 ? stepRgb(ramp, 800) : stepRgb(ramp, 700);
  const lAccentInkPick = useStep700 ? bestInkOn(lAccent) : lPick600;
  const lAccentSoft = stepRgb(ramp, 100);
  const lAccentSoftInk = stepRgb(ramp, 900);

  const light: ThemeTokens = {
    bg: out(lBg),
    surface: out(lSurface),
    surface2: out(lSurface2),
    ink: out(lInk),
    inkMuted: out(lInkMuted),
    border: out(lBorder),
    borderStrong: out(lBorderStrong),
    accent: out(lAccent),
    accentHover: out(lAccentHover),
    accentInk: out(lAccentInkPick.rgb),
    accentSoft: out(lAccentSoft),
    accentSoftInk: out(lAccentSoftInk),
    badgeBg: out(stepRgb(ramp, 50)),
    badgeInk: out(stepRgb(ramp, 800)),
    inputBg: out(lSurface),
    focusRing: out(stepRgb(ramp, 500)),
    okBg: out(stepRgb(okRamp, 100)),
    okInk: out(stepRgb(okRamp, 900)),
    okBorder: out(stepRgb(okRamp, 300)),
    warnBg: out(stepRgb(warnRamp, 100)),
    warnInk: out(stepRgb(warnRamp, 900)),
    warnBorder: out(stepRgb(warnRamp, 300)),
    errBg: out(stepRgb(errRamp, 100)),
    errInk: out(stepRgb(errRamp, 900)),
    errBorder: out(stepRgb(errRamp, 300)),
    chart1: out(stepRgb(ramp, 600)),
    chart2: out(stepRgb(ramp, 400)),
    chart3: out(stepRgb(okRamp, 600)),
    chart4: out(stepRgb(errRamp, 600)),
    accentContrast: lAccentInkPick.contrast,
    bodyContrast: wcagContrast(lInk, lSurface),
  };

  // Dark mode
  const dBg: RGB = { r: 0.067, g: 0.069, b: 0.075 };
  const dSurface: RGB = { r: 0.102, g: 0.105, b: 0.114 };
  const dSurface2 = stepRgb(neutral, 950);
  const dInk = stepRgb(neutral, 50);
  const dInkMuted = stepRgb(neutral, 300);
  const dBorder = stepRgb(neutral, 900);
  const dBorderStrong = stepRgb(neutral, 700);
  const dAccent = stepRgb(ramp, 400);
  const dAccentHover = stepRgb(ramp, 300);
  const dAccentInkPick = bestInkOn(dAccent);
  const dAccentSoft = stepRgb(ramp, 950);
  const dAccentSoftInk = stepRgb(ramp, 200);

  const dark: ThemeTokens = {
    bg: out(dBg),
    surface: out(dSurface),
    surface2: out(dSurface2),
    ink: out(dInk),
    inkMuted: out(dInkMuted),
    border: out(dBorder),
    borderStrong: out(dBorderStrong),
    accent: out(dAccent),
    accentHover: out(dAccentHover),
    accentInk: out(dAccentInkPick.rgb),
    accentSoft: out(dAccentSoft),
    accentSoftInk: out(dAccentSoftInk),
    badgeBg: out(stepRgb(ramp, 950)),
    badgeInk: out(stepRgb(ramp, 200)),
    inputBg: out(dBg),
    focusRing: out(stepRgb(ramp, 400)),
    okBg: out(stepRgb(okRamp, 950)),
    okInk: out(stepRgb(okRamp, 200)),
    okBorder: out(stepRgb(okRamp, 800)),
    warnBg: out(stepRgb(warnRamp, 950)),
    warnInk: out(stepRgb(warnRamp, 200)),
    warnBorder: out(stepRgb(warnRamp, 800)),
    errBg: out(stepRgb(errRamp, 950)),
    errInk: out(stepRgb(errRamp, 200)),
    errBorder: out(stepRgb(errRamp, 800)),
    chart1: out(stepRgb(ramp, 400)),
    chart2: out(stepRgb(ramp, 600)),
    chart3: out(stepRgb(okRamp, 400)),
    chart4: out(stepRgb(errRamp, 400)),
    accentContrast: dAccentInkPick.contrast,
    bodyContrast: wcagContrast(dInk, dSurface),
  };

  return { light, dark };
}

/** Converts a ThemeTokens object into CSS custom properties for an inline style attribute. */
export function tokensToCssVars(t: ThemeTokens): Record<string, string> {
  return {
    "--pv-bg": t.bg,
    "--pv-surface": t.surface,
    "--pv-surface-2": t.surface2,
    "--pv-ink": t.ink,
    "--pv-ink-muted": t.inkMuted,
    "--pv-border": t.border,
    "--pv-border-strong": t.borderStrong,
    "--pv-accent": t.accent,
    "--pv-accent-hover": t.accentHover,
    "--pv-accent-ink": t.accentInk,
    "--pv-accent-soft": t.accentSoft,
    "--pv-accent-soft-ink": t.accentSoftInk,
    "--pv-badge-bg": t.badgeBg,
    "--pv-badge-ink": t.badgeInk,
    "--pv-input-bg": t.inputBg,
    "--pv-focus-ring": t.focusRing,
    "--pv-ok-bg": t.okBg,
    "--pv-ok-ink": t.okInk,
    "--pv-ok-border": t.okBorder,
    "--pv-warn-bg": t.warnBg,
    "--pv-warn-ink": t.warnInk,
    "--pv-warn-border": t.warnBorder,
    "--pv-err-bg": t.errBg,
    "--pv-err-ink": t.errInk,
    "--pv-err-border": t.errBorder,
    "--pv-chart-1": t.chart1,
    "--pv-chart-2": t.chart2,
    "--pv-chart-3": t.chart3,
    "--pv-chart-4": t.chart4,
  };
}
