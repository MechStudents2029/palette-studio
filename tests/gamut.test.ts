import { describe, expect, it } from "vitest";
import { deltaEOK, oklchToOklab, oklchToSrgb, parseHex, srgbToOklch, type RGB } from "../src/engine/color";
import { clipRgb, gamutMapOklch, inGamutOklch, maxChroma } from "../src/engine/gamut";

const hex = (s: string): RGB => parseHex(s)!.rgb;

describe("gamut check", () => {
  it("accepts every sRGB corner", () => {
    for (const h of ["#000000", "#ffffff", "#ff0000", "#00ff00", "#0000ff", "#ffff00", "#00ffff", "#ff00ff"]) {
      expect(inGamutOklch(srgbToOklch(hex(h))), h).toBe(true);
    }
  });

  it("rejects colors with chroma beyond the sRGB boundary", () => {
    expect(inGamutOklch({ L: 0.7, C: 0.3, h: 150 })).toBe(false);
    expect(inGamutOklch({ L: 0.5, C: 0.37, h: 30 })).toBe(false);
  });

  it("finds a larger Display P3 gamut than sRGB for the same hue", () => {
    for (const h of [0, 60, 140, 260, 320]) {
      expect(maxChroma(0.7, h, "display-p3")).toBeGreaterThan(maxChroma(0.7, h, "srgb"));
    }
  });

  it("maxChroma lands on the boundary", () => {
    for (const h of [10, 100, 200, 300]) {
      const c = maxChroma(0.65, h);
      expect(inGamutOklch({ L: 0.65, C: c * 0.999, h })).toBe(true);
      expect(inGamutOklch({ L: 0.65, C: c * 1.01 + 1e-4, h })).toBe(false);
    }
  });

  it("clips channels", () => {
    expect(clipRgb({ r: 1.2, g: -0.3, b: 0.4 })).toEqual({ r: 1, g: 0, b: 0.4 });
  });
});

describe("CSS Color 4 gamut mapping", () => {
  it("leaves in-gamut colors unchanged", () => {
    const c = srgbToOklch(hex("#3b82f6"));
    const m = gamutMapOklch(c);
    expect(m.wasInGamut).toBe(true);
    expect(m.deltaE).toBe(0);
    expect(m.oklch.L).toBeCloseTo(c.L, 12);
    expect(m.oklch.C).toBeCloseTo(c.C, 12);
  });

  it("returns white for L >= 1 and black for L <= 0", () => {
    expect(gamutMapOklch({ L: 1.2, C: 0.2, h: 40 }).rgb).toEqual({ r: 1, g: 1, b: 1 });
    expect(gamutMapOklch({ L: 1, C: 0, h: 0 }).rgb).toEqual({ r: 1, g: 1, b: 1 });
    expect(gamutMapOklch({ L: -0.1, C: 0.2, h: 40 }).rgb).toEqual({ r: 0, g: 0, b: 0 });
  });

  it("always returns channels inside [0, 1]", () => {
    for (let h = 0; h < 360; h += 5) {
      for (const L of [0.05, 0.2, 0.4, 0.6, 0.8, 0.95]) {
        const m = gamutMapOklch({ L, C: 0.45, h });
        for (const v of [m.rgb.r, m.rgb.g, m.rgb.b]) {
          expect(v).toBeGreaterThanOrEqual(0);
          expect(v).toBeLessThanOrEqual(1);
        }
      }
    }
  });

  it("never increases chroma and roughly preserves lightness and hue", () => {
    for (let h = 0; h < 360; h += 11) {
      for (const L of [0.3, 0.55, 0.8]) {
        const origin = { L, C: 0.4, h };
        const m = gamutMapOklch(origin);
        expect(m.oklch.C).toBeLessThanOrEqual(origin.C + 1e-9);
        // Local MINDE allows clipping, which can move L and h slightly.
        expect(Math.abs(m.oklch.L - L)).toBeLessThan(0.03);
        const dh = Math.abs(((m.oklch.h - h + 540) % 360) - 180);
        expect(dh).toBeLessThan(15);
      }
    }
  });

  it("maps to a color close to the gamut boundary (not over-reduced)", () => {
    for (let h = 0; h < 360; h += 15) {
      const L = 0.6;
      const m = gamutMapOklch({ L, C: 0.5, h });
      const limit = maxChroma(m.oklch.L, m.oklch.h);
      // The result sits on or just inside the boundary; local MINDE may stop short by less than the JND.
      expect(limit - m.oklch.C).toBeLessThan(0.025);
    }
  });

  it("maps Display P3 colors into sRGB, and keeps them when the destination is P3", () => {
    // A saturated P3 green, expressed in OKLCH.
    const p3green = { L: 0.85, C: 0.29, h: 143 };
    const toP3 = gamutMapOklch(p3green, "display-p3");
    const toSrgb = gamutMapOklch(p3green, "srgb");
    expect(toSrgb.oklch.C).toBeLessThanOrEqual(toP3.oklch.C + 1e-9);
  });

  it("is deterministic", () => {
    const a = gamutMapOklch({ L: 0.72, C: 0.33, h: 155 });
    const b = gamutMapOklch({ L: 0.72, C: 0.33, h: 155 });
    expect(a).toEqual(b);
  });

  it("handles achromatic out-of-range chroma of zero", () => {
    const m = gamutMapOklch({ L: 0.5, C: 0, h: 0 });
    expect(m.wasInGamut).toBe(true);
    const rgb = oklchToSrgb({ L: 0.5, C: 0, h: 0 });
    expect(m.rgb.r).toBeCloseTo(rgb.r, 9);
  });

  it("reports deltaEOK against the original", () => {
    const origin = { L: 0.7, C: 0.3, h: 150 };
    const m = gamutMapOklch(origin);
    expect(m.deltaE).toBeCloseTo(deltaEOK(oklchToOklab(origin), oklchToOklab(m.oklch)), 12);
    expect(m.deltaE).toBeGreaterThan(0);
  });
});
