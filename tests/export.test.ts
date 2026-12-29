import { describe, expect, it } from "vitest";
import { deltaEOK, formatHex, oklchToOklab, oklchToSrgb, parseHex, srgbToOklab, type OKLCH } from "../src/engine/color";
import { EXPORT_FORMATS, buildExportTokens, exportTokens, isValidPrefix, serializeOklch } from "../src/engine/export";
import { generateRamp } from "../src/engine/palette";
import { parseColor, parseOklch } from "../src/engine/parse";
import { buildThemeTokens, tokensToCssVars } from "../src/engine/theme";

const fromHex = (hex: string) => {
  const c = parseColor(hex);
  if (!c) throw new Error(hex);
  return c;
};
const blue = generateRamp(fromHex("#3b82f6"));
const gray = generateRamp({ L: 0.5, C: 0, h: 0 });
const formats = EXPORT_FORMATS.map((f) => f.id);
const themes = ["light", "dark", "both"] as const;

function declarations(text: string): string[] {
  return [...text.matchAll(/--[a-z0-9-]+:\s*(oklch\([^)]*\));/g)].map((m) => m[1]!);
}

describe("color input parser", () => {
  it("parses hex, OKLCH and Display P3", () => {
    expect(parseColor(" #FFF ")).toEqual(fromHex("#ffffff"));
    expect(parseOklch("OKLCH( 62.8% 0.2 120 )")).toEqual({ L: 0.628, C: 0.2, h: 120 });
    expect(parseOklch("oklch(.5 50% 0.5turn)")).toEqual({ L: 0.5, C: 0.2, h: 180 });
    expect(parseOklch("oklch(0.5 0.1 -90deg)")!.h).toBe(270);
    expect(parseOklch("oklch(0.5 0.1 100grad)")!.h).toBe(90);
    expect(parseOklch("oklch(0.5 0.1 3.141592653589793rad)")!.h).toBeCloseTo(180, 10);
    expect(formatHex(oklchToSrgb(parseColor("color(srgb 100% 0% 0%)")!))).toBe("#ff0000");
    expect(parseColor("color(display-p3 0 1 0)")!.C).toBeGreaterThan(0.3);
  });

  it("reads missing hue and clamps OKLCH lightness and negative chroma", () => {
    expect(parseOklch("oklch(0.5 0 none)")).toEqual({ L: 0.5, C: 0, h: 0 });
    expect(parseOklch("oklch(0.5 0.1 none)")).toEqual({ L: 0.5, C: 0.1, h: 0 });
    expect(parseOklch("oklch(-1 -0.2 30)")).toEqual({ L: 0, C: 0, h: 0 });
    expect(parseOklch("oklch(2 0.1 30)")!.L).toBe(1);
  });

  it.each([
    "", " ", "NaN", "#NaN", "##fff", "#12", "#123456789",
    "oklch(NaN 0.1 20)", "oklch(0.5 Infinity 20)", "oklch(0.5 0.1 -Infinity)",
    "oklch(1e999 0 0)", "oklch(0.5, 0.1, 20)", "oklch(0x1 0 0)",
    "oklch(0.5 0.1)", "oklch(0.5 0.1 20degdeg)", "oklch(0.5 0.1 20 / 0.5)",
    "oklch(0.5 0.1 20 /)", "color(display-p3 NaN 0 0)", "color(display-p3 1 0)",
    "color(rec2020 1 0 0)", "oklch(0.5 0.1 20); color:red", "0b101",
  ])("returns null for invalid input %j", (input) => {
    expect(parseColor(input)).toBeNull();
  });

  it("rejects non-string runtime input", () => {
    for (const value of [null, undefined, NaN, 42, {}, []]) {
      expect(parseColor(value as unknown as string)).toBeNull();
      expect(parseOklch(value as unknown as string)).toBeNull();
    }
  });
});

describe("token export", () => {
  it("matches the snapshot for a neutral single-theme CSS export", () => {
    expect(exportTokens(gray, { format: "css", theme: "dark", prefix: "neutral" }).content).toMatchSnapshot();
  });

  it("matches Tailwind snapshots for the combined theme", () => {
    const tw = exportTokens(blue, { format: "tailwind-v4", theme: "both" }).content;
    expect(tw.slice(tw.indexOf("/* Tailwind CSS v4"))).toMatchSnapshot();
    expect(exportTokens(gray, { format: "tailwind-json", theme: "light" }).content).toMatchSnapshot();
  });

  it.each(formats.flatMap((format) => themes.map((theme) => ({ format, theme }))))(
    "round-trips $format / $theme",
    ({ format, theme }) => {
      const out = exportTokens(blue, { format, theme, prefix: "meridian" });
      const tokens = buildExportTokens(blue);
      const values = format === "tailwind-json"
        ? [...out.content.matchAll(/"(oklch\([^"]*\))"/g)].map((m) => m[1]!)
        : declarations(out.content);
      const expected = theme === "both" ? [...tokens.light, ...tokens.dark] : tokens[theme];
      expect(values.length).toBeGreaterThanOrEqual(theme === "both" ? tokens.light.length : expected.length);
      expect(out.content).not.toMatch(/NaN|Infinity|undefined/);
      expect(out.content.endsWith("\n")).toBe(true);
      expect(out.content.includes("\r")).toBe(false);
      expect(out.filename).toContain("palette-meridian-" + theme);

      const allowed = new Set(expected.map((t) => t.oklch));
      for (const value of values) {
        expect(allowed.has(value)).toBe(true);
        const parsed = parseOklch(value);
        expect(parsed).not.toBeNull();
        expect(serializeOklch(parsed!)).toBe(value);
      }
      for (const t of expected) {
        expect(values).toContain(t.oklch);
        expect(out.content).toContain(t.hex);
      }
    },
  );

  it("keeps ramp round-trip error below serialization precision", () => {
    const tokens = buildExportTokens(blue);
    blue.colors.forEach((c, i) => {
      const t = tokens.light[i]!;
      const back = parseOklch(t.oklch)!;
      expect(deltaEOK(oklchToOklab(back), oklchToOklab(c.oklch))).toBeLessThan(0.000002);
      expect(formatHex(oklchToSrgb(back))).toBe(t.hex);
      expect(t.hex).toBe(c.hex);
    });
  });

  it("exports the same semantic colors as the light and dark preview", () => {
    const preview = buildThemeTokens(blue);
    const tokens = buildExportTokens(blue);
    for (const mode of ["light", "dark"] as const) {
      const semantic = tokens[mode].filter((t) => t.group === "semantic");
      expect(semantic.map((t) => ["--pv-" + t.name, t.hex])).toEqual(Object.entries(tokensToCssVars(preview[mode])));
      for (const t of semantic) {
        const rgb = parseHex(t.hex)!.rgb;
        const back = parseOklch(t.oklch)!;
        expect(deltaEOK(srgbToOklab(rgb), oklchToOklab(back))).toBeLessThan(0.000002);
        expect(formatHex(oklchToSrgb(back))).toBe(t.hex);
      }
    }
  });

  it("orders fallback declarations before OKLCH overrides and selects the requested theme", () => {
    for (const theme of ["light", "dark"] as const) {
      const out = exportTokens(blue, { format: "css", theme }).content;
      expect(out).toContain("color-scheme: " + theme + ";");
      expect(out).not.toContain("prefers-color-scheme");
      expect(out.indexOf("--brand-50: #")).toBeLessThan(out.indexOf("@supports"));
      expect(out.indexOf("@supports")).toBeLessThan(out.indexOf("--brand-50: oklch"));
    }
    const both = exportTokens(blue, { format: "css", theme: "both" }).content;
    expect(both).toContain("@media (prefers-color-scheme: dark)");
    expect(both).toContain('[data-theme="dark"]');
    expect(both).toContain('[data-theme="light"]');
    let depth = 0;
    for (const ch of both) {
      if (ch === "{") depth++;
      if (ch === "}") depth--;
      expect(depth).toBeGreaterThanOrEqual(0);
    }
    expect(depth).toBe(0);
  });

  it("provides directly usable Tailwind JSON colors and fallbacks", () => {
    const doc = JSON.parse(exportTokens(blue, { format: "tailwind-json", theme: "both", prefix: "ink" }).content);
    expect(Object.keys(doc.theme.extend.colors.ink)).toHaveLength(40);
    expect(doc.theme.extend.colors.ink["600"]).toMatch(/^oklch\(/);
    expect(doc.fallback.ink["600"]).toBe(blue.colors[6]!.hex);
    expect(doc.variants.dark.hex.ink.bg).toBe(buildThemeTokens(blue).dark.bg);
  });

  it("rejects unsafe or invalid prefixes", () => {
    for (const prefix of ["", "Upper", "1abc", "-a", "a-", "a--b", "a b", "a;}", "a/*", "a".repeat(25), "__proto__"]) {
      expect(isValidPrefix(prefix)).toBe(false);
      expect(() => exportTokens(blue, { format: "css", prefix })).toThrow(RangeError);
    }
    expect(isValidPrefix("brand-2")).toBe(true);
  });

  it("serializes achromatic and boundary hues canonically", () => {
    expect(serializeOklch({ L: -0, C: 0, h: NaN })).toBe("oklch(0 0 none)");
    expect(serializeOklch({ L: 1, C: 0, h: 123 })).toBe("oklch(1 0 none)");
    expect(serializeOklch({ L: 0.5, C: 0.1, h: 359.99999 })).toBe("oklch(0.5 0.1 0)");
    expect(serializeOklch({ L: 0.5, C: 0.1, h: -90 })).toBe("oklch(0.5 0.1 270)");
    for (const bad of [
      { L: NaN, C: 0, h: 0 },
      { L: 0.5, C: Infinity, h: 0 },
      { L: 0.5, C: 0.1, h: NaN },
      { L: 0.5, C: -0.1, h: 0 },
    ] satisfies OKLCH[]) expect(() => serializeOklch(bad)).toThrow(RangeError);
  });
});
