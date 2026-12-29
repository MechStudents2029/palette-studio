import { describe, expect, it } from "vitest";
import {
  deltaEOK,
  formatHex,
  oklabToOklch,
  oklchToOklab,
  oklchToP3,
  oklchToSrgb,
  p3ToOklab,
  parseHex,
  srgbToOklch,
  type OKLCH,
  type RGB,
} from "../src/engine/color";
import { apcaContrast, wcagContrast } from "../src/engine/contrast";
import { buildExportTokens, exportTokens } from "../src/engine/export";
import { gamutMapOklch, inGamutOklch, maxChroma } from "../src/engine/gamut";
import { generateRamp } from "../src/engine/palette";
import { parseColor, parseOklch } from "../src/engine/parse";

const black: RGB = { r: 0, g: 0, b: 0 };
const white: RGB = { r: 1, g: 1, b: 1 };
const spaces = ["srgb", "display-p3"] as const;

describe("achromatic colors and undefined hue", () => {
  it("exports every 8-bit grey seed with powerless hues for ramp colors", () => {
    for (let v = 0; v <= 255; v += 15) {
      const seed = srgbToOklch({ r: v / 255, g: v / 255, b: v / 255 });
      expect(seed.h).toBe(0);
      expect(seed.C).toBeLessThan(0.00001);
      const ramp = generateRamp({ L: seed.L, C: 0, h: v });
      expect(ramp.hue).toBe(0);
      for (const t of buildExportTokens(ramp).light.filter((x) => x.group === "ramp")) {
        expect(t.oklch).toMatch(/ 0 none\)$/);
        expect(t.hex.slice(1, 3)).toBe(t.hex.slice(3, 5));
        expect(t.hex.slice(3, 5)).toBe(t.hex.slice(5, 7));
      }
    }
  });

  it("treats zero chroma as independent of the supplied hue", () => {
    expect(parseOklch("oklch(0.4 0 none)")).toEqual({ L: 0.4, C: 0, h: 0 });
    const parsed = [0, 90, 180, 270].map((h) => parseOklch("oklch(0.4 0 " + h + ")")!);
    for (const p of parsed) expect(p).toEqual({ L: 0.4, C: 0, h: 0 });
    expect(oklabToOklch({ L: 0.4, a: -0, b: 0 })).toEqual({ L: 0.4, C: 0, h: 0 });
  });

  it("normalizes hue across the 0/360 boundary", () => {
    for (const h of [0, 360, -360, 720, -1e-20]) {
      const p = parseOklch("oklch(0.6 0.1 " + h + ")")!;
      expect(p.h).toBe(0);
      expect(Object.is(p.h, -0)).toBe(false);
    }
    const left = parseOklch("oklch(0.6 0.1 359.999)")!;
    const right = parseOklch("oklch(0.6 0.1 0.001)")!;
    expect(deltaEOK(oklchToOklab(left), oklchToOklab(right))).toBeLessThan(0.00001);
  });
});

describe("extreme lightness", () => {
  it.each(spaces)("maps L <= 0 to black and L >= 1 to white in %s", (space) => {
    for (const C of [0, 0.2, 1]) {
      for (const h of [0, 30, 145, 264, 359]) {
        expect(gamutMapOklch({ L: 0, C, h }, space).rgb).toEqual(black);
        expect(gamutMapOklch({ L: -0.5, C, h }, space).rgb).toEqual(black);
        expect(gamutMapOklch({ L: 1, C, h }, space).rgb).toEqual(white);
        expect(gamutMapOklch({ L: 1.5, C, h }, space).rgb).toEqual(white);
        expect(maxChroma(0, h, space)).toBe(0);
        expect(maxChroma(1, h, space)).toBe(0);
      }
    }
  });

  it("keeps colors just inside the lightness limits finite and in gamut", () => {
    for (const L of [0.000001, 0.001, 0.999, 0.999999]) {
      for (const space of spaces) {
        const m = gamutMapOklch({ L, C: 0.4, h: 120 }, space);
        for (const ch of Object.values(m.rgb)) {
          expect(Number.isFinite(ch)).toBe(true);
          expect(ch).toBeGreaterThanOrEqual(0);
          expect(ch).toBeLessThanOrEqual(1);
        }
      }
    }
  });

  it("exports black and white seeds and measures their contrast", () => {
    expect(wcagContrast(black, white)).toBeCloseTo(21, 10);
    expect(wcagContrast(black, black)).toBeCloseTo(1, 10);
    expect(apcaContrast(black, black)).toBe(0);
    expect(apcaContrast(white, white)).toBe(0);
    for (const seed of [parseColor("#000")!, parseColor("#fff")!]) {
      for (const format of ["css", "tailwind-v4", "tailwind-json"] as const) {
        const out = exportTokens(generateRamp(seed), { format }).content;
        expect(out).not.toMatch(/NaN|Infinity/);
        expect(out).toContain("#ffffff");
      }
    }
  });
});

describe("Display P3 and extended inputs", () => {
  const corners: RGB[] = [];
  for (const r of [0, 1]) for (const g of [0, 1]) for (const b of [0, 1]) corners.push({ r, g, b });

  it("preserves Display P3 corners through parsing and mapping back to P3", () => {
    for (const c of corners) {
      const seed = parseColor("color(display-p3 " + c.r + " " + c.g + " " + c.b + ")")!;
      const back = gamutMapOklch(seed, "display-p3").rgb;
      expect(back.r).toBeCloseTo(c.r, 4);
      expect(back.g).toBeCloseTo(c.g, 4);
      expect(back.b).toBeCloseTo(c.b, 4);
      const srgb = gamutMapOklch(seed, "srgb");
      expect(inGamutOklch(srgb.oklch, "srgb")).toBe(true);
    }
  });

  it("retains wide-gamut P3 ramp values while exporting sRGB hex fallbacks", () => {
    const green = parseColor("color(display-p3 0 1 0)")!;
    expect(inGamutOklch(green, "display-p3")).toBe(true);
    expect(inGamutOklch(green, "srgb")).toBe(false);
    const ramp = generateRamp(green, { space: "display-p3" });
    const tokens = buildExportTokens(ramp);
    const wide = tokens.light.filter((t) => t.group === "ramp" && !inGamutOklch(parseOklch(t.oklch)!, "srgb"));
    expect(wide.length).toBeGreaterThan(0);
    for (const t of tokens.light) expect(t.hex).toMatch(/^#[0-9a-f]{6}$/);
    for (const [i, c] of ramp.colors.entries()) {
      const back = parseOklch(tokens.light[i]!.oklch)!;
      expect(deltaEOK(oklchToOklab(back), p3ToOklab(oklchToP3(back)))).toBeLessThan(0.00001);
      expect(deltaEOK(oklchToOklab(back), oklchToOklab(c.oklch))).toBeLessThan(0.000002);
    }
    const s = gamutMapOklch(green, "srgb").rgb;
    const clipped = oklchToSrgb(green);
    expect(clipped.r < 0 || clipped.g > 1 || clipped.b < 0).toBe(true);
    expect(formatHex(s)).toBe(formatHex(gamutMapOklch(parseColor("color(display-p3 0% 100% 0%)")!, "srgb").rgb));
  });

  it("maps extended Display P3 channels into both destination gamuts", () => {
    const c = parseColor("color(display-p3 1.4 -0.2 0.3)")!;
    expect(c).not.toBeNull();
    for (const space of spaces) {
      const m = gamutMapOklch(c, space);
      expect(m.wasInGamut).toBe(false);
      expect(inGamutOklch(m.oklch, space)).toBe(true);
    }
    expect(inGamutOklch({ L: NaN, C: 0, h: 0 })).toBe(false);
  });
});

describe("round trips across many seeds", () => {
  const seeds: OKLCH[] = [];
  for (let h = 0; h < 360; h += 30) {
    for (const C of [0, 0.03, 0.15, 0.37]) seeds.push({ L: 0.6, C, h });
  }

  it("re-encodes every exported token to the same 8-bit sRGB fallback", () => {
    for (const seed of seeds) {
      const ramp = generateRamp(seed);
      const doc = JSON.parse(exportTokens(ramp, { format: "tailwind-json" }).content);
      for (const mode of ["light", "dark"] as const) {
        const variant = doc.variants[mode];
        for (const [name, value] of Object.entries(variant.oklch.brand as Record<string, string>)) {
          const parsed = parseOklch(value)!;
          const hex = variant.hex.brand[name] as string;
          expect(parsed, mode + " " + name).not.toBeNull();
          const actual = formatHex(gamutMapOklch(parsed, "srgb").rgb);
          const a = parseHex(actual)!.rgb;
          const b = parseHex(hex)!.rgb;
          // Allow at most one 8-bit level at rounding boundaries.
          for (const ch of ["r", "g", "b"] as const) {
            expect(Math.abs(a[ch] - b[ch]) * 255).toBeLessThanOrEqual(1.000001);
          }
        }
      }
    }
  });

  it("does not mutate the source ramp and is deterministic", () => {
    const ramp = generateRamp(seeds[20]!);
    const before = JSON.stringify(ramp);
    const first = exportTokens(ramp, { format: "tailwind-v4" });
    const second = exportTokens(ramp, { format: "tailwind-v4" });
    expect(second).toEqual(first);
    expect(JSON.stringify(ramp)).toBe(before);
  });

  it("refuses to export ramps built from non-finite seeds", () => {
    for (const seed of [
      { L: NaN, C: 0.1, h: 20 },
      { L: 0.5, C: NaN, h: 20 },
      { L: 0.5, C: 0.1, h: Infinity },
    ]) {
      expect(() => exportTokens(generateRamp(seed), { format: "css" })).toThrow(RangeError);
    }
  });
});
