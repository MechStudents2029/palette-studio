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
