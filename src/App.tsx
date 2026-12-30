import { useEffect, useMemo, useRef, useState } from "react";
import ExportPanel from "./components/ExportPanel";
import ContrastMatrix from "./components/ContrastMatrix";
import PaletteGallery from "./components/PaletteGallery";
import RampStrip from "./components/RampStrip";
import SeedPicker from "./components/SeedPicker";
import ShowcaseHero, { SectionLink } from "./components/ShowcaseHero";
import ThemePreview from "./components/ThemePreview";
import { parseHex, srgbToOklch, type OKLCH } from "./engine/color";
import { CVD_META, CVD_TYPES } from "./engine/cvd";
import { createHistory, recordEdit, redo, undo, type PaletteChoice } from "./engine/history";
import { generateRamp, nearestStepIndex } from "./engine/palette";
import { clearSharedState, decodeSharedState, encodeSharedState, sharedUrl, type SharedState } from "./engine/share";
import { presetSeed, type GalleryPreset } from "./engine/showcase";

type Theme = "light" | "dark";

function defaults(): SharedState {
  const theme: Theme = typeof matchMedia === "function" && matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
  return {
    seed: srgbToOklch(parseHex("#3b82f6")!.rgb),
    theme,
    cvd: "none",
    severity: 1,
    harmony: "tonal",
    poster: "light",
  };
}

function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  return tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || target.isContentEditable;
}

function readLocation(): { state: SharedState; error: string | null } {
  const fallback = defaults();
  const decoded = decodeSharedState(window.location.search, fallback);
  if (decoded.kind === "ok") return { state: decoded.state, error: null };
  return { state: fallback, error: decoded.kind === "error" ? decoded.message : null };
}

export default function App() {
  const [initial] = useState(readLocation);
  const [history, setHistoryState] = useState(() => createHistory({ seed: initial.state.seed, harmony: initial.state.harmony }));
  const historyRef = useRef(history);
  const [theme, setTheme] = useState<Theme>(initial.state.theme);
  const [cvd, setCvd] = useState(initial.state.cvd);
  const [severity, setSeverity] = useState<number>(initial.state.severity);
  const [poster, setPoster] = useState(initial.state.poster);
  const [linkError, setLinkError] = useState<string | null>(initial.error);
  const [announcement, setAnnouncement] = useState("");
  const [showShortcuts, setShowShortcuts] = useState(false);
  const [shortcutsEnabled, setShortcutsEnabled] = useState(true);
  const shortcutsRef = useRef<HTMLButtonElement>(null);

  const { seed, harmony } = history.present;
  const state = useMemo<SharedState>(() => ({ seed, harmony, theme, cvd, severity, poster }), [seed, harmony, theme, cvd, severity, poster]);
  const encoded = useMemo(() => encodeSharedState(state), [state]);
  const lastSynced = useRef(encodeSharedState(initial.state));

  const setHistory = (next: typeof history) => {
    historyRef.current = next;
    setHistoryState(next);
  };

  const edit = (next: PaletteChoice, continuous = false) => {
    setHistory(recordEdit(historyRef.current, next, Date.now(), continuous));
    setLinkError(null);
  };

  const setSeed = (next: OKLCH) => {
    const active = document.activeElement;
    const continuous = active instanceof HTMLElement &&
      ((active instanceof HTMLInputElement && active.type === "range") || active.classList.contains("seed-preview"));
    edit({ seed: next, harmony: historyRef.current.present.harmony }, continuous);
  };

  const doUndo = () => {
    setHistory(undo(historyRef.current));
    setAnnouncement("Undid palette change.");
  };
  const doRedo = () => {
    setHistory(redo(historyRef.current));
    setAnnouncement("Redid palette change.");
  };

  const selectPreset = (p: GalleryPreset) => {
    edit({ seed: presetSeed(p), harmony: p.harmony });
    setAnnouncement(p.name + " loaded into the studio.");
  };

  useEffect(() => {
    document.documentElement.setAttribute("data-theme", theme);
    document.querySelector('meta[name="theme-color"]')?.setAttribute("content", theme === "dark" ? "#121211" : "#f6f4ef");
  }, [theme]);

  useEffect(() => {
    if (encoded === lastSynced.current) return;
    const timer = window.setTimeout(() => {
      try {
        const search = encodeSharedState(state, window.location.search);
        window.history.replaceState(window.history.state, "", window.location.pathname + search + window.location.hash);
        lastSynced.current = encoded;
      } catch {
        // Some embedded contexts restrict history updates; the explicit share action still works.
      }
    }, 120);
    return () => window.clearTimeout(timer);
  }, [encoded, state]);

  useEffect(() => {
    const restore = () => {
      const next = readLocation();
      setHistory(createHistory({ seed: next.state.seed, harmony: next.state.harmony }));
      setTheme(next.state.theme);
      setCvd(next.state.cvd);
      setSeverity(next.state.severity);
      setPoster(next.state.poster);
      setLinkError(next.error);
      lastSynced.current = encodeSharedState(next.state);
    };
    window.addEventListener("popstate", restore);
    return () => window.removeEventListener("popstate", restore);
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && showShortcuts) {
        setShowShortcuts(false);
        shortcutsRef.current?.focus();
        return;
      }
      if (e.defaultPrevented) return;
      const range = e.target instanceof HTMLInputElement && e.target.type === "range";
      if ((e.metaKey || e.ctrlKey) && !e.altKey && (!isEditableTarget(e.target) || range)) {
        const key = e.key.toLowerCase();
        const isUndo = key === "z" && !e.shiftKey;
        const isRedo = (key === "z" && e.shiftKey) || (key === "y" && e.ctrlKey && !e.metaKey);
        if (isUndo || isRedo) {
          e.preventDefault();
          const h = historyRef.current;
          setHistory(isUndo ? undo(h) : redo(h));
          return;
        }
      }
      if (!shortcutsEnabled || e.repeat || e.metaKey || e.ctrlKey || e.altKey || isEditableTarget(e.target)) return;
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
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [shortcutsEnabled, showShortcuts]);

  const ramp = useMemo(() => generateRamp(seed), [seed]);
  const nearest = useMemo(() => nearestStepIndex(ramp), [ramp]);
  const mappedCount = ramp.colors.filter((c) => c.mapped).length;

  const navigate = (id: string) => {
    const target = document.getElementById(id);
    if (!target) return;
    const reduce = typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;
    target.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" });
    target.focus({ preventScroll: true });
  };

  const reset = () => {
    const d = defaults();
    edit({ seed: d.seed, harmony: d.harmony });
    setTheme(d.theme);
    setCvd(d.cvd);
    setSeverity(d.severity);
    setPoster(d.poster);
    setLinkError(null);
    try {
      window.history.replaceState(window.history.state, "", window.location.pathname + clearSharedState(window.location.search));
    } catch {
      // Keep the in-memory reset even when the URL cannot be changed.
    }
    setAnnouncement("Studio reset to defaults.");
  };

  return (
    <>
      <SectionLink id="seed-editor" className="skip" onNavigate={navigate}>Skip to studio</SectionLink>
      <header className="masthead">
        <div className="masthead-inner">
          <p className="wordmark">palette<span>-</span>studio</p>
          <p className="masthead-meta">v0.3.0 · Day 4 · Showcase &amp; sharing</p>
          <div className="masthead-actions">
            <SectionLink id="gallery" className="masthead-export" onNavigate={navigate}>Gallery</SectionLink>
            <SectionLink id="seed-editor" className="masthead-export" onNavigate={navigate}>Studio</SectionLink>
            <SectionLink id="export" className="masthead-export" onNavigate={navigate}>Export tokens <span aria-hidden="true">↓</span></SectionLink>
            <button
              ref={shortcutsRef}
              type="button"
              className="theme-toggle"
              onClick={() => setShowShortcuts((s) => !s)}
              aria-expanded={showShortcuts}
              aria-controls="keyboard-shortcuts"
              aria-keyshortcuts="?"
              title="Keyboard shortcuts (?)"
            >
              <kbd aria-hidden="true">?</kbd> Keyboard shortcuts
            </button>
            <button
              type="button"
              className="theme-toggle"
              onClick={() => setTheme((t) => (t === "light" ? "dark" : "light"))}
              aria-keyshortcuts={shortcutsEnabled ? "T" : undefined}
              title="Toggle studio theme (T)"
            >
              <span aria-hidden="true">{theme === "light" ? "◐" : "◑"}</span>
              {theme === "light" ? "Dark studio" : "Light studio"}
            </button>
          </div>
        </div>
        {showShortcuts && (
          <div className="shortcuts-bar" id="keyboard-shortcuts" role="region" aria-label="Keyboard shortcuts">
            <div className="shortcuts-inner">
              <span><kbd>T</kbd> Toggle studio light/dark</span>
              <span><kbd>C</kbd> Cycle CVD simulation</span>
              <span><kbd>0</kbd> Reset CVD to Normal</span>
              <span><kbd>Ctrl</kbd>/<kbd>⌘</kbd> + <kbd>Z</kbd> Undo palette change</span>
              <span><kbd>Ctrl</kbd>/<kbd>⌘</kbd> + <kbd>Shift</kbd> + <kbd>Z</kbd> Redo</span>
              <span><kbd>↑</kbd><kbd>↓</kbd> / <kbd>←</kbd><kbd>→</kbd> / <kbd>[</kbd><kbd>]</kbd> Nudge L / H / C on focused seed swatch</span>
              <span><kbd>←</kbd><kbd>→</kbd> / <kbd>Home</kbd><kbd>End</kbd> Move between ramp steps</span>
              <label className="shortcut-toggle">
                <input type="checkbox" checked={shortcutsEnabled} onChange={(e) => setShortcutsEnabled(e.target.checked)} />
                Enable single-key shortcuts
              </label>
            </div>
          </div>
        )}
      </header>

      <main id="studio" className="shell" tabIndex={-1}>
        {linkError && (
          <div className="link-error" role="alert">
            <p>{linkError} The studio is showing the default palette.</p>
            <button type="button" className="sc-linkbtn" onClick={() => setLinkError(null)}>Dismiss</button>
          </div>
        )}
        <ShowcaseHero
          state={state}
          onHarmony={(h) => edit({ seed: historyRef.current.present.seed, harmony: h })}
          onPoster={setPoster}
          onSeed={(s) => edit({ seed: s, harmony: historyRef.current.present.harmony })}
          getShareUrl={() => sharedUrl(state, window.location.href)}
          onNavigate={navigate}
          canUndo={history.past.length > 0}
          canRedo={history.future.length > 0}
          onUndo={doUndo}
          onRedo={doRedo}
          onReset={reset}
          stats={
            <dl className="intro-stats hero-stats">
              <div><dt>Steps mapped</dt><dd>{mappedCount} / 11</dd></div>
              <div><dt>Seed hue</dt><dd>{seed.C < 1e-6 ? "Undefined" : ramp.hue.toFixed(1) + "°"}</dd></div>
              <div><dt>Vision</dt><dd>{cvd === "none" ? "Normal" : `${CVD_META[cvd].shortLabel} ${Math.round(severity * 100)}%`}</dd></div>
            </dl>
          }
        />

        <p className="sr-only" role="status" aria-live="polite">{announcement}</p>

        <div className="layout" id="seed-editor" tabIndex={-1}>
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
            <ExportPanel ramp={ramp} />
          </div>
        </div>

        <PaletteGallery
          seed={seed}
          harmony={harmony}
          cvd={cvd}
          severity={severity}
          poster={poster}
          onSelect={selectPreset}
        />

        <footer className="foot">
          <p>
            OKLab (Ottosson 2020) · Gamut mapping (CSS Color 4 §14.2.1) · APCA 0.0.98G-4g ·
            CVD simulation (Machado, Oliveira &amp; Fernandes 2009, linear sRGB). Press <kbd>?</kbd> for shortcuts.
          </p>
          <p className="foot-links">
            <SectionLink id="studio" onNavigate={navigate}>Top</SectionLink>
            <a href="https://github.com/MechStudents2029/palette-studio">Source on GitHub ↗</a>
          </p>
        </footer>
      </main>
    </>
  );
}
