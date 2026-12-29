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
| index-DkqDeUyW.js | 270270 | 84808 |

Total JS: 270270 bytes raw, 84808 bytes gzip. Total CSS: 27668 bytes raw, 6068 bytes gzip.
