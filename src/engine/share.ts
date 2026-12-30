/**
 * Versioned, lossless URL state. State lives in the query string so existing
 * in-page fragment links (#studio, #export, #gallery) keep working.
 */
import type { OKLCH } from "./color";
import { CVD_TYPES, type CvdType } from "./cvd";
import { normalizeHue } from "./parse";

/** Preserve canonical hues exactly; only wrap values outside [0, 360). */
const canonicalHue = (h: number): number => (h >= 0 && h < 360 ? (h === 0 ? 0 : h) : normalizeHue(h));
import { HARMONIES, type Harmony } from "./showcase";

export interface SharedState {
  seed: OKLCH;
  theme: "light" | "dark";
  cvd: CvdType;
  severity: number;
  harmony: Harmony;
  poster: "light" | "dark";
}

export type DecodeResult =
  | { kind: "none" }
  | { kind: "error"; message: string }
  | { kind: "ok"; state: SharedState };

const KEYS = ["v", "seed", "theme", "cvd", "severity", "harmony", "poster"] as const;
const NUMBER = /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i;

export function encodeSharedState(state: SharedState, existingSearch = ""): string {
  const p = new URLSearchParams(existingSearch);
  const { seed } = state;
  const values: Record<(typeof KEYS)[number], string> = {
    v: "1",
    seed: [seed.L, seed.C, canonicalHue(seed.h)].map(String).join(","),
    theme: state.theme,
    cvd: state.cvd,
    severity: String(state.severity),
    harmony: state.harmony,
    poster: state.poster,
  };
  for (const k of KEYS) p.set(k, values[k]);
  return "?" + p.toString();
}

export function clearSharedState(search: string): string {
  const p = new URLSearchParams(search);
  for (const k of KEYS) p.delete(k);
  const s = p.toString();
  return s ? "?" + s : "";
}

function num(value: string | undefined): number | null {
  if (value === undefined || !NUMBER.test(value)) return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

/** Decode the whole link atomically: one invalid field rejects the entire state. */
export function decodeSharedState(search: string, fallback: SharedState): DecodeResult {
  const fail = (message: string): DecodeResult => ({ kind: "error", message });
  if (search.length > 4096) return fail("The shared link is too long.");
  const p = new URLSearchParams(search);
  if (!KEYS.some((k) => p.has(k))) return { kind: "none" };
  for (const k of KEYS) {
    if (p.getAll(k).length > 1) return fail(`The shared link repeats the "${k}" parameter.`);
  }
  if (p.get("v") !== "1") return fail("This shared link uses an unsupported or missing version.");
  if (!p.has("seed")) return fail("The shared link does not contain a seed color.");
  const parts = p.get("seed")!.split(",");
  if (parts.length !== 3) return fail("The shared seed must contain lightness, chroma and hue.");
  const L = num(parts[0]);
  const C = num(parts[1]);
  const h = num(parts[2]);
  if (L === null || C === null || h === null || L < 0 || L > 1 || C < 0) {
    return fail("The shared seed contains invalid color values.");
  }
  const theme = p.get("theme") ?? fallback.theme;
  const poster = p.get("poster") ?? fallback.poster;
  const cvd = p.get("cvd") ?? "none";
  const harmony = p.get("harmony") ?? "tonal";
  const severity = p.has("severity") ? num(p.get("severity")!) : 1;
  if (theme !== "light" && theme !== "dark") return fail("The shared studio theme is invalid.");
  if (poster !== "light" && poster !== "dark") return fail("The shared poster theme is invalid.");
  if (!(CVD_TYPES as readonly string[]).includes(cvd)) return fail("The shared color vision setting is invalid.");
  if (!(HARMONIES as readonly string[]).includes(harmony)) return fail("The shared harmony is invalid.");
  if (severity === null || severity < 0 || severity > 1) return fail("The shared simulation severity must be between 0 and 1.");
  return {
    kind: "ok",
    state: {
      seed: { L, C, h: canonicalHue(h) },
      theme,
      poster,
      cvd: cvd as CvdType,
      severity,
      harmony: harmony as Harmony,
    },
  };
}

export function sharedUrl(state: SharedState, current: string): string {
  const u = new URL(current);
  u.search = encodeSharedState(state, u.search);
  u.hash = "";
  return u.toString();
}
