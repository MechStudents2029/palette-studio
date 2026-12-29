/**
 * Deterministic design-token export: CSS custom properties, Tailwind CSS v4
 * @theme, and Tailwind v3 config JSON.
 *
 * In CSS, every block first declares the sRGB hex fallback and is immediately
 * followed by the same selector inside @supports with the OKLCH values.
 */

import {
  ACHROMATIC_CHROMA,
  formatHex,
  parseHex,
  srgbToOklch,
  type OKLCH,
} from "./color";
import { gamutMapOklch } from "./gamut";
import type { Ramp } from "./palette";
import { normalizeHue } from "./parse";
import { buildThemeTokens, tokensToCssVars, type ThemeTokens } from "./theme";

export type ExportFormat = "css" | "tailwind-v4" | "tailwind-json";
export type ExportTheme = "light" | "dark" | "both";
type Mode = "light" | "dark";

export const EXPORT_FORMATS: readonly { id: ExportFormat; label: string; short: string; note: string }[] = [
  { id: "css", label: "CSS custom properties", short: "CSS variables", note: "Cascading hex fallbacks, no build step" },
  { id: "tailwind-v4", label: "Tailwind CSS v4", short: "Tailwind v4", note: "@theme inline utilities" },
  { id: "tailwind-json", label: "Tailwind config JSON", short: "Tailwind JSON", note: "Tailwind v3 config object" },
];

export interface ExportOptions {
  format: ExportFormat;
  theme?: ExportTheme;
  prefix?: string;
}

export interface ExportToken {
  name: string;
  group: "ramp" | "semantic";
  oklch: string;
  hex: string;
}

export interface ExportTokens {
  light: ExportToken[];
  dark: ExportToken[];
}

export interface ExportResult {
  content: string;
  filename: string;
  mime: string;
  tokenCount: number;
}

const PREFIX_RE = /^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/;

/** A prefix must be a lowercase CSS identifier of 1..24 characters. */
export function isValidPrefix(prefix: string): boolean {
  return typeof prefix === "string" && prefix.length <= 24 && PREFIX_RE.test(prefix);
}

function num(v: number, digits: number): string {
  const n = Number(v.toFixed(digits));
  return n === 0 ? "0" : String(n);
}

/** High-precision CSS oklch(). Achromatic colors serialize their hue as none. */
export function serializeOklch(c: OKLCH): string {
  if (!Number.isFinite(c.L) || !Number.isFinite(c.C)) {
    throw new RangeError("Cannot export a non-finite color.");
  }
  if (c.C < 0) throw new RangeError("Cannot export a negative chroma.");
  const chroma = num(c.C, 6);
  const achromatic = c.C < ACHROMATIC_CHROMA || chroma === "0";
  if (!achromatic && !Number.isFinite(c.h)) throw new RangeError("Cannot export a non-finite hue.");
  const h = achromatic ? "none" : num(normalizeHue(Number(normalizeHue(c.h).toFixed(4))), 4);
  return `oklch(${num(c.L, 6)} ${chroma} ${h})`;
}

function fromHex(hex: string): OKLCH {
  const parsed = parseHex(hex);
  if (!parsed) throw new RangeError(`Invalid theme color: ${hex}`);
  return srgbToOklch(parsed.rgb);
}

/** Build light and dark token sets. Display P3 ramps keep their wide-gamut OKLCH values. */
export function buildExportTokens(ramp: Ramp): ExportTokens {
  const seed = ramp.seed;
  if (![seed.L, seed.C, ramp.peakChroma].every(Number.isFinite)) {
    throw new RangeError("Cannot export a ramp generated from a non-finite seed.");
  }

  const rampTokens: ExportToken[] = ramp.colors.map((c) => {
    if (![c.oklch.L, c.oklch.C, c.oklch.h].every(Number.isFinite)) {
      throw new RangeError("Cannot export a non-finite ramp color.");
    }
    const fallback = ramp.space === "srgb" ? c.rgb : gamutMapOklch(c.oklch, "srgb").rgb;
    return { name: String(c.step), group: "ramp", oklch: serializeOklch(c.oklch), hex: formatHex(fallback) };
  });

  // Theme derivation reads ramp.rgb as sRGB, so give a P3 ramp sRGB equivalents.
  const themeRamp: Ramp = ramp.space === "srgb" ? ramp : {
    ...ramp,
    space: "srgb",
    colors: ramp.colors.map((c) => {
      const rgb = gamutMapOklch(c.oklch, "srgb").rgb;
      return { ...c, rgb, hex: formatHex(rgb) };
    }),
  };
  const themes = buildThemeTokens(themeRamp);

  const semantic = (t: ThemeTokens): ExportToken[] =>
    Object.entries(tokensToCssVars(t)).map(([key, hex]) => ({
      name: key.slice("--pv-".length),
      group: "semantic",
      oklch: serializeOklch(fromHex(hex)),
      hex,
    }));

  return {
    light: [...rampTokens, ...semantic(themes.light)],
    dark: [...rampTokens, ...semantic(themes.dark)],
  };
}

function block(selectors: string[], mode: Mode, tokens: ExportToken[], prefix: string, value: "hex" | "oklch", indent = ""): string {
  const lines = [`${indent}${selectors.join(",\n" + indent)} {`, `${indent}  color-scheme: ${mode};`];
  let group = "";
  for (const t of tokens) {
    if (t.group !== group) {
      if (group) lines.push("");
      lines.push(`${indent}  /* ${t.group === "ramp" ? "Tonal ramp" : mode === "light" ? "Light theme" : "Dark theme"} */`);
      group = t.group;
    }
    lines.push(`${indent}  --${prefix}-${t.name}: ${t[value]};`);
  }
  lines.push(`${indent}}`);
  return lines.join("\n");
}

const SUPPORTS = "@supports (color: oklch(0% 0 0))";

function progressive(selectors: string[], mode: Mode, tokens: ExportToken[], prefix: string, media = false): string {
  const indent = media ? "  " : "";
  const parts = [
    block(selectors, mode, tokens, prefix, "hex", indent),
    `${indent}${SUPPORTS} {\n${block(selectors, mode, tokens, prefix, "oklch", indent + "  ")}\n${indent}}`,
  ];
  const joined = parts.join("\n\n");
  return media ? `@media (prefers-color-scheme: dark) {\n${joined}\n}` : joined;
}

function css(tokens: ExportTokens, theme: ExportTheme, prefix: string): string {
  const out: string[] = [
    `/* palette-studio · ${prefix} · ${theme === "both" ? "light + dark" : theme} */
/* sRGB hex, overridden by OKLCH when supported. */`,
  ];
  if (theme === "both") {
    out.push(progressive([':root', '.light', '[data-theme="light"]'], "light", tokens.light, prefix));
    out.push(progressive([':root:not(.light):not([data-theme="light"])'], "dark", tokens.dark.filter((t) => t.group === "semantic"), prefix, true));
    out.push(progressive(['.dark', '[data-theme="dark"]'], "dark", tokens.dark, prefix));
  } else {
    out.push(progressive([":root"], theme, tokens[theme], prefix));
  }
  return out.join("\n\n") + "\n";
}

function colorMap(tokens: ExportToken[], value: "hex" | "oklch"): Record<string, string> {
  const out: Record<string, string> = {};
  for (const t of tokens) out[t.name] = t[value];
  return out;
}

function config(tokens: ExportToken[], prefix: string, value: "hex" | "oklch") {
  return { theme: { extend: { colors: { [prefix]: colorMap(tokens, value) } } } };
}

/** Serialize an already computed token set. */
export function serializeTokens(
  tokens: ExportTokens,
  options: ExportOptions,
): ExportResult {
  const prefix = options.prefix ?? "brand";
  const theme = options.theme ?? "both";
  if (!isValidPrefix(prefix)) {
    throw new RangeError("Use 1–24 lowercase letters, numbers or single hyphens, starting with a letter.");
  }
  const base = `palette-${prefix}-${theme}`;
  const tokenCount = tokens.light.length;

  switch (options.format) {
    case "css":
      return { content: css(tokens, theme, prefix), filename: `${base}.css`, mime: "text/css", tokenCount };
    case "tailwind-v4": {
      const utilities = [
        "/* Tailwind CSS v4: add this file after @import \"tailwindcss\"; */",
        "@theme inline {",
        ...tokens.light.map((t) => `  --color-${prefix}-${t.name}: var(--${prefix}-${t.name});`),
        "}",
      ].join("\n");
      return {
        content: css(tokens, theme, prefix) + "\n" + utilities + "\n",
        filename: `${base}.tailwind.css`,
        mime: "text/css",
        tokenCount,
      };
    }
    case "tailwind-json": {
      const initial = theme === "dark" ? "dark" : "light";
      const doc: Record<string, unknown> = {
        ...config(tokens[initial], prefix, "oklch"),
        fallback: { [prefix]: colorMap(tokens[initial], "hex") },
      };
      if (theme === "both") {
        doc.variants = {
          light: {
            oklch: { [prefix]: colorMap(tokens.light, "oklch") },
            hex: { [prefix]: colorMap(tokens.light, "hex") },
          },
          dark: {
            oklch: { [prefix]: colorMap(tokens.dark, "oklch") },
            hex: { [prefix]: colorMap(tokens.dark, "hex") },
          },
        };
      }
      return {
        content: JSON.stringify(doc, null, 2) + "\n",
        filename: `${base}.tailwind.json`,
        mime: "application/json",
        tokenCount,
      };
    }
    default:
      throw new RangeError("Unknown export format.");
  }
}

export function exportTokens(ramp: Ramp, options: ExportOptions): ExportResult {
  return serializeTokens(buildExportTokens(ramp), options);
}
