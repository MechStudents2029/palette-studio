import { useEffect, useMemo, useState } from "react";
import ContrastMatrix from "./components/ContrastMatrix";
import RampStrip from "./components/RampStrip";
import SeedPicker from "./components/SeedPicker";
import { parseHex, srgbToOklch, type OKLCH } from "./engine/color";
import { generateRamp, nearestStepIndex } from "./engine/palette";

type Theme = "light" | "dark";

const DEFAULT_SEED: OKLCH = srgbToOklch(parseHex("#3b82f6")!.rgb);

function initialTheme(): Theme {
  return typeof matchMedia === "function" && matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}

export default function App() {
  const [seed, setSeed] = useState<OKLCH>(DEFAULT_SEED);
  const [theme, setTheme] = useState<Theme>(initialTheme);

  useEffect(() => {
    document.documentElement.setAttribute("data-theme", theme);
  }, [theme]);

  const ramp = useMemo(() => generateRamp(seed), [seed]);
  const nearest = useMemo(() => nearestStepIndex(ramp), [ramp]);
  const mappedCount = ramp.colors.filter((c) => c.mapped).length;

  return (
    <>
      <a className="skip" href="#studio">Skip to studio</a>
      <header className="masthead">
        <div className="masthead-inner">
          <p className="wordmark">palette<span>-</span>studio</p>
          <p className="masthead-meta">v0.1.0 · Day 1 · OKLCH engine</p>
          <button
            type="button"
            className="theme-toggle"
            onClick={() => setTheme((t) => (t === "light" ? "dark" : "light"))}
            aria-pressed={theme === "dark"}
          >
            <span aria-hidden="true">{theme === "light" ? "◐" : "◑"}</span>
            {theme === "light" ? "Dark studio" : "Light studio"}
          </button>
        </div>
      </header>

      <main id="studio" className="shell">
        <section className="intro" aria-labelledby="intro-title">
          <p className="kicker">Perceptual color system</p>
          <h1 id="intro-title">Ramps that step evenly,<br />contrast that reads honestly.</h1>
          <p className="lede">
            Pick a seed in OKLCH. The studio builds an eleven-step tonal ramp on a shared lightness ladder,
            maps any step that leaves sRGB with the CSS Color 4 binary-search algorithm, and scores every
            step with WCAG 2 contrast ratios and APCA lightness contrast.
          </p>
          <dl className="intro-stats">
            <div><dt>Steps mapped</dt><dd>{mappedCount} / 11</dd></div>
            <div><dt>Seed hue</dt><dd>{ramp.hue.toFixed(1)}°</dd></div>
            <div><dt>Seed chroma</dt><dd>{seed.C.toFixed(3)}</dd></div>
          </dl>
        </section>

        <div className="layout">
          <SeedPicker seed={seed} onSeed={setSeed} />
          <div className="stack">
            <RampStrip ramp={ramp} nearest={nearest} />
            <ContrastMatrix ramp={ramp} />
          </div>
        </div>

        <footer className="foot">
          <p>
            Color math from Björn Ottosson’s OKLab, gamut mapping from CSS Color 4 §14.2.1, APCA 0.0.98G-4g.
            Day 2 adds the full contrast matrix tools and color-blindness simulation.
          </p>
        </footer>
      </main>
    </>
  );
}
