/**
 * Strict parser for user-entered colors: hex, CSS oklch(), color(display-p3)
 * and color(srgb). Invalid input returns null; nothing throws.
 *
 * - oklch(): L is a number (0..1) or a percentage; C is a number or a percentage
 *   (100% = 0.4, per CSS Color 4); hue accepts deg, grad, rad and turn.
 * - `none` marks a missing component and is read as 0 (a missing hue reads as 0).
 * - Finite L values are clamped to [0, 1] and negative chroma to 0, as in CSS.
 * - Extended Display P3 and sRGB channels are preserved, not clipped.
 */

import {
  ACHROMATIC_CHROMA,
  oklabToOklch,
  p3ToOklab,
  parseHex,
  srgbToOklch,
  type OKLCH,
  type RGB,
} from "./color";

const NUM = String.raw`[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?`;

export function normalizeHue(h: number): number {
  const n = ((h % 360) + 360) % 360;
  // Adding 360 to a tiny negative remainder can round up to 360.
  return n >= 360 || n === 0 ? 0 : n;
}

function component(token: string, percentScale: number): number | null {
  const t = token.toLowerCase();
  if (t === "none") return 0;
  const m = new RegExp("^(" + NUM + ")(%?)$").exec(t);
  if (!m) return null;
  const v = Number(m[1]);
  const value = m[2] ? (v / 100) * percentScale : v;
  return Number.isFinite(value) ? value : null;
}

function hue(token: string): number | null {
  const t = token.toLowerCase();
  if (t === "none") return 0;
  const m = new RegExp("^(" + NUM + ")(deg|grad|rad|turn)?$").exec(t);
  if (!m) return null;
  const v = Number(m[1]);
  if (!Number.isFinite(v)) return null;
  switch (m[2] ?? "deg") {
    case "turn": return normalizeHue((v % 1) * 360);
    case "grad": return normalizeHue((v % 400) * 0.9);
    case "rad": return normalizeHue(((v % (2 * Math.PI)) * 180) / Math.PI);
    default: return normalizeHue(v);
  }
}

function finiteColor(c: OKLCH): OKLCH | null {
  return Number.isFinite(c.L) && Number.isFinite(c.C) && Number.isFinite(c.h) ? c : null;
}

function splitChannels(body: string): [string, string, string] | null {
  const parts = body.split("/");
  if (parts.length > 2) return null;
  // Functional notation: the studio edits opaque seeds, so alpha must be fully opaque.
  if (parts.length === 2 && component(parts[1]!.trim(), 1) !== 1) return null;
  const tokens = parts[0]!.trim().split(/\s+/);
  if (tokens.length !== 3 || tokens.some((t) => t === "")) return null;
  return [tokens[0]!, tokens[1]!, tokens[2]!];
}

/** Parse a CSS oklch() color. Returns null for invalid input. */
export function parseOklch(input: string): OKLCH | null {
  if (typeof input !== "string") return null;
  const m = /^oklch\(([^()]*)\)$/i.exec(input.trim());
  if (!m) return null;
  const ch = splitChannels(m[1]!);
  if (!ch) return null;
  const L = component(ch[0], 1);
  const rawC = component(ch[1], 0.4);
  const h = hue(ch[2]);
  if (L === null || rawC === null || h === null) return null;
  const c = Math.max(0, rawC);
  return finiteColor({ L: Math.min(1, Math.max(0, L)), C: c, h: c < ACHROMATIC_CHROMA ? 0 : h });
}

/** Parse hex, oklch(), color(display-p3 ...) or color(srgb ...) into an OKLCH seed. */
export function parseColor(input: string): OKLCH | null {
  if (typeof input !== "string") return null;
  const text = input.trim();
  const hex = parseHex(text);
  if (hex) return finiteColor(srgbToOklch(hex.rgb));
  const lch = parseOklch(text);
  if (lch) return lch;
  const m = /^color\((display-p3|srgb)\s+([^()]*)\)$/i.exec(text);
  if (!m) return null;
  const ch = splitChannels(m[2]!);
  if (!ch) return null;
  const [r, g, b] = ch.map((t) => component(t, 1));
  if (r == null || g == null || b == null) return null;
  const rgb: RGB = { r, g, b };
  const value = m[1]!.toLowerCase() === "display-p3" ? oklabToOklch(p3ToOklab(rgb)) : srgbToOklch(rgb);
  const finite = finiteColor(value);
  if (!finite) return null;
  return { ...finite, L: Math.min(1, Math.max(0, finite.L)) };
}
