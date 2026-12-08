<div align="center">

# 🌿 TerraSpectra

### Hyperspectral Crop Stress Detection & Temporal Forecasting

**Honest, leak-free spectral machine learning: from raw leaf reflectance to explainable stress detection, multi-horizon canopy forecasts, and a path to a real product.**

![Python](https://img.shields.io/badge/Python-3.10%2B-blue)
![Node](https://img.shields.io/badge/Node.js-18%2B-339933)
![scikit-learn](https://img.shields.io/badge/scikit--learn-ML-F7931E)
![XGBoost](https://img.shields.io/badge/XGBoost-GBDT-017CEE)
![PyTorch](https://img.shields.io/badge/PyTorch-NN-EE4C2C)
![SHAP](https://img.shields.io/badge/SHAP-Explainable-purple)
![Validation](https://img.shields.io/badge/CV-StratifiedGroupKFold(plant__id)-orange)
![Data](https://img.shields.io/badge/Data-CC--BY--4.0-green)
![Status](https://img.shields.io/badge/Status-Research%20prototype%20→%20productization-yellow)

[**Quick Start**](#-quick-start) ·
[**Results**](#-key-results) ·
[**Methodology**](#-methodology) ·
[**Web App**](#-web-application) ·
[**Product Roadmap**](#-product-roadmap-planned) ·
[**Testing**](#-testing-strategy) ·
[**Limitations**](#-limitations)

</div>

---

## ✨ Highlights

| | |
|---|---|
| 🔒 **Zero-leakage by design** | Every split is grouped by `Plant_ID`; every transform is fit on training folds only |
| 📉 **Leakage quantified** | A naive split inflates XGBoost Macro-F1 by **+0.0881** (0.4877 honest vs 0.5758 leaky) |
| 📈 **Strong forecasting** | Lag-Feature Random Forest cuts `k=+3` NDVI MAE by **52.5%** vs Persistence (R² **0.9425**) |
| 🔍 **Explainable** | Validation-fold SHAP ranks wavelengths and indices; early-detection lead time on unseen plants |
| 🧪 **Reproducible** | Frozen folds, per-stage JSON metrics, experiment log, immutable raw data |
| 🖥 **Usable** | Live spectrum classifier, batch CSV scorer and NDVI forecaster in a web workbench |

> **Honest status:** this is a research prototype. The forecasting engine is the most mature asset. The stress classifier is **not yet product-grade** (grouped Macro-F1 ≈ 0.49, close to chance for a balanced two-class label). See [Limitations](#-limitations) and the [Product Roadmap](#-product-roadmap-planned).

---

## 🧭 Table of Contents

1. [Overview](#-overview)
2. [Key Results](#-key-results)
3. [Quick Start](#-quick-start)
4. [Data Sources](#-data-sources)
5. [Methodology](#-methodology)
6. [Vegetation Indices](#-vegetation-indices)
7. [Evaluation Protocol](#-evaluation-protocol)
8. [Design Decisions](#-design-decisions)
9. [Installation](#-installation)
10. [Running the Full Pipeline](#-running-the-full-pipeline)
11. [Web Application](#-web-application)
12. [Product Roadmap (planned)](#-product-roadmap-planned)
13. [Testing Strategy](#-testing-strategy)
14. [Repository Structure](#-repository-structure)
15. [Documentation](#-documentation)
16. [Limitations](#-limitations)
17. [Responsible Use](#-responsible-use)
18. [Risks & Mitigations](#-risks--mitigations)
19. [Research Roadmap](#-research-roadmap)
20. [Reproducibility](#-reproducibility)
21. [Troubleshooting](#-troubleshooting)
22. [FAQ](#-faq)
23. [Glossary](#-glossary)
24. [Contributing](#-contributing)
25. [Citation](#-citation)
26. [License](#-license)

---

## 🎯 Overview

Spectral datasets usually contain **many repeated scans of the same plant**. When those replicates land in both training and validation sets, models memorise plants instead of learning stress signatures, and reported accuracy looks better than it really is. TerraSpectra is built around one rule:

> **No information from a validation plant may ever reach training.**

| # | Task | What it does | Core modules |
|---|------|--------------|--------------|
| 1 | **Detection & Diagnosis** | Preprocess spectra, extract vegetation indices, benchmark Random Forest, XGBoost, SVM (RBF), PLS-DA and Neural MLP in grouped CV | `preprocessing.py`, `features.py`, `evaluation.py` |
| 2 | **Interpretability & Early Detection** | Rank wavelengths and indices with SHAP, measure lead time on holdout plants, serve live and batch scoring | `inference.py` |
| 3 | **Temporal Forecasting** | Sliding windows (`W = 3`) forecasting NDVI<sub>t+k</sub>, `k ∈ {1, 2, 3}`, vs Persistence, Ridge and Random Forest | `sequences.py` |

**Who is it for?** Researchers, students and phenotyping teams who need a transparent, leakage-safe baseline for spectral stress analysis, and, via the [product roadmap](#-product-roadmap-planned), breeding and phenotyping organizations that need trustworthy analytics for stress trials.

### Project at a glance

| | |
|---|---|
| **Primary data** | 79 plants · 2 genotypes · 31 dates · 10 bands (365–970 nm) · 2,272 clean scans |
| **Companion data** | 120 synthetic scans × 61 bands (400–1000 nm), 4 disease stages |
| **Classifiers** | Random Forest · XGBoost · SVM (RBF) · PLS-DA · Neural MLP |
| **Forecasters** | Persistence · Lag-Feature Ridge · Lag-Feature Random Forest |
| **Indices** | NDVI · NDRE · PRI · MCARI · Red-Edge Position |
| **Interface** | Express + Node web workbench over cached Python models |

---

## 📊 Key Results

### 🔒 Leakage changes the story
**XGBoost, Feature Set E (Macro-F1):**

| Split strategy | Macro-F1 |
| --- | :---: |
| `StratifiedGroupKFold(plant_id)`, honest | **0.4877** |
| Naive random split, leaky | 0.5758 |
| **Inflation from leakage** | **+0.0881** |

> **Takeaway:** ignoring plant identity inflates performance by roughly 9 F1 points. Every headline number in this project uses the grouped figure.

### 📈 Forecasting beats Persistence at every horizon
Setup: `W = 3`, 1,828–1,986 sequences depending on horizon. At `k = +3`:

| Model | MAE ↓ | R² ↑ |
| --- | :---: | :---: |
| Persistence baseline (ŷ<sub>t+k</sub> = y<sub>t</sub>) | 0.0688 | 0.7758 |
| **Lag-Feature Random Forest** | **0.0327** | **0.9425** |
| **MAE reduction** | **52.5%** | |

> **How to read this:** classifying drought stress from 10 bands is genuinely hard once leakage is removed, while short-horizon NDVI forecasting is far more tractable.
>
> **Caveat (planned checks):** `k` currently counts scan dates, not calendar days, and NDVI is strongly autocorrelated. The [testing strategy](#-testing-strategy) adds a linear-trend baseline, a feature-ablation test and day-based horizons before these numbers are used in any sales claim.

---

## 🚀 Quick Start

```bash
# 1. Environment
python3 -m venv .venv && source .venv/bin/activate
pip install --upgrade pip && pip install -r requirements.txt

# 2. Place the Zenodo CSVs in data/raw/, then verify and run a core stage
python3 src/pipeline/verify_env.py
python3 src/pipeline/run_day5_baselines.py      # grouped-CV baselines + leakage audit

# 3. Build the model cache and launch the app
python3 src/inference.py --action warm-cache
npm install && npm run dev                      # http://localhost:3000
```

> Stages feed each other. For a clean first run, use the [full ordered pipeline](#-running-the-full-pipeline).

---

## 🗂 Data Sources

| Dataset | Origin | Licence | Scope & Limitations |
| --- | --- | --- | --- |
| **Primary Multi-Temporal Plant Spectra**<br>`data/raw/Multispectral_Reflectance.csv` + `experimental_design.csv` | Zenodo [`10.5281/zenodo.22755812`](https://doi.org/10.5281/zenodo.22755812), *Plant Phenotyping and Environmental Stress Dataset* | **CC-BY-4.0** | 2,285 rows (2,272 clean valid scans), 79 plants (`Plant_ID`), 2 genotypes, 31 dates, 10 bands (365–970 nm). Labels are **abiotic water/drought stress** (`Control 40%` vs `Drought 10%`), **not** pathogen inoculation. |
| **Companion Synthetic Benchmark**<br>`data/raw/synthetic_leaf_disease_spectra_v1.csv` | Local generator: `src/pipeline/generate_synthetic_spectra.py` | **Apache-2.0** | 120 scans × 61 bands (400–1000 nm, 10 nm step), 4 stages (`Healthy`, `Early_Chlorosis`, `Moderate_Blight`, `Severe_Necrosis`), 5 dates. Tagged `SYNTHETIC_CONTROLLED_STRESS`. |

Files in `data/raw/` are **immutable**. Please cite the Zenodo record if you reuse the data. Synthetic results must never be presented as real-data performance.

---

## 🔬 Methodology

```mermaid
flowchart LR
    A[Raw spectra<br/>Zenodo + Synthetic] --> B[Preprocessing<br/>BadBand · SG · SNV/MSC]
    B --> C[Vegetation indices]
    C --> D[Feature Sets A–E<br/>train-only PCA · RF+MI]
    D --> E[Grouped CV<br/>StratifiedGroupKFold]
    E --> F[Models<br/>RF · XGB · SVM · PLS-DA · MLP]
    F --> G[SHAP & lead-time]
    B --> H[Sequences W=3]
    H --> I[Forecasters<br/>Persistence · Ridge · RF]
    F --> J[Cached inference bundle]
    I --> J
    J --> K[Web workbench]
```

### Preprocessing (`src/preprocessing.py`)

| Step | Purpose |
| --- | --- |
| `BadBandDropper` | Drops the noisy 365 nm UV band |
| `ReflectanceSanitizer` | Cleans invalid reflectance values |
| Savitzky–Golay | Denoises spectra |
| SNV / MSC | Scatter normalization |
| First derivative | Emphasises spectral shape over absolute level |

### Features (`src/features.py`)
Uncentered vegetation indices plus **Feature Sets A–E**, built with train-only PCA and RF + mutual-information (MI) selection.

### Models

| Task | Models |
| --- | --- |
| Classification | Random Forest · XGBoost · SVM (RBF) · PLS-DA (`PLSDAClassifier`) · Neural MLP |
| Forecasting | Persistence · Lag-Feature Ridge · Lag-Feature Random Forest |
| Planned (Week 3) | 1D-CNN · GRU / LSTM · *(optional)* 3D-CNN |

### Zero-Leakage Guarantees

| Guarantee | How it is enforced |
| --- | --- |
| Plant-level separation | All splits keyed on `Plant_ID` |
| Fit-on-train-only | PCA, RF + MI selection and scalers fit inside each training fold |
| Frozen folds | CV splits saved in `data/processed/*.json`, shared by all models |
| Chronological forecasting | Windows respect time order; `GroupKFold(plant_id)` |
| Explicit audit | Stage 5 quantifies the naive-vs-grouped gap |

---

## 🌱 Vegetation Indices

Standard literature definitions are shown below. Exact band choices for the 10-band dataset (nearest available band per wavelength) are implemented in `src/features.py`.

| Index | Common formula | Sensitive to |
| --- | --- | --- |
| **NDVI** | (NIR − Red) / (NIR + Red) | Canopy greenness / biomass |
| **NDRE** | (NIR − RedEdge) / (NIR + RedEdge) | Chlorophyll content, early stress |
| **PRI** | (R531 − R570) / (R531 + R570) | Xanthophyll cycle, light-use efficiency |
| **MCARI** | [(R700 − R670) − 0.2 (R700 − R550)] × (R700 / R670) | Chlorophyll absorption |
| **REP** | Wavelength of steepest red-edge slope (~680–750 nm) | Chlorophyll status (red-edge shift) |

---

## 🧪 Evaluation Protocol

| Item | Setting |
| --- | --- |
| Classification CV | Frozen 5-fold `StratifiedGroupKFold(plant_id)` |
| Forecasting CV | `GroupKFold(plant_id)` |
| Classification metric | Macro-F1 from out-of-fold (OOF) predictions |
| Forecasting metrics | MAE and R², compared against Persistence (linear-trend baseline planned) |
| Early detection | Lead time on unseen holdout plants (reference definition to be fixed; see roadmap) |
| Interpretability | SHAP on validation folds only |
| Comparison rule | All models evaluated on identical saved folds |

---

## 🧠 Design Decisions

| Decision | Rationale |
| --- | --- |
| Group by `Plant_ID`, not by row | Replicate scans are correlated; row-level splits reward memorisation |
| Report grouped metrics only | Honest numbers over flattering ones; the naive figure is shown solely as a leakage audit |
| Macro-F1 over accuracy | Treats classes equally and is robust to imbalance |
| Persistence as forecasting baseline | A strong, simple reference; any gain over it is real signal (to be hardened with a trend baseline) |
| Train-only PCA / feature selection | Prevents validation information leaking through the feature pipeline |
| SHAP on validation folds | Explanations reflect behaviour on unseen plants |
| Deep models treated as optional | A solid baseline, a working demo and a clear report outrank an unfinished deep model |
| Synthetic data clearly tagged | Useful for pipeline validation, never mixed into real-data claims |

---

## ⚙️ Installation

**Prerequisites:** Python 3.10+ and Node.js 18+ with npm (recommended minimums; adjust to your tested environment).

```bash
python3 -m venv .venv
source .venv/bin/activate            # Windows: .venv\Scripts\activate
pip install --upgrade pip
pip install -r requirements.txt
```

**Tech stack:** Python · NumPy · pandas · scikit-learn · XGBoost · PyTorch · `spectral` / `rasterio` / `h5py` (cube I/O) · matplotlib / plotly · SHAP · Node.js + Express · Git/GitHub.

---

## 🔁 Running the Full Pipeline

```bash
# Stage 0: Verify core Python stack imports
python3 src/pipeline/verify_env.py

# Stage 1: Inspect dataset shapes, wavelengths & Plant_ID grouping keys
python3 src/data.py

# Stage 2: Exploratory Data Analysis → Figures 01–04
python3 src/pipeline/run_day2_eda.py

# Stage 3: Leak-free preprocessing → Figures 05–06
python3 src/pipeline/run_day3_preprocessing.py

# Stage 4: Vegetation indices, train-only PCA / RF+MI Sets A–E → Figures 07–08
python3 src/pipeline/run_day4_features.py

# Stage 5: Grouped-CV baselines + leakage audit → Figures 09–10
python3 src/pipeline/run_day5_baselines.py

# Stage 6: Error analysis, SHAP alignment, tuning, forecasting → Figures 11–13
python3 src/pipeline/run_day6_error_and_forecast.py

# Stage 7: Neural comparator, Week 3 readiness & inference model cache
python3 src/week3_models.py
python3 src/inference.py --action warm-cache
```

| Stage | Script | Produces |
| :---: | --- | --- |
| 0 | `verify_env.py` | Environment check |
| 1 | `data.py` | Dataset summary |
| 2 | `run_day2_eda.py` | Figures 01–04 |
| 3 | `run_day3_preprocessing.py` | Preprocessed matrices, Figures 05–06 |
| 4 | `run_day4_features.py` | Sets A–E, Figures 07–08 |
| 5 | `run_day5_baselines.py` | Baseline table, leakage audit, Figures 09–10 |
| 6 | `run_day6_error_and_forecast.py` | Error / SHAP / forecast results, Figures 11–13 |
| 7 | `week3_models.py`, `inference.py` | MLP comparator, cached inference bundle |

### Outputs

| Location | Contents |
| --- | --- |
| `reports/day*_metrics.json` | Structured per-stage metrics |
| `reports/day5_baseline_results.csv` | Baseline results table |
| `reports/experiment_log.csv` | Reproducible experiment tracker |
| `reports/figures/` | Publication PNG charts (01–13) |
| `data/processed/` | Preprocessed matrices, Sets A–E (`.npz`), CV splits (`.json`), cached inference bundle |

---

## 🖥 Web Application

**Current state (implemented):** an Express server bridging to the cached Python models.

```mermaid
flowchart LR
    U[Browser<br/>localhost:3000] --> S[server.ts<br/>Express API]
    S --> P[src/inference.py]
    P --> C[(Cached inference bundle<br/>data/processed/)]
```

```bash
python3 src/inference.py --action warm-cache   # build the model cache first
npm install
npm run dev
# Open http://localhost:3000
```

| Capability | Description |
| --- | --- |
| Live spectrum classification | Score a single spectrum in real time |
| Batch CSV scoring | Score many scans from a CSV |
| NDVI forecasting | Forecast future canopy NDVI from a plant's recent scans |
| Early-detection lead time | See how far ahead stress is flagged |

<!-- TODO: add screenshots, e.g. docs/images/workbench.png -->

---

## 🚢 Product Roadmap (planned)

> Everything in this section is **planned, not yet built**. It describes how TerraSpectra could become a product for breeding, phenotyping and controlled-environment teams. No market research was run for it; company types and competitors must be validated through customer interviews.

### What can be sold today vs later

| Asset | Readiness | Note |
| --- | :---: | --- |
| Validation-and-audit toolkit ("is your reported accuracy real?") | 🟢 | Strongest differentiator; usable as a service now |
| NDVI forecasting engine | 🟡 | Strong numbers; needs trend baseline, ablation and day-based horizons |
| Early-stress alerts | 🟡 | Needs an agreed "visible onset" reference to measure lead time |
| Stress classifier | 🔴 | Grouped Macro-F1 ≈ 0.49; roadmap item pending diagnosis |

### Target customers

| Option | Customer | Priority |
| --- | --- | :---: |
| **A. Phenotyping & trial analytics** | Seed/breeding companies, university phenotyping labs, ag-research orgs | Beachhead |
| B. Greenhouse / vertical-farm stress alerts | Controlled-environment growers | Second step |
| C. Model-validation audit service | Agri-AI startups | Run in parallel for early revenue |
| D. Field / satellite monitoring | Large farms, insurers | Avoid for now (needs field data) |

**Positioning:** *Spectral stress analytics you can trust: leak-free validation, early-warning forecasts, and explainable results for plant trials.*

### 16-week plan

| Weeks | Build track | Go-to-market track |
| :---: | --- | --- |
| 1–2 | Reproduce headline numbers; diagnose classifier; time-aware labels; test harness + CI. **Week-2 decision gate** | Customer discovery interviews begin (weeks 1–4, 15–20 interviews) |
| 3–4 | Calibration, uncertainty, out-of-distribution guard, FastAPI service, Docker, **auth and tenant isolation** | Validation-audit outreach starts (weeks 3–8) |
| 5–6 | Website and app MVP: upload, prediction, forecast, **Leakage Lab** | Leakage Lab demo live on staging |
| 7–8 | Robustness, generalization, load and security tests; model card; release-gate review | Pilot contracts, DPA, success criteria |
| 9–16 | Fixes from pilot feedback | **Paid pilots in shadow mode** (6–8 weeks) |
| 15–16 | v1 launch | Pricing finalized; case study; paying-customer pipeline |

**Week-2 decision gate:** if grouped Macro-F1 after time-aware relabeling clears a threshold set *beforehand*, lead with classifier + forecasting. Otherwise lead with forecasting + validation audit and keep the classifier on the roadmap.

### Planned product surface

| Area | Features |
| --- | --- |
| Public site | Landing page · **Interactive Leakage Lab** (toggle naive vs grouped split and watch the score drop live) · live demo (synthetic data clearly labeled) · docs and methodology · pricing and pilot request |
| App | Upload with band-mapping wizard · spectrum explorer · prediction with uncertainty and SHAP · forecast view in calendar days with confidence band · early-detection timeline · batch scoring and report export · model card page · auth and tenant isolation · consent and retention controls · admin |

### Target architecture

| Layer | Planned choice |
| --- | --- |
| Frontend | Next.js / React with Plotly |
| API | FastAPI model service (replaces Express spawning Python) |
| Models | Versioned bundles (ONNX or joblib), tracked with MLflow |
| Jobs | Celery or RQ queue for batch and long runs |
| Storage | Postgres + S3-style object storage |
| Ops | Docker, CI/CD, staging + production, monitoring, structured logging |
| Security | Auth, per-tenant isolation, upload validation, rate limits, encryption at rest and in transit |

### Model hardening tasks

1. Reproduce the headline numbers from a clean checkout.
2. Diagnose the classifier per date and per genotype; relabel by days since stress onset; consider a severity or regression target.
3. Define "visible onset" before measuring early-detection lead time.
4. Forecast in calendar days (scan spacing is irregular); add a linear-trend baseline; ablate features to rule out leakage.
5. Calibrate probabilities and add conformal prediction intervals.
6. Add an out-of-distribution guard and drift monitoring.
7. Make input sensor-agnostic by resampling to a canonical wavelength grid.
8. *(Stretch)* Validate on a second real dataset (another crop, site or sensor).

### Commercial model (to be set from interviews)
Per-project or per-seat subscriptions for labs, per-site subscriptions for growers, and a fixed-fee validation audit. No prices are set yet.

---

## ✅ Testing Strategy

Multiple layers protect the zero-leakage promise and the business claims. "Run in" is the suggested CI placement.

| Layer | What it checks | Run in |
| --- | --- | :---: |
| Reproducibility | Clean checkout reproduces 0.4877, 0.5758, 0.0327 and 0.0688 within tolerance | Release |
| Unit | Index maths vs hand-computed values; SNV mean 0 / std 1; `BadBandDropper` removes 365 nm | PR |
| Leakage guards | No `Plant_ID` overlap in any fold; PCA/selectors fit on training indices only; shuffled-ID run fails the audit | PR |
| Data validation | Schema, wavelength range, reflectance bounds, NaN/duplicates | PR |
| Sanity | **Label-shuffle** drops Macro-F1 to chance; constant baseline; permutation importance agrees with SHAP | PR |
| Statistical rigor | Repeated grouped CV across seeds; bootstrap-over-plants intervals; paired tests | Nightly |
| Generalization | Leave-one-genotype-out; leave-date-block-out; cross-dataset; synthetic-to-real caution | Nightly |
| Robustness | Noise, band dropout, brightness scale, wavelength shift; metric-drop curve | Nightly |
| Calibration | Expected calibration error, reliability curves, interval coverage | Release |
| Forecasting | Rolling-origin per horizon vs Persistence **and** linear trend; error by plant and date | Nightly |
| Forecast leakage ablation | No target-derived or treatment-label features inflating R² | PR |
| Irregular date spacing | Error by gap length in calendar days | Nightly |
| Early detection | Lead-time distribution vs the defined onset reference, with false-alarm rate on controls | Release |
| API | Contract, invalid input, golden-output regression | PR |
| Performance | p95 latency, batch throughput, cold start (k6 or Locust) | Release |
| UI / E2E | Upload → score → forecast → export (Playwright); browser matrix; accessibility | Release |
| Security | Auth and tenant isolation, upload fuzzing, dependency scans | Release |

### Release gates
Release is **READY only when every gate passes**. Targets below are placeholders until real numbers exist.

| Gate | Rule |
| --- | --- |
| Forecast MAE at `k=+1`, `+2`, `+3` | ≤ Persistence MAE, with intervals excluding zero and a win over the trend baseline |
| Label-shuffle Macro-F1 | ≤ chance + tolerance (chance = 1 / number of classes for balanced data) |
| Leakage test violations | = 0 |
| Calibration error (ECE) | ≤ agreed threshold |
| Interval coverage gap | ≤ agreed threshold |
| Robustness drop | ≤ agreed budget |
| API p95 latency | ≤ target agreed with first pilot customer |

### Planning audit
The first version of the plan was audited for flaws. Fixed in the current plan: the timeline conflicted with go-to-market (discovery too late); a 6–8 week pilot could not fit a 12-week schedule (now 16 weeks); there was no go/no-go decision (week-2 gate added); "chance" was undefined; forecasts were only gated at `k=+3`; horizons counted scan dates, not days; lead time had no reference; the only forecast baseline was Persistence; security came too late; there was no early revenue path; customer-data rights were unplanned; and no step re-ran the headline numbers. Team size and budget are **not** modeled.

---

## 📁 Repository Structure

```text
.
├── data/
│   ├── raw/                  # Immutable Zenodo CC-BY-4.0 CSVs + synthetic fallback CSV
│   └── processed/            # Preprocessed matrices, Sets A–E (.npz), CV splits (.json), inference bundle
├── docs/
│   ├── project_report.md     # Draft technical report (Sections 1–4 complete, 5–6 outlined + citations)
│   ├── weekly_mentor_update.md  # Milestone summary & Week 3 confirmation request
│   ├── week3_plan.md         # Week 3 1D-CNN, GRU/LSTM & light tuning roadmap
│   ├── project_brief.md      # Scope & metrics framing
│   ├── dataset_note.md       # Portal audit & metadata decision log
│   ├── TerraSpectra_Productization_Plan_v2.xlsx   # Product, test and go-to-market plan (suggested location)
│   └── ...                   # Per-stage technical notes
├── notebooks/                # Reproducible EDA, preprocessing, feature, baseline & error notebooks
├── reports/
│   ├── day*_metrics.json
│   ├── day5_baseline_results.csv
│   ├── experiment_log.csv
│   └── figures/              # PNG charts (01–13)
├── src/
│   ├── data.py               # Unified loader (Primary Zenodo + Synthetic)
│   ├── preprocessing.py      # BadBandDropper, ReflectanceSanitizer, SavitzkyGolay, SNV/MSC, 1st derivative
│   ├── features.py           # NDVI, NDRE, PRI, REP, MCARI, train-only PCA, RF+MI selection, Sets A–E
│   ├── evaluation.py         # StratifiedGroupKFold harness, PLSDAClassifier, OOF metrics
│   ├── sequences.py          # Sliding windows & Persistence/Ridge/RF forecasters
│   ├── inference.py          # Live classifier, CSV scorer, forecaster & lead-time engine
│   ├── week3_models.py       # Neural MLP comparator & 1D-CNN / GRU specifications
│   └── pipeline/             # CLI-runnable stage scripts
├── server.ts                 # Express API bridge to Python models
├── README.md
└── requirements.txt
```

---

## 📚 Documentation

| Document | Purpose |
| --- | --- |
| [`docs/project_report.md`](docs/project_report.md) | Full technical report draft |
| [`docs/project_brief.md`](docs/project_brief.md) | Scope, goals and metric framing |
| [`docs/dataset_note.md`](docs/dataset_note.md) | Dataset audit and metadata decisions |
| [`docs/week3_plan.md`](docs/week3_plan.md) | Deep-learning roadmap (1D-CNN, GRU/LSTM) |
| [`docs/weekly_mentor_update.md`](docs/weekly_mentor_update.md) | Progress summary for mentor review |
| `docs/TerraSpectra_Productization_Plan_v2.xlsx` | Plan audit, features, tests, release gates, go-to-market, 16-week timeline, risk register |

---

## ⚠️ Limitations

- **Abiotic, not biotic stress:** primary labels are water/drought stress. Do **not** read results as pathogen or disease detection on real crops.
- **Classifier not product-grade:** grouped Macro-F1 ≈ 0.49 (XGBoost, Set E) is close to chance for a balanced two-class label.
- **Forecast claims not yet stress-tested:** horizon `k` counts scan dates (31 dates, likely irregular spacing), NDVI is strongly autocorrelated, and Persistence is the only baseline so far.
- **Early-detection lead time lacks a fixed reference** for "visible onset".
- **Synthetic data is not field data:** it validates the pipeline and dense-band behavior only.
- **Coarse spectral resolution:** 10 bands (365–970 nm) limit fine red-edge and derivative features.
- **Small cohort:** 79 plants and 2 genotypes limit claims about other species and environments.
- **Controlled conditions:** results may not transfer to field imagery without re-validation.
- **Product plan unvalidated:** customer segments, pricing and competitors come from planning, not market research.

---

## 🛡 Responsible Use

- Use this project for **research, education and decision support**, not as the sole basis for agronomic or commercial decisions.
- Re-validate on your own species, sensors and conditions before relying on any prediction.
- Report grouped, out-of-fold metrics. Do not present naive-split numbers as model performance.
- Keep synthetic and real data results clearly separate, including in demos.
- For customer data: obtain consent, agree retention, and never reuse it for retraining without explicit opt-in.

---

## 🛡 Risks & Mitigations

| Risk | Mitigation |
| --- | --- |
| Classifier stays near chance | Week-2 decision gate; lead with forecasting + validation audit |
| Forecast gains inflated by autocorrelation or leakage | Linear-trend baseline, feature ablation, calendar-day horizons |
| Few plants / genotypes limit transfer | Second dataset, pilot data, honest model card |
| Curse of dimensionality | Band selection or PCA (train-only), strong regularization, cross-validation |
| Data leakage | Group-based splits on `Plant_ID` plus an explicit leakage audit |
| Customer data rights block pilots | DPA, retention and retraining-consent terms before the first pilot |
| Tenant-isolation or security flaw | Built in weeks 3–4; security tests before pilots |
| Pilots overrun or drop out | Written success criteria; 2–3 pilots in parallel |
| Time overrun | Treat the 3D-CNN as optional; a solid baseline, working demo and clear report beat an unfinished deep model |
| Team capacity | Not modeled; confirm team size and cut lowest-priority features first |
| Plagiarism / attribution | Original code and text; cite every dataset and paper used |

---

## 🗺 Research Roadmap

| Status | Milestone |
| :---: | --- |
| ✅ | Leak-free preprocessing and feature pipeline |
| ✅ | Grouped-CV baselines (RF, XGBoost, SVM, PLS-DA) and leakage audit |
| ✅ | SHAP interpretability and early-detection lead time |
| ✅ | Multi-horizon forecasting (Persistence / Ridge / RF) |
| ✅ | Neural MLP comparator and live inference app |
| 🔄 | 1D-CNN and GRU / LSTM models (`docs/week3_plan.md`) |
| ⬜ | Light hyperparameter tuning across models |
| ⬜ | Finish report Sections 5–6 |
| ⬜ | *(Optional)* 3D-CNN on hyperspectral cubes |

The commercial roadmap is in [Product Roadmap (planned)](#-product-roadmap-planned).

---

## 🔁 Reproducibility

- [x] Frozen CV folds saved to `data/processed/`
- [x] Preprocessing, PCA and selection fit on training folds only
- [x] Per-stage metrics in `reports/day*_metrics.json`
- [x] Experiment tracker in `reports/experiment_log.csv`
- [x] Immutable raw data
- [ ] Clean-checkout rerun reproduces the headline numbers (planned test)
- [ ] Pin random seeds and dependency versions in `requirements.txt` (confirm)

---

## 🩺 Troubleshooting

| Problem | Likely fix |
| --- | --- |
| `ModuleNotFoundError` | Activate `.venv`, re-run `pip install -r requirements.txt`, check with `verify_env.py` |
| Web app shows no predictions | Run `python3 src/inference.py --action warm-cache` first |
| Missing data file errors | Confirm both Zenodo CSVs are in `data/raw/` with exact filenames |
| Port 3000 already in use | Stop the other process or change the port in `server.ts` |
| A later stage fails | Run earlier stages first; each stage's outputs feed the next |

---

## ❓ FAQ

**Why is Macro-F1 only ~0.49?**
The evaluation is honest: plants never cross folds and the data has only 10 bands. For a balanced two-class label that is near chance. The naive split's 0.5758 is inflated by leakage.

**Is this disease detection?**
No. The real data captures drought stress. The synthetic benchmark simulates disease stages but is not real.

**Why compare against Persistence, and is that enough?**
It is a strong, simple baseline, and a 52.5% MAE cut at `k = +3` is a good sign. A linear-trend baseline and a feature-ablation test are planned to confirm the gain is real.

**Why group by `Plant_ID`?**
Repeated scans of one plant are highly correlated. Grouping stops the model being rewarded for recognising a plant it has already seen.

**Can I use my own data?**
Yes, if it provides a plant identifier, wavelengths and a label. Adapt `src/data.py` to load it and keep the grouped-CV rules.

**Is the product roadmap committed?**
No. It is a plan to be validated with customer interviews and a week-2 decision gate.

---

## 📖 Glossary

| Term | Meaning |
| --- | --- |
| **Leakage** | Information from validation data influencing training, inflating metrics |
| **Grouped CV** | Cross-validation where all samples of one group (plant) stay in the same fold |
| **OOF** | Out-of-fold: predictions made on data a model did not train on |
| **Macro-F1** | F1 averaged equally across classes |
| **Label-shuffle test** | Retrain with shuffled labels; a sound pipeline must fall to chance |
| **Conformal prediction** | Method producing prediction intervals with a target coverage |
| **ECE** | Expected calibration error |
| **SNV / MSC** | Standard Normal Variate / Multiplicative Scatter Correction |
| **SG filter** | Savitzky–Golay smoothing filter |
| **SHAP** | Shapley-value-based feature attribution |
| **PLS-DA** | Partial Least Squares Discriminant Analysis |
| **REP** | Red-Edge Position |
| **Persistence** | Baseline that predicts the future equals the latest observation |
| **Lead time** | How much earlier stress is detected than a reference point |
| **DPA** | Data-processing agreement |

---

## 🤝 Contributing

1. Fork the repo and create a feature branch.
2. Keep all splits grouped by `Plant_ID`; fit every transform on training data only.
3. Log new experiments in `reports/experiment_log.csv`.
4. Include before/after grouped-CV metrics in your pull request.
5. Add or update tests; leakage and label-shuffle tests must pass.
6. Cite any new dataset or paper and write original code and text.

---

## 📚 Citation

If you use TerraSpectra or its data, please cite the source dataset:

> *Plant Phenotyping and Environmental Stress Dataset.* Zenodo. https://doi.org/10.5281/zenodo.22755812 (CC-BY-4.0)

```bibtex
@dataset{terraspectra_source,
  title     = {Plant Phenotyping and Environmental Stress Dataset},
  publisher = {Zenodo},
  doi       = {10.5281/zenodo.22755812},
  license   = {CC-BY-4.0}
}
```

<!-- TODO: add original dataset authors and year from the Zenodo record -->

---

## 📄 License

| Component | Licence |
| --- | --- |
| Source code | See `LICENSE` in the repository root |
| Primary dataset | CC-BY-4.0 (attribution required) |
| Synthetic benchmark | Apache-2.0 |

---

<div align="center">

**TerraSpectra**: spectral machine learning you can trust, because it never peeks. 🌿

</div>
<div align="center">

# 🌿 TerraSpectra

### Hyperspectral Crop Stress Detection & Temporal Forecasting

**Honest, leak-free spectral machine learning: from raw leaf reflectance to explainable stress detection, multi-horizon canopy forecasts, and a path to a real product.**

![Python](https://img.shields.io/badge/Python-3.10%2B-blue)
![Node](https://img.shields.io/badge/Node.js-18%2B-339933)
![scikit-learn](https://img.shields.io/badge/scikit--learn-ML-F7931E)
![XGBoost](https://img.shields.io/badge/XGBoost-GBDT-017CEE)
![PyTorch](https://img.shields.io/badge/PyTorch-NN-EE4C2C)
![SHAP](https://img.shields.io/badge/SHAP-Explainable-purple)
![Validation](https://img.shields.io/badge/CV-StratifiedGroupKFold(plant__id)-orange)
![Data](https://img.shields.io/badge/Data-CC--BY--4.0-green)
![Status](https://img.shields.io/badge/Status-Research%20prototype%20→%20productization-yellow)

[**Quick Start**](#-quick-start) ·
[**Results**](#-key-results) ·
[**Methodology**](#-methodology) ·
[**Web App**](#-web-application) ·
[**Product Roadmap**](#-product-roadmap-planned) ·
[**Testing**](#-testing-strategy) ·
[**Limitations**](#-limitations)

</div>

---

## ✨ Highlights

| | |
|---|---|
| 🔒 **Zero-leakage by design** | Every split is grouped by `Plant_ID`; every transform is fit on training folds only |
| 📉 **Leakage quantified** | A naive split inflates XGBoost Macro-F1 by **+0.0881** (0.4877 honest vs 0.5758 leaky) |
| 📈 **Strong forecasting** | Lag-Feature Random Forest cuts `k=+3` NDVI MAE by **52.5%** vs Persistence (R² **0.9425**) |
| 🔍 **Explainable** | Validation-fold SHAP ranks wavelengths and indices; early-detection lead time on unseen plants |
| 🧪 **Reproducible** | Frozen folds, per-stage JSON metrics, experiment log, immutable raw data |
| 🖥 **Usable** | Live spectrum classifier, batch CSV scorer and NDVI forecaster in a web workbench |

> **Honest status:** this is a research prototype. The forecasting engine is the most mature asset. The stress classifier is **not yet product-grade** (grouped Macro-F1 ≈ 0.49, close to chance for a balanced two-class label). See [Limitations](#-limitations) and the [Product Roadmap](#-product-roadmap-planned).

---

## 🧭 Table of Contents

1. [Overview](#-overview)
2. [Key Results](#-key-results)
3. [Quick Start](#-quick-start)
4. [Data Sources](#-data-sources)
5. [Methodology](#-methodology)
6. [Vegetation Indices](#-vegetation-indices)
7. [Evaluation Protocol](#-evaluation-protocol)
8. [Design Decisions](#-design-decisions)
9. [Installation](#-installation)
10. [Running the Full Pipeline](#-running-the-full-pipeline)
11. [Web Application](#-web-application)
12. [Product Roadmap (planned)](#-product-roadmap-planned)
13. [Testing Strategy](#-testing-strategy)
14. [Repository Structure](#-repository-structure)
15. [Documentation](#-documentation)
16. [Limitations](#-limitations)
17. [Responsible Use](#-responsible-use)
18. [Risks & Mitigations](#-risks--mitigations)
19. [Research Roadmap](#-research-roadmap)
20. [Reproducibility](#-reproducibility)
21. [Troubleshooting](#-troubleshooting)
22. [FAQ](#-faq)
23. [Glossary](#-glossary)
24. [Contributing](#-contributing)
25. [Citation](#-citation)
26. [License](#-license)

---

## 🎯 Overview

Spectral datasets usually contain **many repeated scans of the same plant**. When those replicates land in both training and validation sets, models memorise plants instead of learning stress signatures, and reported accuracy looks better than it really is. TerraSpectra is built around one rule:

> **No information from a validation plant may ever reach training.**

| # | Task | What it does | Core modules |
|---|------|--------------|--------------|
| 1 | **Detection & Diagnosis** | Preprocess spectra, extract vegetation indices, benchmark Random Forest, XGBoost, SVM (RBF), PLS-DA and Neural MLP in grouped CV | `preprocessing.py`, `features.py`, `evaluation.py` |
| 2 | **Interpretability & Early Detection** | Rank wavelengths and indices with SHAP, measure lead time on holdout plants, serve live and batch scoring | `inference.py` |
| 3 | **Temporal Forecasting** | Sliding windows (`W = 3`) forecasting NDVI<sub>t+k</sub>, `k ∈ {1, 2, 3}`, vs Persistence, Ridge and Random Forest | `sequences.py` |

**Who is it for?** Researchers, students and phenotyping teams who need a transparent, leakage-safe baseline for spectral stress analysis, and, via the [product roadmap](#-product-roadmap-planned), breeding and phenotyping organizations that need trustworthy analytics for stress trials.

### Project at a glance

| | |
|---|---|
| **Primary data** | 79 plants · 2 genotypes · 31 dates · 10 bands (365–970 nm) · 2,272 clean scans |
| **Companion data** | 120 synthetic scans × 61 bands (400–1000 nm), 4 disease stages |
| **Classifiers** | Random Forest · XGBoost · SVM (RBF) · PLS-DA · Neural MLP |
| **Forecasters** | Persistence · Lag-Feature Ridge · Lag-Feature Random Forest |
| **Indices** | NDVI · NDRE · PRI · MCARI · Red-Edge Position |
| **Interface** | Express + Node web workbench over cached Python models |

---

## 📊 Key Results

### 🔒 Leakage changes the story
**XGBoost, Feature Set E (Macro-F1):**

| Split strategy | Macro-F1 |
| --- | :---: |
| `StratifiedGroupKFold(plant_id)`, honest | **0.4877** |
| Naive random split, leaky | 0.5758 |
| **Inflation from leakage** | **+0.0881** |

> **Takeaway:** ignoring plant identity inflates performance by roughly 9 F1 points. Every headline number in this project uses the grouped figure.

### 📈 Forecasting beats Persistence at every horizon
Setup: `W = 3`, 1,828–1,986 sequences depending on horizon. At `k = +3`:

| Model | MAE ↓ | R² ↑ |
| --- | :---: | :---: |
| Persistence baseline (ŷ<sub>t+k</sub> = y<sub>t</sub>) | 0.0688 | 0.7758 |
| **Lag-Feature Random Forest** | **0.0327** | **0.9425** |
| **MAE reduction** | **52.5%** | |

> **How to read this:** classifying drought stress from 10 bands is genuinely hard once leakage is removed, while short-horizon NDVI forecasting is far more tractable.
>
> **Caveat (planned checks):** `k` currently counts scan dates, not calendar days, and NDVI is strongly autocorrelated. The [testing strategy](#-testing-strategy) adds a linear-trend baseline, a feature-ablation test and day-based horizons before these numbers are used in any sales claim.

---

## 🚀 Quick Start

```bash
# 1. Environment
python3 -m venv .venv && source .venv/bin/activate
pip install --upgrade pip && pip install -r requirements.txt

# 2. Place the Zenodo CSVs in data/raw/, then verify and run a core stage
python3 src/pipeline/verify_env.py
python3 src/pipeline/run_day5_baselines.py      # grouped-CV baselines + leakage audit

# 3. Build the model cache and launch the app
python3 src/inference.py --action warm-cache
npm install && npm run dev                      # http://localhost:3000
```

> Stages feed each other. For a clean first run, use the [full ordered pipeline](#-running-the-full-pipeline).

---

## 🗂 Data Sources

| Dataset | Origin | Licence | Scope & Limitations |
| --- | --- | --- | --- |
| **Primary Multi-Temporal Plant Spectra**<br>`data/raw/Multispectral_Reflectance.csv` + `experimental_design.csv` | Zenodo [`10.5281/zenodo.22755812`](https://doi.org/10.5281/zenodo.22755812), *Plant Phenotyping and Environmental Stress Dataset* | **CC-BY-4.0** | 2,285 rows (2,272 clean valid scans), 79 plants (`Plant_ID`), 2 genotypes, 31 dates, 10 bands (365–970 nm). Labels are **abiotic water/drought stress** (`Control 40%` vs `Drought 10%`), **not** pathogen inoculation. |
| **Companion Synthetic Benchmark**<br>`data/raw/synthetic_leaf_disease_spectra_v1.csv` | Local generator: `src/pipeline/generate_synthetic_spectra.py` | **Apache-2.0** | 120 scans × 61 bands (400–1000 nm, 10 nm step), 4 stages (`Healthy`, `Early_Chlorosis`, `Moderate_Blight`, `Severe_Necrosis`), 5 dates. Tagged `SYNTHETIC_CONTROLLED_STRESS`. |

Files in `data/raw/` are **immutable**. Please cite the Zenodo record if you reuse the data. Synthetic results must never be presented as real-data performance.

---

## 🔬 Methodology

```mermaid
flowchart LR
    A[Raw spectra<br/>Zenodo + Synthetic] --> B[Preprocessing<br/>BadBand · SG · SNV/MSC]
    B --> C[Vegetation indices]
    C --> D[Feature Sets A–E<br/>train-only PCA · RF+MI]
    D --> E[Grouped CV<br/>StratifiedGroupKFold]
    E --> F[Models<br/>RF · XGB · SVM · PLS-DA · MLP]
    F --> G[SHAP & lead-time]
    B --> H[Sequences W=3]
    H --> I[Forecasters<br/>Persistence · Ridge · RF]
    F --> J[Cached inference bundle]
    I --> J
    J --> K[Web workbench]
```

### Preprocessing (`src/preprocessing.py`)

| Step | Purpose |
| --- | --- |
| `BadBandDropper` | Drops the noisy 365 nm UV band |
| `ReflectanceSanitizer` | Cleans invalid reflectance values |
| Savitzky–Golay | Denoises spectra |
| SNV / MSC | Scatter normalization |
| First derivative | Emphasises spectral shape over absolute level |

### Features (`src/features.py`)
Uncentered vegetation indices plus **Feature Sets A–E**, built with train-only PCA and RF + mutual-information (MI) selection.

### Models

| Task | Models |
| --- | --- |
| Classification | Random Forest · XGBoost · SVM (RBF) · PLS-DA (`PLSDAClassifier`) · Neural MLP |
| Forecasting | Persistence · Lag-Feature Ridge · Lag-Feature Random Forest |
| Planned (Week 3) | 1D-CNN · GRU / LSTM · *(optional)* 3D-CNN |

### Zero-Leakage Guarantees

| Guarantee | How it is enforced |
| --- | --- |
| Plant-level separation | All splits keyed on `Plant_ID` |
| Fit-on-train-only | PCA, RF + MI selection and scalers fit inside each training fold |
| Frozen folds | CV splits saved in `data/processed/*.json`, shared by all models |
| Chronological forecasting | Windows respect time order; `GroupKFold(plant_id)` |
| Explicit audit | Stage 5 quantifies the naive-vs-grouped gap |

---

## 🌱 Vegetation Indices

Standard literature definitions are shown below. Exact band choices for the 10-band dataset (nearest available band per wavelength) are implemented in `src/features.py`.

| Index | Common formula | Sensitive to |
| --- | --- | --- |
| **NDVI** | (NIR − Red) / (NIR + Red) | Canopy greenness / biomass |
| **NDRE** | (NIR − RedEdge) / (NIR + RedEdge) | Chlorophyll content, early stress |
| **PRI** | (R531 − R570) / (R531 + R570) | Xanthophyll cycle, light-use efficiency |
| **MCARI** | [(R700 − R670) − 0.2 (R700 − R550)] × (R700 / R670) | Chlorophyll absorption |
| **REP** | Wavelength of steepest red-edge slope (~680–750 nm) | Chlorophyll status (red-edge shift) |

---

## 🧪 Evaluation Protocol

| Item | Setting |
| --- | --- |
| Classification CV | Frozen 5-fold `StratifiedGroupKFold(plant_id)` |
| Forecasting CV | `GroupKFold(plant_id)` |
| Classification metric | Macro-F1 from out-of-fold (OOF) predictions |
| Forecasting metrics | MAE and R², compared against Persistence (linear-trend baseline planned) |
| Early detection | Lead time on unseen holdout plants (reference definition to be fixed; see roadmap) |
| Interpretability | SHAP on validation folds only |
| Comparison rule | All models evaluated on identical saved folds |

---

## 🧠 Design Decisions

| Decision | Rationale |
| --- | --- |
| Group by `Plant_ID`, not by row | Replicate scans are correlated; row-level splits reward memorisation |
| Report grouped metrics only | Honest numbers over flattering ones; the naive figure is shown solely as a leakage audit |
| Macro-F1 over accuracy | Treats classes equally and is robust to imbalance |
| Persistence as forecasting baseline | A strong, simple reference; any gain over it is real signal (to be hardened with a trend baseline) |
| Train-only PCA / feature selection | Prevents validation information leaking through the feature pipeline |
| SHAP on validation folds | Explanations reflect behaviour on unseen plants |
| Deep models treated as optional | A solid baseline, a working demo and a clear report outrank an unfinished deep model |
| Synthetic data clearly tagged | Useful for pipeline validation, never mixed into real-data claims |

---

## ⚙️ Installation

**Prerequisites:** Python 3.10+ and Node.js 18+ with npm (recommended minimums; adjust to your tested environment).

```bash
python3 -m venv .venv
source .venv/bin/activate            # Windows: .venv\Scripts\activate
pip install --upgrade pip
pip install -r requirements.txt
```

**Tech stack:** Python · NumPy · pandas · scikit-learn · XGBoost · PyTorch · `spectral` / `rasterio` / `h5py` (cube I/O) · matplotlib / plotly · SHAP · Node.js + Express · Git/GitHub.

---

## 🔁 Running the Full Pipeline

```bash
# Stage 0: Verify core Python stack imports
python3 src/pipeline/verify_env.py

# Stage 1: Inspect dataset shapes, wavelengths & Plant_ID grouping keys
python3 src/data.py

# Stage 2: Exploratory Data Analysis → Figures 01–04
python3 src/pipeline/run_day2_eda.py

# Stage 3: Leak-free preprocessing → Figures 05–06
python3 src/pipeline/run_day3_preprocessing.py

# Stage 4: Vegetation indices, train-only PCA / RF+MI Sets A–E → Figures 07–08
python3 src/pipeline/run_day4_features.py

# Stage 5: Grouped-CV baselines + leakage audit → Figures 09–10
python3 src/pipeline/run_day5_baselines.py

# Stage 6: Error analysis, SHAP alignment, tuning, forecasting → Figures 11–13
python3 src/pipeline/run_day6_error_and_forecast.py

# Stage 7: Neural comparator, Week 3 readiness & inference model cache
python3 src/week3_models.py
python3 src/inference.py --action warm-cache
```

| Stage | Script | Produces |
| :---: | --- | --- |
| 0 | `verify_env.py` | Environment check |
| 1 | `data.py` | Dataset summary |
| 2 | `run_day2_eda.py` | Figures 01–04 |
| 3 | `run_day3_preprocessing.py` | Preprocessed matrices, Figures 05–06 |
| 4 | `run_day4_features.py` | Sets A–E, Figures 07–08 |
| 5 | `run_day5_baselines.py` | Baseline table, leakage audit, Figures 09–10 |
| 6 | `run_day6_error_and_forecast.py` | Error / SHAP / forecast results, Figures 11–13 |
| 7 | `week3_models.py`, `inference.py` | MLP comparator, cached inference bundle |

### Outputs

| Location | Contents |
| --- | --- |
| `reports/day*_metrics.json` | Structured per-stage metrics |
| `reports/day5_baseline_results.csv` | Baseline results table |
| `reports/experiment_log.csv` | Reproducible experiment tracker |
| `reports/figures/` | Publication PNG charts (01–13) |
| `data/processed/` | Preprocessed matrices, Sets A–E (`.npz`), CV splits (`.json`), cached inference bundle |

---

## 🖥 Web Application

**Current state (implemented):** an Express server bridging to the cached Python models.

```mermaid
flowchart LR
    U[Browser<br/>localhost:3000] --> S[server.ts<br/>Express API]
    S --> P[src/inference.py]
    P --> C[(Cached inference bundle<br/>data/processed/)]
```

```bash
python3 src/inference.py --action warm-cache   # build the model cache first
npm install
npm run dev
# Open http://localhost:3000
```

| Capability | Description |
| --- | --- |
| Live spectrum classification | Score a single spectrum in real time |
| Batch CSV scoring | Score many scans from a CSV |
| NDVI forecasting | Forecast future canopy NDVI from a plant's recent scans |
| Early-detection lead time | See how far ahead stress is flagged |

<!-- TODO: add screenshots, e.g. docs/images/workbench.png -->

---

## 🚢 Product Roadmap (planned)

> Everything in this section is **planned, not yet built**. It describes how TerraSpectra could become a product for breeding, phenotyping and controlled-environment teams. No market research was run for it; company types and competitors must be validated through customer interviews.

### What can be sold today vs later

| Asset | Readiness | Note |
| --- | :---: | --- |
| Validation-and-audit toolkit ("is your reported accuracy real?") | 🟢 | Strongest differentiator; usable as a service now |
| NDVI forecasting engine | 🟡 | Strong numbers; needs trend baseline, ablation and day-based horizons |
| Early-stress alerts | 🟡 | Needs an agreed "visible onset" reference to measure lead time |
| Stress classifier | 🔴 | Grouped Macro-F1 ≈ 0.49; roadmap item pending diagnosis |

### Target customers

| Option | Customer | Priority |
| --- | --- | :---: |
| **A. Phenotyping & trial analytics** | Seed/breeding companies, university phenotyping labs, ag-research orgs | Beachhead |
| B. Greenhouse / vertical-farm stress alerts | Controlled-environment growers | Second step |
| C. Model-validation audit service | Agri-AI startups | Run in parallel for early revenue |
| D. Field / satellite monitoring | Large farms, insurers | Avoid for now (needs field data) |

**Positioning:** *Spectral stress analytics you can trust: leak-free validation, early-warning forecasts, and explainable results for plant trials.*

### 16-week plan

| Weeks | Build track | Go-to-market track |
| :---: | --- | --- |
| 1–2 | Reproduce headline numbers; diagnose classifier; time-aware labels; test harness + CI. **Week-2 decision gate** | Customer discovery interviews begin (weeks 1–4, 15–20 interviews) |
| 3–4 | Calibration, uncertainty, out-of-distribution guard, FastAPI service, Docker, **auth and tenant isolation** | Validation-audit outreach starts (weeks 3–8) |
| 5–6 | Website and app MVP: upload, prediction, forecast, **Leakage Lab** | Leakage Lab demo live on staging |
| 7–8 | Robustness, generalization, load and security tests; model card; release-gate review | Pilot contracts, DPA, success criteria |
| 9–16 | Fixes from pilot feedback | **Paid pilots in shadow mode** (6–8 weeks) |
| 15–16 | v1 launch | Pricing finalized; case study; paying-customer pipeline |

**Week-2 decision gate:** if grouped Macro-F1 after time-aware relabeling clears a threshold set *beforehand*, lead with classifier + forecasting. Otherwise lead with forecasting + validation audit and keep the classifier on the roadmap.

### Planned product surface

| Area | Features |
| --- | --- |
| Public site | Landing page · **Interactive Leakage Lab** (toggle naive vs grouped split and watch the score drop live) · live demo (synthetic data clearly labeled) · docs and methodology · pricing and pilot request |
| App | Upload with band-mapping wizard · spectrum explorer · prediction with uncertainty and SHAP · forecast view in calendar days with confidence band · early-detection timeline · batch scoring and report export · model card page · auth and tenant isolation · consent and retention controls · admin |

### Target architecture

| Layer | Planned choice |
| --- | --- |
| Frontend | Next.js / React with Plotly |
| API | FastAPI model service (replaces Express spawning Python) |
| Models | Versioned bundles (ONNX or joblib), tracked with MLflow |
| Jobs | Celery or RQ queue for batch and long runs |
| Storage | Postgres + S3-style object storage |
| Ops | Docker, CI/CD, staging + production, monitoring, structured logging |
| Security | Auth, per-tenant isolation, upload validation, rate limits, encryption at rest and in transit |

### Model hardening tasks

1. Reproduce the headline numbers from a clean checkout.
2. Diagnose the classifier per date and per genotype; relabel by days since stress onset; consider a severity or regression target.
3. Define "visible onset" before measuring early-detection lead time.
4. Forecast in calendar days (scan spacing is irregular); add a linear-trend baseline; ablate features to rule out leakage.
5. Calibrate probabilities and add conformal prediction intervals.
6. Add an out-of-distribution guard and drift monitoring.
7. Make input sensor-agnostic by resampling to a canonical wavelength grid.
8. *(Stretch)* Validate on a second real dataset (another crop, site or sensor).

### Commercial model (to be set from interviews)
Per-project or per-seat subscriptions for labs, per-site subscriptions for growers, and a fixed-fee validation audit. No prices are set yet.

---

## ✅ Testing Strategy

Multiple layers protect the zero-leakage promise and the business claims. "Run in" is the suggested CI placement.

| Layer | What it checks | Run in |
| --- | --- | :---: |
| Reproducibility | Clean checkout reproduces 0.4877, 0.5758, 0.0327 and 0.0688 within tolerance | Release |
| Unit | Index maths vs hand-computed values; SNV mean 0 / std 1; `BadBandDropper` removes 365 nm | PR |
| Leakage guards | No `Plant_ID` overlap in any fold; PCA/selectors fit on training indices only; shuffled-ID run fails the audit | PR |
| Data validation | Schema, wavelength range, reflectance bounds, NaN/duplicates | PR |
| Sanity | **Label-shuffle** drops Macro-F1 to chance; constant baseline; permutation importance agrees with SHAP | PR |
| Statistical rigor | Repeated grouped CV across seeds; bootstrap-over-plants intervals; paired tests | Nightly |
| Generalization | Leave-one-genotype-out; leave-date-block-out; cross-dataset; synthetic-to-real caution | Nightly |
| Robustness | Noise, band dropout, brightness scale, wavelength shift; metric-drop curve | Nightly |
| Calibration | Expected calibration error, reliability curves, interval coverage | Release |
| Forecasting | Rolling-origin per horizon vs Persistence **and** linear trend; error by plant and date | Nightly |
| Forecast leakage ablation | No target-derived or treatment-label features inflating R² | PR |
| Irregular date spacing | Error by gap length in calendar days | Nightly |
| Early detection | Lead-time distribution vs the defined onset reference, with false-alarm rate on controls | Release |
| API | Contract, invalid input, golden-output regression | PR |
| Performance | p95 latency, batch throughput, cold start (k6 or Locust) | Release |
| UI / E2E | Upload → score → forecast → export (Playwright); browser matrix; accessibility | Release |
| Security | Auth and tenant isolation, upload fuzzing, dependency scans | Release |

### Release gates
Release is **READY only when every gate passes**. Targets below are placeholders until real numbers exist.

| Gate | Rule |
| --- | --- |
| Forecast MAE at `k=+1`, `+2`, `+3` | ≤ Persistence MAE, with intervals excluding zero and a win over the trend baseline |
| Label-shuffle Macro-F1 | ≤ chance + tolerance (chance = 1 / number of classes for balanced data) |
| Leakage test violations | = 0 |
| Calibration error (ECE) | ≤ agreed threshold |
| Interval coverage gap | ≤ agreed threshold |
| Robustness drop | ≤ agreed budget |
| API p95 latency | ≤ target agreed with first pilot customer |

### Planning audit
The first version of the plan was audited for flaws. Fixed in the current plan: the timeline conflicted with go-to-market (discovery too late); a 6–8 week pilot could not fit a 12-week schedule (now 16 weeks); there was no go/no-go decision (week-2 gate added); "chance" was undefined; forecasts were only gated at `k=+3`; horizons counted scan dates, not days; lead time had no reference; the only forecast baseline was Persistence; security came too late; there was no early revenue path; customer-data rights were unplanned; and no step re-ran the headline numbers. Team size and budget are **not** modeled.

---

## 📁 Repository Structure

```text
.
├── data/
│   ├── raw/                  # Immutable Zenodo CC-BY-4.0 CSVs + synthetic fallback CSV
│   └── processed/            # Preprocessed matrices, Sets A–E (.npz), CV splits (.json), inference bundle
├── docs/
│   ├── project_report.md     # Draft technical report (Sections 1–4 complete, 5–6 outlined + citations)
│   ├── weekly_mentor_update.md  # Milestone summary & Week 3 confirmation request
│   ├── week3_plan.md         # Week 3 1D-CNN, GRU/LSTM & light tuning roadmap
│   ├── project_brief.md      # Scope & metrics framing
│   ├── dataset_note.md       # Portal audit & metadata decision log
│   ├── TerraSpectra_Productization_Plan_v2.xlsx   # Product, test and go-to-market plan (suggested location)
│   └── ...                   # Per-stage technical notes
├── notebooks/                # Reproducible EDA, preprocessing, feature, baseline & error notebooks
├── reports/
│   ├── day*_metrics.json
│   ├── day5_baseline_results.csv
│   ├── experiment_log.csv
│   └── figures/              # PNG charts (01–13)
├── src/
│   ├── data.py               # Unified loader (Primary Zenodo + Synthetic)
│   ├── preprocessing.py      # BadBandDropper, ReflectanceSanitizer, SavitzkyGolay, SNV/MSC, 1st derivative
│   ├── features.py           # NDVI, NDRE, PRI, REP, MCARI, train-only PCA, RF+MI selection, Sets A–E
│   ├── evaluation.py         # StratifiedGroupKFold harness, PLSDAClassifier, OOF metrics
│   ├── sequences.py          # Sliding windows & Persistence/Ridge/RF forecasters
│   ├── inference.py          # Live classifier, CSV scorer, forecaster & lead-time engine
│   ├── week3_models.py       # Neural MLP comparator & 1D-CNN / GRU specifications
│   └── pipeline/             # CLI-runnable stage scripts
├── server.ts                 # Express API bridge to Python models
├── README.md
└── requirements.txt
```

---

## 📚 Documentation

| Document | Purpose |
| --- | --- |
| [`docs/project_report.md`](docs/project_report.md) | Full technical report draft |
| [`docs/project_brief.md`](docs/project_brief.md) | Scope, goals and metric framing |
| [`docs/dataset_note.md`](docs/dataset_note.md) | Dataset audit and metadata decisions |
| [`docs/week3_plan.md`](docs/week3_plan.md) | Deep-learning roadmap (1D-CNN, GRU/LSTM) |
| [`docs/weekly_mentor_update.md`](docs/weekly_mentor_update.md) | Progress summary for mentor review |
| `docs/TerraSpectra_Productization_Plan_v2.xlsx` | Plan audit, features, tests, release gates, go-to-market, 16-week timeline, risk register |

---

## ⚠️ Limitations

- **Abiotic, not biotic stress:** primary labels are water/drought stress. Do **not** read results as pathogen or disease detection on real crops.
- **Classifier not product-grade:** grouped Macro-F1 ≈ 0.49 (XGBoost, Set E) is close to chance for a balanced two-class label.
- **Forecast claims not yet stress-tested:** horizon `k` counts scan dates (31 dates, likely irregular spacing), NDVI is strongly autocorrelated, and Persistence is the only baseline so far.
- **Early-detection lead time lacks a fixed reference** for "visible onset".
- **Synthetic data is not field data:** it validates the pipeline and dense-band behavior only.
- **Coarse spectral resolution:** 10 bands (365–970 nm) limit fine red-edge and derivative features.
- **Small cohort:** 79 plants and 2 genotypes limit claims about other species and environments.
- **Controlled conditions:** results may not transfer to field imagery without re-validation.
- **Product plan unvalidated:** customer segments, pricing and competitors come from planning, not market research.

---

## 🛡 Responsible Use

- Use this project for **research, education and decision support**, not as the sole basis for agronomic or commercial decisions.
- Re-validate on your own species, sensors and conditions before relying on any prediction.
- Report grouped, out-of-fold metrics. Do not present naive-split numbers as model performance.
- Keep synthetic and real data results clearly separate, including in demos.
- For customer data: obtain consent, agree retention, and never reuse it for retraining without explicit opt-in.

---

## 🛡 Risks & Mitigations

| Risk | Mitigation |
| --- | --- |
| Classifier stays near chance | Week-2 decision gate; lead with forecasting + validation audit |
| Forecast gains inflated by autocorrelation or leakage | Linear-trend baseline, feature ablation, calendar-day horizons |
| Few plants / genotypes limit transfer | Second dataset, pilot data, honest model card |
| Curse of dimensionality | Band selection or PCA (train-only), strong regularization, cross-validation |
| Data leakage | Group-based splits on `Plant_ID` plus an explicit leakage audit |
| Customer data rights block pilots | DPA, retention and retraining-consent terms before the first pilot |
| Tenant-isolation or security flaw | Built in weeks 3–4; security tests before pilots |
| Pilots overrun or drop out | Written success criteria; 2–3 pilots in parallel |
| Time overrun | Treat the 3D-CNN as optional; a solid baseline, working demo and clear report beat an unfinished deep model |
| Team capacity | Not modeled; confirm team size and cut lowest-priority features first |
| Plagiarism / attribution | Original code and text; cite every dataset and paper used |

---

## 🗺 Research Roadmap

| Status | Milestone |
| :---: | --- |
| ✅ | Leak-free preprocessing and feature pipeline |
| ✅ | Grouped-CV baselines (RF, XGBoost, SVM, PLS-DA) and leakage audit |
| ✅ | SHAP interpretability and early-detection lead time |
| ✅ | Multi-horizon forecasting (Persistence / Ridge / RF) |
| ✅ | Neural MLP comparator and live inference app |
| 🔄 | 1D-CNN and GRU / LSTM models (`docs/week3_plan.md`) |
| ⬜ | Light hyperparameter tuning across models |
| ⬜ | Finish report Sections 5–6 |
| ⬜ | *(Optional)* 3D-CNN on hyperspectral cubes |

The commercial roadmap is in [Product Roadmap (planned)](#-product-roadmap-planned).

---

## 🔁 Reproducibility

- [x] Frozen CV folds saved to `data/processed/`
- [x] Preprocessing, PCA and selection fit on training folds only
- [x] Per-stage metrics in `reports/day*_metrics.json`
- [x] Experiment tracker in `reports/experiment_log.csv`
- [x] Immutable raw data
- [ ] Clean-checkout rerun reproduces the headline numbers (planned test)
- [ ] Pin random seeds and dependency versions in `requirements.txt` (confirm)

---

## 🩺 Troubleshooting

| Problem | Likely fix |
| --- | --- |
| `ModuleNotFoundError` | Activate `.venv`, re-run `pip install -r requirements.txt`, check with `verify_env.py` |
| Web app shows no predictions | Run `python3 src/inference.py --action warm-cache` first |
| Missing data file errors | Confirm both Zenodo CSVs are in `data/raw/` with exact filenames |
| Port 3000 already in use | Stop the other process or change the port in `server.ts` |
| A later stage fails | Run earlier stages first; each stage's outputs feed the next |

---

## ❓ FAQ

**Why is Macro-F1 only ~0.49?**
The evaluation is honest: plants never cross folds and the data has only 10 bands. For a balanced two-class label that is near chance. The naive split's 0.5758 is inflated by leakage.

**Is this disease detection?**
No. The real data captures drought stress. The synthetic benchmark simulates disease stages but is not real.

**Why compare against Persistence, and is that enough?**
It is a strong, simple baseline, and a 52.5% MAE cut at `k = +3` is a good sign. A linear-trend baseline and a feature-ablation test are planned to confirm the gain is real.

**Why group by `Plant_ID`?**
Repeated scans of one plant are highly correlated. Grouping stops the model being rewarded for recognising a plant it has already seen.

**Can I use my own data?**
Yes, if it provides a plant identifier, wavelengths and a label. Adapt `src/data.py` to load it and keep the grouped-CV rules.

**Is the product roadmap committed?**
No. It is a plan to be validated with customer interviews and a week-2 decision gate.

---

## 📖 Glossary

| Term | Meaning |
| --- | --- |
| **Leakage** | Information from validation data influencing training, inflating metrics |
| **Grouped CV** | Cross-validation where all samples of one group (plant) stay in the same fold |
| **OOF** | Out-of-fold: predictions made on data a model did not train on |
| **Macro-F1** | F1 averaged equally across classes |
| **Label-shuffle test** | Retrain with shuffled labels; a sound pipeline must fall to chance |
| **Conformal prediction** | Method producing prediction intervals with a target coverage |
| **ECE** | Expected calibration error |
| **SNV / MSC** | Standard Normal Variate / Multiplicative Scatter Correction |
| **SG filter** | Savitzky–Golay smoothing filter |
| **SHAP** | Shapley-value-based feature attribution |
| **PLS-DA** | Partial Least Squares Discriminant Analysis |
| **REP** | Red-Edge Position |
| **Persistence** | Baseline that predicts the future equals the latest observation |
| **Lead time** | How much earlier stress is detected than a reference point |
| **DPA** | Data-processing agreement |

---

## 🤝 Contributing

1. Fork the repo and create a feature branch.
2. Keep all splits grouped by `Plant_ID`; fit every transform on training data only.
3. Log new experiments in `reports/experiment_log.csv`.
4. Include before/after grouped-CV metrics in your pull request.
5. Add or update tests; leakage and label-shuffle tests must pass.
6. Cite any new dataset or paper and write original code and text.

---

## 📚 Citation

If you use TerraSpectra or its data, please cite the source dataset:

> *Plant Phenotyping and Environmental Stress Dataset.* Zenodo. https://doi.org/10.5281/zenodo.22755812 (CC-BY-4.0)

```bibtex
@dataset{terraspectra_source,
  title     = {Plant Phenotyping and Environmental Stress Dataset},
  publisher = {Zenodo},
  doi       = {10.5281/zenodo.22755812},
  license   = {CC-BY-4.0}
}
```

<!-- TODO: add original dataset authors and year from the Zenodo record -->

---

## 📄 License

| Component | Licence |
| --- | --- |
| Source code | See `LICENSE` in the repository root |
| Primary dataset | CC-BY-4.0 (attribution required) |
| Synthetic benchmark | Apache-2.0 |

---

<div align="center">

**TerraSpectra**: spectral machine learning you can trust, because it never peeks. 🌿

</div>
<div align="center">

# 🌿 TerraSpectra

### Hyperspectral Crop Stress Detection & Temporal Forecasting

**Honest, leak-free spectral machine learning: from raw leaf reflectance to explainable stress detection, multi-horizon canopy forecasts, and a path to a real product.**

![Python](https://img.shields.io/badge/Python-3.10%2B-blue)
![Node](https://img.shields.io/badge/Node.js-18%2B-339933)
![scikit-learn](https://img.shields.io/badge/scikit--learn-ML-F7931E)
![XGBoost](https://img.shields.io/badge/XGBoost-GBDT-017CEE)
![PyTorch](https://img.shields.io/badge/PyTorch-NN-EE4C2C)
![SHAP](https://img.shields.io/badge/SHAP-Explainable-purple)
![Validation](https://img.shields.io/badge/CV-StratifiedGroupKFold(plant__id)-orange)
![Data](https://img.shields.io/badge/Data-CC--BY--4.0-green)
![Status](https://img.shields.io/badge/Status-Research%20prototype%20→%20productization-yellow)

[**Quick Start**](#-quick-start) ·
[**Results**](#-key-results) ·
[**Methodology**](#-methodology) ·
[**Web App**](#-web-application) ·
[**Product Roadmap**](#-product-roadmap-planned) ·
[**Testing**](#-testing-strategy) ·
[**Limitations**](#-limitations)

</div>

---

## ✨ Highlights

| | |
|---|---|
| 🔒 **Zero-leakage by design** | Every split is grouped by `Plant_ID`; every transform is fit on training folds only |
| 📉 **Leakage quantified** | A naive split inflates XGBoost Macro-F1 by **+0.0881** (0.4877 honest vs 0.5758 leaky) |
| 📈 **Strong forecasting** | Lag-Feature Random Forest cuts `k=+3` NDVI MAE by **52.5%** vs Persistence (R² **0.9425**) |
| 🔍 **Explainable** | Validation-fold SHAP ranks wavelengths and indices; early-detection lead time on unseen plants |
| 🧪 **Reproducible** | Frozen folds, per-stage JSON metrics, experiment log, immutable raw data |
| 🖥 **Usable** | Live spectrum classifier, batch CSV scorer and NDVI forecaster in a web workbench |

> **Honest status:** this is a research prototype. The forecasting engine is the most mature asset. The stress classifier is **not yet product-grade** (grouped Macro-F1 ≈ 0.49, close to chance for a balanced two-class label). See [Limitations](#-limitations) and the [Product Roadmap](#-product-roadmap-planned).

---

## 🧭 Table of Contents

1. [Overview](#-overview)
2. [Key Results](#-key-results)
3. [Quick Start](#-quick-start)
4. [Data Sources](#-data-sources)
5. [Methodology](#-methodology)
6. [Vegetation Indices](#-vegetation-indices)
7. [Evaluation Protocol](#-evaluation-protocol)
8. [Design Decisions](#-design-decisions)
9. [Installation](#-installation)
10. [Running the Full Pipeline](#-running-the-full-pipeline)
11. [Web Application](#-web-application)
12. [Product Roadmap (planned)](#-product-roadmap-planned)
13. [Testing Strategy](#-testing-strategy)
14. [Repository Structure](#-repository-structure)
15. [Documentation](#-documentation)
16. [Limitations](#-limitations)
17. [Responsible Use](#-responsible-use)
18. [Risks & Mitigations](#-risks--mitigations)
19. [Research Roadmap](#-research-roadmap)
20. [Reproducibility](#-reproducibility)
21. [Troubleshooting](#-troubleshooting)
22. [FAQ](#-faq)
23. [Glossary](#-glossary)
24. [Contributing](#-contributing)
25. [Citation](#-citation)
26. [License](#-license)

---

## 🎯 Overview

Spectral datasets usually contain **many repeated scans of the same plant**. When those replicates land in both training and validation sets, models memorise plants instead of learning stress signatures, and reported accuracy looks better than it really is. TerraSpectra is built around one rule:

> **No information from a validation plant may ever reach training.**

| # | Task | What it does | Core modules |
|---|------|--------------|--------------|
| 1 | **Detection & Diagnosis** | Preprocess spectra, extract vegetation indices, benchmark Random Forest, XGBoost, SVM (RBF), PLS-DA and Neural MLP in grouped CV | `preprocessing.py`, `features.py`, `evaluation.py` |
| 2 | **Interpretability & Early Detection** | Rank wavelengths and indices with SHAP, measure lead time on holdout plants, serve live and batch scoring | `inference.py` |
| 3 | **Temporal Forecasting** | Sliding windows (`W = 3`) forecasting NDVI<sub>t+k</sub>, `k ∈ {1, 2, 3}`, vs Persistence, Ridge and Random Forest | `sequences.py` |

**Who is it for?** Researchers, students and phenotyping teams who need a transparent, leakage-safe baseline for spectral stress analysis, and, via the [product roadmap](#-product-roadmap-planned), breeding and phenotyping organizations that need trustworthy analytics for stress trials.

### Project at a glance

| | |
|---|---|
| **Primary data** | 79 plants · 2 genotypes · 31 dates · 10 bands (365–970 nm) · 2,272 clean scans |
| **Companion data** | 120 synthetic scans × 61 bands (400–1000 nm), 4 disease stages |
| **Classifiers** | Random Forest · XGBoost · SVM (RBF) · PLS-DA · Neural MLP |
| **Forecasters** | Persistence · Lag-Feature Ridge · Lag-Feature Random Forest |
| **Indices** | NDVI · NDRE · PRI · MCARI · Red-Edge Position |
| **Interface** | Express + Node web workbench over cached Python models |

---

## 📊 Key Results

### 🔒 Leakage changes the story
**XGBoost, Feature Set E (Macro-F1):**

| Split strategy | Macro-F1 |
| --- | :---: |
| `StratifiedGroupKFold(plant_id)`, honest | **0.4877** |
| Naive random split, leaky | 0.5758 |
| **Inflation from leakage** | **+0.0881** |

> **Takeaway:** ignoring plant identity inflates performance by roughly 9 F1 points. Every headline number in this project uses the grouped figure.

### 📈 Forecasting beats Persistence at every horizon
Setup: `W = 3`, 1,828–1,986 sequences depending on horizon. At `k = +3`:

| Model | MAE ↓ | R² ↑ |
| --- | :---: | :---: |
| Persistence baseline (ŷ<sub>t+k</sub> = y<sub>t</sub>) | 0.0688 | 0.7758 |
| **Lag-Feature Random Forest** | **0.0327** | **0.9425** |
| **MAE reduction** | **52.5%** | |

> **How to read this:** classifying drought stress from 10 bands is genuinely hard once leakage is removed, while short-horizon NDVI forecasting is far more tractable.
>
> **Caveat (planned checks):** `k` currently counts scan dates, not calendar days, and NDVI is strongly autocorrelated. The [testing strategy](#-testing-strategy) adds a linear-trend baseline, a feature-ablation test and day-based horizons before these numbers are used in any sales claim.

---

## 🚀 Quick Start

```bash
# 1. Environment
python3 -m venv .venv && source .venv/bin/activate
pip install --upgrade pip && pip install -r requirements.txt

# 2. Place the Zenodo CSVs in data/raw/, then verify and run a core stage
python3 src/pipeline/verify_env.py
python3 src/pipeline/run_day5_baselines.py      # grouped-CV baselines + leakage audit

# 3. Build the model cache and launch the app
python3 src/inference.py --action warm-cache
npm install && npm run dev                      # http://localhost:3000
```

> Stages feed each other. For a clean first run, use the [full ordered pipeline](#-running-the-full-pipeline).

---

## 🗂 Data Sources

| Dataset | Origin | Licence | Scope & Limitations |
| --- | --- | --- | --- |
| **Primary Multi-Temporal Plant Spectra**<br>`data/raw/Multispectral_Reflectance.csv` + `experimental_design.csv` | Zenodo [`10.5281/zenodo.22755812`](https://doi.org/10.5281/zenodo.22755812), *Plant Phenotyping and Environmental Stress Dataset* | **CC-BY-4.0** | 2,285 rows (2,272 clean valid scans), 79 plants (`Plant_ID`), 2 genotypes, 31 dates, 10 bands (365–970 nm). Labels are **abiotic water/drought stress** (`Control 40%` vs `Drought 10%`), **not** pathogen inoculation. |
| **Companion Synthetic Benchmark**<br>`data/raw/synthetic_leaf_disease_spectra_v1.csv` | Local generator: `src/pipeline/generate_synthetic_spectra.py` | **Apache-2.0** | 120 scans × 61 bands (400–1000 nm, 10 nm step), 4 stages (`Healthy`, `Early_Chlorosis`, `Moderate_Blight`, `Severe_Necrosis`), 5 dates. Tagged `SYNTHETIC_CONTROLLED_STRESS`. |

Files in `data/raw/` are **immutable**. Please cite the Zenodo record if you reuse the data. Synthetic results must never be presented as real-data performance.

---

## 🔬 Methodology

```mermaid
flowchart LR
    A[Raw spectra<br/>Zenodo + Synthetic] --> B[Preprocessing<br/>BadBand · SG · SNV/MSC]
    B --> C[Vegetation indices]
    C --> D[Feature Sets A–E<br/>train-only PCA · RF+MI]
    D --> E[Grouped CV<br/>StratifiedGroupKFold]
    E --> F[Models<br/>RF · XGB · SVM · PLS-DA · MLP]
    F --> G[SHAP & lead-time]
    B --> H[Sequences W=3]
    H --> I[Forecasters<br/>Persistence · Ridge · RF]
    F --> J[Cached inference bundle]
    I --> J
    J --> K[Web workbench]
```

### Preprocessing (`src/preprocessing.py`)

| Step | Purpose |
| --- | --- |
| `BadBandDropper` | Drops the noisy 365 nm UV band |
| `ReflectanceSanitizer` | Cleans invalid reflectance values |
| Savitzky–Golay | Denoises spectra |
| SNV / MSC | Scatter normalization |
| First derivative | Emphasises spectral shape over absolute level |

### Features (`src/features.py`)
Uncentered vegetation indices plus **Feature Sets A–E**, built with train-only PCA and RF + mutual-information (MI) selection.

### Models

| Task | Models |
| --- | --- |
| Classification | Random Forest · XGBoost · SVM (RBF) · PLS-DA (`PLSDAClassifier`) · Neural MLP |
| Forecasting | Persistence · Lag-Feature Ridge · Lag-Feature Random Forest |
| Planned (Week 3) | 1D-CNN · GRU / LSTM · *(optional)* 3D-CNN |

### Zero-Leakage Guarantees

| Guarantee | How it is enforced |
| --- | --- |
| Plant-level separation | All splits keyed on `Plant_ID` |
| Fit-on-train-only | PCA, RF + MI selection and scalers fit inside each training fold |
| Frozen folds | CV splits saved in `data/processed/*.json`, shared by all models |
| Chronological forecasting | Windows respect time order; `GroupKFold(plant_id)` |
| Explicit audit | Stage 5 quantifies the naive-vs-grouped gap |

---

## 🌱 Vegetation Indices

Standard literature definitions are shown below. Exact band choices for the 10-band dataset (nearest available band per wavelength) are implemented in `src/features.py`.

| Index | Common formula | Sensitive to |
| --- | --- | --- |
| **NDVI** | (NIR − Red) / (NIR + Red) | Canopy greenness / biomass |
| **NDRE** | (NIR − RedEdge) / (NIR + RedEdge) | Chlorophyll content, early stress |
| **PRI** | (R531 − R570) / (R531 + R570) | Xanthophyll cycle, light-use efficiency |
| **MCARI** | [(R700 − R670) − 0.2 (R700 − R550)] × (R700 / R670) | Chlorophyll absorption |
| **REP** | Wavelength of steepest red-edge slope (~680–750 nm) | Chlorophyll status (red-edge shift) |

---

## 🧪 Evaluation Protocol

| Item | Setting |
| --- | --- |
| Classification CV | Frozen 5-fold `StratifiedGroupKFold(plant_id)` |
| Forecasting CV | `GroupKFold(plant_id)` |
| Classification metric | Macro-F1 from out-of-fold (OOF) predictions |
| Forecasting metrics | MAE and R², compared against Persistence (linear-trend baseline planned) |
| Early detection | Lead time on unseen holdout plants (reference definition to be fixed; see roadmap) |
| Interpretability | SHAP on validation folds only |
| Comparison rule | All models evaluated on identical saved folds |

---

## 🧠 Design Decisions

| Decision | Rationale |
| --- | --- |
| Group by `Plant_ID`, not by row | Replicate scans are correlated; row-level splits reward memorisation |
| Report grouped metrics only | Honest numbers over flattering ones; the naive figure is shown solely as a leakage audit |
| Macro-F1 over accuracy | Treats classes equally and is robust to imbalance |
| Persistence as forecasting baseline | A strong, simple reference; any gain over it is real signal (to be hardened with a trend baseline) |
| Train-only PCA / feature selection | Prevents validation information leaking through the feature pipeline |
| SHAP on validation folds | Explanations reflect behaviour on unseen plants |
| Deep models treated as optional | A solid baseline, a working demo and a clear report outrank an unfinished deep model |
| Synthetic data clearly tagged | Useful for pipeline validation, never mixed into real-data claims |

---

## ⚙️ Installation

**Prerequisites:** Python 3.10+ and Node.js 18+ with npm (recommended minimums; adjust to your tested environment).

```bash
python3 -m venv .venv
source .venv/bin/activate            # Windows: .venv\Scripts\activate
pip install --upgrade pip
pip install -r requirements.txt
```

**Tech stack:** Python · NumPy · pandas · scikit-learn · XGBoost · PyTorch · `spectral` / `rasterio` / `h5py` (cube I/O) · matplotlib / plotly · SHAP · Node.js + Express · Git/GitHub.

---

## 🔁 Running the Full Pipeline

```bash
# Stage 0: Verify core Python stack imports
python3 src/pipeline/verify_env.py

# Stage 1: Inspect dataset shapes, wavelengths & Plant_ID grouping keys
python3 src/data.py

# Stage 2: Exploratory Data Analysis → Figures 01–04
python3 src/pipeline/run_day2_eda.py

# Stage 3: Leak-free preprocessing → Figures 05–06
python3 src/pipeline/run_day3_preprocessing.py

# Stage 4: Vegetation indices, train-only PCA / RF+MI Sets A–E → Figures 07–08
python3 src/pipeline/run_day4_features.py

# Stage 5: Grouped-CV baselines + leakage audit → Figures 09–10
python3 src/pipeline/run_day5_baselines.py

# Stage 6: Error analysis, SHAP alignment, tuning, forecasting → Figures 11–13
python3 src/pipeline/run_day6_error_and_forecast.py

# Stage 7: Neural comparator, Week 3 readiness & inference model cache
python3 src/week3_models.py
python3 src/inference.py --action warm-cache
```

| Stage | Script | Produces |
| :---: | --- | --- |
| 0 | `verify_env.py` | Environment check |
| 1 | `data.py` | Dataset summary |
| 2 | `run_day2_eda.py` | Figures 01–04 |
| 3 | `run_day3_preprocessing.py` | Preprocessed matrices, Figures 05–06 |
| 4 | `run_day4_features.py` | Sets A–E, Figures 07–08 |
| 5 | `run_day5_baselines.py` | Baseline table, leakage audit, Figures 09–10 |
| 6 | `run_day6_error_and_forecast.py` | Error / SHAP / forecast results, Figures 11–13 |
| 7 | `week3_models.py`, `inference.py` | MLP comparator, cached inference bundle |

### Outputs

| Location | Contents |
| --- | --- |
| `reports/day*_metrics.json` | Structured per-stage metrics |
| `reports/day5_baseline_results.csv` | Baseline results table |
| `reports/experiment_log.csv` | Reproducible experiment tracker |
| `reports/figures/` | Publication PNG charts (01–13) |
| `data/processed/` | Preprocessed matrices, Sets A–E (`.npz`), CV splits (`.json`), cached inference bundle |

---

## 🖥 Web Application

**Current state (implemented):** an Express server bridging to the cached Python models.

```mermaid
flowchart LR
    U[Browser<br/>localhost:3000] --> S[server.ts<br/>Express API]
    S --> P[src/inference.py]
    P --> C[(Cached inference bundle<br/>data/processed/)]
```

```bash
python3 src/inference.py --action warm-cache   # build the model cache first
npm install
npm run dev
# Open http://localhost:3000
```

| Capability | Description |
| --- | --- |
| Live spectrum classification | Score a single spectrum in real time |
| Batch CSV scoring | Score many scans from a CSV |
| NDVI forecasting | Forecast future canopy NDVI from a plant's recent scans |
| Early-detection lead time | See how far ahead stress is flagged |

<!-- TODO: add screenshots, e.g. docs/images/workbench.png -->

---

## 🚢 Product Roadmap (planned)

> Everything in this section is **planned, not yet built**. It describes how TerraSpectra could become a product for breeding, phenotyping and controlled-environment teams. No market research was run for it; company types and competitors must be validated through customer interviews.

### What can be sold today vs later

| Asset | Readiness | Note |
| --- | :---: | --- |
| Validation-and-audit toolkit ("is your reported accuracy real?") | 🟢 | Strongest differentiator; usable as a service now |
| NDVI forecasting engine | 🟡 | Strong numbers; needs trend baseline, ablation and day-based horizons |
| Early-stress alerts | 🟡 | Needs an agreed "visible onset" reference to measure lead time |
| Stress classifier | 🔴 | Grouped Macro-F1 ≈ 0.49; roadmap item pending diagnosis |

### Target customers

| Option | Customer | Priority |
| --- | --- | :---: |
| **A. Phenotyping & trial analytics** | Seed/breeding companies, university phenotyping labs, ag-research orgs | Beachhead |
| B. Greenhouse / vertical-farm stress alerts | Controlled-environment growers | Second step |
| C. Model-validation audit service | Agri-AI startups | Run in parallel for early revenue |
| D. Field / satellite monitoring | Large farms, insurers | Avoid for now (needs field data) |

**Positioning:** *Spectral stress analytics you can trust: leak-free validation, early-warning forecasts, and explainable results for plant trials.*

### 16-week plan

| Weeks | Build track | Go-to-market track |
| :---: | --- | --- |
| 1–2 | Reproduce headline numbers; diagnose classifier; time-aware labels; test harness + CI. **Week-2 decision gate** | Customer discovery interviews begin (weeks 1–4, 15–20 interviews) |
| 3–4 | Calibration, uncertainty, out-of-distribution guard, FastAPI service, Docker, **auth and tenant isolation** | Validation-audit outreach starts (weeks 3–8) |
| 5–6 | Website and app MVP: upload, prediction, forecast, **Leakage Lab** | Leakage Lab demo live on staging |
| 7–8 | Robustness, generalization, load and security tests; model card; release-gate review | Pilot contracts, DPA, success criteria |
| 9–16 | Fixes from pilot feedback | **Paid pilots in shadow mode** (6–8 weeks) |
| 15–16 | v1 launch | Pricing finalized; case study; paying-customer pipeline |

**Week-2 decision gate:** if grouped Macro-F1 after time-aware relabeling clears a threshold set *beforehand*, lead with classifier + forecasting. Otherwise lead with forecasting + validation audit and keep the classifier on the roadmap.

### Planned product surface

| Area | Features |
| --- | --- |
| Public site | Landing page · **Interactive Leakage Lab** (toggle naive vs grouped split and watch the score drop live) · live demo (synthetic data clearly labeled) · docs and methodology · pricing and pilot request |
| App | Upload with band-mapping wizard · spectrum explorer · prediction with uncertainty and SHAP · forecast view in calendar days with confidence band · early-detection timeline · batch scoring and report export · model card page · auth and tenant isolation · consent and retention controls · admin |

### Target architecture

| Layer | Planned choice |
| --- | --- |
| Frontend | Next.js / React with Plotly |
| API | FastAPI model service (replaces Express spawning Python) |
| Models | Versioned bundles (ONNX or joblib), tracked with MLflow |
| Jobs | Celery or RQ queue for batch and long runs |
| Storage | Postgres + S3-style object storage |
| Ops | Docker, CI/CD, staging + production, monitoring, structured logging |
| Security | Auth, per-tenant isolation, upload validation, rate limits, encryption at rest and in transit |

### Model hardening tasks

1. Reproduce the headline numbers from a clean checkout.
2. Diagnose the classifier per date and per genotype; relabel by days since stress onset; consider a severity or regression target.
3. Define "visible onset" before measuring early-detection lead time.
4. Forecast in calendar days (scan spacing is irregular); add a linear-trend baseline; ablate features to rule out leakage.
5. Calibrate probabilities and add conformal prediction intervals.
6. Add an out-of-distribution guard and drift monitoring.
7. Make input sensor-agnostic by resampling to a canonical wavelength grid.
8. *(Stretch)* Validate on a second real dataset (another crop, site or sensor).

### Commercial model (to be set from interviews)
Per-project or per-seat subscriptions for labs, per-site subscriptions for growers, and a fixed-fee validation audit. No prices are set yet.

---

## ✅ Testing Strategy

Multiple layers protect the zero-leakage promise and the business claims. "Run in" is the suggested CI placement.

| Layer | What it checks | Run in |
| --- | --- | :---: |
| Reproducibility | Clean checkout reproduces 0.4877, 0.5758, 0.0327 and 0.0688 within tolerance | Release |
| Unit | Index maths vs hand-computed values; SNV mean 0 / std 1; `BadBandDropper` removes 365 nm | PR |
| Leakage guards | No `Plant_ID` overlap in any fold; PCA/selectors fit on training indices only; shuffled-ID run fails the audit | PR |
| Data validation | Schema, wavelength range, reflectance bounds, NaN/duplicates | PR |
| Sanity | **Label-shuffle** drops Macro-F1 to chance; constant baseline; permutation importance agrees with SHAP | PR |
| Statistical rigor | Repeated grouped CV across seeds; bootstrap-over-plants intervals; paired tests | Nightly |
| Generalization | Leave-one-genotype-out; leave-date-block-out; cross-dataset; synthetic-to-real caution | Nightly |
| Robustness | Noise, band dropout, brightness scale, wavelength shift; metric-drop curve | Nightly |
| Calibration | Expected calibration error, reliability curves, interval coverage | Release |
| Forecasting | Rolling-origin per horizon vs Persistence **and** linear trend; error by plant and date | Nightly |
| Forecast leakage ablation | No target-derived or treatment-label features inflating R² | PR |
| Irregular date spacing | Error by gap length in calendar days | Nightly |
| Early detection | Lead-time distribution vs the defined onset reference, with false-alarm rate on controls | Release |
| API | Contract, invalid input, golden-output regression | PR |
| Performance | p95 latency, batch throughput, cold start (k6 or Locust) | Release |
| UI / E2E | Upload → score → forecast → export (Playwright); browser matrix; accessibility | Release |
| Security | Auth and tenant isolation, upload fuzzing, dependency scans | Release |

### Release gates
Release is **READY only when every gate passes**. Targets below are placeholders until real numbers exist.

| Gate | Rule |
| --- | --- |
| Forecast MAE at `k=+1`, `+2`, `+3` | ≤ Persistence MAE, with intervals excluding zero and a win over the trend baseline |
| Label-shuffle Macro-F1 | ≤ chance + tolerance (chance = 1 / number of classes for balanced data) |
| Leakage test violations | = 0 |
| Calibration error (ECE) | ≤ agreed threshold |
| Interval coverage gap | ≤ agreed threshold |
| Robustness drop | ≤ agreed budget |
| API p95 latency | ≤ target agreed with first pilot customer |

### Planning audit
The first version of the plan was audited for flaws. Fixed in the current plan: the timeline conflicted with go-to-market (discovery too late); a 6–8 week pilot could not fit a 12-week schedule (now 16 weeks); there was no go/no-go decision (week-2 gate added); "chance" was undefined; forecasts were only gated at `k=+3`; horizons counted scan dates, not days; lead time had no reference; the only forecast baseline was Persistence; security came too late; there was no early revenue path; customer-data rights were unplanned; and no step re-ran the headline numbers. Team size and budget are **not** modeled.

---

## 📁 Repository Structure

```text
.
├── data/
│   ├── raw/                  # Immutable Zenodo CC-BY-4.0 CSVs + synthetic fallback CSV
│   └── processed/            # Preprocessed matrices, Sets A–E (.npz), CV splits (.json), inference bundle
├── docs/
│   ├── project_report.md     # Draft technical report (Sections 1–4 complete, 5–6 outlined + citations)
│   ├── weekly_mentor_update.md  # Milestone summary & Week 3 confirmation request
│   ├── week3_plan.md         # Week 3 1D-CNN, GRU/LSTM & light tuning roadmap
│   ├── project_brief.md      # Scope & metrics framing
│   ├── dataset_note.md       # Portal audit & metadata decision log
│   ├── TerraSpectra_Productization_Plan_v2.xlsx   # Product, test and go-to-market plan (suggested location)
│   └── ...                   # Per-stage technical notes
├── notebooks/                # Reproducible EDA, preprocessing, feature, baseline & error notebooks
├── reports/
│   ├── day*_metrics.json
│   ├── day5_baseline_results.csv
│   ├── experiment_log.csv
│   └── figures/              # PNG charts (01–13)
├── src/
│   ├── data.py               # Unified loader (Primary Zenodo + Synthetic)
│   ├── preprocessing.py      # BadBandDropper, ReflectanceSanitizer, SavitzkyGolay, SNV/MSC, 1st derivative
│   ├── features.py           # NDVI, NDRE, PRI, REP, MCARI, train-only PCA, RF+MI selection, Sets A–E
│   ├── evaluation.py         # StratifiedGroupKFold harness, PLSDAClassifier, OOF metrics
│   ├── sequences.py          # Sliding windows & Persistence/Ridge/RF forecasters
│   ├── inference.py          # Live classifier, CSV scorer, forecaster & lead-time engine
│   ├── week3_models.py       # Neural MLP comparator & 1D-CNN / GRU specifications
│   └── pipeline/             # CLI-runnable stage scripts
├── server.ts                 # Express API bridge to Python models
├── README.md
└── requirements.txt
```

---

## 📚 Documentation

| Document | Purpose |
| --- | --- |
| [`docs/project_report.md`](docs/project_report.md) | Full technical report draft |
| [`docs/project_brief.md`](docs/project_brief.md) | Scope, goals and metric framing |
| [`docs/dataset_note.md`](docs/dataset_note.md) | Dataset audit and metadata decisions |
| [`docs/week3_plan.md`](docs/week3_plan.md) | Deep-learning roadmap (1D-CNN, GRU/LSTM) |
| [`docs/weekly_mentor_update.md`](docs/weekly_mentor_update.md) | Progress summary for mentor review |
| `docs/TerraSpectra_Productization_Plan_v2.xlsx` | Plan audit, features, tests, release gates, go-to-market, 16-week timeline, risk register |

---

## ⚠️ Limitations

- **Abiotic, not biotic stress:** primary labels are water/drought stress. Do **not** read results as pathogen or disease detection on real crops.
- **Classifier not product-grade:** grouped Macro-F1 ≈ 0.49 (XGBoost, Set E) is close to chance for a balanced two-class label.
- **Forecast claims not yet stress-tested:** horizon `k` counts scan dates (31 dates, likely irregular spacing), NDVI is strongly autocorrelated, and Persistence is the only baseline so far.
- **Early-detection lead time lacks a fixed reference** for "visible onset".
- **Synthetic data is not field data:** it validates the pipeline and dense-band behavior only.
- **Coarse spectral resolution:** 10 bands (365–970 nm) limit fine red-edge and derivative features.
- **Small cohort:** 79 plants and 2 genotypes limit claims about other species and environments.
- **Controlled conditions:** results may not transfer to field imagery without re-validation.
- **Product plan unvalidated:** customer segments, pricing and competitors come from planning, not market research.

---

## 🛡 Responsible Use

- Use this project for **research, education and decision support**, not as the sole basis for agronomic or commercial decisions.
- Re-validate on your own species, sensors and conditions before relying on any prediction.
- Report grouped, out-of-fold metrics. Do not present naive-split numbers as model performance.
- Keep synthetic and real data results clearly separate, including in demos.
- For customer data: obtain consent, agree retention, and never reuse it for retraining without explicit opt-in.

---

## 🛡 Risks & Mitigations

| Risk | Mitigation |
| --- | --- |
| Classifier stays near chance | Week-2 decision gate; lead with forecasting + validation audit |
| Forecast gains inflated by autocorrelation or leakage | Linear-trend baseline, feature ablation, calendar-day horizons |
| Few plants / genotypes limit transfer | Second dataset, pilot data, honest model card |
| Curse of dimensionality | Band selection or PCA (train-only), strong regularization, cross-validation |
| Data leakage | Group-based splits on `Plant_ID` plus an explicit leakage audit |
| Customer data rights block pilots | DPA, retention and retraining-consent terms before the first pilot |
| Tenant-isolation or security flaw | Built in weeks 3–4; security tests before pilots |
| Pilots overrun or drop out | Written success criteria; 2–3 pilots in parallel |
| Time overrun | Treat the 3D-CNN as optional; a solid baseline, working demo and clear report beat an unfinished deep model |
| Team capacity | Not modeled; confirm team size and cut lowest-priority features first |
| Plagiarism / attribution | Original code and text; cite every dataset and paper used |

---

## 🗺 Research Roadmap

| Status | Milestone |
| :---: | --- |
| ✅ | Leak-free preprocessing and feature pipeline |
| ✅ | Grouped-CV baselines (RF, XGBoost, SVM, PLS-DA) and leakage audit |
| ✅ | SHAP interpretability and early-detection lead time |
| ✅ | Multi-horizon forecasting (Persistence / Ridge / RF) |
| ✅ | Neural MLP comparator and live inference app |
| 🔄 | 1D-CNN and GRU / LSTM models (`docs/week3_plan.md`) |
| ⬜ | Light hyperparameter tuning across models |
| ⬜ | Finish report Sections 5–6 |
| ⬜ | *(Optional)* 3D-CNN on hyperspectral cubes |

The commercial roadmap is in [Product Roadmap (planned)](#-product-roadmap-planned).

---

## 🔁 Reproducibility

- [x] Frozen CV folds saved to `data/processed/`
- [x] Preprocessing, PCA and selection fit on training folds only
- [x] Per-stage metrics in `reports/day*_metrics.json`
- [x] Experiment tracker in `reports/experiment_log.csv`
- [x] Immutable raw data
- [ ] Clean-checkout rerun reproduces the headline numbers (planned test)
- [ ] Pin random seeds and dependency versions in `requirements.txt` (confirm)

---

## 🩺 Troubleshooting

| Problem | Likely fix |
| --- | --- |
| `ModuleNotFoundError` | Activate `.venv`, re-run `pip install -r requirements.txt`, check with `verify_env.py` |
| Web app shows no predictions | Run `python3 src/inference.py --action warm-cache` first |
| Missing data file errors | Confirm both Zenodo CSVs are in `data/raw/` with exact filenames |
| Port 3000 already in use | Stop the other process or change the port in `server.ts` |
| A later stage fails | Run earlier stages first; each stage's outputs feed the next |

---

## ❓ FAQ

**Why is Macro-F1 only ~0.49?**
The evaluation is honest: plants never cross folds and the data has only 10 bands. For a balanced two-class label that is near chance. The naive split's 0.5758 is inflated by leakage.

**Is this disease detection?**
No. The real data captures drought stress. The synthetic benchmark simulates disease stages but is not real.

**Why compare against Persistence, and is that enough?**
It is a strong, simple baseline, and a 52.5% MAE cut at `k = +3` is a good sign. A linear-trend baseline and a feature-ablation test are planned to confirm the gain is real.

**Why group by `Plant_ID`?**
Repeated scans of one plant are highly correlated. Grouping stops the model being rewarded for recognising a plant it has already seen.

**Can I use my own data?**
Yes, if it provides a plant identifier, wavelengths and a label. Adapt `src/data.py` to load it and keep the grouped-CV rules.

**Is the product roadmap committed?**
No. It is a plan to be validated with customer interviews and a week-2 decision gate.

---

## 📖 Glossary

| Term | Meaning |
| --- | --- |
| **Leakage** | Information from validation data influencing training, inflating metrics |
| **Grouped CV** | Cross-validation where all samples of one group (plant) stay in the same fold |
| **OOF** | Out-of-fold: predictions made on data a model did not train on |
| **Macro-F1** | F1 averaged equally across classes |
| **Label-shuffle test** | Retrain with shuffled labels; a sound pipeline must fall to chance |
| **Conformal prediction** | Method producing prediction intervals with a target coverage |
| **ECE** | Expected calibration error |
| **SNV / MSC** | Standard Normal Variate / Multiplicative Scatter Correction |
| **SG filter** | Savitzky–Golay smoothing filter |
| **SHAP** | Shapley-value-based feature attribution |
| **PLS-DA** | Partial Least Squares Discriminant Analysis |
| **REP** | Red-Edge Position |
| **Persistence** | Baseline that predicts the future equals the latest observation |
| **Lead time** | How much earlier stress is detected than a reference point |
| **DPA** | Data-processing agreement |

---

## 🤝 Contributing

1. Fork the repo and create a feature branch.
2. Keep all splits grouped by `Plant_ID`; fit every transform on training data only.
3. Log new experiments in `reports/experiment_log.csv`.
4. Include before/after grouped-CV metrics in your pull request.
5. Add or update tests; leakage and label-shuffle tests must pass.
6. Cite any new dataset or paper and write original code and text.

---

## 📚 Citation

If you use TerraSpectra or its data, please cite the source dataset:

> *Plant Phenotyping and Environmental Stress Dataset.* Zenodo. https://doi.org/10.5281/zenodo.22755812 (CC-BY-4.0)

```bibtex
@dataset{terraspectra_source,
  title     = {Plant Phenotyping and Environmental Stress Dataset},
  publisher = {Zenodo},
  doi       = {10.5281/zenodo.22755812},
  license   = {CC-BY-4.0}
}
```

<!-- TODO: add original dataset authors and year from the Zenodo record -->

---

## 📄 License

| Component | Licence |
| --- | --- |
| Source code | See `LICENSE` in the repository root |
| Primary dataset | CC-BY-4.0 (attribution required) |
| Synthetic benchmark | Apache-2.0 |

---

<div align="center">

**TerraSpectra**: spectral machine learning you can trust, because it never peeks. 🌿

</div>

