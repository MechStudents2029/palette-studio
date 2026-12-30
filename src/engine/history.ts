import type { OKLCH } from "./color";
import type { Harmony } from "./showcase";

export interface PaletteChoice {
  seed: OKLCH;
  harmony: Harmony;
}

export interface PaletteHistory {
  past: PaletteChoice[];
  present: PaletteChoice;
  future: PaletteChoice[];
  lastEdit: number | null;
}

export const HISTORY_LIMIT = 50;
export const COALESCE_MS = 450;

export const createHistory = (present: PaletteChoice): PaletteHistory => ({
  past: [], present, future: [], lastEdit: null,
});

function same(a: PaletteChoice, b: PaletteChoice): boolean {
  return a.harmony === b.harmony && a.seed.L === b.seed.L && a.seed.C === b.seed.C && a.seed.h === b.seed.h;
}

/** Record a palette edit. Rapid continuous edits (slider drags) merge into one undo step. */
export function recordEdit(history: PaletteHistory, next: PaletteChoice, time: number, continuous = false): PaletteHistory {
  if (same(history.present, next)) return history;
  const merge = continuous && history.lastEdit !== null && time >= history.lastEdit && time - history.lastEdit <= COALESCE_MS;
  return {
    past: merge ? history.past : [...history.past, history.present].slice(-HISTORY_LIMIT),
    present: next,
    future: [],
    lastEdit: continuous ? time : null,
  };
}

export function undo(history: PaletteHistory): PaletteHistory {
  const previous = history.past[history.past.length - 1];
  if (!previous) return history;
  return {
    past: history.past.slice(0, -1),
    present: previous,
    future: [history.present, ...history.future],
    lastEdit: null,
  };
}

export function redo(history: PaletteHistory): PaletteHistory {
  const next = history.future[0];
  if (!next) return history;
  return {
    past: [...history.past, history.present].slice(-HISTORY_LIMIT),
    present: next,
    future: history.future.slice(1),
    lastEdit: null,
  };
}
