import { useEffect, useMemo, useState } from "react";
import ContrastMatrix from "./components/ContrastMatrix";
import RampStrip from "./components/RampStrip";
import SeedPicker from "./components/SeedPicker";
import ThemePreview from "./components/ThemePreview";
import { parseHex, srgbToOklch, type OKLCH } from "./engine/color";
import { CVD_META, CVD_TYPES, type CvdType } from "./engine/cvd";
import { generateRamp, nearestStepIndex } from "./engine/palette";

type Theme = "light" | "dark";

const DEFAULT_SEED: OKLCH = srgbToOklch(parseHex("#3b82f6")!.rgb);

function initialTheme(): Theme {
  return typeof matchMedia === "function" && matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}

function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  return tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || target.isContentEditable;
}

export default function App() {
  const [seed, setSeed] = useState<OKLCH>(DEFAULT_SEED);
  const [theme, setTheme] = useState<Theme>(initialTheme);
  const [cvd, setCvd] = useState<CvdType>("none");
  const [severity, setSeverity] = useState<number>(1);
  const [showShortcuts, setShowShortcuts] = useState(false);

  useEffect(() => {
    document.documentElement.setAttribute("data-theme", theme);
  }, [theme]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey || isEditableTarget(e.target)) return;
      const key = e.key.toLowerCase();
      if (key === "t") {
        e.preventDefault();
        setTheme((t) => (t === "light" ? "dark" : "light"));
      } else if (key === "c") {
        e.preventDefault();
        setCvd((curr) => CVD_TYPES[(CVD_TYPES.indexOf(curr) + 1) % CVD_TYPES.length]!);
      } else if (key === "0") {
        e.preventDefault();
        setCvd("none");
      } else if (e.key === "?") {
        e.preventDefault();
        setShowShortcuts((s) => !s);
      } else if (e.key === "Escape") {
        setShowShortcuts(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const ramp = useMemo(() => generateRamp(seed), [seed]);
  const nearest = useMemo(() => nearestStepIndex(ramp), [ramp]);
  const mappedCount = ramp.colors.filter((c) => c.mapped).length;

  return (
    <>
      <a className="skip" href="#studio">Skip to studio</a>
      <header className="masthead">
        <div className="masthead-inner">
          <p className="wordmark">palette<span>-</span>studio</p>
          <p className="masthead-meta">v0.2.0 · Day 2 · CVD &amp; live preview</p>
          <div className="masthead-actions">
            <button
              type="button"
              className="theme-toggle"
              onClick={() => setShowShortcuts((s) => !s)}
              aria-expanded={showShortcuts}
              title="Keyboard shortcuts (?)"
            >
              <kbd>?</kbd> Keys
            </button>
            <button
              type="button"
              className="theme-toggle"
              onClick={() => setTheme((t) => (t === "light" ? "dark" : "light"))}
              aria-pressed={theme === "dark"}
              title="Toggle studio theme (T)"
            >
              <span aria-hidden="true">{theme === "light" ? "◐" : "◑"}</span>
              {theme === "light" ? "Dark studio" : "Light studio"}
            </button>
          </div>
        </div>
        {showShortcuts && (
          <div className="shortcuts-bar" role="region" aria-label="Keyboard shortcuts">
            <div className="shortcuts-inner">
              <span><kbd>T</kbd> Toggle studio light/dark</span>
              <span><kbd>C</kbd> Cycle CVD simulation</span>
              <span><kbd>0</kbd> Reset CVD to Normal</span>
              <span><kbd>↑</kbd><kbd>↓</kbd> / <kbd>←</kbd><kbd>→</kbd> / <kbd>[</kbd><kbd>]</kbd> Nudge L / H / C on focused seed swatch</span>
            </div>
          </div>
        )}
      </header>

      <main id="studio" className="shell">
        <section className="intro" aria-labelledby="intro-title">
          <p className="kicker">Perceptual color system</p>
          <h1 id="intro-title">Ramps that step evenly,<br />contrast that reads honestly.</h1>
          <p className="lede">
            Pick a seed in OKLCH. The studio builds an eleven-step tonal ramp on a shared lightness ladder,
            maps out-of-gamut steps with CSS Color 4, previews light and dark UI specimens side-by-side, and
            simulates color vision deficiency in linear sRGB with Machado 2009 matrices.
          </p>
          <dl className="intro-stats">
            <div><dt>Steps mapped</dt><dd>{mappedCount} / 11</dd></div>
            <div><dt>Seed hue</dt><dd>{ramp.hue.toFixed(1)}°</dd></div>
            <div><dt>Vision</dt><dd>{cvd === "none" ? "Normal" : `${CVD_META[cvd].shortLabel} ${Math.round(severity * 100)}%`}</dd></div>
          </dl>
        </section>

        <div className="layout">
          <SeedPicker seed={seed} onSeed={setSeed} cvd={cvd} severity={severity} />
          <div className="stack">
            <RampStrip ramp={ramp} nearest={nearest} cvd={cvd} severity={severity} />
            <ThemePreview
              ramp={ramp}
              cvd={cvd}
              severity={severity}
              onCvd={setCvd}
              onSeverity={setSeverity}
            />
            <ContrastMatrix ramp={ramp} />
          </div>
        </div>

        <footer className="foot">
          <p>
            OKLab (Ottosson 2020) · Gamut mapping (CSS Color 4 §14.2.1) · APCA 0.0.98G-4g ·
            CVD simulation (Machado, Oliveira &amp; Fernandes 2009, linear sRGB). Press <kbd>?</kbd> for shortcuts.
          </p>
        </footer>
      </main>
    </>
  );
}
