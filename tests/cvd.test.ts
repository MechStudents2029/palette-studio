import { describe, expect, it } from "vitest";
import { deltaEOK, linearToSrgb, srgbToLinear, srgbToOklab, type RGB } from "../src/engine/color";
import { relativeLuminance } from "../src/engine/contrast";
import {
  CVD_TYPES,
  cvdMatrix,
  simulateCvd,
  simulateCvdHex,
  type CvdType,
} from "../src/engine/cvd";

const SAMPLES: RGB[] = [
  { r: 1, g: 0, b: 0 },
  { r: 0, g: 1, b: 0 },
  { r: 0, g: 0, b: 1 },
  { r: 0.23, g: 0.51, b: 0.96 },
  { r: 0.9, g: 0.28, b: 0.17 },
  { r: 0.88, g: 0.63, b: 0.0 },
];

describe("CVD simulation (Machado 2009 + achromatopsia)", () => {
  it("is the identity at severity 0 and for type 'none'", () => {
    for (const c of SAMPLES) {
      expect(simulateCvd(c, "none", 1)).toEqual(c);
      for (const type of CVD_TYPES) {
        const out = simulateCvd(c, type, 0);
        expect(out.r).toBeCloseTo(c.r, 12);
        expect(out.g).toBeCloseTo(c.g, 12);
        expect(out.b).toBeCloseTo(c.b, 12);
      }
    }
  });

  it("preserves all neutral grays across every deficiency and severity", () => {
    const grays = [0, 0.1, 0.25, 0.5, 0.75, 0.9, 1];
    const severities = [0, 0.15, 0.3, 0.5, 0.75, 1];
    for (const type of CVD_TYPES) {
      for (const sev of severities) {
        for (const v of grays) {
          const out = simulateCvd({ r: v, g: v, b: v }, type, sev);
          expect(out.r).toBeCloseTo(v, 5);
          expect(out.g).toBeCloseTo(v, 5);
          expect(out.b).toBeCloseTo(v, 5);
        }
      }
    }
  });

  it("has unit row sums in every Machado and achromatopsia matrix", () => {
    for (const type of CVD_TYPES) {
      for (let i = 0; i <= 20; i++) {
        const m = cvdMatrix(type, i / 20);
        for (const row of m) {
          expect(row[0] + row[1] + row[2]).toBeCloseTo(1, 5);
        }
      }
    }
  });

  it("matches published Machado 2009 full-dichromacy reference values on pure primaries", () => {
    const redProtan = simulateCvd({ r: 1, g: 0, b: 0 }, "protan", 1);
    expect(srgbToLinear(redProtan.r)).toBeCloseTo(0.152286, 5);
    expect(srgbToLinear(redProtan.g)).toBeCloseTo(0.114503, 5);
    expect(srgbToLinear(redProtan.b)).toBeCloseTo(0, 5);

    const redDeutan = simulateCvd({ r: 1, g: 0, b: 0 }, "deutan", 1);
    expect(srgbToLinear(redDeutan.r)).toBeCloseTo(0.367322, 5);
    expect(srgbToLinear(redDeutan.g)).toBeCloseTo(0.280085, 5);
    expect(srgbToLinear(redDeutan.b)).toBeCloseTo(0, 5);

    // Protanopia darkens pure red substantially more than deuteranopia
    expect(redProtan.r).toBeLessThan(redDeutan.r);

    // Pure green under tritanopia shifts strongly toward cyan (high G and B)
    const greenTritan = simulateCvd({ r: 0, g: 1, b: 0 }, "tritan", 1);
    expect(srgbToLinear(greenTritan.r)).toBeCloseTo(0, 5);
    expect(srgbToLinear(greenTritan.g)).toBeCloseTo(0.930809, 5);
    expect(srgbToLinear(greenTritan.b)).toBeCloseTo(0.691367, 5);
  });

  it("computes achromatopsia in linear light and preserves WCAG relative luminance", () => {
    for (const c of SAMPLES) {
      const expectedY =
        0.2126 * srgbToLinear(c.r) + 0.7152 * srgbToLinear(c.g) + 0.0722 * srgbToLinear(c.b);
      const expectedGamma = linearToSrgb(expectedY);
      const out = simulateCvd(c, "achromatopsia", 1);
      expect(out.r).toBeCloseTo(expectedGamma, 6);
      expect(out.g).toBeCloseTo(expectedGamma, 6);
      expect(out.b).toBeCloseTo(expectedGamma, 6);
      expect(relativeLuminance(out)).toBeCloseTo(relativeLuminance(c), 5);
    }
  });

  it("collapses perceptual distance along each deficiency's confusion axis", () => {
    const red: RGB = { r: 0.85, g: 0.2, b: 0.15 };
    const green: RGB = { r: 0.2, g: 0.65, b: 0.25 };
    const normalRG = deltaEOK(srgbToOklab(red), srgbToOklab(green));
    const deutanRG = deltaEOK(
      srgbToOklab(simulateCvd(red, "deutan", 1)),
      srgbToOklab(simulateCvd(green, "deutan", 1)),
    );
    const protanRG = deltaEOK(
      srgbToOklab(simulateCvd(red, "protan", 1)),
      srgbToOklab(simulateCvd(green, "protan", 1)),
    );
    expect(deutanRG).toBeLessThan(normalRG * 0.55);
    expect(protanRG).toBeLessThan(normalRG * 0.65);

    const blue: RGB = { r: 0.2, g: 0.45, b: 0.9 };
    const teal: RGB = { r: 0.2, g: 0.55, b: 0.55 };
    const normalBT = deltaEOK(srgbToOklab(blue), srgbToOklab(teal));
    const tritanBT = deltaEOK(
      srgbToOklab(simulateCvd(blue, "tritan", 1)),
      srgbToOklab(simulateCvd(teal, "tritan", 1)),
    );
    expect(tritanBT).toBeLessThan(normalBT * 0.5);
  });

  it("interpolates smoothly between 0.1 severity steps and clamps out-of-range severity", () => {
    const m2 = cvdMatrix("deutan", 0.2);
    const m3 = cvdMatrix("deutan", 0.3);
    const m25 = cvdMatrix("deutan", 0.25);
    for (let r = 0; r < 3; r++) {
      for (let col = 0; col < 3; col++) {
        expect(m25[r]![col]).toBeCloseTo((m2[r]![col]! + m3[r]![col]!) / 2, 10);
      }
    }
    expect(cvdMatrix("protan", -0.5)).toEqual(cvdMatrix("protan", 0));
    expect(cvdMatrix("protan", 2.5)).toEqual(cvdMatrix("protan", 1));
  });

  it("returns in-gamut [0, 1] channels and supports hex helper", () => {
    const types: CvdType[] = ["protan", "deutan", "tritan", "achromatopsia"];
    for (const t of types) {
      for (const c of SAMPLES) {
        const out = simulateCvd(c, t, 1);
        expect(out.r).toBeGreaterThanOrEqual(0);
        expect(out.r).toBeLessThanOrEqual(1);
        expect(out.g).toBeGreaterThanOrEqual(0);
        expect(out.g).toBeLessThanOrEqual(1);
        expect(out.b).toBeGreaterThanOrEqual(0);
        expect(out.b).toBeLessThanOrEqual(1);
      }
    }
    expect(simulateCvdHex("#3b82f6", "none", 1)).toBe("#3b82f6");
    expect(simulateCvdHex("#ff0000", "achromatopsia", 1)).toBe("#7f7f7f");
    expect(simulateCvdHex("not-a-hex", "protan", 1)).toBe("not-a-hex");
  });
});
