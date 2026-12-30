/**
 * Curated palette gallery, OKLCH harmonies and readable showcase colors.
 */
import { formatHex, parseHex, srgbToOklch, type OKLCH } from "./color";
import { apcaContrast, wcagContrast } from "./contrast";
import { simulateCvd, type CvdType } from "./cvd";
import { gamutMapOklch, type GamutMapResult } from "./gamut";
import { normalizeHue } from "./parse";

export const HARMONIES = ["tonal", "analogous", "complementary", "split", "triadic"] as const;
export type Harmony = (typeof HARMONIES)[number];

export const HARMONY_META: Readonly<Record<Harmony, { label: string; description: string; offsets: readonly [number, number, number, number] }>> = {
  tonal: { label: "Tonal", description: "One hue, five steps of lightness", offsets: [0, 0, 0, 0] },
  analogous: { label: "Analogous", description: "Neighbouring hues, 30° to 60° apart", offsets: [0, -35, 35, 70] },
  complementary: { label: "Complementary", description: "Opposite hues across the OKLCH wheel", offsets: [0, 180, 0, 180] },
  split: { label: "Split complementary", description: "The seed with both neighbours of its opposite", offsets: [0, 150, 210, 180] },
  triadic: { label: "Triadic", description: "Three hues evenly spaced at 120°", offsets: [0, 120, 240, 120] },
};

export const COLLECTIONS = ["Earth", "Coastal", "Editorial", "Nocturne"] as const;
export type Collection = (typeof COLLECTIONS)[number];

export interface GalleryPreset {
  id: string;
  name: string;
  collection: Collection;
  description: string;
  hex: string;
  harmony: Harmony;
}

export const GALLERY: readonly GalleryPreset[] = [
  { id: "terracotta", name: "Terracotta clay", collection: "Earth", description: "Kiln-warm orange with dusty greens", hex: "#c4623f", harmony: "complementary" },
  { id: "moss", name: "Moss garden", collection: "Earth", description: "Layered forest greens on soft paper", hex: "#5b7f45", harmony: "analogous" },
  { id: "saffron", name: "Saffron market", collection: "Earth", description: "Spiced gold balanced by cooler hues", hex: "#d99a22", harmony: "split" },
  { id: "lagoon", name: "Lagoon", collection: "Coastal", description: "Clear turquoise and shifting sea blues", hex: "#138f91", harmony: "analogous" },
  { id: "deep-tide", name: "Deep tide", collection: "Coastal", description: "Navy blue meeting a warm horizon", hex: "#24558e", harmony: "complementary" },
  { id: "driftwood", name: "Driftwood", collection: "Coastal", description: "Low-chroma stone for restrained interfaces", hex: "#777b7b", harmony: "tonal" },
  { id: "vermilion", name: "Vermilion press", collection: "Editorial", description: "Bold print red with contrasting inks", hex: "#df432f", harmony: "triadic" },
  { id: "rose", name: "Rose quarterly", collection: "Editorial", description: "Muted rose and neighbouring berry tones", hex: "#b85d78", harmony: "analogous" },
  { id: "citron", name: "Citron ink", collection: "Editorial", description: "High-energy yellow for posters and covers", hex: "#a8b923", harmony: "triadic" },
  { id: "iris", name: "Iris dusk", collection: "Nocturne", description: "Violet fading toward magenta and blue", hex: "#7759d9", harmony: "analogous" },
  { id: "fuchsia", name: "Neon orchid", collection: "Nocturne", description: "Saturated fuchsia with a split accent", hex: "#c331a0", harmony: "split" },
  { id: "midnight", name: "Midnight indigo", collection: "Nocturne", description: "Deep indigo graded into darker layers", hex: "#3d438f", harmony: "tonal" },
];

export const presetSeed = (p: GalleryPreset): OKLCH => srgbToOklch(parseHex(p.hex)!.rgb);

export interface Swatch {
  hex: string;
  ink: string;
  contrast: number;
  apca: number;
  mapped: boolean;
  oklch: OKLCH;
}

/** Score the actual rounded hex, choosing black or white for the strongest contrast. */
export function readableInk(hex: string): { ink: "#000000" | "#ffffff"; contrast: number; apca: number } {
  const bg = parseHex(hex)!.rgb;
  const black = { r: 0, g: 0, b: 0 };
  const white = { r: 1, g: 1, b: 1 };
  const b = wcagContrast(black, bg);
  const w = wcagContrast(white, bg);
  const useBlack = b >= w;
  return {
    ink: useBlack ? "#000000" : "#ffffff",
    contrast: useBlack ? b : w,
    apca: apcaContrast(useBlack ? black : white, bg),
  };
}

export interface Showcase {
  harmony: Harmony;
  bg: Swatch;
  ink: Swatch;
  colors: [Swatch, Swatch, Swatch, Swatch];
}

export function buildShowcase(
  seed: OKLCH,
  harmony: Harmony,
  mode: "light" | "dark" = "light",
  cvd: CvdType = "none",
  severity = 1,
): Showcase {
  const h = seed.C < 1e-6 ? 0 : normalizeHue(seed.h);
  const chroma = Math.max(0, seed.C);
  const make = (L: number, C: number, hue: number): Swatch => {
    const m: GamutMapResult = gamutMapOklch({ L, C, h: normalizeHue(hue) });
    const hex = formatHex(simulateCvd(parseHex(formatHex(m.rgb))!.rgb, cvd, severity));
    return { hex, ...readableInk(hex), mapped: !m.wasInGamut, oklch: m.oklch };
  };
  const offsets = HARMONY_META[harmony].offsets;
  const colors = [
    make(0.64, chroma, h + offsets[0]),
    make(0.73, chroma * 0.9, h + offsets[1]),
    make(0.84, chroma * 0.62, h + offsets[2]),
    make(0.43, chroma * 0.8, h + offsets[3]),
  ] as [Swatch, Swatch, Swatch, Swatch];
  const tint = Math.min(0.025, chroma * 0.15);
  const bg = make(mode === "light" ? 0.96 : 0.23, tint, h);
  const ink = make(mode === "light" ? 0.25 : 0.95, tint, h);
  return { harmony, bg, ink, colors };
}

/** Match gallery entries by displayed seed color, so a rounded or shared link still selects its card. */
export function findGalleryPreset(seed: OKLCH, harmony: Harmony): GalleryPreset | undefined {
  const hex = formatHex(gamutMapOklch(seed).rgb);
  return GALLERY.find((p) => p.harmony === harmony && p.hex === hex);
}

export function harmonyCss(s: Showcase): string {
  const lines = [":root {", `  --showcase-bg: ${s.bg.hex};`, `  --showcase-ink: ${s.ink.hex};`];
  s.colors.forEach((c, i) => lines.push(`  --showcase-${i + 1}: ${c.hex};`));
  lines.push("}");
  return lines.join("\n") + "\n";
}
