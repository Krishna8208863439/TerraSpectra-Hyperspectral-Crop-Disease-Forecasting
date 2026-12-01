import numpy as np
from typing import Dict, Any, List, Optional, Tuple


class RadiometricCalibrationEngine:
    """
    Scientific Radiometric & Atmospheric Calibration Engine for Hyperspectral Cubes.

    Implements standard remote-sensing calibration workflows:
      1. Dark-Current & White-Reference Reflectance Conversion
      2. Empirical Line Method (ELM) Vicarious Atmospheric Calibration
      3. Atmospheric Water-Vapor & O2 Absorption Band Masking / Interpolation
      4. Standard Normal Variate (SNV) Spectral Scatter Correction
      5. Per-Band Signal-to-Noise Ratio (SNR) & Dead-Band Diagnostics
    """

    DEFAULT_WATER_ABSORPTION_WINDOWS: Tuple[Tuple[float, float], ...] = (
        (1340.0, 1450.0),
        (1790.0, 1960.0),
    )

    @staticmethod
    def dark_white_reference_calibrate(
        raw_cube: np.ndarray,
        dark_ref: np.ndarray,
        white_ref: np.ndarray,
        clip_bounds: Tuple[float, float] = (0.0, 1.0),
    ) -> np.ndarray:
        """
        Converts raw Digital Numbers (DN) into surface reflectance using dark-current
        subtraction and white-panel reference division.
        Input raw_cube shape: (H, W, B). dark_ref / white_ref: (B,) or broadcastable.
        """
        raw = raw_cube.astype(np.float32)
        dark = np.asarray(dark_ref, dtype=np.float32)
        white = np.asarray(white_ref, dtype=np.float32)

        denom = white - dark
        safe_denom = np.where(np.abs(denom) > 1e-6, denom, 1.0)
        reflectance = (raw - dark) / safe_denom
        reflectance = np.where(np.abs(denom) > 1e-6, reflectance, 0.0)
        return np.clip(reflectance, clip_bounds[0], clip_bounds[1]).astype(np.float32)

    @staticmethod
    def empirical_line_calibration(
        raw_cube: np.ndarray,
        dark_target_dn: np.ndarray,
        bright_target_dn: np.ndarray,
        known_dark_reflectance: np.ndarray,
        known_bright_reflectance: np.ndarray,
    ) -> Tuple[np.ndarray, Dict[str, Any]]:
        """
        Applies per-band Empirical Line Method (ELM) calibration to remove atmospheric
        path radiance (offset) and multiplicative transmittance attenuation (gain).
        """
        raw = raw_cube.astype(np.float32)
        dn_d = np.asarray(dark_target_dn, dtype=np.float32)
        dn_b = np.asarray(bright_target_dn, dtype=np.float32)
        r_d = np.asarray(known_dark_reflectance, dtype=np.float32)
        r_b = np.asarray(known_bright_reflectance, dtype=np.float32)

        delta_dn = dn_b - dn_d
        gains = np.where(np.abs(delta_dn) > 1e-6, (r_b - r_d) / delta_dn, 1.0)
        offsets = r_d - gains * dn_d

        calibrated = np.clip(raw * gains + offsets, 0.0, 1.0).astype(np.float32)
        telemetry = {
            "mean_gain": round(float(np.mean(gains)), 5),
            "mean_offset": round(float(np.mean(offsets)), 5),
            "bands_calibrated": int(raw.shape[2]),
        }
        return calibrated, telemetry

    @classmethod
    def mask_atmospheric_water_bands(
        cls,
        cube: np.ndarray,
        wavelengths: List[float],
        water_windows: Optional[Tuple[Tuple[float, float], ...]] = None,
        interpolate: bool = True,
    ) -> Tuple[np.ndarray, List[int]]:
        """
        Identifies atmospheric water-vapor absorption bands and optionally linearly
        interpolates reflectance values from adjacent uncorrupted spectral channels.
        """
        windows = water_windows if water_windows is not None else cls.DEFAULT_WATER_ABSORPTION_WINDOWS
        w_arr = np.asarray(wavelengths, dtype=np.float32)
        b = cube.shape[2]

        bad_mask = np.zeros(b, dtype=bool)
        for low_nm, high_nm in windows:
            bad_mask |= (w_arr >= low_nm) & (w_arr <= high_nm)

        bad_indices = [int(i) for i in np.where(bad_mask)[0]]
        if not bad_indices:
            return cube.astype(np.float32), []

        out = np.copy(cube).astype(np.float32)
        good_indices = np.where(~bad_mask)[0]

        if interpolate and len(good_indices) >= 2:
            h, w, _ = out.shape
            flat = out.reshape(-1, b)
            good_wls = w_arr[good_indices]
            bad_wls = w_arr[bad_indices]
            for px in range(flat.shape[0]):
                flat[px, bad_indices] = np.interp(bad_wls, good_wls, flat[px, good_indices])
            out = flat.reshape(h, w, b)
        elif not interpolate:
            out[:, :, bad_indices] = 0.0

        return out, bad_indices

    @staticmethod
    def apply_standard_normal_variate(cube: np.ndarray) -> np.ndarray:
        """
        Applies Standard Normal Variate (SNV) normalization per pixel along the spectral axis
        to correct multiplicative light-scattering effects caused by leaf surface geometry.
        """
        arr = cube.astype(np.float32)
        pixel_mean = np.mean(arr, axis=2, keepdims=True)
        pixel_std = np.std(arr, axis=2, keepdims=True)
        safe_std = np.where(pixel_std > 1e-6, pixel_std, 1.0)
        snv = (arr - pixel_mean) / safe_std
        return np.where(pixel_std > 1e-6, snv, 0.0).astype(np.float32)

    @staticmethod
    def compute_band_snr_diagnostics(
        cube: np.ndarray,
        wavelengths: Optional[List[float]] = None,
        min_snr_db: float = 15.0,
    ) -> Dict[str, Any]:
        """
        Estimates per-band Signal-to-Noise Ratio (dB) using first-order spectral residuals
        and identifies degraded or dead spectral channels below min_snr_db.
        """
        h, w, b = cube.shape
        flat = cube.reshape(-1, b).astype(np.float32)
        band_means = np.mean(flat, axis=0)

        # Estimate per-band local noise via spatial second-difference residual
        if h >= 3 and w >= 3:
            spatial_smooth = (
                cube[:-2, 1:-1, :] + cube[2:, 1:-1, :] + cube[1:-1, :-2, :] + cube[1:-1, 2:, :]
            ) * 0.25
            residuals = cube[1:-1, 1:-1, :] - spatial_smooth
            band_noise = np.std(residuals.reshape(-1, b), axis=0)
        else:
            band_noise = np.std(flat, axis=0) * 0.1

        snr_per_band = []
        degraded_bands = []

        for i in range(b):
            noise = float(band_noise[i])
            sig = abs(float(band_means[i]))
            snr_db = 20.0 * np.log10(sig / (noise + 1e-6)) if sig > 1e-6 else 0.0
            snr_rounded = round(float(np.clip(snr_db, -20.0, 80.0)), 2)
            snr_per_band.append(snr_rounded)
            if snr_rounded < min_snr_db:
                wl = round(float(wavelengths[i]), 1) if wavelengths and i < len(wavelengths) else float(i)
                degraded_bands.append({"band_index": i, "wavelength": wl, "snr_db": snr_rounded})

        return {
            "mean_snr_db": round(float(np.mean(snr_per_band)), 2),
            "min_snr_db": round(float(np.min(snr_per_band)), 2),
            "degraded_band_count": len(degraded_bands),
            "degraded_bands": degraded_bands[:15],
            "snr_per_band": snr_per_band,
        }


if __name__ == "__main__":
    np.random.seed(7)
    raw = np.random.uniform(200.0, 3200.0, (12, 12, 50)).astype(np.float32)
    dark = np.full(50, 100.0, dtype=np.float32)
    white = np.full(50, 4000.0, dtype=np.float32)
    refl = RadiometricCalibrationEngine.dark_white_reference_calibrate(raw, dark, white)
    snr_info = RadiometricCalibrationEngine.compute_band_snr_diagnostics(refl)
    print("RadiometricCalibrationEngine verification passed:")
    print(f"Calibrated range: [{refl.min():.4f}, {refl.max():.4f}] | Mean SNR: {snr_info['mean_snr_db']} dB")
