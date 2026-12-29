import { useRef, useState, type KeyboardEvent } from "react";
import { wcagContrast } from "../engine/contrast";
import { parseHex } from "../engine/color";
import { formatHex, formatOklch } from "../engine/color";
import { wcagLevel } from "../engine/contrast";
import { CVD_META, simulateCvd, type CvdType } from "../engine/cvd";
import type { Ramp } from "../engine/palette";

const fmtRatio = (r: number) => `${r.toFixed(2)}:1`;
const fmtLc = (lc: number) => (Math.abs(lc) < 0.05 ? "0.0" : lc.toFixed(1));

/** Pick the swatch label color with the higher measured WCAG contrast. */
function readableInk(hex: string): string {
  const bg = parseHex(hex)!.rgb;
  return wcagContrast(parseHex("#000000")!.rgb, bg) >= wcagContrast(parseHex("#ffffff")!.rgb, bg)
    ? "#000000"
    : "#ffffff";
}

export default function RampStrip(props: {
  ramp: Ramp;
  nearest: number;
  cvd?: CvdType;
  severity?: number;
}) {
  const { ramp, nearest, cvd = "none", severity = 1 } = props;
  const [selected, setSelected] = useState<number | null>(null);
  const [hovered, setHovered] = useState<number | null>(null);
  const buttons = useRef<(HTMLButtonElement | null)[]>([]);

  const active = selected ?? nearest;
  const inspected = hovered ?? active;
  const c = ramp.colors[active]!;
  const h = ramp.colors[inspected]!;
  const white = wcagLevel(c.wcagOnWhite);
  const black = wcagLevel(c.wcagOnBlack);

  const cvdActive = cvd !== "none" && severity > 0;
  const hSimHex = cvdActive ? formatHex(simulateCvd(h.rgb, cvd, severity)) : null;

  return (
    <section className="panel ramp" aria-labelledby="ramp-title">
      <header className="panel-head">
        <h2 id="ramp-title">Tonal ramp</h2>
        <span className="panel-note">11 steps · hue {ramp.peakChroma < 1e-6 ? "undefined" : ramp.hue.toFixed(1) + "°"} · peak C {ramp.peakChroma.toFixed(3)}</span>
      </header>

      {/* Live hover / focus inspector */}
      <div className={`inspector-bar ${hovered !== null ? "is-hovering" : ""}`}>
        <div className="inspector-chips">
          <span className="inspector-chip" style={{ background: h.hex }} aria-hidden="true" />
          {hSimHex && (
            <span className="inspector-chip" style={{ background: hSimHex }} aria-hidden="true" />
          )}
        </div>
        <span className="inspector-step">
          {hovered !== null ? "Hover" : "Pinned"} <strong>{h.step}</strong>
        </span>
        <code className="inspector-val">{h.hex}{hSimHex ? ` → ${hSimHex}` : ""}</code>
        <code className="inspector-val">
          L {h.oklch.L.toFixed(3)} · C {h.oklch.C.toFixed(3)} · h {h.oklch.C < 1e-6 ? "undefined" : h.oklch.h.toFixed(1) + "°"}
        </code>
        <span className="inspector-contrast">
          W <strong>{h.wcagOnWhite.toFixed(1)}:1</strong> · B <strong>{h.wcagOnBlack.toFixed(1)}:1</strong> · Lc {fmtLc(h.apcaOnWhite)}/{fmtLc(h.apcaOnBlack)}
        </span>
      </div>

      <div
        className="ramp-strip"
        role="toolbar"
        aria-label="Ramp steps"
        aria-describedby="ramp-keyboard-help"
        onMouseLeave={() => setHovered(null)}
      >
        {ramp.colors.map((s, i) => {
          const simHex = cvdActive ? formatHex(simulateCvd(s.rgb, cvd, severity)) : null;
          const label = `Step ${s.step}, ${s.hex}, ${s.mapped ? "gamut mapped" : "in gamut"}, WCAG on white ${s.wcagOnWhite.toFixed(1)}, on black ${s.wcagOnBlack.toFixed(1)}`;
          return (
            <button
              key={s.step}
              ref={(el) => { buttons.current[i] = el; }}
              type="button"
              tabIndex={i === active ? 0 : -1}
              onKeyDown={(e: KeyboardEvent<HTMLButtonElement>) => {
                if (e.altKey || e.ctrlKey || e.metaKey) return;
                const last = ramp.colors.length - 1;
                let next: number;
                switch (e.key) {
                  case "ArrowRight":
                  case "ArrowDown": next = Math.min(last, i + 1); break;
                  case "ArrowLeft":
                  case "ArrowUp": next = Math.max(0, i - 1); break;
                  case "Home": next = 0; break;
                  case "End": next = last; break;
                  default: return;
                }
                e.preventDefault();
                setSelected(next);
                buttons.current[next]?.focus();
              }}
              className={`swatch ${i === active ? "is-active" : ""} ${i === hovered ? "is-hovered" : ""}`}
              style={{ background: s.hex, color: readableInk(s.hex) }}
              aria-pressed={i === active}
              aria-label={label}
              onClick={() => setSelected(i)}
              onMouseEnter={() => setHovered(i)}
              onFocus={() => {
                setSelected(i);
                setHovered(null);
              }}
              onBlur={() => setHovered(null)}
            >
              <span className="swatch-step">{s.step}</span>
              <span className="swatch-hex">{s.hex}</span>
              <span className={`swatch-flag ${s.mapped ? "is-out" : "is-in"}`} aria-hidden="true">
                {s.mapped ? "mapped" : "in gamut"}
              </span>
              {i === nearest && <span className="swatch-seed" aria-hidden="true">seed L</span>}
              {simHex && (
                <span
                  className="swatch-cvd-band"
                  style={{ background: simHex }}
                  title={`${CVD_META[cvd].shortLabel}: ${simHex}`}
                  aria-hidden="true"
                />
              )}
            </button>
          );
        })}
      </div>

      <p id="ramp-keyboard-help" className="sr-only">Use arrow keys, Home or End to inspect ramp steps.</p>
      <div className="legend" aria-hidden="true">
        <span><i className="dot in" /> in sRGB as requested</span>
        <span><i className="dot out" /> requested chroma exceeded sRGB, mapped with CSS Color 4</span>
        {cvdActive && <span><i className="dot sim" /> bottom band shows {CVD_META[cvd].shortLabel} {Math.round(severity * 100)}%</span>}
      </div>

      <div className="readout">
        <div className="readout-color">
          <span className="readout-chip" style={{ background: c.hex }} aria-hidden="true" />
          <div>
            <p className="readout-title">Step {c.step}</p>
            <p className="readout-sub"><code>{c.hex}</code> · <code>{formatOklch(c.oklch)}</code></p>
            <p className="readout-sub">
              {c.mapped
                ? `Mapped: requested C ${c.requested.C.toFixed(3)}, ΔE OK ${c.mapDeltaE.toFixed(4)}`
                : `In gamut: ${(c.gamutUsage * 100).toFixed(0)}% of the chroma available here`}
            </p>
          </div>
        </div>
        <dl className="metrics">
          <div className="metric">
            <dt>On white · WCAG</dt>
            <dd><b>{fmtRatio(c.wcagOnWhite)}</b><span>{white.normal === "fail" ? (white.large === "fail" ? "fails AA" : "AA large text") : white.normal}</span></dd>
          </div>
          <div className="metric">
            <dt>On white · APCA</dt>
            <dd><b>Lc {fmtLc(c.apcaOnWhite)}</b><span>dark on light</span></dd>
          </div>
          <div className="metric">
            <dt>On black · WCAG</dt>
            <dd><b>{fmtRatio(c.wcagOnBlack)}</b><span>{black.normal === "fail" ? (black.large === "fail" ? "fails AA" : "AA large text") : black.normal}</span></dd>
          </div>
          <div className="metric">
            <dt>On black · APCA</dt>
            <dd><b>Lc {fmtLc(c.apcaOnBlack)}</b><span>light on dark</span></dd>
          </div>
        </dl>
      </div>

      <div className="table-wrap" role="region" aria-label="Ramp step values" tabIndex={0}>
        <table className="steps-table">
          <caption>Every step against white and black</caption>
          <thead>
            <tr>
              <th scope="col">Step</th>
              <th scope="col">Hex</th>
              <th scope="col">L</th>
              <th scope="col">C</th>
              <th scope="col">Gamut</th>
              <th scope="col">WCAG / white</th>
              <th scope="col">APCA / white</th>
              <th scope="col">WCAG / black</th>
              <th scope="col">APCA / black</th>
            </tr>
          </thead>
          <tbody>
            {ramp.colors.map((s, i) => (
              <tr key={s.step} className={i === active ? "is-active" : ""}>
                <th scope="row"><span className="mini-chip" style={{ background: s.hex }} aria-hidden="true" />{s.step}</th>
                <td><code>{s.hex}</code></td>
                <td>{s.oklch.L.toFixed(3)}</td>
                <td>{s.oklch.C.toFixed(3)}</td>
                <td>{s.mapped ? `mapped ΔE ${s.mapDeltaE.toFixed(3)}` : "in gamut"}</td>
                <td>{fmtRatio(s.wcagOnWhite)}</td>
                <td>{fmtLc(s.apcaOnWhite)}</td>
                <td>{fmtRatio(s.wcagOnBlack)}</td>
                <td>{fmtLc(s.apcaOnBlack)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
