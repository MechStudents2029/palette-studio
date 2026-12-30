# Changelog

All notable changes to palette-studio are documented here.

## [0.4.0] - 2026-12-30

### Added

- Editorial hero poster with five OKLCH harmonies, independent light/dark backgrounds, color vision simulation, harmony CSS copying and SVG download.
- Searchable gallery of twelve palettes in four collections, with comparison against the current palette.
- Versioned, validated URL sharing for palette and studio settings.
- Bounded undo/redo for seed and harmony changes.
- Published [live demo](https://palette-studio-swart.vercel.app) on Vercel.
- Tests covering URL state, gallery harmonies and history (187 tests total), plus Day 4 benchmarks.

### Changed

- Root skip link now moves directly to the studio editor; section navigation focuses its destination and respects reduced motion.

## [0.3.0] - 2026-12-29

### Added

- Token export (`src/engine/export.ts`, `src/components/ExportPanel.tsx`) for CSS custom properties, Tailwind CSS v4 `@theme inline` and Tailwind config JSON, in light, dark or combined themes, with OKLCH values and sRGB hex fallbacks, custom prefixes, copy and download.
- Color input parsing for hex, OKLCH, `color(display-p3 …)` and `color(srgb …)`.
- Tests for export snapshots and round trips, achromatic colors, extreme lightness, Display P3 inputs and invalid input (143 tests total).
- Token export throughput and round-trip benchmarks, and updated production bundle measurements.

### Changed

- Accessibility: improved focus-visible rings, forced-colors and reduced-motion styles, keyboard navigation for ramp steps and export formats, focusable scroll regions, linked input errors, higher-contrast swatch labels, and an option to disable single-key shortcuts.
- Copy and download confirmations use a polite live region; the frequently changing hover inspector no longer announces every change.

## [0.2.0] - 2026-12-28

### Added

- Color vision deficiency simulation engine (`src/engine/cvd.ts`): Machado, Oliveira & Fernandes (2009) 3×3 linear-sRGB matrices for protanomaly/protanopia, deuteranomaly/deuteranopia, and tritanomaly/tritanopia at adjustable severity `[0, 1]` with piecewise-linear interpolation between 0.1 steps, plus Rec. 709 linear-light achromatopsia.
- Semantic light & dark theme token derivation (`src/engine/theme.ts`): builds CSS custom properties from the generated OKLCH ramp and a subtly hue-tinted neutral ramp, guarantees ≥ 7:1 body copy and ≥ 4.5:1 primary button contrast across presets, and routes all tokens through the CVD simulator when active.
- Editorial multi-component live preview (`src/components/ThemePreview.tsx`): side-by-side light and dark specimens (mini nav, editorial card, badges, buttons, form input + checkbox, status alerts, SVG bar chart, and token table) with a live CVD mode & severity toolbar.
- Interactive craft: hover/focus swatch inspector bar with OKLCH + WCAG/APCA readouts and CVD split band on `RampStrip`; keyboard nudging (`↑`/`↓` L, `←`/`→` H, `[`/`]` C, `Shift` ×5) on the focused `SeedPicker` swatch; global shortcuts (`T` studio theme, `C` cycle CVD, `0` reset CVD, `?` shortcuts bar); smooth reduced-motion-aware transitions.
- Vitest suites for CVD simulation and semantic theme tokens (88 tests total, all passing).
- Extended benchmark suite (`scripts/bench.ts`, `docs/benchmarks.md`) measuring CVD throughput, theme token derivation, and Day 2 production bundle size.
- README documentation covering Machado 2009 CVD math, linear-light pipeline, limitations, Day 2 preview, and keyboard ergonomics.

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
