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
