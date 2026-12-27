# Changelog

All notable changes to palette-studio are documented here.

## [0.1.0] - 2026-12-27

### Added

- Color math from scratch (`src/engine/color.ts`): sRGB transfer function with odd-symmetric extension, linear sRGB ↔ OKLab using Björn Ottosson's matrices, OKLab ↔ OKLCH, Display P3 ↔ sRGB through XYZ D65 with the CSS Color 4 rational matrices, deltaEOK, and hex parse/format for `#rgb`, `#rgba`, `#rrggbb` and `#rrggbbaa`.
- Gamut checks and CSS Color 4 §14.2.1 binary-search gamut mapping with local MINDE (deltaEOK JND 0.02, epsilon 0.0001) for sRGB and Display P3, plus a maximum-chroma search.
- WCAG 2.x relative luminance, contrast ratio and level classification; APCA lightness contrast with the SAPC 0.0.98G-4g constants.
- Tonal ramp generator: 11 steps (50..950) on a fixed OKLCH lightness ladder, raised-cosine chroma easing with a floor, gamut mapping per step, in/out-of-gamut flags, WCAG and APCA against white and black, and an 11 × 11 contrast matrix.
- Day 1 studio UI: OKLCH seed sliders with engine-sampled tracks, hex input, presets, ramp swatches with gamut indicators, step readout, step table, contrast matrix with WCAG/APCA toggle, light and dark themes, keyboard access.
- Vitest suites for conversions, gamut mapping, contrast and ramps, including Ottosson reference values, APCA reference pairs, round trips and edge cases.
- Benchmark harness (`npm run bench`) and measured results in `docs/benchmarks.md`.
- GitHub Actions CI: `npm ci`, typecheck, test, build.
