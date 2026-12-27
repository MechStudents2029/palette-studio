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

## Studio UI (Day 1)

- Seed picker: OKLCH lightness, chroma and hue sliders whose tracks are gradients sampled from the engine, a hex input (`#rgb` / `#rrggbb`, with an error message for invalid input), and eight named starting colors.
- Live 11-step ramp with hex labels, in-gamut / mapped indicators, and a marker on the step nearest the seed's lightness.
- Selected-step readout: WCAG and APCA against white and black, with WCAG level, plus a table of every step.
- Contrast matrix grid with a WCAG / APCA toggle and a level legend.
- Light and dark studio themes, following the system preference on first load.
- Keyboard: every control is a native input or button, swatches select on focus, there is a skip link, and visible focus rings. Tables scroll horizontally on small screens.

## Benchmarks (Day 1, measured)

# palette-studio benchmarks

Runtime: Node v24.24.0, linux 6.12.115+, CPU: Intel(R) Xeon(R) Processor (8 logical cores)

## Conversion and contrast throughput

Median of 5 runs. Inputs cycle through 4,096 deterministic random colors.

| operation | ops/sec | ns/op |
|---|---|---|
| sRGB -> OKLab | 7,533,589 | 132.7 |
| OKLab -> sRGB | 3,927,135 | 254.6 |
| sRGB -> OKLCH | 3,720,213 | 268.8 |
| OKLCH -> sRGB | 6,112,558 | 163.6 |
| sRGB -> Display P3 | 6,664,330 | 150.1 |
| Display P3 -> sRGB | 7,822,491 | 127.8 |
| gamut check (OKLCH, sRGB) | 6,438,228 | 155.3 |
| WCAG contrast ratio | 6,490,551 | 154.1 |
| APCA Lc | 884,255 | 1130.9 |
| parseHex + formatHex | 615,351 | 1625.1 |

## Gamut mapping and palette throughput

| operation | ops/sec | ns/op |
|---|---|---|
| CSS Color 4 gamut map, sRGB (4002/4096 samples out of gamut) | 270,779 | 3693.0 |
| CSS Color 4 gamut map, Display P3 | 256,032 | 3905.8 |
| 11-step ramp (generateRamp) | 12,388 | 80722.9 |
| 11 x 11 contrast matrix (WCAG + APCA) | 5,784 | 172898.6 |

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
| index-DCyvpMci.js | 237145 | 74173 |
| index-DtaR5H16.css | 11074 | 3069 |

Total JS: 237145 bytes raw, 74173 bytes gzip. Total CSS: 11074 bytes raw, 3069 bytes gzip.

Notes: throughput is the median of 5 runs on a shared machine, so treat it as indicative. The 11 × 11 contrast matrix is slower per call than a ramp because it evaluates 121 WCAG ratios and 121 APCA values, and APCA's power functions dominate. Reproduce with `npm run bench`; full output is in [docs/benchmarks.md](docs/benchmarks.md).

## Quick start

```bash
npm ci
npm run dev        # studio at http://localhost:5173
npm test           # Vitest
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
src/components/           SeedPicker, RampStrip, ContrastMatrix
src/styles/               tokens.css (light/dark), studio.css
tests/                    Vitest suites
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
- **Matrix cost.** `maxChroma` runs a 24-step bisection per ramp step, which is why a ramp costs more than 11 gamut maps.

## Roadmap

- [x] **Day 1**: color math (sRGB, linear, OKLab, OKLCH, Display P3, hex), CSS Color 4 gamut mapping, WCAG 2 and APCA contrast, 11-step tonal ramps, contrast matrix, Day 1 studio UI, tests, CI, measured benchmarks.
- [ ] **Day 2**: full contrast tooling (target-contrast search, APCA font-size guidance) and color-blindness simulation (protanopia, deuteranopia, tritanopia) applied to ramps and the matrix.
- [ ] **Day 3**: live multi-component editorial UI preview in light and dark modes, driven by the generated palette, with semantic roles (surface, text, border, accent).
- [ ] **Day 4**: CSS custom properties and Tailwind token export, shareable state, and a published Vercel demo.

## License

MIT
