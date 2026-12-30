/**
 * Day 4 benchmarks: showcase generation, URL sharing and production bundle.
 * Run: npm run bench:day4
 */
import { execSync } from "node:child_process";
import { readdirSync, readFileSync } from "node:fs";
import { gzipSync } from "node:zlib";
import { cpus, platform, release } from "node:os";
import { join } from "node:path";
import { buildShowcase, GALLERY, HARMONIES, harmonyCss, presetSeed } from "../src/engine/showcase";
import { decodeSharedState, encodeSharedState, type SharedState } from "../src/engine/share";

const log = console.log;
log("# Day 4 benchmarks");
log();
log(`Runtime: Node ${process.version}, ${platform()} ${release()}, CPU: ${cpus()[0]?.model ?? "unknown"} (${cpus().length} logical cores)`);
log();

const states: SharedState[] = GALLERY.map((p) => ({
  seed: presetSeed(p), theme: "dark", cvd: "deutan", severity: 0.65,
  harmony: p.harmony, poster: "light",
}));
const encoded = states.map((s) => encodeSharedState(s));
const prepared = states.map((s) => buildShowcase(s.seed, s.harmony));
let sink = 0;

function measure(name: string, iterations: number, fn: (i: number) => number) {
  for (let i = 0; i < Math.min(iterations, 1000); i++) sink += fn(i);
  const rates: number[] = [];
  for (let run = 0; run < 5; run++) {
    const start = process.hrtime.bigint();
    for (let i = 0; i < iterations; i++) sink += fn(i);
    const elapsed = Number(process.hrtime.bigint() - start) / 1e9;
    rates.push(iterations / elapsed);
  }
  rates.sort((a, b) => a - b);
  const median = rates[2]!;
  log(`| ${name} | ${Math.round(median).toLocaleString("en-US")} | ${(1e6 / median).toFixed(3)} |`);
}

log("Median of 5 runs after warmup.");
log();
log("| operation | ops/sec | µs/op |");
log("|---|---:|---:|");
measure("Build showcase (normal vision)", 20000, (i) => {
  const s = states[i % states.length]!;
  return buildShowcase(s.seed, HARMONIES[i % HARMONIES.length]!).colors[0]!.contrast;
});
measure("Build showcase (deuteranopia, 65%)", 20000, (i) => {
  const s = states[i % states.length]!;
  return buildShowcase(s.seed, s.harmony, "dark", "deutan", 0.65).colors[0]!.contrast;
});
measure("Build all 12 gallery palettes", 2000, () => {
  let n = 0;
  for (const s of states) n += buildShowcase(s.seed, s.harmony).colors[0]!.contrast;
  return n;
});
measure("Encode URL state", 100000, (i) => encodeSharedState(states[i % states.length]!).length);
measure("Decode URL state", 100000, (i) => decodeSharedState(encoded[i % encoded.length]!, states[0]!).kind.length);
measure("Serialize harmony CSS", 100000, (i) => {
  return harmonyCss(prepared[i % prepared.length]!).length;
});

log();
log(`Encoded query length across the 12 gallery palettes: ${Math.min(...encoded.map((s) => s.length))} to ${Math.max(...encoded.map((s) => s.length))} characters.`);

log();
log("## Production bundle (vite build)");
log();
execSync("npx vite build", { stdio: "ignore" });
log("| file | raw (bytes) | gzip (bytes) |");
log("|---|---:|---:|");
let rawJs = 0, gzJs = 0, rawCss = 0, gzCss = 0;
for (const f of readdirSync(join("dist", "assets")).sort()) {
  const buf = readFileSync(join("dist", "assets", f));
  const gz = gzipSync(buf, { level: 9 }).length;
  log(`| ${f} | ${buf.length} | ${gz} |`);
  if (f.endsWith(".js")) { rawJs += buf.length; gzJs += gz; }
  if (f.endsWith(".css")) { rawCss += buf.length; gzCss += gz; }
}
log();
log(`Total JS: ${rawJs} bytes raw, ${gzJs} bytes gzip. Total CSS: ${rawCss} bytes raw, ${gzCss} bytes gzip.`);

// Recorded v0.3.0 production bundle from the Day 3 benchmark.
const baseline = { rawJs: 270274, gzJs: 84814, rawCss: 27668, gzCss: 6068 };
log();
log("| compared with recorded v0.3.0 | v0.3.0 (bytes) | current (bytes) | change (bytes) |");
log("|---|---:|---:|---:|");
for (const [name, before, after] of [
  ["JS raw", baseline.rawJs, rawJs],
  ["JS gzip", baseline.gzJs, gzJs],
  ["CSS raw", baseline.rawCss, rawCss],
  ["CSS gzip", baseline.gzCss, gzCss],
] as const) {
  const delta = after - before;
  log(`| ${name} | ${before} | ${after} | ${delta >= 0 ? "+" : ""}${delta} |`);
}
if (!Number.isFinite(sink)) console.error("sink", sink);
