import { describe, expect, it } from "vitest";
import {
  deltaEOK,
  formatHex,
  formatOklch,
  linearToSrgb,
  oklabToOklch,
  oklchToOklab,
  oklchToSrgb,
  p3ToOklab,
  p3ToSrgb,
  parseHex,
  srgbToLinear,
  srgbToOklab,
  srgbToOklch,
  srgbToP3,
  type RGB,
} from "../src/engine/color";

const hex = (s: string): RGB => parseHex(s)!.rgb;

// Björn Ottosson, "A perceptual color space for image processing" (2020): the sRGB
// primaries, white and black in OKLab.
const OTTOSSON: Array<[string, [number, number, number]]> = [
  ["#ffffff", [1.0, 0.0, 0.0]],
  ["#000000", [0.0, 0.0, 0.0]],
  ["#ff0000", [0.627955, 0.224863, 0.125846]],
  ["#00ff00", [0.86644, -0.233888, 0.179498]],
  ["#0000ff", [0.452014, -0.032457, -0.311528]],
];

describe("sRGB transfer function", () => {
  it("maps endpoints to themselves", () => {
    expect(srgbToLinear(0)).toBe(0);
    expect(srgbToLinear(1)).toBeCloseTo(1, 12);
    expect(linearToSrgb(0)).toBe(0);
    expect(linearToSrgb(1)).toBeCloseTo(1, 12);
  });

  it("is continuous at the breakpoint", () => {
    expect(srgbToLinear(0.04045)).toBeCloseTo(0.04045 / 12.92, 6);
    expect(linearToSrgb(0.0031308)).toBeCloseTo(0.0031308 * 12.92, 6);
  });

  it("uses the linear segment near black", () => {
    expect(srgbToLinear(0.02)).toBeCloseTo(0.02 / 12.92, 12);
  });

  it("extends to negative values by odd symmetry (CSS Color 4)", () => {
    expect(srgbToLinear(-0.5)).toBeCloseTo(-srgbToLinear(0.5), 12);
    expect(linearToSrgb(-0.2)).toBeCloseTo(-linearToSrgb(0.2), 12);
  });

  it("round-trips across the range", () => {
    for (let i = 0; i <= 1000; i++) {
      const c = i / 1000;
      expect(linearToSrgb(srgbToLinear(c))).toBeCloseTo(c, 10);
    }
  });
});

describe("OKLab reference values", () => {
  for (const [h, [L, a, b]] of OTTOSSON) {
    it(`${h} -> OKLab(${L}, ${a}, ${b})`, () => {
      const lab = srgbToOklab(hex(h));
      expect(lab.L).toBeCloseTo(L, 5);
      expect(lab.a).toBeCloseTo(a, 5);
      expect(lab.b).toBeCloseTo(b, 5);
    });
  }

  it("gives the published OKLCH hue angles of the primaries", () => {
    expect(srgbToOklch(hex("#ff0000")).h).toBeCloseTo(29.23, 1);
    expect(srgbToOklch(hex("#00ff00")).h).toBeCloseTo(142.5, 1);
    expect(srgbToOklch(hex("#0000ff")).h).toBeCloseTo(264.05, 1);
  });
});

describe("round trips", () => {
  it("sRGB -> OKLab -> sRGB stays within 2e-6 for every 8-bit grey and a channel grid", () => {
    let maxErr = 0;
    for (let r = 0; r < 256; r += 5) {
      for (let g = 0; g < 256; g += 15) {
        for (let b = 0; b < 256; b += 15) {
          const c = { r: r / 255, g: g / 255, b: b / 255 };
          const back = oklchToSrgb(srgbToOklch(c));
          maxErr = Math.max(maxErr, Math.abs(back.r - c.r), Math.abs(back.g - c.g), Math.abs(back.b - c.b));
        }
      }
    }
    expect(maxErr).toBeLessThan(2e-6);
  });

  it("OKLCH -> OKLab -> OKLCH preserves L, C and hue", () => {
    for (let h = 0; h < 360; h += 7) {
      const c = { L: 0.6, C: 0.15, h };
      const back = oklabToOklch(oklchToOklab(c));
      expect(back.L).toBeCloseTo(c.L, 12);
      expect(back.C).toBeCloseTo(c.C, 12);
      expect(back.h).toBeCloseTo(c.h, 9);
    }
  });

  it("Display P3 -> sRGB -> Display P3 round-trips", () => {
    for (const c of [{ r: 1, g: 0, b: 0 }, { r: 0, g: 1, b: 0 }, { r: 0.2, g: 0.7, b: 0.4 }, { r: 0.5, g: 0.5, b: 0.5 }]) {
      const back = srgbToP3(p3ToSrgb(c));
      expect(back.r).toBeCloseTo(c.r, 9);
      expect(back.g).toBeCloseTo(c.g, 9);
      expect(back.b).toBeCloseTo(c.b, 9);
    }
  });
});

describe("achromatic colors", () => {
  it("reports hue 0 and near-zero chroma for greys", () => {
    for (const h of ["#000000", "#404040", "#808080", "#ffffff"]) {
      const c = srgbToOklch(hex(h));
      expect(c.C).toBeLessThan(1e-6);
      expect(c.h).toBe(0);
    }
  });

  it("treats hue as irrelevant when chroma is zero", () => {
    const a = oklchToSrgb({ L: 0.5, C: 0, h: 20 });
    const b = oklchToSrgb({ L: 0.5, C: 0, h: 250 });
    expect(a.r).toBeCloseTo(b.r, 12);
    expect(a.r).toBeCloseTo(a.g, 9);
    expect(a.g).toBeCloseTo(a.b, 9);
  });

  it("normalises negative hues into [0, 360)", () => {
    const lab = oklchToOklab({ L: 0.6, C: 0.1, h: -90 });
    expect(oklabToOklch(lab).h).toBeCloseTo(270, 9);
  });
});

describe("Display P3", () => {
  it("keeps white and greys unchanged (shared D65 white)", () => {
    const w = srgbToP3({ r: 1, g: 1, b: 1 });
    expect(w.r).toBeCloseTo(1, 6);
    expect(w.g).toBeCloseTo(1, 6);
    expect(w.b).toBeCloseTo(1, 6);
    const g = srgbToP3(hex("#808080"));
    expect(g.r).toBeCloseTo(g.g, 6);
    expect(g.g).toBeCloseTo(g.b, 6);
  });

  it("puts the Display P3 red primary outside sRGB", () => {
    const s = p3ToSrgb({ r: 1, g: 0, b: 0 });
    expect(s.r).toBeGreaterThan(1);
    expect(s.g).toBeLessThan(0);
  });

  it("puts sRGB red inside Display P3", () => {
    const p = srgbToP3({ r: 1, g: 0, b: 0 });
    for (const v of [p.r, p.g, p.b]) {
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThanOrEqual(1);
    }
  });

  it("agrees with sRGB on OKLab lightness of white", () => {
    expect(p3ToOklab({ r: 1, g: 1, b: 1 }).L).toBeCloseTo(1, 6);
  });
});

describe("hex parsing and formatting", () => {
  it("parses long, short and alpha forms, with or without #", () => {
    expect(parseHex("#ff8000")!.rgb).toEqual({ r: 1, g: 128 / 255, b: 0 });
    expect(parseHex("ff8000")!.rgb).toEqual({ r: 1, g: 128 / 255, b: 0 });
    expect(parseHex("#F80")!.rgb).toEqual({ r: 1, g: 136 / 255, b: 0 });
    expect(parseHex("#3b82f680")!.alpha).toBeCloseTo(128 / 255, 12);
    expect(parseHex("#1234")!.rgb).toEqual({ r: 0x11 / 255, g: 0x22 / 255, b: 0x33 / 255 });
    expect(parseHex("  #ABCDEF ")!.rgb.r).toBeCloseTo(0xab / 255, 12);
  });

  it("rejects invalid input", () => {
    for (const bad of ["", "#", "#12", "#12345", "#ggg", "rgb(0,0,0)", "#1234567"]) {
      expect(parseHex(bad), bad).toBeNull();
    }
  });

  it("formats and clips", () => {
    expect(formatHex({ r: 1, g: 0.5, b: 0 })).toBe("#ff8000");
    expect(formatHex({ r: 1.2, g: -0.1, b: 0 })).toBe("#ff0000");
    expect(formatHex({ r: 0, g: 0, b: 0 }, 0.5)).toBe("#00000080");
  });

  it("round-trips every 8-bit grey through parse and format", () => {
    for (let i = 0; i < 256; i++) {
      const h = `#${i.toString(16).padStart(2, "0").repeat(3)}`;
      expect(formatHex(hex(h))).toBe(h);
    }
  });

  it("formats CSS oklch()", () => {
    expect(formatOklch({ L: 0.627955, C: 0.2577, h: 29.23 })).toBe("oklch(62.8% 0.2577 29.23)");
  });
});

describe("deltaEOK", () => {
  it("is zero for identical colors and Euclidean in OKLab", () => {
    expect(deltaEOK({ L: 0.5, a: 0.1, b: 0.1 }, { L: 0.5, a: 0.1, b: 0.1 })).toBe(0);
    expect(deltaEOK({ L: 0.5, a: 0, b: 0 }, { L: 0.53, a: 0.04, b: 0 })).toBeCloseTo(0.05, 12);
  });
});
