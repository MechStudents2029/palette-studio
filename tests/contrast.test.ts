import { describe, expect, it } from "vitest";
import { parseHex, type RGB } from "../src/engine/color";
import { apcaContrast, apcaLuminance, apcaUse, relativeLuminance, wcagContrast, wcagLevel } from "../src/engine/contrast";

const hex = (s: string): RGB => parseHex(s)!.rgb;

describe("WCAG 2.x", () => {
  it("gives 21:1 for black on white", () => {
    expect(wcagContrast(hex("#000000"), hex("#ffffff"))).toBeCloseTo(21, 10);
  });

  it("gives 1:1 for identical colors", () => {
    expect(wcagContrast(hex("#3b82f6"), hex("#3b82f6"))).toBeCloseTo(1, 12);
  });

  it("is symmetric", () => {
    expect(wcagContrast(hex("#123456"), hex("#fedcba"))).toBeCloseTo(wcagContrast(hex("#fedcba"), hex("#123456")), 12);
  });

  it("computes relative luminance from the WCAG coefficients", () => {
    expect(relativeLuminance(hex("#ffffff"))).toBeCloseTo(1, 12);
    expect(relativeLuminance(hex("#000000"))).toBe(0);
    expect(relativeLuminance(hex("#ff0000"))).toBeCloseTo(0.2126, 10);
    expect(relativeLuminance(hex("#00ff00"))).toBeCloseTo(0.7152, 10);
    expect(relativeLuminance(hex("#0000ff"))).toBeCloseTo(0.0722, 10);
  });

  it("matches known ratios: #767676 on white is just above 4.5:1, #777777 on white is below", () => {
    expect(wcagContrast(hex("#767676"), hex("#ffffff"))).toBeGreaterThanOrEqual(4.5);
    expect(wcagContrast(hex("#767676"), hex("#ffffff"))).toBeCloseTo(4.54, 2);
    expect(wcagContrast(hex("#777777"), hex("#ffffff"))).toBeCloseTo(4.48, 2);
  });

  it("classifies levels", () => {
    expect(wcagLevel(21)).toEqual({ normal: "AAA", large: "AAA", ui: true });
    expect(wcagLevel(4.5).normal).toBe("AA");
    expect(wcagLevel(3.2)).toEqual({ normal: "fail", large: "AA large", ui: true });
    expect(wcagLevel(2).ui).toBe(false);
  });
});

// Reference values computed with the APCA 0.0.98G-4g constants as published in Myndex/apca-w3.
const APCA_PAIRS: Array<[string, string, number]> = [
  ["#888888", "#ffffff", 63.056469930209424],
  ["#ffffff", "#888888", -68.54146436644962],
  ["#000000", "#aaaaaa", 58.146262578561334],
  ["#aaaaaa", "#000000", -56.24113336839742],
  ["#000000", "#ffffff", 106.04067321268862],
  ["#ffffff", "#000000", -107.88473318309848],
  ["#123456", "#defdef", 93.07722955212006],
  ["#defdef", "#123456", -95.88399606240314],
];

describe("APCA 0.0.98G-4g", () => {
  for (const [text, bg, lc] of APCA_PAIRS) {
    it(`${text} on ${bg} -> Lc ${lc.toFixed(2)}`, () => {
      expect(apcaContrast(hex(text), hex(bg))).toBeCloseTo(lc, 6);
    });
  }

  it("returns 0 for identical colors", () => {
    expect(apcaContrast(hex("#777777"), hex("#777777"))).toBe(0);
  });

  it("clips very low contrast to 0", () => {
    expect(apcaContrast(hex("#777777"), hex("#7a7a7a"))).toBe(0);
  });

  it("is polarity sensitive: swapping text and background changes the magnitude", () => {
    const a = apcaContrast(hex("#888888"), hex("#ffffff"));
    const b = apcaContrast(hex("#ffffff"), hex("#888888"));
    expect(a).toBeGreaterThan(0);
    expect(b).toBeLessThan(0);
    expect(Math.abs(a)).not.toBeCloseTo(Math.abs(b), 1);
  });

  it("uses a pure 2.4 power curve for screen luminance", () => {
    expect(apcaLuminance(hex("#ffffff"))).toBeCloseTo(1, 6);
    expect(apcaLuminance(hex("#000000"))).toBe(0);
    expect(apcaLuminance(hex("#808080"))).toBeCloseTo((128 / 255) ** 2.4, 7);
  });

  it("describes Lc ranges", () => {
    expect(apcaUse(106)).toBe("body text, any size");
    expect(apcaUse(-50)).toBe("large or heavy text");
    expect(apcaUse(5)).toBe("invisible");
  });
});
