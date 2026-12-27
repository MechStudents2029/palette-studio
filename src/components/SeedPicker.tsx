import { useEffect, useId, useState } from "react";
import { formatHex, formatOklch, oklchToSrgb, parseHex, srgbToOklch, type OKLCH } from "../engine/color";
import { gamutMapOklch, inGamutOklch } from "../engine/gamut";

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
      <output htmlFor={id} className="num">{props.display}</output>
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

export default function SeedPicker(props: { seed: OKLCH; onSeed: (s: OKLCH) => void }) {
  const { seed, onSeed } = props;
  const hexId = useId();
  const shown = formatHex(gamutMapOklch(seed).rgb);
  const [hexText, setHexText] = useState(shown);
  const [hexError, setHexError] = useState(false);

  useEffect(() => {
    setHexText(shown);
    setHexError(false);
  }, [shown]);

  const commitHex = (text: string) => {
    setHexText(text);
    const parsed = parseHex(text);
    if (!parsed) {
      setHexError(text.trim().length > 0);
      return;
    }
    setHexError(false);
    onSeed(srgbToOklch(parsed.rgb));
  };

  const inGamut = inGamutOklch(seed);
  const raw = oklchToSrgb(seed);

  return (
    <section className="panel seed" aria-labelledby="seed-title">
      <header className="panel-head">
        <h2 id="seed-title">Seed</h2>
        <span className="panel-note">OKLCH</span>
      </header>

      <div className="seed-preview" style={{ background: shown }}>
        <span className="seed-preview-hex" style={{ color: seed.L > 0.62 ? "#111" : "#fff" }}>{shown}</span>
      </div>
      <p className="seed-css"><code>{formatOklch(seed)}</code></p>
      <p className={`seed-gamut ${inGamut ? "is-in" : "is-out"}`}>
        {inGamut
          ? "Inside sRGB"
          : `Outside sRGB (raw channels ${[raw.r, raw.g, raw.b].map((v) => v.toFixed(2)).join(", ")}); shown gamut mapped`}
      </p>

      <Slider label="Lightness" symbol="L" min={0} max={1} step={0.001} value={seed.L} display={`${(seed.L * 100).toFixed(1)}%`} onChange={(L) => onSeed({ ...seed, L })} track={axisGradient(seed, "L")} />
      <Slider label="Chroma" symbol="C" min={0} max={0.37} step={0.001} value={Math.min(seed.C, 0.37)} display={seed.C.toFixed(3)} onChange={(C) => onSeed({ ...seed, C })} track={axisGradient(seed, "C")} />
      <Slider label="Hue" symbol="h" min={0} max={360} step={0.5} value={seed.h} display={`${seed.h.toFixed(1)}°`} onChange={(h) => onSeed({ ...seed, h })} track={axisGradient({ ...seed, C: Math.max(seed.C, 0.08) }, "h")} />

      <div className="hex-field">
        <label htmlFor={hexId}>Hex</label>
        <input
          id={hexId}
          type="text"
          inputMode="text"
          spellCheck={false}
          autoComplete="off"
          value={hexText}
          aria-invalid={hexError}
          aria-describedby={`${hexId}-hint`}
          onChange={(e) => commitHex(e.target.value)}
          onBlur={() => { if (hexError || !parseHex(hexText)) { setHexText(shown); setHexError(false); } }}
        />
        <span id={`${hexId}-hint`} className={hexError ? "hint error" : "hint"}>
          {hexError ? "Not a hex color. Use #rgb or #rrggbb." : "#rgb, #rrggbb"}
        </span>
      </div>

      <fieldset className="presets">
        <legend>Start from</legend>
        <div className="preset-row">
          {SEED_PRESETS.map((p) => (
            <button
              key={p.hex}
              type="button"
              className="preset"
              onClick={() => onSeed(srgbToOklch(parseHex(p.hex)!.rgb))}
              aria-label={`${p.name}, ${p.hex}`}
              title={`${p.name} ${p.hex}`}
            >
              <span className="preset-chip" style={{ background: p.hex }} aria-hidden="true" />
              <span className="preset-name">{p.name}</span>
            </button>
          ))}
        </div>
      </fieldset>
    </section>
  );
}
