import { useId, useMemo, useState } from "react";
import { CVD_META, CVD_TYPES, type CvdType } from "../engine/cvd";
import type { Ramp } from "../engine/palette";
import { buildThemeTokens, tokensToCssVars, type ThemeTokens } from "../engine/theme";

interface SpecimenProps {
  mode: "light" | "dark";
  tokens: ThemeTokens;
  hue: number;
  cvd: CvdType;
}

const CHART_BARS = [
  { label: "Q1", h1: 68, h2: 44 },
  { label: "Q2", h1: 82, h2: 56 },
  { label: "Q3", h1: 61, h2: 74 },
  { label: "Q4", h1: 92, h2: 64 },
];

function Specimen({ mode, tokens, hue, cvd }: SpecimenProps) {
  const [checked, setChecked] = useState(true);
  const [email, setEmail] = useState("tokens@studio.dev");
  const inputId = useId();
  const checkId = useId();
  const style = useMemo(() => tokensToCssVars(tokens), [tokens]);

  return (
    <article
      className={`specimen specimen-${mode}`}
      style={style}
      aria-label={`${mode === "light" ? "Light" : "Dark"} theme specimen`}
    >
      <div className="pv-bar">
        <span className="pv-mode-tag">{mode === "light" ? "Light specimen" : "Dark specimen"}</span>
        <span className="pv-ratio-tag">
          Body {tokens.bodyContrast.toFixed(1)}:1 · CTA {tokens.accentContrast.toFixed(1)}:1
        </span>
      </div>

      {/* Mini navigation */}
      <nav className="pv-nav" aria-label={`${mode} preview navigation`}>
        <span className="pv-brand">
          <i className="pv-brand-dot" aria-hidden="true" />
          Meridian
        </span>
        <ul className="pv-nav-links">
          <li><span className="pv-nav-link is-current">Overview</span></li>
          <li><span className="pv-nav-link">Tokens</span></li>
          <li><span className="pv-nav-link">Audit</span></li>
        </ul>
        <span className="pv-pill">{cvd === "none" ? `${hue.toFixed(0)}°` : CVD_META[cvd].shortLabel}</span>
      </nav>

      {/* Editorial card + badges + buttons */}
      <div className="pv-card">
        <div className="pv-card-top">
          <span className="pv-kicker">Design tokens</span>
          <div className="pv-badges">
            <span className="pv-badge pv-badge-solid">Primary</span>
            <span className="pv-badge pv-badge-soft">OKLCH</span>
            <span className="pv-badge pv-badge-outline">AA+</span>
          </div>
        </div>
        <h3 className="pv-title">Perceptual surface hierarchy</h3>
        <p className="pv-copy">
          Every tint and shade is drawn from the 11-step ramp, with hue-tinted neutrals keeping
          surfaces cohesive across light and dark modes.
        </p>
        <div className="pv-actions">
          <button type="button" className="pv-btn pv-btn-primary">Publish theme</button>
          <button type="button" className="pv-btn pv-btn-soft">Inspect</button>
          <button type="button" className="pv-btn pv-btn-ghost">Reset</button>
        </div>
      </div>

      {/* Form input + checkbox */}
      <form className="pv-form" aria-label={(mode === "light" ? "Light" : "Dark") + " specimen settings"} onSubmit={(e) => e.preventDefault()}>
        <label htmlFor={inputId} className="pv-label">Export webhook</label>
        <div className="pv-input-row">
          <input
            id={inputId}
            type="text"
            className="pv-input"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            spellCheck={false}
          />
          <button type="submit" className="pv-btn pv-btn-primary pv-btn-sm">Save</button>
        </div>
        <label htmlFor={checkId} className="pv-check">
          <input
            id={checkId}
            type="checkbox"
            checked={checked}
            onChange={(e) => setChecked(e.target.checked)}
          />
          <span>Block publish when contrast drops below 4.5:1</span>
        </label>
      </form>

      {/* Alerts */}
      <div className="pv-alerts" role="group" aria-label="Status alerts">
        <div className="pv-alert pv-alert-ok">
          <strong>Pass</strong>
          <span>Body copy meets AAA</span>
        </div>
        <div className="pv-alert pv-alert-warn">
          <strong>Warn</strong>
          <span>Check hue separation</span>
        </div>
        <div className="pv-alert pv-alert-err">
          <strong>Fail</strong>
          <span>Status relies on red</span>
        </div>
      </div>

      {/* Mini chart + compact table */}
      <div className="pv-data-grid">
        <div className="pv-chart-box">
          <div className="pv-subhead">
            <span>Series contrast</span>
            <span className="pv-legend-dots" aria-hidden="true">
              <i style={{ background: "var(--pv-chart-1)" }} />
              <i style={{ background: "var(--pv-chart-3)" }} />
              <i style={{ background: "var(--pv-chart-4)" }} />
            </span>
          </div>
          <svg className="pv-chart" viewBox="0 0 180 76" role="img" aria-label={(mode === "light" ? "Light" : "Dark") + " theme: four-quarter bar comparison. " + CHART_BARS.map((b) => b.label + " " + b.h1 + " and " + b.h2).join("; ")}>
            {CHART_BARS.map((b, i) => {
              const x = 10 + i * 44;
              const h1 = (b.h1 / 100) * 52;
              const h2 = (b.h2 / 100) * 52;
              return (
                <g key={b.label}>
                  <rect x={x} y={58 - h1} width={13} height={h1} rx={2.5} fill="var(--pv-chart-1)" />
                  <rect x={x + 15} y={58 - h2} width={13} height={h2} rx={2.5} fill={i % 2 === 0 ? "var(--pv-chart-3)" : "var(--pv-chart-4)"} />
                  <text x={x + 14} y={71} textAnchor="middle" className="pv-chart-lbl">{b.label}</text>
                </g>
              );
            })}
          </svg>
        </div>

        <table className="pv-table">
          <caption className="sr-only">{mode === "light" ? "Light" : "Dark"} theme colors</caption>
          <thead>
            <tr>
              <th scope="col">Token</th>
              <th scope="col">Hex</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td><i className="pv-dot" style={{ background: "var(--pv-accent)" }} />Accent</td>
              <td><code>{tokens.accent}</code></td>
            </tr>
            <tr>
              <td><i className="pv-dot" style={{ background: "var(--pv-surface-2)" }} />Surface</td>
              <td><code>{tokens.surface2}</code></td>
            </tr>
            <tr>
              <td><i className="pv-dot" style={{ background: "var(--pv-ink)" }} />Ink</td>
              <td><code>{tokens.ink}</code></td>
            </tr>
          </tbody>
        </table>
      </div>
    </article>
  );
}

export default function ThemePreview(props: {
  ramp: Ramp;
  cvd: CvdType;
  severity: number;
  onCvd: (c: CvdType) => void;
  onSeverity: (s: number) => void;
}) {
  const { ramp, cvd, severity, onCvd, onSeverity } = props;
  const sevId = useId();

  const pair = useMemo(
    () => buildThemeTokens(ramp, cvd, severity),
    [ramp, cvd, severity],
  );

  const meta = CVD_META[cvd];

  return (
    <section className="panel preview-panel" aria-labelledby="preview-title">
      <header className="panel-head">
        <h2 id="preview-title">Editorial theme preview</h2>
        <span className="panel-note">
          {cvd === "none"
            ? "Light & dark · live CSS variables"
            : `Simulated: ${meta.shortLabel} ${Math.round(severity * 100)}%`}
        </span>
      </header>

      <div className="cvd-toolbar" role="group" aria-label="Color vision deficiency simulation">
        <div className="cvd-pills" role="group" aria-label="Vision simulation mode">
          {CVD_TYPES.map((t) => (
            <button
              key={t}
              type="button"
              className={`cvd-pill ${cvd === t ? "is-active" : ""}`}
              aria-pressed={cvd === t}
              onClick={() => onCvd(t)}
            >
              {CVD_META[t].shortLabel}
            </button>
          ))}
        </div>

        {cvd !== "none" && (
          <div className="cvd-severity">
            <label htmlFor={sevId}>Severity</label>
            <input
              id={sevId}
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={severity}
              aria-valuetext={`${Math.round(severity * 100)} percent`}
              onChange={(e) => onSeverity(Number(e.target.value))}
            />
            <output htmlFor={sevId}>{Math.round(severity * 100)}%</output>
          </div>
        )}
      </div>

      <p className="cvd-caption">
        <strong>{meta.label}</strong> ({meta.cone}) — {meta.note}.
        {cvd !== "none" && " Press C to cycle or 0 to reset."}
      </p>

      <div className="specimen-grid">
        <Specimen mode="light" tokens={pair.light} hue={ramp.hue} cvd={cvd} />
        <Specimen mode="dark" tokens={pair.dark} hue={ramp.hue} cvd={cvd} />
      </div>
    </section>
  );
}
