import { describe, expect, it } from "vitest";
import { parseHex, srgbToOklch } from "../src/engine/color";
import { LIGHTNESS_STOPS, RAMP_STEPS, chromaEnvelope, contrastMatrix, generateRamp, nearestStepIndex } from "../src/engine/palette";
import { inGamutOklch } from "../src/engine/gamut";

const seed = (h: string) => srgbToOklch(parseHex(h)!.rgb);

describe("tonal ramp", () => {
  it("has the 11 Tailwind-style steps", () => {
    expect([...RAMP_STEPS]).toEqual([50, 100, 200, 300, 400, 500, 600, 700, 800, 900, 950]);
    expect(generateRamp(seed("#3b82f6")).colors.map((c) => c.step)).toEqual([...RAMP_STEPS]);
  });

  it("uses a strictly decreasing lightness ladder", () => {
    const ls = RAMP_STEPS.map((s) => LIGHTNESS_STOPS[s]);
    for (let i = 1; i < ls.length; i++) expect(ls[i]!).toBeLessThan(ls[i - 1]!);
  });

  it("produces strictly decreasing displayed lightness for many hues", () => {
    for (const h of ["#3b82f6", "#e5482b", "#e0a100", "#2f9e5b", "#7c5cff", "#c8378f", "#6b7280"]) {
      const ramp = generateRamp(seed(h));
      for (let i = 1; i < ramp.colors.length; i++) {
        expect(ramp.colors[i]!.oklch.L, `${h} step ${ramp.colors[i]!.step}`).toBeLessThan(ramp.colors[i - 1]!.oklch.L);
      }
    }
  });

  it("spaces lightness perceptually evenly: adjacent steps differ by 0.035 to 0.12 in L", () => {
    const ls = RAMP_STEPS.map((s) => LIGHTNESS_STOPS[s]);
    for (let i = 1; i < ls.length; i++) {
      const d = ls[i - 1]! - ls[i]!;
      expect(d).toBeGreaterThan(0.034);
      expect(d).toBeLessThan(0.12);
    }
  });

  it("returns only in-gamut, valid hex colors", () => {
    for (let h = 0; h < 360; h += 10) {
      const ramp = generateRamp({ L: 0.6, C: 0.3, h });
      for (const c of ramp.colors) {
        expect(inGamutOklch(c.oklch), `h ${h} step ${c.step}`).toBe(true);
        expect(c.hex).toMatch(/^#[0-9a-f]{6}$/);
      }
    }
  });

  it("eases chroma toward both ends", () => {
    expect(chromaEnvelope(0)).toBeCloseTo(0.12, 9);
    expect(chromaEnvelope(1)).toBeCloseTo(0.12, 9);
    expect(chromaEnvelope(0.52)).toBeCloseTo(1, 9);
    expect(chromaEnvelope(0.25)).toBeLessThan(chromaEnvelope(0.45));
    expect(chromaEnvelope(0.8)).toBeLessThan(chromaEnvelope(0.6));
  });

  it("keeps the seed hue on steps that did not need mapping", () => {
    const s = seed("#3b82f6");
    const ramp = generateRamp(s);
    for (const c of ramp.colors) {
      if (!c.mapped) expect(c.oklch.h).toBeCloseTo(s.h, 6);
    }
  });

  it("flags steps whose requested chroma left sRGB", () => {
    const ramp = generateRamp({ L: 0.6, C: 0.37, h: 145 });
    expect(ramp.colors.some((c) => c.mapped)).toBe(true);
    for (const c of ramp.colors) {
      if (c.mapped) expect(c.mapDeltaE).toBeGreaterThan(0);
      else expect(c.mapDeltaE).toBe(0);
    }
  });

  it("builds a neutral ramp from an achromatic seed", () => {
    const ramp = generateRamp(seed("#808080"));
    expect(ramp.peakChroma).toBeLessThan(1e-6);
    for (const c of ramp.colors) {
      expect(c.oklch.C).toBeLessThan(1e-6);
      expect(c.hex.slice(1, 3)).toBe(c.hex.slice(3, 5));
      expect(c.hex.slice(3, 5)).toBe(c.hex.slice(5, 7));
      expect(c.mapped).toBe(false);
    }
  });

  it("scales chroma with the seed and with chromaScale", () => {
    const dull = generateRamp({ L: 0.6, C: 0.05, h: 30 });
    const vivid = generateRamp({ L: 0.6, C: 0.15, h: 30 });
    const scaled = generateRamp({ L: 0.6, C: 0.05, h: 30 }, { chromaScale: 3 });
    expect(vivid.colors[5]!.oklch.C).toBeGreaterThan(dull.colors[5]!.oklch.C);
    expect(scaled.colors[5]!.hex).toBe(vivid.colors[5]!.hex);
  });

  it("reports WCAG and APCA against white and black with the right polarity", () => {
    const ramp = generateRamp(seed("#3b82f6"));
    const light = ramp.colors[0]!;
    const dark = ramp.colors[10]!;
    expect(light.wcagOnBlack).toBeGreaterThan(light.wcagOnWhite);
    expect(dark.wcagOnWhite).toBeGreaterThan(dark.wcagOnBlack);
    expect(light.apcaOnBlack).toBeLessThanOrEqual(0);
    expect(dark.apcaOnWhite).toBeGreaterThan(0);
  });

  it("finds the step nearest the seed lightness", () => {
    const ramp = generateRamp(seed("#3b82f6"));
    const i = nearestStepIndex(ramp);
    expect(ramp.colors[i]!.step).toBe(600);
  });

  it("supports Display P3 ramps", () => {
    const srgb = generateRamp({ L: 0.6, C: 0.3, h: 145 });
    const p3 = generateRamp({ L: 0.6, C: 0.3, h: 145 }, { space: "display-p3" });
    const mappedSrgb = srgb.colors.filter((c) => c.mapped).length;
    const mappedP3 = p3.colors.filter((c) => c.mapped).length;
    expect(mappedP3).toBeLessThanOrEqual(mappedSrgb);
    expect(p3.space).toBe("display-p3");
  });
});

describe("contrast matrix", () => {
  const ramp = generateRamp(seed("#7c5cff"));
  const m = contrastMatrix(ramp);

  it("is 11 by 11", () => {
    expect(m).toHaveLength(11);
    for (const row of m) expect(row).toHaveLength(11);
  });

  it("has 1:1 on the diagonal for WCAG and 0 for APCA", () => {
    for (let i = 0; i < 11; i++) {
      expect(m[i]![i]!.wcag).toBeCloseTo(1, 10);
      expect(m[i]![i]!.apca).toBe(0);
    }
  });

  it("is symmetric for WCAG and generally not for APCA", () => {
    let asymmetric = 0;
    for (let i = 0; i < 11; i++) {
      for (let j = 0; j < 11; j++) {
        expect(m[i]![j]!.wcag).toBeCloseTo(m[j]![i]!.wcag, 12);
        if (Math.abs(Math.abs(m[i]![j]!.apca) - Math.abs(m[j]![i]!.apca)) > 0.5) asymmetric++;
      }
    }
    expect(asymmetric).toBeGreaterThan(0);
  });

  it("grows with lightness separation", () => {
    expect(m[0]![10]!.wcag).toBeGreaterThan(m[4]![6]!.wcag);
  });
});
