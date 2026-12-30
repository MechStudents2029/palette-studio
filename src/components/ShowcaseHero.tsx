import { useEffect, useId, useMemo, useRef, useState, type ReactNode } from "react";
import type { OKLCH } from "../engine/color";
import { CVD_META, type CvdType } from "../engine/cvd";
import type { SharedState } from "../engine/share";
import { findGalleryPreset, HARMONIES, HARMONY_META, buildShowcase, harmonyCss, type Harmony } from "../engine/showcase";
import Poster from "./Poster";

export async function copyShowcaseText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const area = document.createElement("textarea");
    area.value = text;
    area.setAttribute("readonly", "");
    area.className = "sr-only";
    document.body.appendChild(area);
    area.select();
    let ok = false;
    try { ok = document.execCommand("copy"); } catch { ok = false; }
    area.remove();
    previous?.focus({ preventScroll: true });
    return ok;
  }
}

type AnchorProps = { onNavigate: (id: string) => void };

export function SectionLink(props: AnchorProps & { id: string; className?: string; children: ReactNode }) {
  return (
    <a
      href={"#" + props.id}
      className={props.className}
      onClick={(e) => {
        if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
        e.preventDefault();
        props.onNavigate(props.id);
      }}
    >
      {props.children}
    </a>
  );
}

export default function ShowcaseHero(props: {
  state: SharedState;
  onHarmony: (h: Harmony) => void;
  onPoster: (mode: "light" | "dark") => void;
  onSeed: (seed: OKLCH) => void;
  getShareUrl: () => string;
  onNavigate: (id: string) => void;
  canUndo: boolean;
  canRedo: boolean;
  onUndo: () => void;
  onRedo: () => void;
  onReset: () => void;
  stats: ReactNode;
}) {
  const { state } = props;
  const svgHost = useRef<HTMLDivElement>(null);
  const manualId = useId();
  const [message, setMessage] = useState("");
  const [manual, setManual] = useState<{ text: string; label: string } | null>(null);
  const copyRequest = useRef(0);
  const { seed, harmony, poster, cvd, severity } = state;

  const showcase = useMemo(() => buildShowcase(seed, harmony, poster, cvd, severity), [seed, harmony, poster, cvd, severity]);
  const preset = findGalleryPreset(seed, harmony);
  const title = preset?.name ?? "A study in color";
  const signature = JSON.stringify(state);

  useEffect(() => {
    copyRequest.current += 1;
    setMessage("");
    setManual(null);
  }, [signature]);

  const copy = async (text: string, success: string, label: string) => {
    const request = ++copyRequest.current;
    const ok = await copyShowcaseText(text);
    if (request !== copyRequest.current) return;
    if (ok) {
      setManual(null);
      setMessage(success);
    } else {
      setManual({ text, label });
      setMessage("Clipboard unavailable. Select and copy the text below.");
    }
  };

  const download = () => {
    try {
      const svg = svgHost.current?.querySelector("svg");
      if (!svg) throw new Error("Poster unavailable");
      const content = new XMLSerializer().serializeToString(svg);
      const url = URL.createObjectURL(new Blob([content], { type: "image/svg+xml;charset=utf-8" }));
      const a = document.createElement("a");
      a.href = url;
      a.download = "palette-studio-" + (preset?.id ?? "custom") + "-" + poster + ".svg";
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      setMessage("Poster download started.");
    } catch {
      setMessage("The poster could not be downloaded.");
    }
  };

  const promote = (index: number) => {
    // Derive the unsimulated secondary color so a CVD preview never becomes the stored seed.
    const base = buildShowcase(seed, harmony, poster);
    const c = base.colors[index];
    if (c) props.onSeed({ ...c.oklch });
  };

  return (
    <section className="hero" aria-labelledby="intro-title">
      <div className="hero-copy">
        <p className="kicker">Perceptual color system</p>
        <h1 id="intro-title">Ramps that step evenly,<br /><em>contrast that reads honestly.</em></h1>
        <p className="lede">
          One seed color becomes a complete visual language. Build perceptually even OKLCH ramps,
          explore harmonies, and check every pairing for contrast and color vision.
        </p>
        <div className="hero-actions">
          <button type="button" className="sc-btn sc-primary" onClick={() => void copy(props.getShareUrl(), "Share link copied. It restores this palette and all studio settings.", "Share link")}>
            Share palette <span aria-hidden="true">↗</span>
          </button>
          <SectionLink id="gallery" className="sc-btn" onNavigate={props.onNavigate}>Explore the gallery <span aria-hidden="true">↓</span></SectionLink>
        </div>
        <fieldset className="harmony-controls">
          <legend>Harmony</legend>
          <div className="sc-segments">
            {HARMONIES.map((h) => (
              <button type="button" key={h} aria-pressed={harmony === h} onClick={() => props.onHarmony(h)}>
                {HARMONY_META[h].label}
              </button>
            ))}
          </div>
          <p className="sc-hint">{HARMONY_META[harmony].description}.</p>
        </fieldset>
        {props.stats}
      </div>

      <div className="hero-art">
        <div className="poster-toolbar">
          <span>{preset ? preset.collection + " collection" : "Custom composition"}{cvd !== "none" ? " · " + visionLabel(cvd) : ""}</span>
          <div className="sc-segments sc-small" role="group" aria-label="Poster background">
            <button type="button" aria-pressed={poster === "light"} onClick={() => props.onPoster("light")}>Light poster</button>
            <button type="button" aria-pressed={poster === "dark"} onClick={() => props.onPoster("dark")}>Dark poster</button>
          </div>
        </div>
        <div ref={svgHost} className="poster-frame">
          <Poster showcase={showcase} title={title} />
        </div>
        <div className="harmony-swatches" role="group" aria-label="Harmony colors">
          {showcase.colors.map((c, i) => (
            <button
              key={i}
              type="button"
              className="harmony-swatch"
              style={{ background: c.hex, color: c.ink }}
              onClick={() => promote(i)}
              aria-label={"Use harmony color " + (i + 1) + " as seed, " + c.hex + ", contrast " + c.contrast.toFixed(1) + " to 1"}
              title="Use this color as the seed"
            >
              <span>{c.hex}</span>
              <span className="harmony-ratio">{c.contrast.toFixed(1)}:1</span>
            </button>
          ))}
        </div>
        <div className="hero-footer">
          <div className="sc-inline">
            <button type="button" className="sc-linkbtn" disabled={!props.canUndo} onClick={props.onUndo} aria-keyshortcuts="Control+Z Meta+Z">↶ Undo</button>
            <button type="button" className="sc-linkbtn" disabled={!props.canRedo} onClick={props.onRedo} aria-keyshortcuts="Control+Shift+Z Meta+Shift+Z">↷ Redo</button>
            <button type="button" className="sc-linkbtn" onClick={props.onReset}>Reset</button>
          </div>
          <div className="sc-inline">
            <button type="button" className="sc-linkbtn" onClick={() => void copy(harmonyCss(showcase), "Harmony CSS copied.", "Harmony CSS")}>Copy CSS</button>
            <button type="button" className="sc-linkbtn" onClick={download}>Download SVG ↓</button>
          </div>
        </div>
        <p className="sc-status" role="status" aria-live="polite">{message}</p>
        {manual && (
          <div className="sc-manual">
            <label htmlFor={manualId}>{manual.label}</label>
            <textarea id={manualId} readOnly value={manual.text} rows={manual.label === "Share link" ? 3 : 7} onFocus={(e) => e.currentTarget.select()} />
          </div>
        )}
      </div>
    </section>
  );
}

function visionLabel(cvd: CvdType): string {
  return CVD_META[cvd].shortLabel;
}
