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



</div>
