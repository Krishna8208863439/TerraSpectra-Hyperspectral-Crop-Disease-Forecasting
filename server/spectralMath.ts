export interface VegetationIndices {
  ndvi: number;
  ndre: number;
  pri: number;
  mcari: number;
  rep: number;
}

export interface PreprocessedSpectrum {
  wavelengths: number[];
  raw: number[];
  droppedBadBands: number[];
  sanitizedCount: number;
  sanitized: number[];
  smoothed: number[];
  snv: number[];
  firstDerivative: number[];
  indices: VegetationIndices;
}

export const CANONICAL_10_BANDS = [365, 405, 450, 490, 515, 590, 660, 700, 850, 970] as const;
export const CLEAN_9_BANDS = [405, 450, 490, 515, 590, 660, 700, 850, 970] as const;

export function interpolateBandValue(
  wavelengths: number[],
  values: number[],
  targetNm: number
): number {
  if (wavelengths.length === 0 || values.length === 0) return 0;
  if (targetNm <= wavelengths[0]) return values[0];
  if (targetNm >= wavelengths[wavelengths.length - 1]) {
    return values[values.length - 1];
  }

  for (let i = 0; i < wavelengths.length - 1; i++) {
    const w0 = wavelengths[i];
    const w1 = wavelengths[i + 1];
    if (targetNm >= w0 && targetNm <= w1) {
      if (w1 === w0) return values[i];
      const t = (targetNm - w0) / (w1 - w0);
      return values[i] + t * (values[i + 1] - values[i]);
    }
  }
  return values[values.length - 1];
}

export function resampleToCanonicalGrid(
  wavelengths: number[],
  values: number[],
  targetGrid: readonly number[] = CLEAN_9_BANDS
): number[] {
  const paired = wavelengths
    .map((w, idx) => ({ w, v: values[idx] }))
    .filter((p) => Number.isFinite(p.w) && Number.isFinite(p.v))
    .sort((a, b) => a.w - b.w);

  if (paired.length === 0) {
    return targetGrid.map(() => 0);
  }

  const sortedW = paired.map((p) => p.w);
  const sortedV = paired.map((p) => p.v);
  return targetGrid.map((nm) => Number(interpolateBandValue(sortedW, sortedV, nm).toFixed(6)));
}

export function savitzkyGolay5(values: number[]): number[] {
  const n = values.length;
  if (n < 5) return [...values];
  const out = [...values];
  // 5-point quadratic/cubic Savitzky-Golay coefficients: [-3, 12, 17, 12, -3] / 35
  for (let i = 2; i < n - 2; i++) {
    const s =
      (-3 * values[i - 2] +
        12 * values[i - 1] +
        17 * values[i] +
        12 * values[i + 1] -
        3 * values[i + 2]) /
      35;
    out[i] = Number(Math.max(0.0001, Math.min(1.0, s)).toFixed(6));
  }
  return out;
}

export function computeSNV(values: number[]): number[] {
  const n = values.length;
  if (n === 0) return [];
  const mean = values.reduce((acc, v) => acc + v, 0) / n;
  const variance = values.reduce((acc, v) => acc + (v - mean) * (v - mean), 0) / n;
  const std = Math.sqrt(variance);
  if (std < 1e-8) return values.map(() => 0);
  return values.map((v) => Number(((v - mean) / std).toFixed(6)));
}

export function computeFirstDerivative(wavelengths: number[], values: number[]): number[] {
  const n = values.length;
  if (n < 2) return values.map(() => 0);
  const out = new Array<number>(n).fill(0);
  for (let i = 0; i < n; i++) {
    if (i === 0) {
      const dw = Math.max(1, wavelengths[1] - wavelengths[0]);
      out[i] = (values[1] - values[0]) / dw;
    } else if (i === n - 1) {
      const dw = Math.max(1, wavelengths[n - 1] - wavelengths[n - 2]);
      out[i] = (values[n - 1] - values[n - 2]) / dw;
    } else {
      const dw = Math.max(1, wavelengths[i + 1] - wavelengths[i - 1]);
      out[i] = (values[i + 1] - values[i - 1]) / dw;
    }
    out[i] = Number((out[i] * 100).toFixed(6)); // scaled per 100 nm for readability
  }
  return out;
}

export function computeVegetationIndices(
  wavelengths: number[],
  reflectance: number[]
): VegetationIndices {
  const r850 = interpolateBandValue(wavelengths, reflectance, 850);
  const r660 = interpolateBandValue(wavelengths, reflectance, 660);
  const r700 = interpolateBandValue(wavelengths, reflectance, 700);
  const r531 = interpolateBandValue(wavelengths, reflectance, 531);
  const r570 = interpolateBandValue(wavelengths, reflectance, 570);
  const r550 = interpolateBandValue(wavelengths, reflectance, 550);
  const r670 = interpolateBandValue(wavelengths, reflectance, 670);

  const ndvi = (r850 - r660) / Math.max(1e-6, r850 + r660);
  const ndre = (r850 - r700) / Math.max(1e-6, r850 + r700);
  const pri = (r531 - r570) / Math.max(1e-6, r531 + r570);
  const mcari =
    ((r700 - r670) - 0.2 * (r700 - r550)) * (r700 / Math.max(1e-6, r670));

  // Red-Edge Position (REP): wavelength of steepest slope between 660 and 760 nm
  let bestSlope = -Infinity;
  let rep = 712.0;
  for (let nm = 665; nm <= 755; nm += 2) {
    const rPrev = interpolateBandValue(wavelengths, reflectance, nm - 2);
    const rNext = interpolateBandValue(wavelengths, reflectance, nm + 2);
    const slope = (rNext - rPrev) / 4;
    if (slope > bestSlope) {
      bestSlope = slope;
      rep = nm;
    }
  }

  return {
    ndvi: Number(ndvi.toFixed(4)),
    ndre: Number(ndre.toFixed(4)),
    pri: Number(pri.toFixed(4)),
    mcari: Number(mcari.toFixed(4)),
    rep: Number(rep.toFixed(1)),
  };
}

export function preprocessSpectrum(
  inputWavelengths: number[],
  inputReflectance: number[]
): PreprocessedSpectrum {
  // 1. BadBandDropper: drop UV bands < 395 nm (specifically 365 nm)
  const droppedBadBands: number[] = [];
  const keptW: number[] = [];
  const keptR: number[] = [];

  for (let i = 0; i < inputWavelengths.length; i++) {
    const w = inputWavelengths[i];
    const r = inputReflectance[i];
    if (w < 395) {
      droppedBadBands.push(w);
      continue;
    }
    keptW.push(w);
    keptR.push(r);
  }

  // 2. ReflectanceSanitizer: clamp/impute invalid values outside [0.0001, 0.9999]
  let sanitizedCount = 0;
  const sanitized = keptR.map((v, idx) => {
    if (!Number.isFinite(v) || v < 0 || v > 1) {
      sanitizedCount++;
      const prev = idx > 0 && Number.isFinite(keptR[idx - 1]) ? keptR[idx - 1] : 0.2;
      const next = idx < keptR.length - 1 && Number.isFinite(keptR[idx + 1]) ? keptR[idx + 1] : prev;
      const clamped = Math.max(0.001, Math.min(0.999, (prev + next) / 2));
      return Number(clamped.toFixed(6));
    }
    return Number(Math.max(0.001, Math.min(0.999, v)).toFixed(6));
  });

  // 3. Savitzky-Golay smoothing
  const smoothed = savitzkyGolay5(sanitized);

  // 4. SNV normalization (mean 0, std 1)
  const snv = computeSNV(smoothed);

  // 5. First derivative
  const firstDerivative = computeFirstDerivative(keptW, smoothed);

  // 6. Vegetation indices computed from smoothed reflectance
  const indices = computeVegetationIndices(keptW, smoothed);

  return {
    wavelengths: keptW,
    raw: keptR,
    droppedBadBands,
    sanitizedCount,
    sanitized,
    smoothed,
    snv,
    firstDerivative,
    indices,
  };
}
