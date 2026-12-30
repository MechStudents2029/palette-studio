# palette-studio

Perceptual OKLCH/OKLab color system and accessible theme studio: from-scratch color math, CSS Color 4 gamut mapping, WCAG 2 and APCA contrast, and perceptually even tonal ramps with a live studio UI.

**[Live demo](https://palette-studio-swart.vercel.app)**

**v0.4.0 · Day 4.** Vite + React + TypeScript (strict) + Vitest. No color libraries; every conversion is plain TypeScript written from the published matrices and specifications.

## The color pipeline

```
sRGB (encoded) ──transfer──▶ linear sRGB ──M1──▶ LMS ──cube root──▶ LMS′ ──M2──▶ OKLab ──polar──▶ OKLCH
                                   │
                                   └── XYZ D65 ──▶ linear Display P3 ──transfer──▶ Display P3
```

### sRGB transfer function

Encoded channel `c` to linear light, IEC 61966-2-1:

```
linear(c) = c / 12.92                               if |c| ≤ 0.04045
          = sign(c) · ((|c| + 0.055) / 1.055)^2.4   otherwise
```

The inverse is `12.92·c` for `|c| ≤ 0.0031308`, otherwise `sign(c) · (1.055·|c|^(1/2.4) − 0.055)`. Negative values are handled by odd symmetry, as in the [CSS Color 4 sample conversions](https://www.w3.org/TR/css-color-4/#color-conversion-code), so out-of-gamut colors survive a round trip instead of being clipped early. Display P3 uses the same transfer curve.

### OKLab

OKLab (Björn Ottosson, [*A perceptual color space for image processing*](https://bottosson.github.io/posts/oklab/), 2020) is a linear transform of cube-rooted cone responses:

```
[l m s]ᵀ   = M1 · [r g b]ᵀ(linear)
[l′ m′ s′] = cbrt([l m s])
[L a b]ᵀ   = M2 · [l′ m′ s′]ᵀ
```

with the published matrices

```
M1 = [[0.4122214708, 0.5363325363, 0.0514459929],
      [0.2119034982, 0.6806995451, 0.1073969566],
      [0.0883024619, 0.2817188376, 0.6299787005]]

M2 = [[0.2104542553,  0.7936177850, −0.0040720468],
      [1.9779984951, −2.4285922050,  0.4505937099],
      [0.0259040371,  0.7827717662, −0.8086757660]]
```

The inverse cubes `l′ m′ s′` and applies the published inverse matrices. The tests check the reference values from Ottosson's post: red `#ff0000` → `(0.627955, 0.224863, 0.125846)`, green `#00ff00` → `(0.866440, −0.233888, 0.179498)`, blue `#0000ff` → `(0.452014, −0.032457, −0.311528)`.

OKLCH is the cylindrical form: `C = √(a² + b²)`, `h = atan2(b, a)` in degrees, normalised to `[0, 360)`. When `C < 1e-6` the hue is powerless and reported as 0.

Why OKLab: equal steps in `L` look roughly equally spaced, and changing `L` or `C` barely moves the perceived hue, which is what makes a shared lightness ladder across hues meaningful. HSL fails both.

### Display P3

Display P3 shares the D65 white point with sRGB but has wider primaries. Conversion goes through CIE XYZ D65 using the exact rational matrices from the CSS Color 4 sample code (`lin_P3_to_XYZ`, `XYZ_to_lin_P3`, `lin_sRGB_to_XYZ`, `XYZ_to_lin_sRGB`). No chromatic adaptation is needed because both spaces are D65. Every sRGB color is inside Display P3; the P3 primaries fall outside sRGB (P3 red converts to an sRGB red channel above 1 and negative green and blue), which the tests check.

### Hex

`parseHex` accepts `#rgb`, `#rgba`, `#rrggbb` and `#rrggbbaa`, with or without `#`, case-insensitively, and returns `null` otherwise. `formatHex` clips to `[0, 1]` and rounds to 8 bits.

## Gamut mapping

A color is in gamut for an RGB space when all three linear-light channels are in `[0, 1]`. Out-of-gamut OKLCH colors are mapped with **Binary Search Gamut Mapping with Local MINDE** from [CSS Color Module Level 4, §14.2.1](https://www.w3.org/TR/css-color-4/#css-gamut-mapping):

1. If `L ≥ 1` return white; if `L ≤ 0` return black.
2. If the color is already in gamut, return it unchanged (relative colorimetric intent).
3. If clipping the color itself is within a just noticeable difference (`deltaEOK < 0.02`), return the clipped color.
4. Binary search chroma between 0 and the requested chroma, at constant `L` and `h`. At each candidate, if the lower end is still known to be in gamut and the candidate is in gamut, raise the lower end. Otherwise clip the candidate and compute `deltaEOK` between the candidate and its clipped version. If that is below the JND of 0.02, the clipped color is acceptable: return it if it is within `0.0001` of the JND, otherwise raise the lower end and remember that the lower end is no longer strictly in gamut. If the difference is at least 0.02, lower the upper end.
5. Stop when the chroma interval is narrower than `epsilon = 0.0001`, and return the last clipped candidate.

`deltaEOK` is Euclidean distance in OKLab. The local MINDE step lets the result clip slightly, which can shift hue and lightness by a small, mostly imperceptible amount, instead of throwing away chroma to keep hue exactly. Plain channel clipping is faster but shifts hue visibly, especially in blues.

The destination can be sRGB or Display P3.

## Contrast

### WCAG 2.x

Relative luminance ([WCAG 2.2 definition](https://www.w3.org/TR/WCAG22/#dfn-relative-luminance)):

```
Y = 0.2126·linear(R) + 0.7152·linear(G) + 0.0722·linear(B)
contrast = (Ylighter + 0.05) / (Ydarker + 0.05)
```

Black on white is exactly 21:1. Thresholds: 4.5:1 for AA normal text, 3:1 for large text and UI components, 7:1 for AAA.

### APCA

APCA (Accessible Perceptual Contrast Algorithm), version **0.0.98G-4g**, using the constants published in [Myndex/apca-w3](https://github.com/Myndex/apca-w3). Screen luminance uses a simple power curve:

```
Ys = 0.2126729·R^2.4 + 0.7151522·G^2.4 + 0.0721750·B^2.4
```

Near black, each `Y` below 0.022 is soft-clamped to `Y + (0.022 − Y)^1.414`. If `|Ybg − Ytxt| < 0.0005` the result is 0. Otherwise:

```
normal (dark text on light):  S = (Ybg^0.56 − Ytxt^0.57) · 1.14;  Lc = 0 if S < 0.1 else S − 0.027
reverse (light text on dark): S = (Ybg^0.65 − Ytxt^0.62) · 1.14;  Lc = 0 if S > −0.1 else S + 0.027
Lc = result · 100
```

Lc is signed: about +106 for black on white and about −108 for white on black. Unlike WCAG, APCA is polarity sensitive, so the order of text and background matters. The tests pin eight reference pairs, for example `#888888` on `#ffffff` → Lc 63.056 and `#ffffff` on `#888888` → Lc −68.541.

## Tonal ramps

Given a seed in OKLCH, `generateRamp` builds 11 steps, 50 through 950:

- **Lightness ladder.** Every hue uses the same OKLCH lightness stops: 0.971, 0.936, 0.885, 0.818, 0.746, 0.672, 0.596, 0.517, 0.434, 0.352, 0.235. Adjacent stops differ by about 0.035 to 0.12 in `L`, slightly tighter at the light end so tints stay distinguishable. Because the ladder is fixed, ramps of different hues line up step for step.
- **Hue.** Constant, taken from the seed (0 for an achromatic seed).
- **Chroma easing.** Step `i` gets `C = Cseed · envelope(t)`, `t = i / 10`. The envelope is a raised-cosine bell centred at `t = 0.52`, floored at 0.12 so the ends keep a hint of the hue:

```
d(t) = (0.52 − t) / 0.52      if t < 0.52,  else (t − 0.52) / 0.48
envelope(t) = 0.12 + 0.88 · (0.5 + 0.5·cos(π · min(1, d(t))))
```

- **Gamut mapping.** Each requested step is mapped into the destination gamut with the CSS Color 4 algorithm above. A step records whether it had to be mapped and the `deltaEOK` that mapping introduced, which the UI shows as an in-gamut or mapped flag.
- **Readouts.** Each step reports WCAG ratio and APCA Lc against white and black, plus how much of the available chroma at its lightness and hue it uses.
- **Contrast matrix.** An 11 × 11 grid where cell `(i, j)` is step `i` as text on step `j` as background, with both WCAG and APCA.

## Color vision deficiency (CVD) simulation

`src/engine/cvd.ts` simulates protanomaly/protanopia (L-cone), deuteranomaly/deuteranopia (M-cone), tritanomaly/tritanopia (S-cone) and achromatopsia at any severity `s ∈ [0, 1]`.

### Machado, Oliveira & Fernandes (2009)

For protan, deutan and tritan deficiencies, the engine uses the published precomputed 3×3 matrices from Gustavo M. Machado, Manuel M. Oliveira and Leandro A. F. Fernandes, *"A Physiologically-based Model for Simulation of Color Vision Deficiency"* (IEEE TVCG 15(6):1291–1298, 2009), tabulated at severity `0.0, 0.1, …, 1.0`. For any intermediate severity `s`, the matrix is piecewise-linearly interpolated between the enclosing 0.1 steps:

```
M(s) = (1 - f) · M[⌊10s⌋] + f · M[⌈10s⌉],   f = 10s - ⌊10s⌋
```

At `s = 0` (or `type = "none"`), `M(0) = I`, the exact identity.

### Why simulation runs in linear light

Applying a 3×3 matrix directly to gamma-encoded sRGB mixes non-linear voltages rather than physical radiance, which biases both brightness and hue. `simulateCvd` always follows:

```
sRGB (gamma)  ──srgbToLinear──▶  linear sRGB  ──M(type, s)──▶  clamp [0, 1]  ──linearToSrgb──▶  sRGB (gamma)
```

Every row of every Machado matrix sums to `1.000000` (within 6-digit rounding), so neutral grays (`R = G = B`) are strictly invariant at every severity.

### Achromatopsia

Complete rod/luminance-only vision is modeled by blending linear sRGB toward CIE / Rec. 709 relative luminance:

```
Y = 0.2126 · R_lin + 0.7152 · G_lin + 0.0722 · B_lin
C_out = (1 - s) · C_lin + s · [Y, Y, Y]
```

Because this operates in linear light using the same weights as WCAG 2.x relative luminance, full achromatopsia (`s = 1`) preserves WCAG relative luminance identically while removing all chromaticity.

### Limitations of CVD simulation

- **Observer model.** Machado 2009 models anomalous trichromacy as a shift in cone spectral sensitivity against a standard D65 / sRGB display. Real observers vary in cone peak wavelength, macular pigment density, and neural adaptation.
- **Display clipping.** Some off-diagonal matrix entries are negative (for example, pure red under protanopia yields a small negative linear blue). Clamping to `[0, 1]` keeps the preview displayable in sRGB at the cost of slight saturation error on extreme primaries.
- **Diagnostic, not a guarantee.** Passing a visual check under CVD simulation does not replace luminance contrast (WCAG / APCA) or non-color cues (labels, icons, patterns) on status alerts and charts.

## Studio UI (Day 2)

- **Seed picker & keyboard nudging**: OKLCH lightness, chroma and hue sliders whose tracks are gradients sampled from the engine, hex input (`#rgb` / `#rrggbb`), eight presets, and a focusable seed preview pad where `↑`/`↓` nudge lightness, `←`/`→` nudge hue, and `[`/`]` nudge chroma (`Shift` for 5× steps).
- **Live 11-step tonal ramp & hover inspector**: Hovering or focusing any swatch updates a live inspector bar with hex, OKLCH (`L`, `C`, `h°`), and WCAG/APCA contrast on white and black. When CVD simulation is active, each swatch also shows a simulated color band along its bottom edge.
- **Editorial theme preview (light & dark side-by-side)**: `src/engine/theme.ts` derives semantic CSS custom properties (`--pv-bg`, `--pv-surface`, `--pv-ink`, `--pv-accent`, alerts, and chart series) from the primary ramp plus a subtly hue-tinted neutral ramp, guaranteeing ≥ 7:1 body copy and ≥ 4.5:1 primary CTA contrast across presets. Both specimens render side-by-side (mini nav, editorial card, badges, buttons, form input + checkbox, status alerts, SVG bar chart, and token table) and pass every token through the CVD simulator when enabled.
- **Contrast matrix**: 11 × 11 grid with WCAG / APCA toggle and level legend.
- **Global shortcuts & transitions**: `T` toggles studio light/dark, `C` cycles CVD mode, `0` resets CVD to Normal, `?` toggles the shortcut bar. Smooth color transitions respect `prefers-reduced-motion: reduce`.

## Token export (Day 3)

The studio's export panel copies or downloads 40 tokens per theme: the 11 ramp steps (50–950) and 29 semantic light/dark colors. Choose **Light + dark**, **Light** or **Dark**, and set a custom prefix (default `brand`). Exports always contain the original palette, even when the preview is simulating color vision deficiency.

| Format | File | Contents |
|---|---|---|
| CSS custom properties | `palette-brand-both.css` | `--brand-*` properties declared first as sRGB hex, then overridden by OKLCH inside `@supports (color: oklch(0% 0 0))` |
| Tailwind CSS v4 | `palette-brand-both.tailwind.css` | The same variables followed by an `@theme inline` block defining `--color-brand-*`, giving utilities such as `bg-brand-600` and `text-brand-ink` |
| Tailwind config JSON | `palette-brand-both.tailwind.json` | A JSON object with `theme.extend.colors.brand`, a matching `fallback.brand` map of hex values, and, for the combined export, `variants.light` and `variants.dark` |

Abbreviated combined CSS for the Cobalt seed `#3b82f6`:

```css
:root,
.light,
[data-theme="light"] {
  color-scheme: light;
  --brand-600: #397be6;
  /* … */
}

@supports (color: oklch(0% 0 0)) {
  :root,
  .light,
  [data-theme="light"] {
    color-scheme: light;
    --brand-600: oklch(0.596 0.176931 259.8145);
    /* … */
  }
}
```

Combined CSS follows `prefers-color-scheme: dark` and honors explicit `.light` / `.dark` classes or `data-theme="light"` / `data-theme="dark"` attributes. Light-only and dark-only exports put that theme directly on `:root`.

For Tailwind CSS v4, import the downloaded stylesheet after `@import "tailwindcss";`. Its `@theme inline` utilities resolve through the same variables, so semantic utilities change with the theme automatically. For Tailwind CSS v3, load the JSON file and spread its `theme` property into the config:

```js
const tokens = require("./palette-brand-both.tailwind.json");

module.exports = {
  content: ["./index.html", "./src/**/*.{js,ts,jsx,tsx}"],
  theme: tokens.theme,
};
```

JSON itself cannot express a CSS cascade. Its default `theme` object uses the light theme when both are exported; use `variants.dark.oklch` for dark colors or `fallback` for a hex-only configuration.

From code:

```ts
import { exportTokens } from "./src/engine/export";

const { content, filename } = exportTokens(ramp, {
  format: "tailwind-v4",
  theme: "both",
  prefix: "brand",
});
```

Ramp steps are serialized from the gamut-mapped OKLCH color. Semantic colors are converted from the same 8-bit hex values used by the theme preview. Lightness and chroma use up to six decimal places, and hue up to four. Colors with chroma below 1e-6 export their hue as `none`. A Display P3 ramp passed to the API keeps its wide-gamut OKLCH values and gets sRGB-mapped hex fallbacks. Prefixes are limited to 24 lowercase letters, digits and single inner hyphens, starting with a letter, so they cannot inject CSS.

The seed field accepts hex, `oklch()`, `color(display-p3 …)` and `color(srgb …)`. `parseColor` returns `null` for invalid or non-finite input. Functional notation only accepts opaque colors; OKLCH lightness is clamped to [0, 1] and negative chroma to 0.

## Showcase and sharing (Day 4)

Try the **[live demo on Vercel](https://palette-studio-swart.vercel.app)**. The opening showcase renders an editorial poster from the current seed, with independent light and dark poster backgrounds. Five OKLCH harmonies are available: tonal, analogous, complementary, split complementary and triadic. The poster and its harmony swatches follow the selected color vision simulation. Download the poster as SVG, copy the harmony as CSS custom properties, or choose a harmony swatch to make it the new seed.

The gallery contains twelve curated palettes in four collections: Earth, Coastal, Editorial and Nocturne. Search or filter the collection, load a palette into the studio, or compare a palette with the current colors.

### Shareable URL state

The address bar updates with `history.replaceState`, so dragging a slider does not fill the browser history. **Share palette** copies the current URL. State is stored in the query string:

```text
?v=1&seed=0.6,0.14,40&theme=dark&cvd=deutan&severity=0.65&harmony=triadic&poster=light
```

- `v=1` and `seed` (OKLCH lightness, chroma, hue) are required. Numbers use JavaScript's round-trip representation, preserving the seed without quantizing it to hex.
- Optional fields are `theme`, `cvd`, `severity`, `harmony` and `poster`.
- Duplicate, unsupported or invalid parameters reject the whole shared state and show an explanation. Unrelated query parameters are preserved.
- Everything is encoded in the link itself; no account, database or server API is involved.

### Undo and redo

The studio keeps up to 50 palette edits. Continuous slider edits separated by no more than 450 ms are grouped into one step. Use the Undo and Redo buttons or Ctrl/⌘+Z; Ctrl/⌘+Shift+Z redoes. Text inputs retain their own undo behavior.

### Design system

- **Typography:** a system serif stack for editorial headings, a system sans-serif stack for controls and body text, and monospace tabular figures for color values. No web fonts are downloaded.
- **Studio tokens:** [src/styles/tokens.css](src/styles/tokens.css) defines warm paper and dark neutral surfaces, ink levels, hairlines and focus colors for both studio themes. Component layouts are in `src/styles/studio.css`, `export.css` and `showcase.css`.
- **Generated colors:** pure engine functions produce tonal ramps, semantic light/dark themes and showcase harmonies. Showcase colors are gamut-mapped to sRGB, optionally simulated for color vision deficiency, and labeled with black or white text according to measured WCAG contrast.
- **Controls:** gallery and harmony controls are native buttons with `aria-pressed`; copy and download results use polite status messages. If clipboard access fails, a selectable text field provides manual copying.
- **Responsive layout:** the hero becomes a single column on narrow screens and the four-column gallery reduces to two columns, or one on very small screens. Motion is disabled when reduced motion is preferred.

### Day 4 limitations

- Harmony colors are a separate showcase composition at fixed lightness levels. The main ramp, theme preview and token export panel continue to use the primary seed; copy the harmony CSS or promote a harmony swatch to another seed to work with those additional colors.
- Shared links store the palette in plain text in the URL. Anyone with the link can read it.
- Undo history and the gallery comparison are not persisted across reloads. Reset restores the default studio settings; only its seed and harmony change can be undone.
- Downloaded SVG posters use fonts available on the viewer's system, so lettering can differ slightly between devices. The poster is an sRGB asset.
- There is still no automatic search for a color that meets a target contrast ratio.

Run `npm run bench:day4` to measure these features. Results are in [docs/benchmarks-day4.md](docs/benchmarks-day4.md). In the recorded Day 4 production build, JavaScript was 290,960 bytes (91,362 bytes gzip) and CSS was 36,189 bytes (7,469 bytes gzip).

## Accessibility decisions

- **Focus visibility:** keyboard focus uses a two-part ring or an outline with a contrasting gap. Ramp swatches use inset rings so the mobile scrolling strip does not clip the indicator. Forced-colors mode gets system-colored focus outlines.
- **Keyboard reachability:** the ramp is one Tab stop; arrow keys, Home and End move between steps. Export formats are tabs controlled with arrow keys, Home and End, and theme choices are native radio buttons. Scrollable tables and the exported code are focusable, named regions. The skip link moves focus to the studio editor.
- **Shortcut control:** single-key shortcuts are ignored while typing and can be turned off in the Keyboard shortcuts panel (WCAG 2.1.4). Escape closes that panel and returns focus to its button.
- **Names and descriptions:** the color input and token prefix are linked to their help and error text. Presets expose their selected state. Swatch labels use black or white, whichever has the higher WCAG contrast.
- **Announcements:** a polite status region announces successful copies and downloads, and copy failures with instructions for manual copying. The hover inspector is no longer a live region, because it changes too often; each focused swatch already has a descriptive label.
- **Reduced motion:** `prefers-reduced-motion: reduce` removes transitions, animations, smooth scrolling and the swatch hover lift.

## Benchmarks (Day 3, measured)

# palette-studio benchmarks

Runtime: Node v24.24.0, linux 6.12.115+, CPU: Intel(R) Xeon(R) Processor (8 logical cores)

## Conversion and contrast throughput

Median of 5 runs. Inputs cycle through 4,096 deterministic random colors.

| operation | ops/sec | ns/op |
|---|---|---|
| sRGB -> OKLab | 7,803,780 | 128.1 |
| OKLab -> sRGB | 4,296,327 | 232.8 |
| sRGB -> OKLCH | 5,433,543 | 184.0 |
| OKLCH -> sRGB | 5,806,827 | 172.2 |
| sRGB -> Display P3 | 7,984,407 | 125.2 |
| Display P3 -> sRGB | 7,259,516 | 137.8 |
| gamut check (OKLCH, sRGB) | 7,975,406 | 125.4 |
| WCAG contrast ratio | 6,830,543 | 146.4 |
| APCA Lc | 813,446 | 1229.3 |
| parseHex + formatHex | 590,386 | 1693.8 |

## Gamut mapping and palette throughput

| operation | ops/sec | ns/op |
|---|---|---|
| CSS Color 4 gamut map, sRGB (4002/4096 samples out of gamut) | 257,529 | 3883.1 |
| CSS Color 4 gamut map, Display P3 | 249,635 | 4005.8 |
| 11-step ramp (generateRamp) | 11,188 | 89379.6 |
| 11 x 11 contrast matrix (WCAG + APCA) | 5,309 | 188371.1 |

## CVD simulation and theme token throughput

| operation | ops/sec | ns/op |
|---|---|---|
| simulateCvd (protan, severity 1.0) | 6,369,758 | 157.0 |
| simulateCvd (deutan, interpolated 0.65) | 4,977,432 | 200.9 |
| simulateCvd (tritan, severity 1.0) | 6,166,816 | 162.2 |
| simulateCvd (achromatopsia, severity 1.0) | 5,941,887 | 168.3 |
| buildThemeTokens (light + dark, normal) | 2,725 | 367004.3 |
| buildThemeTokens (light + dark, deutan 1.0) | 2,645 | 378025.6 |

Mean binary-search iterations per gamut map over the 4096 high-chroma samples: 10.04 (4002 were out of gamut).

## Round-trip error

Maximum absolute channel error over all 16,777,216 sRGB colors (every 8-bit triple), measured on gamma-encoded channels in [0, 1].

| round trip | max channel error | in 8-bit levels |
|---|---|---|
| sRGB -> OKLab -> sRGB | 1.690e-6 | 4.310e-4 |
| sRGB -> OKLCH -> sRGB | 1.690e-6 | 4.310e-4 |
| sRGB -> Display P3 -> sRGB | 1.448e-14 | 3.692e-12 |
| sRGB -> hex -> sRGB | 0.000e+0 | 0.000e+0 |

## Gamut mapping behaviour

Of 4096 high-chroma OKLCH samples, 4002 were outside sRGB. After mapping, 0 results were still outside sRGB (tolerance 1e-6).
Lightness change from mapping: max |ΔL| 0.0194. deltaEOK from the requested color: mean 0.2001, max 0.4381.

## Token export throughput

| operation | ops/sec | ns/op |
|---|---|---|
| exportTokens, CSS custom properties (light + dark, from ramp) | 1,571 | 636548.9 |
| serializeTokens, CSS custom properties (light + dark, prepared tokens) | 23,015 | 43450.5 |
| exportTokens, Tailwind CSS v4 (light + dark, from ramp) | 1,553 | 643754.6 |
| serializeTokens, Tailwind CSS v4 (light + dark, prepared tokens) | 19,193 | 52101.7 |
| exportTokens, Tailwind config JSON (light + dark, from ramp) | 1,364 | 733384.5 |
| serializeTokens, Tailwind config JSON (light + dark, prepared tokens) | 10,939 | 91419.8 |
| parseOklch (exported value) | 701,459 | 1425.6 |

Exported OKLCH round trip over 32 deterministic ramps (light + dark): maximum deltaEOK across 704 ramp values 6.843e-7. 2560 of 2560 parsed token values convert directly back to the exact exported hex.

## Production bundle (vite build)

| file | raw (bytes) | gzip (bytes) |
|---|---|---|
| index-CpAF_qEC.css | 27668 | 6068 |
| index-J1o8cI45.js | 270274 | 84814 |

Total JS: 270274 bytes raw, 84814 bytes gzip. Total CSS: 27668 bytes raw, 6068 bytes gzip.

Day 2 production JS was 80014 bytes gzip; Day 3 is 84814 bytes gzip.

Throughput is the median of 5 runs on a shared machine, so treat it as indicative. Reproduce with `npm run bench`; full output is in [docs/benchmarks.md](docs/benchmarks.md).

## Quick start

```bash
npm ci
npm run dev        # studio at http://localhost:5173
npm test           # Vitest (187 tests)
npm run typecheck
npm run build
npm run bench      # prints the core engine benchmark tables
npm run bench:day4 # showcase, sharing and current production bundle
```

## Project layout

```
src/engine/color.ts       transfer functions, sRGB / Display P3 / OKLab / OKLCH, hex
src/engine/gamut.ts       gamut checks, CSS Color 4 binary-search gamut mapping, max chroma
src/engine/contrast.ts    WCAG 2.x luminance and ratio, APCA 0.0.98G-4g
src/engine/palette.ts     11-step tonal ramp and contrast matrix
src/engine/cvd.ts         Machado 2009 linear-sRGB CVD matrices + achromatopsia
src/engine/theme.ts       semantic light/dark theme token derivation + CVD routing
src/engine/parse.ts       hex, OKLCH, sRGB and Display P3 color input parsing
src/engine/export.ts      CSS custom properties and Tailwind token export
src/engine/showcase.ts    curated gallery and OKLCH harmonies
src/engine/share.ts       versioned URL state encoding and validation
src/engine/history.ts     bounded palette undo/redo history
src/components/           SeedPicker, RampStrip, ThemePreview, ContrastMatrix, ExportPanel,
                          Poster, ShowcaseHero, PaletteGallery
src/styles/               tokens.css (light/dark), studio.css, export.css, showcase.css
tests/                    Vitest suites (color, gamut, contrast, palette, cvd, theme, export, edge cases, showcase)
scripts/bench.ts          benchmark harness
scripts/bench-day4.ts     Day 4 benchmark harness
docs/benchmarks.md        measured benchmark output
docs/benchmarks-day4.md   Day 4 measured benchmark output
```

## Tradeoffs and limitations

- **Local MINDE vs exact hue.** The CSS algorithm accepts small hue and lightness shifts from clipping when they are below the JND. Mapped steps can therefore differ slightly in hue from the seed; the step table shows the resulting `L` and `C`.
- **Fixed lightness ladder.** The seed's own lightness does not move the ladder; it only marks the nearest step. This keeps ramps comparable across hues, at the cost of not placing the seed exactly on a step.
- **Chroma from the seed.** A very dull seed gives a dull ramp and a vivid seed pushes light steps out of gamut, where they are mapped. There is no automatic "fit to gamut" chroma yet.
- **8-bit output.** Displayed hex values are rounded to 8 bits, so very light tints can quantise.
- **Contrast on sRGB.** WCAG and APCA are defined on sRGB; Display P3 ramp colors are converted to sRGB and clipped before scoring.
- **APCA status.** APCA is not a W3C Recommendation; WCAG 2.x remains the conformance standard. APCA readouts are guidance.
- **CVD model assumptions.** Machado 2009 assumes standard sRGB/D65 primaries and clamps negative linear outputs; see the CVD limitations section above.
- **Matrix cost.** `maxChroma` runs a 24-step bisection per ramp step, which is why a ramp costs more than 11 gamut maps.

## Roadmap

- [x] **Day 1**: color math (sRGB, linear, OKLab, OKLCH, Display P3, hex), CSS Color 4 gamut mapping, WCAG 2 and APCA contrast, 11-step tonal ramps, contrast matrix, Day 1 studio UI, tests, CI, measured benchmarks.
- [x] **Day 2**: Machado 2009 CVD simulation (protan/deutan/tritan at adjustable severity + achromatopsia), side-by-side light & dark editorial multi-component live preview driven by CSS variables, hover swatch inspector, keyboard ergonomics, smooth transitions, tests and benchmarks.
- [x] **Day 3**: CSS custom properties and Tailwind token export, color input parsing, accessibility polish and edge-case tests.
- [x] **Day 4**: [published demo](https://palette-studio-swart.vercel.app), editorial poster showcase, curated palette gallery and comparison, undo/redo, and shareable URL state.

Possible future work: target-contrast search.

## License

MIT
