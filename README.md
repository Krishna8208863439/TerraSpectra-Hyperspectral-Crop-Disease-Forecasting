# TerraSpectra — Plant-Grouped Spectral Stress & Vigor Validation Platform

TerraSpectra is a full-stack spectral phenotyping and crop stress decision-support platform built for **breeding programs and phenotyping labs**. It prioritizes **plant-grouped validation** (`StratifiedGroupKFold(plant_id)`), ensuring no plant appears in both training and test splits, paired with multi-horizon vigor forecasting (`k = 1 to 3` scan dates ahead) and multi-tenant trial analytics.

> **Trained Scope Notice**: Trained on abiotic drought stress in controlled conditions (`Zenodo 10.5281/zenodo.22755812` · 79 plants · 2 genotypes `G1_Tolerant` & `G2_Sensitive` · 10 bands `365–970 nm`). Drone, satellite, and cross-species field generalization have not yet been validated.

---

## Key Capabilities

### 1. Honest Plant-Grouped Validation & Interactive Leakage Lab
- **Naive vs. Plant-Grouped Comparison**: Demonstrates how random row splits leak repeated plant measurements across folds—inflating XGBoost Set E Macro-F1 from **0.4877** (honest plant-grouped) to **0.5758** (leaky naive split).
- **Interactive 6 × 5 Benchmark Explorer**: Toggle between **Plant-Grouped**, **Naive Random**, and **Label Shuffle Sanity Check** (`~0.492` F1) across 6 model families and 5 spectral feature sets (`Set A`–`Set E`).
- **CSV Leakage & Hygiene Auditor (`POST /api/audit-dataset`)**: Checks any uploaded phenotyping CSV for plant-ID overlap, duplicate `(Plant_ID, Scan_Date)` pairs, irregular date spacing, UV bad bands (`< 395 nm`), and reflectance range anomalies.

### 2. Band-Mapped CSV Processing & Spectral Decision Support
- **Band-Mapping Upload Wizard**: Maps custom wavelength columns (`300–1200 nm`) onto the canonical manifold, auto-scales `0–100%` vs `0–1.0` reflectance, strips noisy UV bands (`< 395 nm`), applies **Savitzky–Golay** smoothing, **SNV** brightness normalization, and **Upper Convex-Hull Continuum** normalization.
- **Vegetation Indices & Soil Guard**: Computes **OSAVI** (soil-adjusted), **NDVI**, **NDRE**, **CI-RedEdge**, **PRI**, **MCARI**, and **Red-Edge Position (REP)**. Flags non-leaf or soil-glare scans (`NDVI < 0.16`) via an Out-of-Distribution (`OOD`) check.
- **Calibrated Verdict & Explanations**: Outputs stress probability, **90% split-conformal uncertainty sets**, and **SHAP wavelength attributions** ("why" drivers).
- **1-Click Sample Dataset Download (`GET /api/demo/sample-csv`)**: Export a representative 10-band cohort CSV immediately from the landing page or upload wizard.

### 3. Next 1–3 Scan Horizon Forecasting (`W = 3`)
- Maps irregular phenotyping dates onto calendar days and forecasts NDVI across the next **1 to 3 scan horizons** (`k = +1, +2, +3`) using **Lag-Feature Random Forest** and **Ridge**, benchmarked against **Linear-Trend** and **Persistence** (`0.0327 MAE`, `0.9425 R²` at `k = +3`, a **52.5% MAE reduction** vs Persistence).

### 4. Breeding & Lab Workbench (Multi-Tenant SQLite)
- **Multi-Plant Stress Heatmap**: Interactive `Plant_ID × Scan_Date` matrix color-coded by stress probability with genotype filtering and click-to-inspect navigation.
- **Threshold Alert Rules (`GET / POST /api/trials/:id/alerts`)**: Per-trial configurable stress-probability and NDVI floor triggers with notification email target and live flagged-plant table.
- **Lab API Access (`POST /api/v1/predict`)**: Generate and revoke **SHA-256 hashed** tenant API keys (`ts_live_...` via `X-API-Key` header) for automated LIMS or spectrometer pipelines.
- **Data-Retention & Privacy Controls**: Explicit upload consent checkbox, configurable retention (`30 / 90 / 365 days`), retraining opt-in defaulting to `OFF`, immutable audit logs, and cookie-free aggregate landing click analytics (`POST /api/analytics/event`).
- **Pre-Seeded Sandbox Account**: `researcher@terraspectra.org` / `TerraDemo2026!` (`Phenotype Lab Alpha`).

---

## Architecture & Project Structure

```text
├── public/
│   └── og-terraspectra.svg        # Static OpenGraph / Twitter social share image
├── server.ts                      # Express + Vite server entry point (port 3000)
├── server/
│   ├── db.ts                      # node:sqlite schema, scrypt auth, sessions, alert rules, SHA-256 API keys & seed cohort
│   ├── spectralMath.ts            # Auto-scaling, BadBandDropper, SG-5, SNV, Continuum & vegetation indices
│   ├── mlEngine.ts                # TerraSpectra v2 ensemble, OOD guard, SHAP, NDVI forecaster & leakage audit
│   └── api.ts                     # Public, auth, /api/v1/predict, alerts, sample CSV & admin REST endpoints
├── src/
│   ├── App.tsx                    # Application shell & session routing
│   ├── api.ts                     # Typed frontend API client (in-memory Bearer token)
│   ├── types.ts                   # Shared TypeScript interfaces
│   └── components/
│       ├── PublicSite.tsx         # Landing page, Simulator, Leakage Lab, Model Card, Limitations & Pilot form
│       ├── Workbench.tsx          # Trials, Heatmap, Prediction/SHAP, Forecast, Alerts, API Keys & Admin UI
│       ├── UploadWizard.tsx       # 3-step consent, CSV upload & wavelength band-mapping wizard
│       ├── LeakageAuditorTool.tsx # CSV plant-overlap & spectral hygiene scanner
│       ├── Charts.tsx             # Interactive SVG spectral curve, forecast, SHAP & fold allocation charts
│       └── AuthModal.tsx          # Sign-in, tenant sign-up & first-run admin claim modal
└── README.md
```

---

## Getting Started

### Prerequisites
- Node.js `v22+` (uses built-in `node:sqlite` and native TypeScript execution via `tsx`)

### Run Locally
1. Install dependencies:
   ```bash
   npm install
   ```
2. Configure optional environment variables in `.env` (see `.env.example`):
   - `ADMIN_PASSCODE` (optional server-side passcode for platform admin login)
   - `SESSION_SECRET` (optional HMAC secret for session signing)
3. Start the full-stack development server on port `3000`:
   ```bash
   npm run dev
   ```
4. Build and run in production:
   ```bash
   npm run build
   npm start
   ```

---

## Dataset Attribution & License Scope
- **Primary Real-Data Cohort**: Plant Phenotyping and Environmental Stress Dataset (`Zenodo 10.5281/zenodo.22755812`, `CC-BY-4.0`) — 79 plants, 2 genotypes (`G1_Tolerant`, `G2_Sensitive`), 31 irregular dates, 2,272 clean scans labeled for abiotic water/drought stress (`Control 40%` vs `Drought 10%`).
- **Companion Synthetic Benchmark**: Tagged `SYNTHETIC_CONTROLLED_STRESS` (`Apache-2.0`) — 120 scans across 61 bands (`400–1000 nm`) used solely for resampling pipeline validation and isolated from real-cohort performance claims.
