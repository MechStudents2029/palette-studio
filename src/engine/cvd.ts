/**
 * Color Vision Deficiency (CVD) simulation in linear sRGB.
 *
 * - Protanomaly, deuteranomaly and tritanomaly use the precomputed 3x3 linear-sRGB
 *   matrices from Gustavo M. Machado, Manuel M. Oliveira and Leandro A. F. Fernandes,
 *   "A Physiologically-based Model for Simulation of Color Vision Deficiency",
 *   IEEE TVCG 15(6):1291-1298 (2009), for severity 0.0..1.0 in steps of 0.1,
 *   with piecewise-linear interpolation between adjacent steps.
 * - Achromatopsia blends linear sRGB toward CIE / Rec. 709 relative luminance
 *   Y = 0.2126 R + 0.7152 G + 0.0722 B.
 *
 * All matrices operate in linear light (never gamma-encoded sRGB) and have unit
 * row sums so neutral grays (R = G = B) remain invariant at every severity.
 */

import {
  formatHex,
  linearToRgb,
  mulMat3,
  parseHex,
  rgbToLinear,
  type RGB,
  type Vec3,
} from "./color";

export type Mat3 = readonly [Vec3, Vec3, Vec3];

export type CvdType = "none" | "protan" | "deutan" | "tritan" | "achromatopsia";

export interface CvdMeta {
  id: CvdType;
  label: string;
  shortLabel: string;
  cone: string;
  note: string;
}

export const CVD_TYPES: readonly CvdType[] = [
  "none",
  "protan",
  "deutan",
  "tritan",
  "achromatopsia",
] as const;

export const CVD_META: Readonly<Record<CvdType, CvdMeta>> = {
  none: {
    id: "none",
    label: "Normal vision",
    shortLabel: "Normal",
    cone: "L + M + S",
    note: "Unmodified sRGB output",
  },
  protan: {
    id: "protan",
    label: "Protanomaly / Protanopia",
    shortLabel: "Protan",
    cone: "L-cone (long / red)",
    note: "Reduced red sensitivity; reds darken and shift toward olive/brown (~1% of males)",
  },
  deutan: {
    id: "deutan",
    label: "Deuteranomaly / Deuteranopia",
    shortLabel: "Deutan",
    cone: "M-cone (medium / green)",
    note: "Most common CVD; red-green axis compresses toward yellow-blue (~6% of males)",
  },
  tritan: {
    id: "tritan",
    label: "Tritanomaly / Tritanopia",
    shortLabel: "Tritan",
    cone: "S-cone (short / blue)",
    note: "Rare blue-yellow deficiency; blues shift cyan and yellows shift pale pink (~0.01%)",
  },
  achromatopsia: {
    id: "achromatopsia",
    label: "Achromatopsia",
    shortLabel: "Achrom",
    cone: "Rod / luminance only",
    note: "Complete loss of hue discrimination; relies strictly on luminance contrast",
  },
};

const IDENTITY: Mat3 = [
  [1, 0, 0],
  [0, 1, 0],
  [0, 0, 1],
];

// Machado, Oliveira & Fernandes (2009) precomputed sRGB matrices for severity 0.0..1.0.
const PROTAN_MATRICES: readonly Mat3[] = [
  IDENTITY,
  [
    [0.856167, 0.182038, -0.038205],
    [0.029342, 0.951155, 0.019503],
    [-0.002880, -0.000612, 1.003492],
  ],
  [
    [0.734766, 0.334872, -0.069637],
    [0.051840, 0.919198, 0.028963],
    [-0.004928, -0.004209, 1.009137],
  ],
  [
    [0.630323, 0.465641, -0.095964],
    [0.069181, 0.890046, 0.040773],
    [-0.006308, -0.007724, 1.014032],
  ],
  [
    [0.539009, 0.579343, -0.118352],
    [0.082546, 0.861214, 0.056240],
    [-0.007136, -0.010959, 1.018095],
  ],
  [
    [0.458064, 0.679578, -0.137642],
    [0.092785, 0.846313, 0.060902],
    [-0.007494, -0.013807, 1.021301],
  ],
  [
    [0.385450, 0.769005, -0.154455],
    [0.100526, 0.829802, 0.069673],
    [-0.007442, -0.016273, 1.023715],
  ],
  [
    [0.319627, 0.849633, -0.169261],
    [0.106241, 0.815969, 0.077790],
    [-0.007025, -0.018432, 1.025457],
  ],
  [
    [0.259411, 0.923008, -0.182420],
    [0.110296, 0.804340, 0.085364],
    [-0.006276, -0.020336, 1.026612],
  ],
  [
    [0.203876, 0.990338, -0.194214],
    [0.112975, 0.794542, 0.092483],
    [-0.005222, -0.022031, 1.027253],
  ],
  [
    [0.152286, 1.052583, -0.204868],
    [0.114503, 0.786281, 0.099216],
    [-0.003882, -0.048116, 1.051998],
  ],
];

const DEUTAN_MATRICES: readonly Mat3[] = [
  IDENTITY,
  [
    [0.866435, 0.177704, -0.044139],
    [0.049567, 0.939063, 0.011370],
    [-0.003453, 0.007233, 0.996220],
  ],
  [
    [0.760729, 0.319078, -0.079807],
    [0.090568, 0.889315, 0.020117],
    [-0.006027, 0.013325, 0.992702],
  ],
  [
    [0.675425, 0.433850, -0.109275],
    [0.125303, 0.847755, 0.026942],
    [-0.007950, 0.018572, 0.989378],
  ],
  [
    [0.605511, 0.528560, -0.134071],
    [0.155318, 0.812366, 0.032316],
    [-0.009376, 0.023176, 0.986200],
  ],
  [
    [0.547494, 0.607765, -0.155259],
    [0.181692, 0.781742, 0.036566],
    [-0.010410, 0.027275, 0.983136],
  ],
  [
    [0.498864, 0.674741, -0.173604],
    [0.205199, 0.754872, 0.039929],
    [-0.011131, 0.030969, 0.980162],
  ],
  [
    [0.457771, 0.731899, -0.189670],
    [0.226409, 0.731012, 0.042579],
    [-0.011595, 0.034333, 0.977261],
  ],
  [
    [0.422823, 0.781057, -0.203881],
    [0.245752, 0.709602, 0.044646],
    [-0.011843, 0.037423, 0.974421],
  ],
  [
    [0.392952, 0.823610, -0.216562],
    [0.263559, 0.690210, 0.046232],
    [-0.011910, 0.040281, 0.971630],
  ],
  [
    [0.367322, 0.860646, -0.227968],
    [0.280085, 0.672501, 0.047413],
    [-0.011820, 0.042940, 0.968881],
  ],
];

const TRITAN_MATRICES: readonly Mat3[] = [
  IDENTITY,
  [
    [0.926670, 0.092514, -0.019184],
    [0.021191, 0.964503, 0.014306],
    [0.008437, 0.054813, 0.936750],
  ],
  [
    [0.895720, 0.133330, -0.029050],
    [0.029997, 0.945400, 0.024603],
    [0.013027, 0.104707, 0.882266],
  ],
  [
    [0.905871, 0.127791, -0.033662],
    [0.026856, 0.941251, 0.031893],
    [0.013410, 0.148296, 0.838294],
  ],
  [
    [0.948035, 0.089490, -0.037526],
    [0.014364, 0.946792, 0.038844],
    [0.010853, 0.193991, 0.795156],
  ],
  [
    [1.017277, 0.027029, -0.044306],
    [-0.006113, 0.958479, 0.047634],
    [0.006379, 0.248708, 0.744913],
  ],
  [
    [1.104996, -0.046633, -0.058363],
    [-0.032137, 0.971635, 0.060503],
    [0.001336, 0.317922, 0.680742],
  ],
  [
    [1.193214, -0.109812, -0.083402],
    [-0.058496, 0.979410, 0.079086],
    [-0.002346, 0.403492, 0.598854],
  ],
  [
    [1.257728, -0.139648, -0.118081],
    [-0.078003, 0.975409, 0.102594],
    [-0.003316, 0.501214, 0.502102],
  ],
  [
    [1.278864, -0.125333, -0.153531],
    [-0.084748, 0.957674, 0.127074],
    [-0.000989, 0.601151, 0.399838],
  ],
  [
    [1.255528, -0.076749, -0.178779],
    [-0.078411, 0.930809, 0.147602],
    [0.004733, 0.691367, 0.303900],
  ],
];

const ACHROM_FULL: Mat3 = [
  [0.2126, 0.7152, 0.0722],
  [0.2126, 0.7152, 0.0722],
  [0.2126, 0.7152, 0.0722],
];

function lerpMat3(a: Mat3, b: Mat3, t: number): Mat3 {
  const s = 1 - t;
  return [
    [
      a[0][0] * s + b[0][0] * t,
      a[0][1] * s + b[0][1] * t,
      a[0][2] * s + b[0][2] * t,
    ],
    [
      a[1][0] * s + b[1][0] * t,
      a[1][1] * s + b[1][1] * t,
      a[1][2] * s + b[1][2] * t,
    ],
    [
      a[2][0] * s + b[2][0] * t,
      a[2][1] * s + b[2][1] * t,
      a[2][2] * s + b[2][2] * t,
    ],
  ];
}

function clamp01(x: number): number {
  return x <= 0 ? 0 : x >= 1 ? 1 : x;
}

/**
 * Returns the 3x3 linear-sRGB simulation matrix for a given CVD type and severity in [0, 1].
 * Values outside [0, 1] are clamped.
 */
export function cvdMatrix(type: CvdType, severity = 1): Mat3 {
  const sev = clamp01(severity);
  if (type === "none" || sev === 0) return IDENTITY;
  if (type === "achromatopsia") {
    return sev === 1 ? ACHROM_FULL : lerpMat3(IDENTITY, ACHROM_FULL, sev);
  }
  const table =
    type === "protan" ? PROTAN_MATRICES : type === "deutan" ? DEUTAN_MATRICES : TRITAN_MATRICES;
  const scaled = sev * 10;
  const lo = Math.floor(scaled);
  const hi = Math.min(10, lo + 1);
  const frac = scaled - lo;
  if (frac === 0 || lo === hi) return table[lo]!;
  return lerpMat3(table[lo]!, table[hi]!, frac);
}

/**
 * Simulates color vision deficiency on a gamma-encoded sRGB color.
 * Converts to linear light, applies the Machado 2009 (or achromatopsia) matrix,
 * clamps to the sRGB display cube [0, 1], and re-encodes to gamma sRGB.
 */
export function simulateCvd(rgb: RGB, type: CvdType, severity = 1): RGB {
  const sev = clamp01(severity);
  if (type === "none" || sev === 0) {
    return { r: clamp01(rgb.r), g: clamp01(rgb.g), b: clamp01(rgb.b) };
  }
  const m = cvdMatrix(type, sev);
  const lin = rgbToLinear(rgb);
  const [r, g, b] = mulMat3(m, [lin.r, lin.g, lin.b]);
  return linearToRgb({
    r: clamp01(r),
    g: clamp01(g),
    b: clamp01(b),
  });
}

/** Convenience helper: simulate a hex color string and return a 6-digit hex string. */
export function simulateCvdHex(hex: string, type: CvdType, severity = 1): string {
  const parsed = parseHex(hex);
  if (!parsed) return hex;
  if (type === "none" || severity <= 0) return formatHex(parsed.rgb);
  return formatHex(simulateCvd(parsed.rgb, type, severity));
}
