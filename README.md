# palette-studio

Perceptual OKLCH/OKLab color system and accessible theme studio: from-scratch color math, CSS Color 4 gamut mapping, WCAG 2 and APCA contrast, and perceptually even tonal ramps with a live studio UI.

**v0.1.0 · Day 1.** Vite + React + TypeScript (strict) + Vitest. No color libraries; every conversion is plain TypeScript written from the published matrices and specifications.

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

## Benchmarks (Day 2, measured)

# palette-studio benchmarks

Runtime: Node v24.24.0, linux 6.12.115+, CPU: Intel(R) Xeon(R) Processor (8 logical cores)

## Conversion and contrast throughput

Median of 5 runs. Inputs cycle through 4,096 deterministic random colors.

| operation | ops/sec | ns/op |
|---|---|---|
| sRGB -> OKLab | 6,761,232 | 147.9 |
| OKLab -> sRGB | 4,203,609 | 237.9 |
| sRGB -> OKLCH | 5,166,540 | 193.6 |
| OKLCH -> sRGB | 4,784,029 | 209.0 |
| sRGB -> Display P3 | 7,265,830 | 137.6 |
| Display P3 -> sRGB | 7,675,156 | 130.3 |
| gamut check (OKLCH, sRGB) | 7,951,080 | 125.8 |
| WCAG contrast ratio | 4,316,308 | 231.7 |
| APCA Lc | 813,215 | 1229.7 |
| parseHex + formatHex | 530,915 | 1883.5 |

## Gamut mapping and palette throughput

| operation | ops/sec | ns/op |
|---|---|---|
| CSS Color 4 gamut map, sRGB (4002/4096 samples out of gamut) | 208,040 | 4806.8 |
| CSS Color 4 gamut map, Display P3 | 222,650 | 4491.4 |
| 11-step ramp (generateRamp) | 10,819 | 92427.5 |
| 11 x 11 contrast matrix (WCAG + APCA) | 5,345 | 187084.6 |

## CVD simulation and theme token throughput

| operation | ops/sec | ns/op |
|---|---|---|
| simulateCvd (protan, severity 1.0) | 6,128,031 | 163.2 |
| simulateCvd (deutan, interpolated 0.65) | 5,054,035 | 197.9 |
| simulateCvd (tritan, severity 1.0) | 4,975,310 | 201.0 |
| simulateCvd (achromatopsia, severity 1.0) | 5,473,657 | 182.7 |
| buildThemeTokens (light + dark, normal) | 2,632 | 379923.6 |
| buildThemeTokens (light + dark, deutan 1.0) | 2,435 | 410593.8 |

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

## Production bundle (vite build)

| file | raw (bytes) | gzip (bytes) |
|---|---|---|
| index-B7G3dGB5.js | 254932 | 80014 |
| index-vhJwKHZ4.css | 19428 | 4507 |

Total JS: 254932 bytes raw, 80014 bytes gzip. Total CSS: 19428 bytes raw, 4507 bytes gzip.

Notes: throughput is the median of 5 runs on a shared machine, so treat it as indicative. Reproduce with `npm run bench`; full output is in [docs/benchmarks.md](docs/benchmarks.md).

## Quick start

```bash
npm ci
npm run dev        # studio at http://localhost:5173
npm test           # Vitest (88 tests)
npm run typecheck
npm run build
npm run bench      # prints the benchmark tables above
```

## Project layout

```
src/engine/color.ts       transfer functions, sRGB / Display P3 / OKLab / OKLCH, hex
src/engine/gamut.ts       gamut checks, CSS Color 4 binary-search gamut mapping, max chroma
src/engine/contrast.ts    WCAG 2.x luminance and ratio, APCA 0.0.98G-4g
src/engine/palette.ts     11-step tonal ramp and contrast matrix
src/engine/cvd.ts         Machado 2009 linear-sRGB CVD matrices + achromatopsia
src/engine/theme.ts       semantic light/dark theme token derivation + CVD routing
src/components/           SeedPicker, RampStrip, ThemePreview, ContrastMatrix
src/styles/               tokens.css (light/dark), studio.css
tests/                    Vitest suites (color, gamut, contrast, palette, cvd, theme)
scripts/bench.ts          benchmark harness
docs/benchmarks.md        measured benchmark output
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
- [ ] **Day 3**: CSS custom properties and Tailwind token export, target-contrast search, shareable URL state, and a published demo.

## License

MIT
