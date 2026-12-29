import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent } from "react";
import {
  EXPORT_FORMATS,
  buildExportTokens,
  isValidPrefix,
  serializeTokens,
  type ExportFormat,
  type ExportTheme,
} from "../engine/export";
import type { Ramp } from "../engine/palette";
import { wcagContrast } from "../engine/contrast";
import { parseHex } from "../engine/color";

const THEMES: readonly { id: ExportTheme; label: string }[] = [
  { id: "both", label: "Light + dark" },
  { id: "light", label: "Light" },
  { id: "dark", label: "Dark" },
];

async function copyText(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fall through to the legacy copy path when permission is denied.
  }
  const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null;
  const area = document.createElement("textarea");
  area.value = text;
  area.setAttribute("readonly", "");
  area.className = "sr-only";
  document.body.appendChild(area);
  area.select();
  let ok = false;
  try {
    ok = document.execCommand("copy");
  } catch {
    ok = false;
  }
  area.remove();
  previous?.focus({ preventScroll: true });
  return ok;
}

export default function ExportPanel({ ramp }: { ramp: Ramp }) {
  const id = useId();
  const [format, setFormat] = useState<ExportFormat>("css");
  const [theme, setTheme] = useState<ExportTheme>("both");
  const [prefix, setPrefix] = useState("brand");
  const [expanded, setExpanded] = useState(false);
  const [status, setStatus] = useState<{ text: string; kind: "ok" | "error"; n: number }>({ text: "", kind: "ok", n: 0 });

  const codeRef = useRef<HTMLPreElement>(null);
  const tabRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const request = useRef(0);

  const valid = isValidPrefix(prefix);
  const result = useMemo(() => {
    try {
      return { tokens: buildExportTokens(ramp), error: null };
    } catch (e) {
      return { tokens: null, error: e instanceof Error ? e.message : "Unable to export this palette." };
    }
  }, [ramp]);

  const exported = useMemo(
    () => result.tokens && valid ? serializeTokens(result.tokens, { format, theme, prefix }) : null,
    [result, valid, format, theme, prefix],
  );

  const content = exported?.content ?? "";
  useEffect(() => {
    request.current += 1;
    setStatus((s) => (s.text ? { ...s, text: "", kind: "ok" } : s));
  }, [content]);

  const announce = (text: string, kind: "ok" | "error" = "ok") =>
    setStatus((s) => ({ text, kind, n: s.n + 1 }));

  const onCopy = async () => {
    if (!exported) return;
    const current = ++request.current;
    const ok = await copyText(exported.content);
    if (current !== request.current) return;
    if (ok) {
      announce(`Copied ${exported.filename} to the clipboard.`);
    } else {
      setExpanded(true);
      announce("Copy failed. The code is available for manual copying; select it and press Ctrl+C or Command+C.", "error");
    }
  };

  const onDownload = () => {
    if (!exported) return;
    try {
      const url = URL.createObjectURL(new Blob([exported.content], { type: `${exported.mime};charset=utf-8` }));
      const a = document.createElement("a");
      a.href = url;
      a.download = exported.filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      announce(`Download started: ${exported.filename}.`);
    } catch {
      announce("Download failed. Copy the code instead.", "error");
    }
  };

  const onTabKey = (e: KeyboardEvent<HTMLButtonElement>, index: number) => {
    if (e.altKey || e.ctrlKey || e.metaKey) return;
    let next = index;
    const last = EXPORT_FORMATS.length - 1;
    if (e.key === "ArrowDown" || e.key === "ArrowRight") next = index === last ? 0 : index + 1;
    else if (e.key === "ArrowUp" || e.key === "ArrowLeft") next = index === 0 ? last : index - 1;
    else if (e.key === "Home") next = 0;
    else if (e.key === "End") next = last;
    else return;
    e.preventDefault();
    setFormat(EXPORT_FORMATS[next]!.id);
    tabRefs.current[next]?.focus();
  };

  const lines = content ? content.replace(/\n$/, "").split("\n") : [];
  const bytes = new TextEncoder().encode(content).length;

  const usage = !valid
    ? ""
    : format === "tailwind-json"
      ? `text-${prefix}-ink bg-${prefix}-bg`
      : format === "tailwind-v4"
        ? `bg-${prefix}-600`
        : `var(--${prefix}-600)`;

  const previewModes = theme === "both" ? (["light", "dark"] as const) : ([theme] as const);

  return (
    <section className="panel export" id="export" tabIndex={-1} aria-labelledby={`${id}-title`}>
      <header className="panel-head">
        <div>
          <p className="export-kicker">From studio to stylesheet</p>
          <h2 id={`${id}-title`}>Take the palette with you.</h2>
        </div>
        <span className="panel-note">
          {result.tokens ? `${result.tokens.light.length} tokens per theme` : "Export unavailable"}
        </span>
      </header>
      <p className="panel-desc">
        Export the eleven-step ramp and both semantic themes in OKLCH, with sRGB hex for older browsers.
        Exports always use the original palette, independent of the vision simulation.
      </p>

      <div className="export-grid">
        <div className="export-controls">
          <div className="export-label" id={`${id}-formats`}>Format</div>
          <div className="export-tabs" role="tablist" aria-labelledby={`${id}-formats`}>
            {EXPORT_FORMATS.map((f, i) => (
              <button
                key={f.id}
                ref={(el) => { tabRefs.current[i] = el; }}
                type="button"
                role="tab"
                id={`${id}-tab-${f.id}`}
                aria-selected={format === f.id}
                aria-controls={`${id}-panel`}
                tabIndex={format === f.id ? 0 : -1}
                className="export-tab"
                onClick={() => setFormat(f.id)}
                onKeyDown={(e) => onTabKey(e, i)}
              >
                <span className="export-tab-index" aria-hidden="true">0{i + 1}</span>
                <span>
                  <span className="export-tab-title">{f.short}</span>
                  <span className="export-tab-note">{f.note}</span>
                </span>
              </button>
            ))}
          </div>

          <fieldset className="export-themes">
            <legend className="export-label">Theme</legend>
            <div className="export-theme-options">
              {THEMES.map((t) => (
                <label key={t.id} className="export-theme">
                  <input
                    type="radio"
                    name={`${id}-theme`}
                    value={t.id}
                    checked={theme === t.id}
                    onChange={() => setTheme(t.id)}
                  />
                  <span>{t.label}</span>
                </label>
              ))}
            </div>
          </fieldset>

          <div className="export-prefix">
            <label className="export-label" htmlFor={`${id}-prefix`}>Token prefix</label>
            <div className="export-prefix-input">
              <span aria-hidden="true">--</span>
              <input
                id={`${id}-prefix`}
                type="text"
                value={prefix}
                maxLength={24}
                spellCheck={false}
                autoCapitalize="none"
                autoComplete="off"
                aria-invalid={!valid}
                aria-describedby={`${id}-prefix-help`}
                onChange={(e) => setPrefix(e.target.value)}
              />
            </div>
            <p id={`${id}-prefix-help`} className={valid ? "export-help" : "export-help export-error"}>
              {valid
                ? <>Use <code>{usage}</code></>
                : "Start with a lowercase letter. Use lowercase letters, numbers and single inner hyphens."}
            </p>
          </div>

          {result.tokens && (
            <div className="export-samples" aria-label="Semantic theme samples" role="group">
              {previewModes.map((mode) => {
                const ts = result.tokens![mode];
                const get = (name: string) => ts.find((t) => t.name === name)!.hex;
                const ink = get("ink");
                const bg = get("bg");
                const ratio = wcagContrast(parseHex(ink)!.rgb, parseHex(bg)!.rgb);
                return (
                  <div className="export-sample" key={mode} style={{ background: bg, color: ink, borderColor: get("border") }}>
                    <span className="export-sample-aa" aria-hidden="true">Aa</span>
                    <span className="export-sample-meta">
                      <strong>{mode === "light" ? "Light" : "Dark"}</strong>
                      <span>{ratio.toFixed(1)}:1</span>
                    </span>
                    <span className="export-sample-dot" style={{ background: get("accent") }} aria-hidden="true" />
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div
          className="export-sheet"
          role="tabpanel"
          id={`${id}-panel`}
          aria-labelledby={`${id}-tab-${format}`}
        >
          <div className="export-spectrum" aria-hidden="true">
            {(result.tokens?.light ?? []).filter((t) => t.group === "ramp").map((t) => (
              <span key={t.name} style={{ background: t.hex }} />
            ))}
          </div>
          <div className="export-sheet-bar">
            <span className="export-filename">{exported?.filename ?? "No export"}</span>
            <div className="export-actions">
              <button type="button" className="export-btn" onClick={onCopy} disabled={!exported}>
                Copy
                <span className="sr-only"> exported tokens</span>
              </button>
              <button type="button" className="export-btn export-btn-primary" onClick={onDownload} disabled={!exported}>
                <span aria-hidden="true">↓</span> Download
                <span className="sr-only"> {exported?.filename ?? "exported tokens"}</span>
              </button>
            </div>
          </div>
          <pre
            ref={codeRef}
            className={`export-code ${expanded ? "is-expanded" : ""}`}
            tabIndex={0}
            role="region"
            aria-label="Exported token code"
          ><code>{exported ? content : result.error ?? "Enter a valid token prefix to generate the export."}</code></pre>
          <div className="export-sheet-foot">
            <span>{exported ? `${lines.length} lines · ${bytes.toLocaleString("en-US")} bytes` : "—"}</span>
            <div className="export-sheet-tools">
              {status.kind === "error" && status.text && (
                <button
                  type="button"
                  onClick={() => {
                    const range = document.createRange();
                    if (!codeRef.current) return;
                    range.selectNodeContents(codeRef.current);
                    const selection = window.getSelection();
                    selection?.removeAllRanges();
                    selection?.addRange(range);
                    codeRef.current.focus();
                  }}
                >Select code</button>
              )}
              <button type="button" aria-expanded={expanded} aria-controls={`${id}-panel`} onClick={() => setExpanded((v) => !v)}>
                {expanded ? "Collapse sheet" : "Enlarge sheet"}
              </button>
            </div>
          </div>
          <p
            className={`export-status ${status.kind === "error" ? "is-error" : ""}`}
          >
            <span role="status" aria-live="polite" aria-atomic="true">
              <span key={status.n}>{status.text}</span>
            </span>
            {!status.text && <span>{theme === "both" && format !== "tailwind-json"
              ? "Follows system preference; class or data-theme overrides."
              : "Ready to copy or download."}</span>}
          </p>
        </div>
      </div>
    </section>
  );
}
