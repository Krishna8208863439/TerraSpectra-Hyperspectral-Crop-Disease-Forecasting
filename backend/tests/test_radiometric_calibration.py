import os
import sys
import unittest
import numpy as np

backend_dir = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "app"))
if backend_dir not in sys.path:
    sys.path.insert(0, backend_dir)

from services.radiometric_calibration import RadiometricCalibrationEngine


class TestRadiometricCalibrationEngine(unittest.TestCase):
    """Unit tests for RadiometricCalibrationEngine."""

    def setUp(self):
        np.random.seed(123)
        self.h, self.w, self.b = 10, 10, 40
        self.wavelengths = list(np.linspace(400.0, 2100.0, self.b))

    def test_dark_white_reference_calibration(self):
        dark = np.full(self.b, 100.0, dtype=np.float32)
        white = np.full(self.b, 2100.0, dtype=np.float32)
        raw = np.full((self.h, self.w, self.b), 1100.0, dtype=np.float32)

        refl = RadiometricCalibrationEngine.dark_white_reference_calibrate(raw, dark, white)
        self.assertEqual(refl.shape, (self.h, self.w, self.b))
        self.assertAlmostEqual(float(np.mean(refl)), 0.5, places=4)

    def test_empirical_line_calibration(self):
        raw = np.full((4, 4, 20), 1000.0, dtype=np.float32)
        dn_dark = np.full(20, 200.0, dtype=np.float32)
        dn_bright = np.full(20, 1800.0, dtype=np.float32)
        r_dark = np.full(20, 0.05, dtype=np.float32)
        r_bright = np.full(20, 0.85, dtype=np.float32)

        cal, meta = RadiometricCalibrationEngine.empirical_line_calibration(
            raw, dn_dark, dn_bright, r_dark, r_bright
        )
        self.assertAlmostEqual(float(np.mean(cal)), 0.45, places=4)
        self.assertEqual(meta["bands_calibrated"], 20)

    def test_water_vapor_band_interpolation(self):
        cube = np.full((6, 6, self.b), 0.5, dtype=np.float32)
        w_arr = np.asarray(self.wavelengths)
        bad_idx = np.where((w_arr >= 1340.0) & (w_arr <= 1450.0))[0]
        cube[:, :, bad_idx] = 0.0

        repaired, flagged = RadiometricCalibrationEngine.mask_atmospheric_water_bands(
            cube, self.wavelengths, interpolate=True
        )
        self.assertGreater(len(flagged), 0)
        self.assertAlmostEqual(float(np.mean(repaired[:, :, bad_idx])), 0.5, places=3)

    def test_standard_normal_variate_zero_mean_unit_var(self):
        cube = np.random.uniform(0.1, 0.9, (8, 8, self.b)).astype(np.float32)
        snv = RadiometricCalibrationEngine.apply_standard_normal_variate(cube)
        self.assertAlmostEqual(float(np.mean(snv[0, 0, :])), 0.0, places=5)
        self.assertAlmostEqual(float(np.std(snv[0, 0, :])), 1.0, places=4)

    def test_band_snr_diagnostics_detects_noisy_band(self):
        cube = np.full((12, 12, self.b), 0.6, dtype=np.float32)
        cube[:, :, 5] = np.random.uniform(0.0, 0.9, (12, 12)).astype(np.float32)
        diag = RadiometricCalibrationEngine.compute_band_snr_diagnostics(cube, self.wavelengths, min_snr_db=15.0)
        self.assertGreaterEqual(diag["degraded_band_count"], 1)
        self.assertEqual(diag["degraded_bands"][0]["band_index"], 5)


if __name__ == "__main__":
    unittest.main()
