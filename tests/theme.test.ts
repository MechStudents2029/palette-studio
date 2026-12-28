import { describe, expect, it } from "vitest";
import { parseHex, srgbToOklch } from "../src/engine/color";
import { generateRamp } from "../src/engine/palette";
import { buildThemeTokens, tokensToCssVars } from "../src/engine/theme";

describe("Theme token derivation", () => {
  it("builds accessible light and dark tokens from a ramp", () => {
    const ramp = generateRamp(srgbToOklch(parseHex("#3b82f6")!.rgb));
    const pair = buildThemeTokens(ramp, "none", 1);

    // Body text must clear WCAG AAA (7:1) on both light and dark surfaces
    expect(pair.light.bodyContrast).toBeGreaterThanOrEqual(7);
    expect(pair.dark.bodyContrast).toBeGreaterThanOrEqual(7);
    // Primary button ink must clear WCAG AA (4.5:1)
    expect(pair.light.accentContrast).toBeGreaterThanOrEqual(4.5);
    expect(pair.dark.accentContrast).toBeGreaterThanOrEqual(4.5);

    const vars = tokensToCssVars(pair.light);
    expect(vars["--pv-accent"]).toMatch(/^#[0-9a-f]{6}$/);
    expect(Object.keys(vars).length).toBeGreaterThanOrEqual(25);
  });

  it("routes all theme tokens through CVD simulation when active", () => {
    const ramp = generateRamp(srgbToOklch(parseHex("#e5482b")!.rgb));
    const normal = buildThemeTokens(ramp, "none", 1);
    const protan = buildThemeTokens(ramp, "protan", 1);
    const achrom = buildThemeTokens(ramp, "achromatopsia", 1);

    expect(protan.light.accent).not.toBe(normal.light.accent);
    expect(achrom.light.accent).not.toBe(normal.light.accent);
    // Achromatopsia produces equal R, G, B hex pairs
    const hex = achrom.light.accent;
    expect(hex.slice(1, 3)).toBe(hex.slice(3, 5));
    expect(hex.slice(3, 5)).toBe(hex.slice(5, 7));
  });
});
