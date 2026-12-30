import { useMemo, useState } from "react";
import type { OKLCH } from "../engine/color";
import type { CvdType } from "../engine/cvd";
import {
  buildShowcase, COLLECTIONS, findGalleryPreset, GALLERY, HARMONY_META, presetSeed,
  type Collection, type GalleryPreset, type Harmony,
} from "../engine/showcase";
import Poster from "./Poster";

export default function PaletteGallery(props: {
  seed: OKLCH;
  harmony: Harmony;
  cvd: CvdType;
  severity: number;
  poster: "light" | "dark";
  onSelect: (preset: GalleryPreset) => void;
}) {
  const { seed, harmony, cvd, severity, poster } = props;
  const [collection, setCollection] = useState<Collection | "All">("All");
  const [query, setQuery] = useState("");
  const [compareId, setCompareId] = useState<string | null>(null);

  const cards = useMemo(() => GALLERY.map((p) => ({
    preset: p,
    showcase: buildShowcase(presetSeed(p), p.harmony, poster, cvd, severity),
  })), [poster, cvd, severity]);

  const current = useMemo(() => buildShowcase(seed, harmony, poster, cvd, severity), [seed, harmony, poster, cvd, severity]);
  const active = findGalleryPreset(seed, harmony);
  const comparison = cards.find((c) => c.preset.id === compareId);
  const q = query.trim().toLowerCase();
  const visible = cards.filter(({ preset: p }) =>
    (collection === "All" || p.collection === collection) &&
    (!q || [p.name, p.collection, p.description, p.hex, HARMONY_META[p.harmony].label].join(" ").toLowerCase().includes(q)),
  );

  return (
    <section className="gallery" id="gallery" tabIndex={-1} aria-labelledby="gallery-title">
      <div className="gallery-head">
        <div>
          <p className="kicker">Curated starting points</p>
          <h2 id="gallery-title">Find your palette.</h2>
          <p>Load a collection into the studio, or compare it with the colors you are working on.</p>
        </div>
        <div className="gallery-search">
          <label htmlFor="gallery-search">Search palettes</label>
          <input id="gallery-search" type="search" value={query} placeholder="Name, hex or harmony…" onChange={(e) => setQuery(e.target.value)} />
        </div>
      </div>
      <div className="gallery-filters">
        <div className="sc-segments" role="group" aria-label="Filter by collection">
          {(["All", ...COLLECTIONS] as const).map((c) => (
            <button key={c} type="button" aria-pressed={collection === c} onClick={() => setCollection(c)}>{c}</button>
          ))}
        </div>
        <span className="gallery-count" role="status">{visible.length} of {GALLERY.length} palettes</span>
      </div>

      {comparison && (
        <div className="gallery-compare" role="region" aria-label="Palette comparison">
          <div className="gallery-compare-head">
            <h3>Compare palettes</h3>
            <div className="sc-inline">
              <button type="button" className="sc-btn" onClick={() => props.onSelect(comparison.preset)}>Use {comparison.preset.name}</button>
              <button type="button" className="sc-linkbtn" onClick={() => setCompareId(null)}>Close comparison</button>
            </div>
          </div>
          <div className="gallery-compare-grid">
            {[
              { label: "Current palette", s: current },
              { label: comparison.preset.name, s: comparison.showcase },
            ].map(({ label, s }, row) => (
              <div key={row}>
                <p className="compare-label">{label} <span>{HARMONY_META[s.harmony].label}</span></p>
                <div className="compare-strip">
                  {s.colors.map((c, i) => (
                    <div key={i} style={{ background: c.hex, color: c.ink }}>
                      <strong>{c.hex}</strong>
                      <span>WCAG {c.contrast.toFixed(2)}:1</span>
                      <span>APCA {Math.abs(c.apca).toFixed(0)} Lc</span>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
          <p className="sc-hint">Contrast and absolute APCA values use black or white text, whichever gives the higher WCAG ratio.</p>
        </div>
      )}

      {visible.length > 0 ? (
        <ul className="gallery-grid">
          {visible.map(({ preset: p, showcase: s }) => {
            const selected = active?.id === p.id;
            return (
              <li key={p.id} className={"gallery-card" + (selected ? " is-selected" : "")}>
                <button type="button" className="gallery-select" aria-pressed={selected} onClick={() => props.onSelect(p)}>
                  <span className="gallery-image"><Poster showcase={s} title={p.name} miniature /></span>
                  <span className="gallery-info">
                    <span className="gallery-meta"><span>{p.collection}</span><span>{selected ? "✓ Selected" : HARMONY_META[p.harmony].label}</span></span>
                    <span className="gallery-name">{p.name}</span>
                    <span className="gallery-description">{p.description}</span>
                  </span>
                </button>
                <div className="gallery-card-foot">
                  <span className="gallery-dots" aria-hidden="true">{s.colors.map((c, i) => <span key={i} style={{ background: c.hex }} />)}</span>
                  <button type="button" className="sc-linkbtn" aria-pressed={compareId === p.id} aria-label={"Compare " + p.name} onClick={() => setCompareId(compareId === p.id ? null : p.id)}>Compare</button>
                </div>
              </li>
            );
          })}
        </ul>
      ) : (
        <div className="gallery-empty">
          <p>No palettes match your search.</p>
          <button type="button" className="sc-btn" onClick={() => { setQuery(""); setCollection("All"); }}>Clear filters</button>
        </div>
      )}
    </section>
  );
}
