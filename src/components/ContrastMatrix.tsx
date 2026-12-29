import { useState } from "react";
import { contrastMatrix, type Ramp } from "../engine/palette";

type Mode = "wcag" | "apca";

export default function ContrastMatrix(props: { ramp: Ramp }) {
  const { ramp } = props;
  const [mode, setMode] = useState<Mode>("wcag");
  const m = contrastMatrix(ramp);

  const cellClass = (wcag: number, apca: number) => {
    if (mode === "wcag") return wcag >= 7 ? "lvl-aaa" : wcag >= 4.5 ? "lvl-aa" : wcag >= 3 ? "lvl-large" : "lvl-fail";
    const a = Math.abs(apca);
    return a >= 75 ? "lvl-aaa" : a >= 60 ? "lvl-aa" : a >= 45 ? "lvl-large" : "lvl-fail";
  };

  return (
    <section className="panel matrix" aria-labelledby="matrix-title">
      <header className="panel-head">
        <h2 id="matrix-title">Contrast matrix</h2>
        <div className="segmented" role="group" aria-label="Contrast metric">
          <button type="button" aria-pressed={mode === "wcag"} onClick={() => setMode("wcag")}>WCAG ratio</button>
          <button type="button" aria-pressed={mode === "apca"} onClick={() => setMode("apca")}>APCA Lc</button>
        </div>
      </header>
      <p className="panel-desc">
        Rows are the text step, columns the background step.
        {mode === "wcag"
          ? " WCAG 2 contrast ratio; the grid is symmetric."
          : " APCA Lc is signed and not symmetric: positive means dark text on a lighter background."}
      </p>
      <div className="table-wrap" role="region" aria-label="Contrast matrix values" tabIndex={0}>
        <table className="matrix-table">
          <caption className="sr-only">{mode === "wcag" ? "WCAG contrast ratios" : "APCA lightness contrast"} between ramp steps</caption>
          <thead>
            <tr>
              <th scope="col"><span className="sr-only">Text step</span><span aria-hidden="true">text ↓ / bg →</span></th>
              {ramp.colors.map((s) => (
                <th key={s.step} scope="col"><span className="mini-chip" style={{ background: s.hex }} aria-hidden="true" />{s.step}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {ramp.colors.map((row, i) => (
              <tr key={row.step}>
                <th scope="row"><span className="mini-chip" style={{ background: row.hex }} aria-hidden="true" />{row.step}</th>
                {ramp.colors.map((col, j) => {
                  const cell = m[i]![j]!;
                  const text = i === j ? "·" : mode === "wcag" ? cell.wcag.toFixed(1) : cell.apca.toFixed(0);
                  const label = i === j
                    ? `Step ${row.step} on itself`
                    : `Step ${row.step} text on step ${col.step}: WCAG ${cell.wcag.toFixed(2)} to 1, APCA Lc ${cell.apca.toFixed(1)}`;
                  return (
                    <td key={col.step} className={i === j ? "diag" : cellClass(cell.wcag, cell.apca)} title={label} aria-label={label}>
                      {text}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <ul className="legend matrix-legend">
        {mode === "wcag" ? (
          <>
            <li><i className="key lvl-aaa" /> AAA ≥ 7</li>
            <li><i className="key lvl-aa" /> AA ≥ 4.5</li>
            <li><i className="key lvl-large" /> large text ≥ 3</li>
            <li><i className="key lvl-fail" /> below 3</li>
          </>
        ) : (
          <>
            <li><i className="key lvl-aaa" /> |Lc| ≥ 75</li>
            <li><i className="key lvl-aa" /> |Lc| ≥ 60</li>
            <li><i className="key lvl-large" /> |Lc| ≥ 45</li>
            <li><i className="key lvl-fail" /> |Lc| &lt; 45</li>
          </>
        )}
      </ul>
    </section>
  );
}
