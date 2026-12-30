import { describe, expect, it } from "vitest";
import { formatHex, parseHex, type OKLCH } from "../src/engine/color";
import { wcagContrast } from "../src/engine/contrast";
import { CVD_TYPES } from "../src/engine/cvd";
import { createHistory, HISTORY_LIMIT, recordEdit, redo, undo } from "../src/engine/history";
import { clearSharedState, decodeSharedState, encodeSharedState, sharedUrl, type SharedState } from "../src/engine/share";
import {
  buildShowcase, COLLECTIONS, findGalleryPreset, GALLERY, HARMONIES, HARMONY_META,
  harmonyCss, presetSeed,
} from "../src/engine/showcase";

const base: SharedState = {
  seed: { L: 0.6230830295087604, C: 0.18801471201981484, h: 259.81452667388703 },
  theme: "light", cvd: "none", severity: 1, harmony: "tonal", poster: "light",
};

function withParams(changes: Record<string, string | null>): string {
  const p = new URLSearchParams(encodeSharedState(base));
  for (const [k, v] of Object.entries(changes)) {
    if (v === null) p.delete(k); else p.set(k, v);
  }
  return "?" + p.toString();
}

describe("shareable URL state", () => {
  it("ignores an empty query and unrelated parameters", () => {
    expect(decodeSharedState("", base)).toEqual({ kind: "none" });
    expect(decodeSharedState("?utm_source=portfolio", base)).toEqual({ kind: "none" });
  });

  it("round-trips every gallery seed exactly with all settings", () => {
    for (const p of GALLERY) {
      for (const cvd of CVD_TYPES) {
        const state: SharedState = {
          seed: presetSeed(p), theme: "dark", poster: "dark", cvd,
          severity: 0.35, harmony: p.harmony,
        };
        expect(decodeSharedState(encodeSharedState(state), base)).toEqual({ kind: "ok", state });
      }
    }
  });

  it.each<OKLCH>([
    { L: 0, C: 0, h: 0 },
    { L: 1, C: 0, h: 0 },
    { L: 0.7, C: 0.37, h: 359.999 },
    { L: 0.5, C: 1e-7, h: 0 },
    { L: 0.5, C: 2, h: 120 },
  ])("preserves boundary and out-of-gamut seeds: %o", (seed) => {
    const state = { ...base, seed, severity: 0 };
    expect(decodeSharedState(encodeSharedState(state), base)).toEqual({ kind: "ok", state });
  });

  it("normalizes wrapped hues", () => {
    const d = decodeSharedState(withParams({ seed: "0.5,0.1,-30" }), base);
    expect(d.kind).toBe("ok");
    if (d.kind === "ok") expect(d.state.seed.h).toBe(330);
  });

  it("uses documented defaults for omitted optional fields", () => {
    expect(decodeSharedState("?v=1&seed=0.5,0.1,20", { ...base, theme: "dark" })).toEqual({
      kind: "ok",
      state: { seed: { L: 0.5, C: 0.1, h: 20 }, theme: "dark", cvd: "none", severity: 1, harmony: "tonal", poster: "light" },
    });
  });

  it.each([
    { v: "2" }, { v: null }, { seed: null }, { seed: "" }, { seed: "0.5,0.1" },
    { seed: "0.5,0.1,2,3" }, { seed: "1.1,0.1,2" }, { seed: "-0.1,0.1,2" },
    { seed: "0.5,-0.1,2" }, { seed: "NaN,0.1,2" }, { seed: "0.5,Infinity,2" },
    { seed: "0x1,0.1,2" }, { seed: "0.5,,2" }, { seed: "0.5,0.1,1e999" },
    { theme: "sepia" }, { poster: "" }, { cvd: "unknown" }, { harmony: "wheel" },
    { severity: "1.01" }, { severity: "-1" }, { severity: "" },
  ] as Record<string, string | null>[])("rejects invalid parameters atomically: %o", (changes) => {
    expect(decodeSharedState(withParams(changes), base).kind).toBe("error");
  });

  it("rejects duplicate parameters and oversized queries", () => {
    expect(decodeSharedState(encodeSharedState(base) + "&theme=dark", base).kind).toBe("error");
    expect(decodeSharedState("?v=1&seed=" + "1".repeat(5000), base).kind).toBe("error");
  });

  it("preserves unrelated query parameters and builds a clean share URL", () => {
    const url = sharedUrl(base, "https://example.com/studio/?utm_source=portfolio&theme=dark&theme=light#gallery");
    const u = new URL(url);
    expect(u.pathname).toBe("/studio/");
    expect(u.hash).toBe("");
    expect(u.searchParams.get("utm_source")).toBe("portfolio");
    expect(u.searchParams.getAll("theme")).toEqual(["light"]);
    expect(decodeSharedState(u.search, base)).toEqual({ kind: "ok", state: base });
    expect(clearSharedState(u.search)).toBe("?utm_source=portfolio");
    expect(clearSharedState(encodeSharedState(base))).toBe("");
  });

  it("is idempotent after decoding and re-encoding", () => {
    const first = encodeSharedState(base);
    const d = decodeSharedState(first, base);
    expect(d.kind).toBe("ok");
    if (d.kind === "ok") expect(encodeSharedState(d.state, first)).toBe(first);
  });
});

describe("showcase harmonies and gallery", () => {
  it("contains unique named presets distributed across every collection", () => {
    expect(new Set(GALLERY.map((p) => p.id)).size).toBe(GALLERY.length);
    for (const c of COLLECTIONS) expect(GALLERY.filter((p) => p.collection === c).length).toBeGreaterThan(0);
    for (const p of GALLERY) {
      expect(formatHex(parseHex(p.hex)!.rgb)).toBe(p.hex);
      expect(findGalleryPreset(presetSeed(p), p.harmony)?.id).toBe(p.id);
    }
  });

  it("rotates in-gamut hues by the harmony offsets and wraps at 360", () => {
    const seed = { L: 0.6, C: 0.06, h: 350 };
    for (const harmony of HARMONIES) {
      const s = buildShowcase(seed, harmony);
      s.colors.forEach((c, i) => {
        expect(c.mapped).toBe(false);
        expect(c.oklch.h).toBeCloseTo((350 + HARMONY_META[harmony].offsets[i]!) % 360, 6);
      });
    }
  });

  it("keeps achromatic seeds neutral in every harmony", () => {
    for (const harmony of HARMONIES) {
      const s = buildShowcase({ L: 0.5, C: 0, h: 200 }, harmony);
      for (const c of [s.bg, s.ink, ...s.colors]) {
        const { r, g, b } = parseHex(c.hex)!.rgb;
        expect(r).toBe(g);
        expect(g).toBe(b);
      }
    }
  });

  it("maps extreme chroma and chooses readable text for every vision setting", () => {
    for (const cvd of CVD_TYPES) {
      for (const harmony of HARMONIES) {
        for (let h = 0; h < 360; h += 45) {
          const s = buildShowcase({ L: 0.6, C: 0.37, h }, harmony, "dark", cvd, 1);
          for (const c of s.colors) {
            expect(c.hex).toMatch(/^#[0-9a-f]{6}$/);
            expect(c.contrast).toBeGreaterThanOrEqual(4.5);
            expect(c.contrast).toBeCloseTo(wcagContrast(parseHex(c.hex)!.rgb, parseHex(c.ink)!.rgb), 10);
          }
          expect(wcagContrast(parseHex(s.bg.hex)!.rgb, parseHex(s.ink.hex)!.rgb)).toBeGreaterThanOrEqual(7);
        }
      }
    }
  });

  it("does not change colors when simulation severity is zero", () => {
    expect(buildShowcase(base.seed, "triadic", "light", "deutan", 0)).toEqual(buildShowcase(base.seed, "triadic"));
  });

  it("renders achromatopsia as neutral colors", () => {
    const s = buildShowcase(base.seed, "split", "light", "achromatopsia", 1);
    for (const c of s.colors) {
      expect(c.hex.slice(1, 3)).toBe(c.hex.slice(3, 5));
      expect(c.hex.slice(3, 5)).toBe(c.hex.slice(5, 7));
    }
  });

  it("exports the displayed showcase colors as CSS", () => {
    const s = buildShowcase(base.seed, "analogous", "dark", "deutan", 0.6);
    const css = harmonyCss(s);
    const expected = [
      ":root {",
      "  --showcase-bg: " + s.bg.hex + ";",
      "  --showcase-ink: " + s.ink.hex + ";",
      ...s.colors.map((c, i) => "  --showcase-" + (i + 1) + ": " + c.hex + ";"),
      "}", "",
    ].join(String.fromCharCode(10));
    expect(css).toBe(expected);
  });
});

describe("palette history", () => {
  const a = { seed: presetSeed(GALLERY[0]!), harmony: "tonal" as const };
  const b = { seed: presetSeed(GALLERY[1]!), harmony: "triadic" as const };
  const c = { seed: presetSeed(GALLERY[2]!), harmony: "split" as const };

  it("undoes and redoes combined seed and harmony changes", () => {
    const start = createHistory(a);
    const edited = recordEdit(start, b, 0);
    expect(edited.present).toEqual(b);
    expect(undo(edited).present).toEqual(a);
    expect(redo(undo(edited)).present).toEqual(b);
    expect(start.present).toEqual(a);
    expect(undo(start)).toBe(start);
    expect(redo(start)).toBe(start);
  });

  it("coalesces continuous edits and separates discrete ones", () => {
    let h = recordEdit(createHistory(a), b, 1000, true);
    h = recordEdit(h, c, 1200, true);
    expect(h.past).toHaveLength(1);
    expect(undo(h).present).toEqual(a);
    h = recordEdit(h, b, 2000, true);
    expect(h.past).toHaveLength(2);
    h = recordEdit(h, a, 2100);
    expect(h.past).toHaveLength(3);
  });

  it("clears redo on a new branch and ignores no-op edits", () => {
    const h = undo(recordEdit(createHistory(a), b, 0));
    expect(recordEdit(h, a, 10)).toBe(h);
    const branched = recordEdit(h, c, 20);
    expect(branched.future).toEqual([]);
  });

  it("bounds stored history", () => {
    let h = createHistory(a);
    for (let i = 0; i < HISTORY_LIMIT + 12; i++) h = recordEdit(h, i % 2 ? a : b, i * 1000);
    expect(h.past).toHaveLength(HISTORY_LIMIT);
  });
});
