/**
 * palette-studio benchmark suite. Prints measured numbers from this machine.
 * Run: npm run bench
 */
import { execSync } from "node:child_process";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { gzipSync } from "node:zlib";
import { cpus, platform, release } from "node:os";
import { join } from "node:path";
import {
  formatHex,
  oklabToSrgb,
  oklchToSrgb,
  parseHex,
  p3ToSrgb,
  srgbToOklab,
  srgbToOklch,
  srgbToP3,
  type RGB,
} from "../src/engine/color";
import { apcaContrast, wcagContrast } from "../src/engine/contrast";
import { gamutMapOklch, inGamutOklch } from "../src/engine/gamut";
import { simulateCvd } from "../src/engine/cvd";
import { contrastMatrix, generateRamp } from "../src/engine/palette";
import { buildThemeTokens } from "../src/engine/theme";
import { buildExportTokens, exportTokens, serializeTokens, EXPORT_FORMATS } from "../src/engine/export";
import { deltaEOK, oklchToOklab } from "../src/engine/color";
import { parseOklch } from "../src/engine/parse";

const out: string[] = [];
const log = (s = "") => {
  out.push(s);
  console.log(s);
};

log("# palette-studio benchmarks");
log();
log(`Runtime: Node ${process.version}, ${platform()} ${release()}, CPU: ${cpus()[0]?.model ?? "unknown"} (${cpus().length} logical cores)`);
log();

// Deterministic pseudo-random colors (mulberry32) so runs are comparable.
function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const rand = mulberry32(20261227);
const SAMPLE = 4096;
const colors: RGB[] = Array.from({ length: SAMPLE }, () => ({ r: rand(), g: rand(), b: rand() }));
const oklchs = colors.map(srgbToOklch);
// Out-of-gamut OKLCH samples: high chroma at random lightness and hue.
const wild = Array.from({ length: SAMPLE }, () => ({ L: 0.05 + 0.9 * rand(), C: 0.2 + 0.25 * rand(), h: 360 * rand() }));

let sink = 0;

function measure(name: string, iterations: number, fn: (i: number) => number) {
  for (let i = 0; i < Math.min(iterations, 200_000); i++) sink += fn(i);
  // Median of 5 timed runs.
  const rates: number[] = [];
  for (let run = 0; run < 5; run++) {
    const t0 = process.hrtime.bigint();
    for (let i = 0; i < iterations; i++) sink += fn(i);
    const t1 = process.hrtime.bigint();
    rates.push(iterations / (Number(t1 - t0) / 1e9));
  }
  rates.sort((a, b) => a - b);
  const ops = rates[2]!;
  log(`| ${name} | ${Math.round(ops).toLocaleString("en-US")} | ${(1e9 / ops).toFixed(1)} |`);
}

log("## Conversion and contrast throughput");
log();
log("Median of 5 runs. Inputs cycle through 4,096 deterministic random colors.");
log();
log("| operation | ops/sec | ns/op |");
log("|---|---|---|");
const N = 2_000_000;
measure("sRGB -> OKLab", N, (i) => srgbToOklab(colors[i % SAMPLE]!).L);
measure("OKLab -> sRGB", N, (i) => oklabToSrgb(srgbToOklab(colors[i % SAMPLE]!)).r);
measure("sRGB -> OKLCH", N, (i) => srgbToOklch(colors[i % SAMPLE]!).h);
measure("OKLCH -> sRGB", N, (i) => oklchToSrgb(oklchs[i % SAMPLE]!).g);
measure("sRGB -> Display P3", N, (i) => srgbToP3(colors[i % SAMPLE]!).r);
measure("Display P3 -> sRGB", N, (i) => p3ToSrgb(colors[i % SAMPLE]!).b);
measure("gamut check (OKLCH, sRGB)", N, (i) => (inGamutOklch(oklchs[i % SAMPLE]!) ? 1 : 0));
measure("WCAG contrast ratio", N, (i) => wcagContrast(colors[i % SAMPLE]!, colors[(i + 1) % SAMPLE]!));
measure("APCA Lc", N, (i) => apcaContrast(colors[i % SAMPLE]!, colors[(i + 1) % SAMPLE]!));
measure("parseHex + formatHex", N, (i) => formatHex(parseHex(formatHex(colors[i % SAMPLE]!))!.rgb).length);

log();
log("## Gamut mapping and palette throughput");
log();
log("| operation | ops/sec | ns/op |");
log("|---|---|---|");
const outOfGamut = wild.filter((c) => !inGamutOklch(c));
measure(`CSS Color 4 gamut map, sRGB (${outOfGamut.length}/${SAMPLE} samples out of gamut)`, 500_000, (i) => gamutMapOklch(wild[i % SAMPLE]!).oklch.C);
measure("CSS Color 4 gamut map, Display P3", 500_000, (i) => gamutMapOklch(wild[i % SAMPLE]!, "display-p3").oklch.C);
measure("11-step ramp (generateRamp)", 100_000, (i) => generateRamp(oklchs[i % SAMPLE]!).colors[5]!.oklch.L);
const ramps = oklchs.slice(0, 256).map((c) => generateRamp(c));
measure("11 x 11 contrast matrix (WCAG + APCA)", 50_000, (i) => contrastMatrix(ramps[i % ramps.length]!)[0]![10]!.wcag);

log();
log("## CVD simulation and theme token throughput");
log();
log("| operation | ops/sec | ns/op |");
log("|---|---|---|");
measure("simulateCvd (protan, severity 1.0)", N, (i) => simulateCvd(colors[i % SAMPLE]!, "protan", 1).r);
measure("simulateCvd (deutan, interpolated 0.65)", N, (i) => simulateCvd(colors[i % SAMPLE]!, "deutan", 0.65).g);
measure("simulateCvd (tritan, severity 1.0)", N, (i) => simulateCvd(colors[i % SAMPLE]!, "tritan", 1).b);
measure("simulateCvd (achromatopsia, severity 1.0)", N, (i) => simulateCvd(colors[i % SAMPLE]!, "achromatopsia", 1).r);
measure("buildThemeTokens (light + dark, normal)", 10_000, (i) => buildThemeTokens(ramps[i % ramps.length]!, "none", 1).light.bodyContrast);
measure("buildThemeTokens (light + dark, deutan 1.0)", 10_000, (i) => buildThemeTokens(ramps[i % ramps.length]!, "deutan", 1).dark.accentContrast);

let totalIterations = 0;
let mapped = 0;
for (const c of wild) {
  const m = gamutMapOklch(c);
  totalIterations += m.iterations;
  if (!m.wasInGamut) mapped++;
}
log();
log(`Mean binary-search iterations per gamut map over the ${SAMPLE} high-chroma samples: ${(totalIterations / SAMPLE).toFixed(2)} (${mapped} were out of gamut).`);

// Round-trip error
log();
log("## Round-trip error");
log();
log("Maximum absolute channel error over all 16,777,216 sRGB colors (every 8-bit triple), measured on gamma-encoded channels in [0, 1].");
log();
log("| round trip | max channel error | in 8-bit levels |");
log("|---|---|---|");
let maxLab = 0;
let maxLch = 0;
let maxP3 = 0;
let maxHex = 0;
for (let r = 0; r < 256; r++) {
  for (let g = 0; g < 256; g++) {
    for (let b = 0; b < 256; b++) {
      const c = { r: r / 255, g: g / 255, b: b / 255 };
      const lab = srgbToOklab(c);
      const backLab = oklabToSrgb(lab);
      maxLab = Math.max(maxLab, Math.abs(backLab.r - c.r), Math.abs(backLab.g - c.g), Math.abs(backLab.b - c.b));
      const backLch = oklchToSrgb(srgbToOklch(c));
      maxLch = Math.max(maxLch, Math.abs(backLch.r - c.r), Math.abs(backLch.g - c.g), Math.abs(backLch.b - c.b));
      const backP3 = p3ToSrgb(srgbToP3(c));
      maxP3 = Math.max(maxP3, Math.abs(backP3.r - c.r), Math.abs(backP3.g - c.g), Math.abs(backP3.b - c.b));
      const backHex = parseHex(formatHex(c))!.rgb;
      maxHex = Math.max(maxHex, Math.abs(backHex.r - c.r), Math.abs(backHex.g - c.g), Math.abs(backHex.b - c.b));
    }
  }
}
const row = (name: string, e: number) => log(`| ${name} | ${e.toExponential(3)} | ${(e * 255).toExponential(3)} |`);
row("sRGB -> OKLab -> sRGB", maxLab);
row("sRGB -> OKLCH -> sRGB", maxLch);
row("sRGB -> Display P3 -> sRGB", maxP3);
row("sRGB -> hex -> sRGB", maxHex);

// Gamut mapping quality
log();
log("## Gamut mapping behaviour");
log();
{
  let maxDL = 0;
  let sumDE = 0;
  let maxDE = 0;
  let n = 0;
  let outside = 0;
  for (const c of wild) {
    const m = gamutMapOklch(c);
    if (m.wasInGamut) continue;
    n++;
    maxDL = Math.max(maxDL, Math.abs(m.oklch.L - c.L));
    sumDE += m.deltaE;
    maxDE = Math.max(maxDE, m.deltaE);
    if (!inGamutOklch(m.oklch, "srgb", 1e-6)) outside++;
  }
  log(`Of ${SAMPLE} high-chroma OKLCH samples, ${n} were outside sRGB. After mapping, ${outside} results were still outside sRGB (tolerance 1e-6).`);
  log(`Lightness change from mapping: max |ΔL| ${maxDL.toFixed(4)}. deltaEOK from the requested color: mean ${(sumDE / n).toFixed(4)}, max ${maxDE.toFixed(4)}.`);
}

// Token export
log();
log("## Token export throughput");
log();
log("| operation | ops/sec | ns/op |");
log("|---|---|---|");
const exportSets = ramps.slice(0, 32).map(buildExportTokens);
for (const f of EXPORT_FORMATS) {
  measure("exportTokens, " + f.label + " (light + dark, from ramp)", 500, (i) =>
    exportTokens(ramps[i % exportSets.length]!, { format: f.id, theme: "both" }).content.length);
  measure("serializeTokens, " + f.label + " (light + dark, prepared tokens)", 2_000, (i) =>
    serializeTokens(exportSets[i % exportSets.length]!, { format: f.id, theme: "both" }).content.length);
}
const parseValues = exportSets.flatMap((s) => [...s.light, ...s.dark].map((t) => t.oklch));
measure("parseOklch (exported value)", 500_000, (i) => parseOklch(parseValues[i % parseValues.length]!)!.L);

{
  let count = 0;
  let index = 0;
  let maxError = 0;
  let exactHex = 0;
  for (let s = 0; s < exportSets.length; s++) {
    const ramp = ramps[s]!;
    for (const [i, c] of [...ramp.colors, ...ramp.colors].entries()) {
      const token = i < ramp.colors.length
        ? exportSets[s]!.light[i]!
        : exportSets[s]!.dark[i - ramp.colors.length]!;
      const back = parseOklch(token.oklch)!;
      maxError = Math.max(maxError, deltaEOK(oklchToOklab(c.oklch), oklchToOklab(back)));
      count++;
    }
    for (const mode of ["light", "dark"] as const) {
      for (const t of exportSets[s]![mode]) {
        const back = parseOklch(t.oklch)!;
        if (formatHex(oklchToSrgb(back)) === t.hex) exactHex++;
        index++;
      }
    }
  }
  log();
  log("Exported OKLCH round trip over " + exportSets.length + " deterministic ramps (light + dark): maximum deltaEOK across " + count + " ramp values " + maxError.toExponential(3) + ". " + exactHex + " of " + index + " parsed token values convert directly back to the exact exported hex.");
}

// Bundle size
log();
log("## Production bundle (vite build)");
log();
execSync("npx vite build", { stdio: "ignore" });
const dir = join("dist", "assets");
log("| file | raw (bytes) | gzip (bytes) |");
log("|---|---|---|");
let rawJs = 0, gzJs = 0, rawCss = 0, gzCss = 0;
for (const f of readdirSync(dir).sort()) {
  const buf = readFileSync(join(dir, f));
  const gz = gzipSync(buf, { level: 9 }).length;
  log(`| ${f} | ${statSync(join(dir, f)).size} | ${gz} |`);
  if (f.endsWith(".js")) { rawJs += buf.length; gzJs += gz; }
  if (f.endsWith(".css")) { rawCss += buf.length; gzCss += gz; }
}
log();
log(`Total JS: ${rawJs} bytes raw, ${gzJs} bytes gzip. Total CSS: ${rawCss} bytes raw, ${gzCss} bytes gzip.`);
if (!Number.isFinite(sink)) console.error("sink", sink);
