import { useEffect, useId, useState, type KeyboardEvent } from "react";
import { formatHex, formatOklch, oklchToSrgb, parseHex, srgbToOklch, type OKLCH } from "../engine/color";
import { CVD_META, simulateCvd, type CvdType } from "../engine/cvd";
import { gamutMapOklch, inGamutOklch } from "../engine/gamut";
import { parseColor } from "../engine/parse";
import { wcagContrast } from "../engine/contrast";

export interface SeedPreset { name: string; hex: string }

export const SEED_PRESETS: SeedPreset[] = [
  { name: "Cobalt", hex: "#3b82f6" },
  { name: "Vermilion", hex: "#e5482b" },
  { name: "Marigold", hex: "#e0a100" },
  { name: "Fern", hex: "#2f9e5b" },
  { name: "Teal", hex: "#0f8f8a" },
  { name: "Iris", hex: "#7c5cff" },
  { name: "Magenta", hex: "#c8378f" },
  { name: "Graphite", hex: "#6b7280" },
];

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

function Slider(props: {
  label: string;
  symbol: string;
  min: number;
  max: number;
  step: number;
  value: number;
  display: string;
  onChange: (v: number) => void;
  track: string;
  disabled?: boolean;
}) {
  const id = useId();
  return (
    <div className="slider">
      <label htmlFor={id}>
        <span className="slider-symbol" aria-hidden="true">{props.symbol}</span>
        {props.label}
      </label>
      <input
        id={id}
        type="range"
        min={props.min}
        max={props.max}
        step={props.step}
        value={props.value}
        disabled={props.disabled}
        aria-valuetext={props.display}
        onChange={(e) => props.onChange(Number(e.target.value))}
        style={{ ["--track" as string]: props.track }}
      />
      <output htmlFor={id} className="num" aria-live="off">{props.display}</output>
    </div>
  );
}

/** Track gradients sampled from the engine, so the slider shows the actual colors along each axis. */
function axisGradient(seed: OKLCH, axis: "L" | "C" | "h", n = 12): string {
  const stops: string[] = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const c: OKLCH =
      axis === "L" ? { ...seed, L: t } : axis === "C" ? { ...seed, C: t * 0.37 } : { ...seed, h: t * 360 };
    stops.push(formatHex(gamutMapOklch(c).rgb));
  }
  return `linear-gradient(90deg, ${stops.join(", ")})`;
}

export default function SeedPicker(props: {
  seed: OKLCH;
  onSeed: (s: OKLCH) => void;
  cvd?: CvdType;
  severity?: number;
}) {
  const { seed, onSeed, cvd = "none", severity = 1 } = props;
  const hexId = useId();
  const mappedRgb = gamutMapOklch(seed).rgb;
  const shown = formatHex(mappedRgb);
  const simHex = cvd !== "none" && severity > 0 ? formatHex(simulateCvd(mappedRgb, cvd, severity)) : null;

  const [hexText, setHexText] = useState(shown);
  const [hexError, setHexError] = useState(false);

  useEffect(() => {
    setHexText(shown);
    setHexError(false);
  }, [shown]);

  const commitHex = (text: string) => {
    setHexText(text);
    const parsed = parseColor(text);
    if (!parsed) {
      setHexError(text.trim().length > 0);
      return;
    }
    setHexError(false);
    onSeed(parsed);
  };

  const handlePadKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.ctrlKey || e.metaKey) return;
    const mult = e.shiftKey ? 5 : 1;
    if (e.key === "ArrowUp") {
      e.preventDefault();
      onSeed({ ...seed, L: clamp(seed.L + 0.01 * mult, 0, 1) });
    } else if (e.key === "ArrowDown") {
      e.preventDefault();
      onSeed({ ...seed, L: clamp(seed.L - 0.01 * mult, 0, 1) });
    } else if (e.key === "ArrowRight" && !e.altKey) {
      e.preventDefault();
      onSeed({ ...seed, h: (seed.h + 2 * mult) % 360 });
    } else if (e.key === "ArrowLeft" && !e.altKey) {
      e.preventDefault();
      onSeed({ ...seed, h: (seed.h - 2 * mult + 360) % 360 });
    } else if (e.key === "]" || (e.key === "ArrowRight" && e.altKey)) {
      e.preventDefault();
      onSeed({ ...seed, C: clamp(seed.C + 0.005 * mult, 0, 0.37) });
    } else if (e.key === "[" || (e.key === "ArrowLeft" && e.altKey)) {
      e.preventDefault();
      onSeed({ ...seed, C: clamp(seed.C - 0.005 * mult, 0, 0.37) });
    }
  };

  const inGamut = inGamutOklch(seed);
  const raw = oklchToSrgb(seed);
  const bestInk = (hex: string) => {
    const rgb = parseHex(hex)!.rgb;
    return wcagContrast(parseHex("#000000")!.rgb, rgb) >= wcagContrast(parseHex("#ffffff")!.rgb, rgb) ? "#000000" : "#ffffff";
  };
  const ink = bestInk(shown);

  return (
    <section className="panel seed" aria-labelledby="seed-title">
      <header className="panel-head">
        <h2 id="seed-title">Seed</h2>
        <span className="panel-note">OKLCH</span>
      </header>

      <div
        className="seed-preview"
        style={{ background: shown, color: ink }}
        tabIndex={0}
        role="group"
        aria-label={"Seed color pad, " + shown}
        aria-describedby={hexId + "-pad"}
        onKeyDown={handlePadKeyDown}
      >
        <span className="seed-preview-hex">{shown}</span>
        {simHex && (
          <span
            className="seed-sim-badge"
            style={{ background: simHex, color: bestInk(simHex) }}
            title={`Simulated under ${CVD_META[cvd].label}`}
          >
            {CVD_META[cvd].shortLabel} {simHex}
          </span>
        )}
      </div>
      <p className="seed-kbd-hint" id={hexId + "-pad"}><span className="sr-only">Arrow up and down nudge lightness, arrow left and right nudge hue, brackets nudge chroma. Hold Shift for larger steps.</span>
        Focus swatch: <kbd>↑</kbd><kbd>↓</kbd> L · <kbd>←</kbd><kbd>→</kbd> H · <kbd>[</kbd><kbd>]</kbd> C · <kbd>Shift</kbd> ×5
      </p>
      <p className="seed-css"><code>{formatOklch(seed)}</code></p>
      <p className={`seed-gamut ${inGamut ? "is-in" : "is-out"}`}>
        {inGamut
          ? "Inside sRGB"
          : `Outside sRGB (raw channels ${[raw.r, raw.g, raw.b].map((v) => v.toFixed(2)).join(", ")}); shown gamut mapped`}
      </p>

      <Slider label="Lightness" symbol="L" min={0} max={1} step={0.001} value={seed.L} display={`${(seed.L * 100).toFixed(1)}%`} onChange={(L) => onSeed({ ...seed, L })} track={axisGradient(seed, "L")} />
      <Slider label="Chroma" symbol="C" min={0} max={0.37} step={0.001} value={Math.min(seed.C, 0.37)} display={seed.C.toFixed(3)} onChange={(C) => onSeed({ ...seed, C })} track={axisGradient(seed, "C")} />
      <Slider label="Hue" symbol="h" min={0} max={359.9} step={0.1} value={seed.h} display={seed.C < 1e-6 ? "undefined" : seed.h.toFixed(1) + "°"} onChange={(h) => onSeed({ ...seed, h })} track={axisGradient(seed, "h", 18)} disabled={seed.C < 1e-4} />

      <div className="hex-field">
        <label htmlFor={hexId}>Color</label>
        <input
          id={hexId}
          type="text"
          value={hexText}
          spellCheck={false}
          autoComplete="off"
          autoCapitalize="none"
          aria-invalid={hexError}
          aria-describedby={hexId + "-hint"}
          onChange={(e) => commitHex(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Escape") {
              setHexText(shown);
              setHexError(false);
            }
          }}
        />
        <span id={hexId + "-hint"} className={hexError ? "hint error" : "hint"}>
          {hexError ? "Invalid color. The previous seed is unchanged. " : ""}
          Use hex, oklch(…) or color(display-p3 …).
        </span>
      </div>

      <fieldset className="presets">
        <legend>Presets</legend>
        <div className="preset-row">
          {SEED_PRESETS.map((p) => (
            <button
              key={p.name}
              type="button"
              className="preset"

              aria-pressed={shown === p.hex}
              aria-label={p.name + ", " + p.hex}
              onClick={() => {
                const parsed = parseHex(p.hex);
                if (parsed) onSeed(srgbToOklch(parsed.rgb));
              }}
            >
              <span className="preset-chip" style={{ background: p.hex }} aria-hidden="true" />
              <span>{p.name}</span>
            </button>
          ))}
        </div>
      </fieldset>
    </section>
  );
}
