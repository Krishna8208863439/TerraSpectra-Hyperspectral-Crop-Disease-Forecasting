import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Check,
  FlaskConical,
  LineChart,
  ShieldCheck,
  Sliders,
} from 'lucide-react';
import { api } from '../api';
import type {
  DemoSample,
  FeatureSetId,
  LeakageLabResult,
  LeakageMatrixCell,
  ModelCardData,
  ModelName,
  PredictionResult,
  SessionInfo,
  SplitStrategy,
} from '../types';
import {
  LeakageFoldChart,
  NdviForecastChart,
  ShapAttributionChart,
  SpectralCurveChart,
} from './Charts';
import { LeakageAuditorTool } from './LeakageAuditorTool';

interface PublicSiteProps {
  session: SessionInfo | null;
  onOpenAuth: () => void;
  onEnterWorkbench: () => void;
}

const MODEL_OPTIONS: Array<{ id: ModelName; label: string; short: string }> = [
  { id: 'xgboost', label: 'XGBoost (GBDT)', short: 'XGBoost' },
  { id: 'random_forest', label: 'Random Forest', short: 'RF' },
  { id: 'svm_rbf', label: 'SVM (RBF)', short: 'SVM' },
  { id: 'pls_da', label: 'PLS-DA', short: 'PLS-DA' },
  { id: 'neural_mlp', label: 'Neural MLP', short: 'MLP' },
];

const FEATURE_SETS: Array<{ id: FeatureSetId; label: string; desc: string }> = [
  { id: 'A', label: 'Set A', desc: 'Sanitized 9 bands' },
  { id: 'B', label: 'Set B', desc: 'Savitzky-Golay + SNV' },
  { id: 'C', label: 'Set C', desc: 'SNV + 1st Derivative' },
  { id: 'D', label: 'Set D', desc: 'Vegetation Indices (NDVI, NDRE, PRI, MCARI, REP)' },
  { id: 'E', label: 'Set E', desc: 'Combined SNV + Indices + Train-Only PCA/MI' },
];

const HERO_WAVELENGTHS = [365, 405, 450, 490, 515, 590, 660, 700, 850, 970];

function buildSimulatedSpectrum(severityPct: number, sensitiveGenotype: boolean): number[] {
  const s = Math.max(0, Math.min(1, severityPct / 100));
  const g = sensitiveGenotype ? 1.12 : 0.92;
  const eff = Math.min(1, s * g);
  return [
    0.048 + eff * 0.015, // 365 nm UV (dropped by BadBandDropper)
    0.041 + eff * 0.016,
    0.048 + eff * 0.021,
    0.058 + eff * 0.025,
    0.145 - eff * 0.018,
    0.112 + eff * 0.036,
    0.058 + eff * 0.068, // 660 nm chlorophyll loss raises reflectance
    0.195 + eff * 0.052, // 700 nm red-edge blue-shift
    0.525 - eff * 0.125, // 850 nm NIR mesophyll decline
    0.535 - eff * 0.115,
  ].map((v) => Number(Math.max(0.01, Math.min(0.95, v)).toFixed(4)));
}

function getPhysiologicalTriage(pred: PredictionResult): {
  actionTitle: string;
  severityTone: 'teal' | 'amber' | 'rose';
  physiologyNote: string;
} {
  if (pred.oodStatus === 'out_of_distribution') {
    return {
      actionTitle: 'Sensor Calibration / OOD Alert',
      severityTone: 'rose',
      physiologyNote:
        'Spectrum falls outside the leaf reflectance manifold. Re-check white-reference panel calibration or verify sample is foliar tissue before trusting stress scores.',
    };
  }
  if (pred.conformalSet.length > 1) {
    return {
      actionTitle: 'Monitor · Ambiguous Conformal Band',
      severityTone: 'amber',
      physiologyNote:
        'Conformal set spans both Control and Stress at 90% confidence. Re-scan plant in 48–72 hours and track NDRE/NDVI trajectory slope.',
    };
  }
  if (pred.predictedClass === 'Drought Stress') {
    return {
      actionTitle: 'Early Stress Action · Flagged',
      severityTone: 'amber',
      physiologyNote: `Elevated 660 nm red reflectance and red-edge shift (REP ${pred.preprocessed.indices.rep.toFixed(
        1
      )} nm, NDRE ${pred.preprocessed.indices.ndre.toFixed(
        3
      )}) indicate chlorophyll/water-potential decline prior to severe canopy wilting.`,
    };
  }
  return {
    actionTitle: 'Nominal Canopy · No Intervention',
    severityTone: 'teal',
    physiologyNote: `Strong chlorophyll absorption at 660 nm and intact NIR plateau (NDVI ${pred.preprocessed.indices.ndvi.toFixed(
      3
    )}, REP ${pred.preprocessed.indices.rep.toFixed(1)} nm) match healthy control baselines.`,
  };
}

export const PublicSite: React.FC<PublicSiteProps> = ({
  session,
  onOpenAuth,
  onEnterWorkbench,
}) => {
  // Hero Interactive Simulator state
  const [heroSeverity, setHeroSeverity] = useState<number>(65);
  const [heroSensitive, setHeroSensitive] = useState<boolean>(true);
  const heroHealthyBaseline = useMemo(() => buildSimulatedSpectrum(0, false), []);
  const heroActiveSpectrum = useMemo(
    () => buildSimulatedSpectrum(heroSeverity, heroSensitive),
    [heroSeverity, heroSensitive]
  );

  // Quick live index metrics for Hero simulator
  const heroStats = useMemo(() => {
    const r660 = heroActiveSpectrum[6];
    const r700 = heroActiveSpectrum[7];
    const r850 = heroActiveSpectrum[8];
    const r515 = heroActiveSpectrum[4];
    const r590 = heroActiveSpectrum[5];
    const ndvi = (r850 - r660) / (r850 + r660);
    const ndre = (r850 - r700) / (r850 + r700);
    const pri = (r515 - r590) / (r515 + r590);
    const rep = 716 - (heroSeverity / 100) * (heroSensitive ? 11.5 : 8.2);
    const stressProb = 1 / (1 + Math.exp(-(heroSeverity - 45) / 14));
    return { ndvi, ndre, pri, rep, stressProb };
  }, [heroActiveSpectrum, heroSeverity, heroSensitive]);

  // Leakage Lab state
  const [labView, setLabView] = useState<'simulator' | 'auditor'>('simulator');
  const [labModel, setLabModel] = useState<ModelName>('xgboost');
  const [labSet, setLabSet] = useState<FeatureSetId>('E');
  const [labSplit, setLabSplit] = useState<SplitStrategy>('grouped');
  const [labResult, setLabResult] = useState<LeakageLabResult | null>(null);
  const [labMatrix, setLabMatrix] = useState<LeakageMatrixCell[]>([]);
  const [labLoading, setLabLoading] = useState(false);

  // Live Demo state
  const [demoMode, setDemoMode] = useState<'samples' | 'custom_solver'>('samples');
  const [demoSamples, setDemoSamples] = useState<DemoSample[]>([]);
  const [selectedPlantId, setSelectedPlantId] = useState<string>('');
  const [compareOverlayHealthy, setCompareOverlayHealthy] = useState<boolean>(true);
  const [spectrumMode, setSpectrumMode] = useState<'reflectance' | 'snv' | 'derivative'>(
    'reflectance'
  );
  const [demoTab, setDemoTab] = useState<'diagnosis' | 'forecast'>('diagnosis');
  const [irrigationSimPct, setIrrigationSimPct] = useState<number>(0);

  // Custom Spectrum Solver state
  const [customBands, setCustomBands] = useState<number[]>(() => buildSimulatedSpectrum(55, true));
  const [customPasteText, setCustomPasteText] = useState<string>(
    buildSimulatedSpectrum(55, true).join(', ')
  );
  const [customPrediction, setCustomPrediction] = useState<PredictionResult | null>(null);
  const [customLoading, setCustomLoading] = useState(false);
  const [customError, setCustomError] = useState<string | null>(null);

  // Model card & limitations
  const [modelCard, setModelCard] = useState<ModelCardData | null>(null);

  // Pilot request form state
  const [pilotName, setPilotName] = useState('');
  const [pilotEmail, setPilotEmail] = useState('');
  const [pilotOrg, setPilotOrg] = useState('');
  const [pilotRole, setPilotRole] = useState('Phenotyping Lab');
  const [pilotEngagement, setPilotEngagement] = useState('Validation Audit (Fixed-Fee)');
  const [pilotNotes, setPilotNotes] = useState('');
  const [pilotSubmitting, setPilotSubmitting] = useState(false);
  const [pilotConfirmation, setPilotConfirmation] = useState<string | null>(null);
  const [pilotError, setPilotError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setLabLoading(true);
    api
      .getLeakageLab(labModel, labSet, labSplit)
      .then((data) => {
        if (active) setLabResult(data);
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLabLoading(false);
      });
    return () => {
      active = false;
    };
  }, [labModel, labSet, labSplit]);

  useEffect(() => {
    api
      .getLeakageMatrix()
      .then((res) => setLabMatrix(res.cells))
      .catch(() => {});

    api
      .getDemoSamples()
      .then((res) => {
        setDemoSamples(res.samples);
        const stressed = res.samples.find((s) => !s.isSynthetic && s.treatment.includes('Drought'));
        setSelectedPlantId(stressed?.plantId ?? res.samples[0]?.plantId ?? '');
      })
      .catch(() => {});

    api
      .getModelCard()
      .then(setModelCard)
      .catch(() => {});

    // Run initial prediction for Custom Spectrum Solver
    api
      .predictDemoSpectrum(HERO_WAVELENGTHS, buildSimulatedSpectrum(55, true))
      .then(setCustomPrediction)
      .catch(() => {});
  }, []);

  const activeSample = demoSamples.find((s) => s.plantId === selectedPlantId) ?? demoSamples[0];
  const healthySample =
    demoSamples.find((s) => !s.isSynthetic && s.treatment.includes('Control')) ?? null;

  const runCustomSolver = async (bands: number[]) => {
    setCustomError(null);
    setCustomLoading(true);
    try {
      const res = await api.predictDemoSpectrum(HERO_WAVELENGTHS, bands);
      setCustomPrediction(res);
    } catch (err) {
      setCustomError(err instanceof Error ? err.message : 'Unable to evaluate spectrum.');
    } finally {
      setCustomLoading(false);
    }
  };

  const handlePasteSolve = () => {
    const nums = customPasteText
      .split(/[,\s]+/)
      .map((s) => s.trim())
      .filter(Boolean)
      .map(Number);
    if (nums.length !== HERO_WAVELENGTHS.length || nums.some((n) => !Number.isFinite(n))) {
      setCustomError(
        `Enter exactly ${HERO_WAVELENGTHS.length} numeric reflectance values for bands 365–970 nm.`
      );
      return;
    }
    setCustomBands(nums);
    runCustomSolver(nums);
  };

  const handlePilotSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setPilotError(null);
    setPilotConfirmation(null);
    setPilotSubmitting(true);
    try {
      const res = await api.submitPilotRequest({
        fullName: pilotName,
        email: pilotEmail,
        organization: pilotOrg,
        roleType: pilotRole,
        engagementType: pilotEngagement,
        notes: pilotNotes,
      });
      setPilotConfirmation(res.message);
      setPilotName('');
      setPilotEmail('');
      setPilotOrg('');
      setPilotNotes('');
    } catch (err) {
      setPilotError(err instanceof Error ? err.message : 'Unable to submit request.');
    } finally {
      setPilotSubmitting(false);
    }
  };

  const sampleTriage = activeSample ? getPhysiologicalTriage(activeSample.prediction) : null;
  const customTriage = customPrediction ? getPhysiologicalTriage(customPrediction) : null;

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      {/* Top Bar Contract: strictly 3 zones separated by gap-8 */}
      <header className="sticky top-0 z-40 bg-white/95 backdrop-blur border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-6 py-3.5 flex items-center justify-between gap-8">
          <a
            href="#overview"
            className="text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0"
          >
            TerraSpectra
          </a>

          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-600">
            <a
              href="#overview"
              className="hover:text-slate-900 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Overview
            </a>
            <a
              href="#leakage-lab"
              className="hover:text-slate-900 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Leakage Lab
            </a>
            <a
              href="#live-demo"
              className="hover:text-slate-900 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Live Demo
            </a>
            <a
              href="#methodology"
              className="hover:text-slate-900 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Methodology
            </a>
            <a
              href="#pricing"
              className="hover:text-slate-900 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Pricing
            </a>
          </nav>

          <div className="flex items-center shrink-0">
            <button
              type="button"
              onClick={session ? onEnterWorkbench : onOpenAuth}
              className="px-4 py-2 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-md transition-colors whitespace-nowrap shrink-0"
            >
              Open Workbench
            </button>
          </div>
        </div>
      </header>

      {/* Hero Section with Interactive Spectral Stress Simulator */}
      <section id="overview" className="bg-white border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-6 py-12 lg:py-16">
          <div className="grid lg:grid-cols-12 gap-10 items-stretch">
            <div className="lg:col-span-5 flex flex-col justify-between space-y-6">
              <div className="space-y-4">
                <div className="text-xs font-medium text-teal-800">
                  Plant Phenotyping Analytics · StratifiedGroupKFold(plant_id) · CC-BY-4.0
                </div>
                <h1 className="text-3xl sm:text-4xl lg:text-[42px] font-bold tracking-tight text-slate-900 leading-[1.12] [text-wrap:balance]">
                  Spectral stress analytics you can trust on unseen plants.
                </h1>
                <p className="text-base text-slate-600 leading-relaxed">
                  Repeated leaf scans from the same plant leak across naive splits, inflating
                  accuracy while models fail in real trials. TerraSpectra enforces strict
                  plant-grouped validation, delivers calendar-day NDVI forecasts, and audits any
                  spectral CSV for leakage.
                </p>
              </div>

              <div className="space-y-4">
                <div className="flex flex-wrap items-center gap-3">
                  <a
                    href="#leakage-lab"
                    className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-md transition-colors whitespace-nowrap"
                  >
                    Launch Leakage Lab
                    <ArrowRight className="w-4 h-4" />
                  </a>
                  <a
                    href="#live-demo"
                    className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium text-slate-800 bg-slate-100 hover:bg-slate-200 border border-slate-200 rounded-md transition-colors whitespace-nowrap"
                  >
                    Diagnose a Spectrum
                  </a>
                </div>

                <div className="pt-4 border-t border-slate-200 grid grid-cols-2 gap-4 text-xs">
                  <div>
                    <div className="text-slate-500">XGBoost Set E (Leaky Naive)</div>
                    <div className="font-mono font-bold text-rose-700 text-base tabular-nums">
                      0.5758 Macro-F1
                    </div>
                  </div>
                  <div>
                    <div className="text-slate-500">XGBoost Set E (Honest Grouped)</div>
                    <div className="font-mono font-bold text-teal-800 text-base tabular-nums">
                      0.4877 Macro-F1
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Dark Precision Instrument Panel: Live Spectral Simulator */}
            <div className="lg:col-span-7 bg-slate-900 text-slate-100 border border-slate-800 rounded-lg p-5 sm:p-6 flex flex-col justify-between space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-800">
                <div>
                  <div className="text-sm font-semibold text-white">
                    Interactive Canopy Reflectance Simulator
                  </div>
                  <div className="text-xs text-slate-400">
                    Drag stress severity to observe 660 nm chlorophyll loss, red-edge shift, and NIR
                    collapse
                  </div>
                </div>

                <div className="flex items-center gap-1 p-1 bg-slate-800 rounded-md text-xs">
                  <button
                    type="button"
                    onClick={() => setHeroSensitive(false)}
                    className={`px-2.5 py-1 rounded transition-colors ${
                      !heroSensitive ? 'bg-slate-950 text-teal-300 font-medium' : 'text-slate-400'
                    }`}
                  >
                    G1 Tolerant
                  </button>
                  <button
                    type="button"
                    onClick={() => setHeroSensitive(true)}
                    className={`px-2.5 py-1 rounded transition-colors ${
                      heroSensitive ? 'bg-slate-950 text-teal-300 font-medium' : 'text-slate-400'
                    }`}
                  >
                    G2 Sensitive
                  </button>
                </div>
              </div>

              <SpectralCurveChart
                wavelengths={HERO_WAVELENGTHS}
                raw={heroActiveSpectrum}
                comparisonWavelengths={HERO_WAVELENGTHS}
                comparisonReflectance={heroHealthyBaseline}
                comparisonLabel="Healthy Control (0% Stress)"
                dark
                height={240}
              />

              <div className="grid sm:grid-cols-12 gap-4 items-center pt-2 border-t border-slate-800">
                <div className="sm:col-span-6 space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-slate-300 font-medium">Simulated Drought Severity</span>
                    <span className="font-mono font-bold text-teal-300 tabular-nums">
                      {heroSeverity}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    step={5}
                    value={heroSeverity}
                    onChange={(e) => setHeroSeverity(Number(e.target.value))}
                    aria-label="Simulated drought stress severity"
                    className="w-full accent-teal-400 cursor-pointer"
                  />
                </div>

                <div className="sm:col-span-6 grid grid-cols-4 gap-2 text-center font-mono tabular-nums">
                  <div className="p-2 bg-slate-950 border border-slate-800 rounded">
                    <div className="text-[10px] text-slate-400">NDVI</div>
                    <div className="text-xs font-semibold text-white">
                      {heroStats.ndvi.toFixed(3)}
                    </div>
                  </div>
                  <div className="p-2 bg-slate-950 border border-slate-800 rounded">
                    <div className="text-[10px] text-slate-400">NDRE</div>
                    <div className="text-xs font-semibold text-white">
                      {heroStats.ndre.toFixed(3)}
                    </div>
                  </div>
                  <div className="p-2 bg-slate-950 border border-slate-800 rounded">
                    <div className="text-[10px] text-slate-400">REP</div>
                    <div className="text-xs font-semibold text-teal-300">
                      {heroStats.rep.toFixed(1)}
                    </div>
                  </div>
                  <div className="p-2 bg-slate-950 border border-slate-800 rounded">
                    <div className="text-[10px] text-slate-400">P(Stress)</div>
                    <div
                      className={`text-xs font-semibold ${
                        heroStats.stressProb >= 0.6 ? 'text-amber-400' : 'text-emerald-400'
                      }`}
                    >
                      {(heroStats.stressProb * 100).toFixed(0)}%
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* 4-Column Headline KPI Strip */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mt-10 pt-8 border-t border-slate-200">
            <div>
              <div className="text-xs text-slate-500">Leakage Inflation Caught</div>
              <div className="text-2xl font-mono font-bold tabular-nums text-slate-900 mt-1">
                +0.0881 F1
              </div>
              <div className="text-xs text-slate-500 mt-0.5">0.5758 leaky vs 0.4877 honest</div>
            </div>
            <div>
              <div className="text-xs text-slate-500">Forecast MAE at k = +3</div>
              <div className="text-2xl font-mono font-bold tabular-nums text-slate-900 mt-1">
                0.0327
              </div>
              <div className="text-xs text-slate-500 mt-0.5">vs 0.0688 Persistence baseline</div>
            </div>
            <div>
              <div className="text-xs text-slate-500">Forecast Variance Explained</div>
              <div className="text-2xl font-mono font-bold tabular-nums text-slate-900 mt-1">
                0.9425 R²
              </div>
              <div className="text-xs text-slate-500 mt-0.5">Lag-Feature RF (W = 3 window)</div>
            </div>
            <div>
              <div className="text-xs text-slate-500">Validation Cohort</div>
              <div className="text-2xl font-mono font-bold tabular-nums text-slate-900 mt-1">
                2,272 scans
              </div>
              <div className="text-xs text-slate-500 mt-0.5">79 plants · 2 genotypes · 31 dates</div>
            </div>
          </div>
        </div>
      </section>

      {/* Interactive Leakage Lab + Dataset Leakage Auditor (P0) */}
      <section id="leakage-lab" className="max-w-7xl mx-auto px-6 py-16">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-8">
          <div className="max-w-2xl">
            <div className="text-xs font-medium text-teal-800 mb-1">
              Interactive Validation & Hygiene Workbench
            </div>
            <h2 className="text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight [text-wrap:balance]">
              Interactive Leakage Lab & CSV Auditor
            </h2>
            <p className="text-sm text-slate-600 mt-2 leading-relaxed">
              Watch how naive splits memorize plant IDs across 25 benchmark cells, or upload your
              own phenotyping CSV to audit replicate overlap, date gaps, and UV bands.
            </p>
          </div>

          <div className="flex items-center gap-1 p-1 bg-slate-200/80 rounded-md text-xs font-medium shrink-0">
            <button
              type="button"
              onClick={() => setLabView('simulator')}
              className={`px-3.5 py-2 rounded transition-colors whitespace-nowrap ${
                labView === 'simulator' ? 'bg-white text-slate-900' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Split Leakage Simulator
            </button>
            <button
              type="button"
              onClick={() => setLabView('auditor')}
              className={`px-3.5 py-2 rounded transition-colors whitespace-nowrap ${
                labView === 'auditor' ? 'bg-white text-slate-900' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Audit Your CSV for Leakage
            </button>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg p-6">
          {labView === 'auditor' ? (
            <LeakageAuditorTool />
          ) : (
            <div className="space-y-6">
              {/* Controls Bar */}
              <div className="grid lg:grid-cols-3 gap-6 pb-6 border-b border-slate-200">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-2">
                    1. Split & Validation Protocol
                  </label>
                  <div className="flex flex-col sm:flex-row gap-1 p-1 bg-slate-100 rounded-md">
                    {(
                      [
                        { id: 'grouped', label: 'Plant-Grouped CV' },
                        { id: 'naive', label: 'Naive Random Split' },
                        { id: 'label_shuffle', label: 'Label-Shuffle Test' },
                      ] as const
                    ).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setLabSplit(opt.id)}
                        className={`flex-1 py-2 px-2.5 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 ${
                          labSplit === opt.id
                            ? opt.id === 'naive'
                              ? 'bg-rose-700 text-white'
                              : 'bg-white text-slate-900'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-2">
                    2. Classifier Architecture
                  </label>
                  <select
                    value={labModel}
                    onChange={(e) => setLabModel(e.target.value as ModelName)}
                    className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-md focus:outline-none focus:border-teal-700"
                  >
                    {MODEL_OPTIONS.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-2">
                    3. Feature Set (Train-Only Transforms)
                  </label>
                  <select
                    value={labSet}
                    onChange={(e) => setLabSet(e.target.value as FeatureSetId)}
                    className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-md focus:outline-none focus:border-teal-700"
                  >
                    {FEATURE_SETS.map((fs) => (
                      <option key={fs.id} value={fs.id}>
                        {fs.label} — {fs.desc}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {labResult && (
                <div className="grid lg:grid-cols-12 gap-8 items-start">
                  <div className="lg:col-span-5 space-y-5">
                    <div className="grid grid-cols-2 gap-4">
                      <div className="p-4 bg-slate-50 border border-slate-200 rounded-md">
                        <div className="text-xs text-slate-500">Out-of-Fold Macro-F1</div>
                        <div
                          className={`text-3xl font-mono font-bold tabular-nums mt-1 ${
                            labResult.splitStrategy === 'naive'
                              ? 'text-rose-700'
                              : labResult.splitStrategy === 'label_shuffle'
                              ? 'text-slate-700'
                              : 'text-teal-800'
                          }`}
                        >
                          {labLoading ? '...' : labResult.macroF1.toFixed(4)}
                        </div>
                        <div className="text-xs text-slate-500 mt-1 font-mono tabular-nums">
                          Acc: {(labResult.accuracy * 100).toFixed(1)}% · ECE:{' '}
                          {labResult.expectedCalibrationError.toFixed(3)}
                        </div>
                      </div>

                      <div className="p-4 bg-slate-50 border border-slate-200 rounded-md">
                        <div className="text-xs text-slate-500">Plant Leakage Overlap</div>
                        <div
                          className={`text-3xl font-mono font-bold tabular-nums mt-1 ${
                            labResult.overlappingPlantsCount > 0 ? 'text-rose-700' : 'text-teal-800'
                          }`}
                        >
                          {labResult.overlappingPlantsCount}/79
                        </div>
                        <div className="text-xs text-slate-500 mt-1 font-mono tabular-nums">
                          {labResult.plantOverlapPct.toFixed(1)}% plants cross train/val
                        </div>
                      </div>
                    </div>

                    <div
                      className={`p-4 rounded-md border text-xs leading-relaxed ${
                        labResult.splitStrategy === 'naive'
                          ? 'bg-rose-50 border-rose-200 text-rose-900'
                          : labResult.splitStrategy === 'label_shuffle'
                          ? 'bg-slate-100 border-slate-300 text-slate-800'
                          : 'bg-teal-50/70 border-teal-200 text-teal-950'
                      }`}
                    >
                      <div className="font-semibold mb-1 flex items-center gap-1.5">
                        {labResult.splitStrategy === 'naive' ? (
                          <AlertTriangle className="w-4 h-4 text-rose-700 shrink-0" />
                        ) : (
                          <ShieldCheck className="w-4 h-4 text-teal-800 shrink-0" />
                        )}
                        Audit Verdict
                      </div>
                      {labResult.verdict}
                    </div>

                    {/* Interactive 5x5 Benchmark Matrix */}
                    {labMatrix.length > 0 && (
                      <div className="space-y-2 pt-2">
                        <div className="text-xs font-semibold text-slate-800">
                          Interactive Model × Feature Set Matrix (Click any cell to inspect)
                        </div>
                        <div className="overflow-x-auto">
                          <table className="w-full text-[11px] font-mono tabular-nums border border-slate-200">
                            <thead className="bg-slate-50 text-slate-500">
                              <tr>
                                <th className="px-2 py-1.5 text-left">Model</th>
                                {FEATURE_SETS.map((fs) => (
                                  <th key={fs.id} className="px-2 py-1.5 text-center">
                                    {fs.id}
                                  </th>
                                ))}
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-200">
                              {MODEL_OPTIONS.map((m) => (
                                <tr key={m.id}>
                                  <td className="px-2 py-1.5 font-sans font-medium text-slate-700">
                                    {m.short}
                                  </td>
                                  {FEATURE_SETS.map((fs) => {
                                    const cell = labMatrix.find(
                                      (c) => c.model === m.id && c.featureSet === fs.id
                                    );
                                    const isSelected = labModel === m.id && labSet === fs.id;
                                    const val =
                                      labSplit === 'naive' ? cell?.naiveF1 : cell?.groupedF1;
                                    return (
                                      <td key={fs.id} className="p-0.5 text-center">
                                        <button
                                          type="button"
                                          onClick={() => {
                                            setLabModel(m.id);
                                            setLabSet(fs.id);
                                          }}
                                          className={`w-full py-1.5 rounded transition-colors ${
                                            isSelected
                                              ? labSplit === 'naive'
                                                ? 'bg-rose-700 text-white font-bold'
                                                : 'bg-teal-700 text-white font-bold'
                                              : 'hover:bg-slate-100 text-slate-800'
                                          }`}
                                          title={`${m.label} Set ${fs.id}: Honest ${cell?.groupedF1} / Leaky ${cell?.naiveF1}`}
                                        >
                                          {val?.toFixed(3)}
                                        </button>
                                      </td>
                                    );
                                  })}
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      </div>
                    )}
                  </div>

                  <div className="lg:col-span-7">
                    <div className="text-xs font-semibold text-slate-700 mb-3">
                      Plant-Fold Allocation, 5-Fold Macro-F1 & Out-of-Fold Confusion Matrix
                    </div>
                    <LeakageFoldChart result={labResult} />
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </section>

      {/* Live Demo + Interactive Custom Spectrum Solver (P0) */}
      <section id="live-demo" className="bg-white border-y border-slate-200 py-16">
        <div className="max-w-7xl mx-auto px-6">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-8">
            <div className="max-w-2xl">
              <div className="text-xs font-medium text-teal-800 mb-1">
                Interactive Diagnosis & Forecasting Solver
              </div>
              <h2 className="text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight [text-wrap:balance]">
                Live Spectrum Triage, SHAP & NDVI Forecast
              </h2>
              <p className="text-sm text-slate-600 mt-2">
                Inspect sample plants with irrigation recovery simulation, or input custom
                spectroradiometer bands to diagnose stress and sensor quality live.
              </p>
            </div>

            <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-md text-xs font-medium shrink-0">
              <button
                type="button"
                onClick={() => setDemoMode('samples')}
                className={`px-3.5 py-2 rounded transition-colors whitespace-nowrap ${
                  demoMode === 'samples' ? 'bg-white text-slate-900' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Sample Plant Explorer
              </button>
              <button
                type="button"
                onClick={() => setDemoMode('custom_solver')}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded transition-colors whitespace-nowrap ${
                  demoMode === 'custom_solver'
                    ? 'bg-white text-slate-900'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Sliders className="w-3.5 h-3.5" />
                Custom Spectrum Solver
              </button>
            </div>
          </div>

          {demoMode === 'samples' && activeSample && (
            <div className="space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-4 p-4 bg-slate-50 border border-slate-200 rounded-lg">
                <div className="flex flex-wrap items-center gap-3">
                  <label className="text-xs font-semibold text-slate-700" htmlFor="demo-plant-select">
                    Select Plant:
                  </label>
                  <select
                    id="demo-plant-select"
                    value={selectedPlantId}
                    onChange={(e) => {
                      setSelectedPlantId(e.target.value);
                      setIrrigationSimPct(0);
                    }}
                    className="px-3 py-1.5 text-xs font-medium bg-white border border-slate-300 rounded-md focus:outline-none focus:border-teal-700"
                  >
                    {demoSamples.map((s) => (
                      <option key={s.plantId} value={s.plantId}>
                        {s.plantId} · {s.treatment} ({s.bandCount}-band
                        {s.isSynthetic ? ' · SYNTHETIC' : ' · Zenodo'})
                      </option>
                    ))}
                  </select>
                </div>

                {!activeSample.isSynthetic && healthySample && demoTab === 'diagnosis' && (
                  <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={compareOverlayHealthy}
                      onChange={(e) => setCompareOverlayHealthy(e.target.checked)}
                      className="accent-teal-700"
                    />
                    <span>Overlay Healthy Reference ({healthySample.plantId})</span>
                  </label>
                )}
              </div>

              {activeSample.isSynthetic && (
                <div className="p-3.5 bg-amber-50 border border-amber-300 rounded-md flex items-start gap-3 text-xs text-amber-950">
                  <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                  <div>
                    <span className="font-semibold">SYNTHETIC_CONTROLLED_STRESS Notice:</span>{' '}
                    Plant <span className="font-mono">{activeSample.plantId}</span> comes from the
                    Apache-2.0 61-band synthetic benchmark (400–1000 nm). It validates sensor-agnostic
                    resampling and dense red-edge derivatives and is never mixed into real-crop
                    performance claims.
                  </div>
                </div>
              )}

              <div className="grid lg:grid-cols-12 gap-8 items-start">
                <div className="lg:col-span-7 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-md text-xs font-medium">
                      <button
                        type="button"
                        onClick={() => setDemoTab('diagnosis')}
                        className={`px-3 py-1.5 rounded transition-colors whitespace-nowrap ${
                          demoTab === 'diagnosis'
                            ? 'bg-white text-slate-900'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        Spectrum & Diagnosis
                      </button>
                      <button
                        type="button"
                        onClick={() => setDemoTab('forecast')}
                        className={`px-3 py-1.5 rounded transition-colors whitespace-nowrap ${
                          demoTab === 'forecast'
                            ? 'bg-white text-slate-900'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        Calendar-Day NDVI Forecast
                      </button>
                    </div>

                    {demoTab === 'diagnosis' && (
                      <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-md text-xs">
                        {(['reflectance', 'snv', 'derivative'] as const).map((m) => (
                          <button
                            key={m}
                            type="button"
                            onClick={() => setSpectrumMode(m)}
                            className={`px-2.5 py-1 rounded transition-colors whitespace-nowrap ${
                              spectrumMode === m
                                ? 'bg-white text-slate-900 font-medium'
                                : 'text-slate-600 hover:text-slate-900'
                            }`}
                          >
                            {m === 'reflectance' ? 'Reflectance' : m === 'snv' ? 'SNV' : '1st Deriv'}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>

                  {demoTab === 'diagnosis' ? (
                    <SpectralCurveChart
                      wavelengths={activeSample.latestScan.wavelengths}
                      raw={activeSample.latestScan.reflectance}
                      preprocessed={activeSample.prediction.preprocessed}
                      mode={spectrumMode}
                      showRawOverlay={spectrumMode === 'reflectance'}
                      comparisonWavelengths={
                        !activeSample.isSynthetic && compareOverlayHealthy && healthySample
                          ? healthySample.latestScan.wavelengths
                          : undefined
                      }
                      comparisonReflectance={
                        !activeSample.isSynthetic && compareOverlayHealthy && healthySample
                          ? healthySample.latestScan.reflectance
                          : undefined
                      }
                      comparisonLabel={
                        healthySample ? `Healthy Control (${healthySample.plantId})` : undefined
                      }
                    />
                  ) : (
                    <div className="space-y-3">
                      <NdviForecastChart
                        forecast={activeSample.forecast}
                        comparisonForecast={
                          !activeSample.isSynthetic &&
                          healthySample &&
                          healthySample.plantId !== activeSample.plantId
                            ? healthySample.forecast
                            : null
                        }
                        interventionRecoveryPct={irrigationSimPct}
                      />
                      <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-md flex flex-wrap items-center justify-between gap-3 text-xs">
                        <div>
                          <span className="font-semibold text-slate-800">
                            Irrigation / Mitigation Recovery Simulator:
                          </span>{' '}
                          <span className="text-slate-600">
                            Model expected k=+1..+3 NDVI rebound under timely watering
                          </span>
                        </div>
                        <div className="flex items-center gap-3">
                          <input
                            type="range"
                            min={0}
                            max={100}
                            step={10}
                            value={irrigationSimPct}
                            onChange={(e) => setIrrigationSimPct(Number(e.target.value))}
                            className="w-36 accent-emerald-600"
                          />
                          <span className="font-mono font-semibold text-emerald-700 w-10 text-right tabular-nums">
                            {irrigationSimPct}%
                          </span>
                        </div>
                      </div>
                    </div>
                  )}

                  <div className="grid grid-cols-5 gap-2 pt-1">
                    {[
                      {
                        label: 'NDVI',
                        val: activeSample.prediction.preprocessed.indices.ndvi.toFixed(3),
                      },
                      {
                        label: 'NDRE',
                        val: activeSample.prediction.preprocessed.indices.ndre.toFixed(3),
                      },
                      {
                        label: 'PRI',
                        val: activeSample.prediction.preprocessed.indices.pri.toFixed(3),
                      },
                      {
                        label: 'MCARI',
                        val: activeSample.prediction.preprocessed.indices.mcari.toFixed(3),
                      },
                      {
                        label: 'REP',
                        val: `${activeSample.prediction.preprocessed.indices.rep.toFixed(1)} nm`,
                      },
                    ].map((idx) => (
                      <div
                        key={idx.label}
                        className="p-2.5 bg-slate-50 border border-slate-200 rounded text-center"
                      >
                        <div className="text-[11px] text-slate-500">{idx.label}</div>
                        <div className="text-sm font-mono font-semibold tabular-nums text-slate-900 mt-0.5">
                          {idx.val}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Right Column: Triage, Prediction & SHAP */}
                <div className="lg:col-span-5 bg-slate-50 border border-slate-200 rounded-lg p-5 space-y-5">
                  <div className="flex items-start justify-between gap-4 pb-4 border-b border-slate-200">
                    <div>
                      <div className="text-xs text-slate-500">
                        {activeSample.plantId} · {activeSample.genotype} ·{' '}
                        {activeSample.latestScan.scanDate}
                      </div>
                      <div className="text-lg font-bold text-slate-900 mt-0.5">
                        {activeSample.prediction.predictedClass}
                      </div>
                    </div>
                    <div className="text-right">
                      <div className="text-xs text-slate-500">Calibrated Stress Prob.</div>
                      <div className="text-2xl font-mono font-bold tabular-nums text-teal-800">
                        {(activeSample.prediction.stressProbability * 100).toFixed(1)}%
                      </div>
                    </div>
                  </div>

                  {sampleTriage && (
                    <div
                      className={`p-3.5 border rounded-md text-xs space-y-1 ${
                        sampleTriage.severityTone === 'rose'
                          ? 'bg-rose-50 border-rose-200 text-rose-950'
                          : sampleTriage.severityTone === 'amber'
                          ? 'bg-amber-50 border-amber-200 text-amber-950'
                          : 'bg-teal-50/80 border-teal-200 text-teal-950'
                      }`}
                    >
                      <div className="font-semibold">{sampleTriage.actionTitle}</div>
                      <p className="leading-relaxed opacity-90">{sampleTriage.physiologyNote}</p>
                    </div>
                  )}

                  <div className="grid grid-cols-2 gap-3 text-xs">
                    <div className="p-3 bg-white border border-slate-200 rounded">
                      <div className="text-slate-500">90% Conformal Set</div>
                      <div className="font-mono font-semibold text-slate-900 mt-1">
                        {activeSample.prediction.conformalSet.join(' / ')}
                      </div>
                    </div>
                    <div className="p-3 bg-white border border-slate-200 rounded">
                      <div className="text-slate-500">OOD Spectral Guard</div>
                      <div
                        className={`font-mono font-semibold mt-1 ${
                          activeSample.prediction.oodStatus === 'in_distribution'
                            ? 'text-teal-800'
                            : 'text-amber-700'
                        }`}
                      >
                        {activeSample.prediction.oodStatus === 'in_distribution'
                          ? 'In-Distribution'
                          : activeSample.prediction.oodStatus}
                      </div>
                    </div>
                  </div>

                  <div>
                    <div className="text-xs font-semibold text-slate-800 mb-2">
                      SHAP Wavelength & Index Attribution
                    </div>
                    <ShapAttributionChart attributions={activeSample.prediction.shapAttributions} />
                  </div>

                  <div className="pt-3 border-t border-slate-200 flex items-center justify-between text-xs">
                    <span className="text-slate-500">
                      k=+3 Forecast:{' '}
                      <strong className="font-mono text-slate-900">
                        {activeSample.forecast.horizons[2]?.rfPrediction.toFixed(3)} NDVI
                      </strong>
                    </span>
                    <button
                      type="button"
                      onClick={session ? onEnterWorkbench : onOpenAuth}
                      className="font-semibold text-teal-800 hover:text-teal-900 underline underline-offset-4"
                    >
                      Upload full trial CSV →
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Custom Spectrum & Triage Solver */}
          {demoMode === 'custom_solver' && (
            <div className="grid lg:grid-cols-12 gap-8 items-start">
              <div className="lg:col-span-6 bg-slate-50 border border-slate-200 rounded-lg p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-bold text-slate-900">
                      Input Band Reflectance (365–970 nm)
                    </h3>
                    <p className="text-xs text-slate-500">
                      Adjust individual bands or paste sensor reflectance to test OOD guard and
                      diagnosis
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5 text-xs">
                    <button
                      type="button"
                      onClick={() => {
                        const b = buildSimulatedSpectrum(10, false);
                        setCustomBands(b);
                        setCustomPasteText(b.join(', '));
                        runCustomSolver(b);
                      }}
                      className="px-2.5 py-1 bg-white border border-slate-300 rounded hover:bg-slate-100"
                    >
                      Healthy Preset
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const b = buildSimulatedSpectrum(82, true);
                        setCustomBands(b);
                        setCustomPasteText(b.join(', '));
                        runCustomSolver(b);
                      }}
                      className="px-2.5 py-1 bg-white border border-slate-300 rounded hover:bg-slate-100"
                    >
                      Drought Preset
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const b = [0.45, 0.42, 0.44, 0.48, 0.51, 0.49, 0.52, 0.50, 0.48, 0.47];
                        setCustomBands(b);
                        setCustomPasteText(b.join(', '));
                        runCustomSolver(b);
                      }}
                      className="px-2.5 py-1 bg-rose-50 text-rose-800 border border-rose-200 rounded hover:bg-rose-100"
                    >
                      Soil / OOD Test
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
                  {HERO_WAVELENGTHS.map((nm, i) => (
                    <div key={nm} className="p-2.5 bg-white border border-slate-200 rounded text-xs">
                      <div className="flex justify-between font-mono text-[11px] mb-1">
                        <span className="font-semibold text-slate-800">{nm}nm</span>
                        <span className="text-slate-500 tabular-nums">
                          {customBands[i]?.toFixed(3)}
                        </span>
                      </div>
                      <input
                        type="range"
                        min={0.01}
                        max={0.85}
                        step={0.005}
                        value={customBands[i] ?? 0.1}
                        onChange={(e) => {
                          const next = [...customBands];
                          next[i] = Number(e.target.value);
                          setCustomBands(next);
                          setCustomPasteText(next.map((v) => v.toFixed(4)).join(', '));
                        }}
                        onMouseUp={() => runCustomSolver(customBands)}
                        onTouchEnd={() => runCustomSolver(customBands)}
                        className="w-full accent-teal-700"
                      />
                    </div>
                  ))}
                </div>

                <div className="space-y-2 pt-2 border-t border-slate-200">
                  <label className="block text-xs font-medium text-slate-700">
                    Or Paste 10 Comma-Separated Reflectance Values (365..970 nm):
                  </label>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={customPasteText}
                      onChange={(e) => setCustomPasteText(e.target.value)}
                      className="flex-1 px-3 py-2 text-xs font-mono bg-white border border-slate-300 rounded-md focus:outline-none focus:border-teal-700"
                    />
                    <button
                      type="button"
                      disabled={customLoading}
                      onClick={handlePasteSolve}
                      className="px-4 py-2 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-md whitespace-nowrap"
                    >
                      {customLoading ? 'Analyzing...' : 'Diagnose Spectrum'}
                    </button>
                  </div>
                  {customError && <div className="text-xs text-rose-700">{customError}</div>}
                </div>
              </div>

              <div className="lg:col-span-6 space-y-4">
                {customPrediction && (
                  <div className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
                    <SpectralCurveChart
                      wavelengths={HERO_WAVELENGTHS}
                      raw={customBands}
                      preprocessed={customPrediction.preprocessed}
                      comparisonWavelengths={HERO_WAVELENGTHS}
                      comparisonReflectance={heroHealthyBaseline}
                      comparisonLabel="Healthy Leaf Reference"
                      height={220}
                    />

                    <div className="flex items-start justify-between pt-3 border-t border-slate-200">
                      <div>
                        <div className="text-xs text-slate-500">Diagnosis</div>
                        <div className="text-lg font-bold text-slate-900">
                          {customPrediction.predictedClass}
                        </div>
                      </div>
                      <div className="text-right font-mono tabular-nums">
                        <div className="text-xs font-sans text-slate-500">
                          Stress Prob. · Conformal 90%
                        </div>
                        <div className="text-lg font-bold text-teal-800">
                          {(customPrediction.stressProbability * 100).toFixed(1)}% · [
                          {customPrediction.conformalSet.join(' / ')}]
                        </div>
                      </div>
                    </div>

                    {customTriage && (
                      <div
                        className={`p-3.5 border rounded-md text-xs space-y-1 ${
                          customTriage.severityTone === 'rose'
                            ? 'bg-rose-50 border-rose-200 text-rose-950'
                            : customTriage.severityTone === 'amber'
                            ? 'bg-amber-50 border-amber-200 text-amber-950'
                            : 'bg-teal-50/80 border-teal-200 text-teal-950'
                        }`}
                      >
                        <div className="font-semibold">{customTriage.actionTitle}</div>
                        <p className="leading-relaxed">{customTriage.physiologyNote}</p>
                      </div>
                    )}

                    <ShapAttributionChart attributions={customPrediction.shapAttributions} />
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </section>

      {/* Methodology, Protocol & Honest Limitations (P1) */}
      <section id="methodology" className="max-w-7xl mx-auto px-6 py-16">
        <div className="mb-8 max-w-3xl">
          <div className="text-xs font-medium text-teal-800 mb-1">
            Reproducible Pipeline & Release Gates
          </div>
          <h2 className="text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight [text-wrap:balance]">
            Methodology, Spectral Math & Known Limitations
          </h2>
        </div>

        <div className="grid md:grid-cols-3 gap-6 mb-10">
          <div className="p-6 bg-white border border-slate-200 rounded-lg space-y-3">
            <FlaskConical className="w-5 h-5 text-teal-700" />
            <h3 className="text-base font-semibold text-slate-900">01. Leak-Free Preprocessing</h3>
            <p className="text-sm text-slate-600 leading-relaxed">
              Every raw scan passes through <code className="font-mono text-xs">BadBandDropper</code>{' '}
              (drops noisy 365 nm UV band), <code className="font-mono text-xs">ReflectanceSanitizer</code>,
              5-point Savitzky–Golay smoothing, SNV normalization (mean 0, std 1), and 1st derivative
              extraction. PCA and selectors are fit strictly on training folds.
            </p>
          </div>

          <div className="p-6 bg-white border border-slate-200 rounded-lg space-y-3">
            <LineChart className="w-5 h-5 text-teal-700" />
            <h3 className="text-base font-semibold text-slate-900">02. Calendar-Day Forecasting</h3>
            <p className="text-sm text-slate-600 leading-relaxed">
              Because phenotyping scan dates are irregular, Lag-Feature Random Forest and Ridge
              models forecast NDVI over calendar days (<code className="font-mono text-xs">W=3</code>)
              with split-conformal 90% intervals, benchmarked against both Persistence and a
              Linear-Trend baseline.
            </p>
          </div>

          <div className="p-6 bg-white border border-slate-200 rounded-lg space-y-3">
            <ShieldCheck className="w-5 h-5 text-teal-700" />
            <h3 className="text-base font-semibold text-slate-900">03. Honest Scope & Gaps</h3>
            <p className="text-sm text-slate-600 leading-relaxed">
              Primary Zenodo labels are abiotic water/drought stress (79 plants, 2 genotypes, 10
              bands), not pathogen inoculation. Grouped classifier Macro-F1 (~0.49) stays on the
              R&D roadmap while forecasting and validation audits lead today.
            </p>
          </div>
        </div>

        {modelCard && (
          <div className="bg-white border border-slate-200 rounded-lg p-6">
            <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-slate-200">
              <div>
                <h3 className="text-base font-semibold text-slate-900">
                  Release Gate Verification Matrix
                </h3>
                <p className="text-xs text-slate-500">
                  Every model update must clear leakage, label-shuffle, calibration, and forecast
                  gates
                </p>
              </div>
              <span className="text-xs font-mono text-slate-500">{modelCard.version}</span>
            </div>
            <div className="divide-y divide-slate-200 mt-2">
              {modelCard.releaseGates.map((g) => (
                <div key={g.id} className="py-3 grid sm:grid-cols-12 gap-2 items-center text-xs">
                  <div className="sm:col-span-1 font-mono text-slate-500">{g.id}</div>
                  <div className="sm:col-span-5 font-medium text-slate-900">{g.gate}</div>
                  <div className="sm:col-span-4 text-slate-600">{g.evidence}</div>
                  <div
                    className={`sm:col-span-2 sm:text-right font-mono font-semibold ${
                      g.status === 'passing' ? 'text-teal-800' : 'text-amber-700'
                    }`}
                  >
                    {g.status === 'passing' ? '● Passing' : '▲ Pending Pilot'}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </section>

      {/* Pricing & Pilot Request (P1) */}
      <section id="pricing" className="bg-white border-t border-slate-200 py-16">
        <div className="max-w-7xl mx-auto px-6">
          <div className="mb-10 max-w-2xl">
            <div className="text-xs font-medium text-teal-800 mb-1">
              Commercial Offerings & Shadow Pilots
            </div>
            <h2 className="text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight [text-wrap:balance]">
              Start with a Validation Audit or Shadow Trial Pilot
            </h2>
            <p className="text-sm text-slate-600 mt-2">
              Pricing is finalized per trial cohort and sensor cadence after customer discovery.
              Request a fixed-fee leakage audit or a 6–8 week shadow-mode phenotyping pilot.
            </p>
          </div>

          <div className="grid lg:grid-cols-12 gap-8 items-start">
            <div className="lg:col-span-7 grid sm:grid-cols-2 gap-5">
              <div className="p-6 bg-slate-50 border border-slate-200 rounded-lg flex flex-col justify-between space-y-5">
                <div className="space-y-3">
                  <div className="text-xs font-medium text-teal-800">Rank 1 · Beachhead</div>
                  <h3 className="text-lg font-bold text-slate-900">
                    Phenotyping & Trial Analytics
                  </h3>
                  <p className="text-xs text-slate-600 leading-relaxed">
                    For seed & breeding companies, university phenotyping labs, and ag-research teams
                    running multi-date spectral trials.
                  </p>
                  <ul className="space-y-2 text-xs text-slate-700 pt-2">
                    <li className="flex items-start gap-2">
                      <Check className="w-4 h-4 text-teal-700 shrink-0" />
                      <span>Per-tenant isolated CSV upload & band-mapping</span>
                    </li>
                    <li className="flex items-start gap-2">
                      <Check className="w-4 h-4 text-teal-700 shrink-0" />
                      <span>Calendar-day NDVI forecasts with 90% conformal bands</span>
                    </li>
                    <li className="flex items-start gap-2">
                      <Check className="w-4 h-4 text-teal-700 shrink-0" />
                      <span>SHAP wavelength attribution & PDF/CSV trial exports</span>
                    </li>
                    <li className="flex items-start gap-2">
                      <Check className="w-4 h-4 text-teal-700 shrink-0" />
                      <span>6–8 week shadow-mode pilot with DPA & retention controls</span>
                    </li>
                  </ul>
                </div>
                <div className="pt-4 border-t border-slate-200 text-xs text-slate-500">
                  Per-project or per-seat subscription · Quote on discovery
                </div>
              </div>

              <div className="p-6 bg-slate-50 border border-slate-200 rounded-lg flex flex-col justify-between space-y-5">
                <div className="space-y-3">
                  <div className="text-xs font-medium text-slate-600">Rank 2 · Early Revenue</div>
                  <h3 className="text-lg font-bold text-slate-900">
                    Model-Validation Audit Service
                  </h3>
                  <p className="text-xs text-slate-600 leading-relaxed">
                    For agricultural AI teams asking: "Is our reported spectral accuracy real on
                    unseen plants, sensors, or dates?"
                  </p>
                  <ul className="space-y-2 text-xs text-slate-700 pt-2">
                    <li className="flex items-start gap-2">
                      <Check className="w-4 h-4 text-teal-700 shrink-0" />
                      <span>Plant-grouped & date-block-out CV re-benchmarking</span>
                    </li>
                    <li className="flex items-start gap-2">
                      <Check className="w-4 h-4 text-teal-700 shrink-0" />
                      <span>Label-shuffle, ablation & persistence baseline checks</span>
                    </li>
                    <li className="flex items-start gap-2">
                      <Check className="w-4 h-4 text-teal-700 shrink-0" />
                      <span>Calibration reliability curve & OOD guard report</span>
                    </li>
                    <li className="flex items-start gap-2">
                      <Check className="w-4 h-4 text-teal-700 shrink-0" />
                      <span>Written leakage audit certificate & remediation plan</span>
                    </li>
                  </ul>
                </div>
                <div className="pt-4 border-t border-slate-200 text-xs text-slate-500">
                  Fixed-fee audit engagement · 2-week turnaround
                </div>
              </div>
            </div>

            <form
              onSubmit={handlePilotSubmit}
              className="lg:col-span-5 p-6 bg-slate-50 border border-slate-200 rounded-lg space-y-4"
            >
              <h3 className="text-base font-bold text-slate-900">
                Request a Pilot or Validation Audit
              </h3>

              {pilotConfirmation && (
                <div className="p-3 bg-teal-50 border border-teal-200 rounded text-xs text-teal-900">
                  {pilotConfirmation}
                </div>
              )}
              {pilotError && (
                <div className="p-3 bg-rose-50 border border-rose-200 rounded text-xs text-rose-800">
                  {pilotError}
                </div>
              )}

              <div className="grid sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Full Name</label>
                  <input
                    type="text"
                    required
                    value={pilotName}
                    onChange={(e) => setPilotName(e.target.value)}
                    placeholder="Dr. Jordan Patel"
                    className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-md focus:outline-none focus:border-teal-700"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Work Email
                  </label>
                  <input
                    type="email"
                    required
                    value={pilotEmail}
                    onChange={(e) => setPilotEmail(e.target.value)}
                    placeholder="j.patel@seedlab.org"
                    className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-md focus:outline-none focus:border-teal-700"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Organization
                </label>
                <input
                  type="text"
                  required
                  value={pilotOrg}
                  onChange={(e) => setPilotOrg(e.target.value)}
                  placeholder="University Phenotyping Facility"
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-md focus:outline-none focus:border-teal-700"
                />
              </div>

              <div className="grid sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Team Type</label>
                  <select
                    value={pilotRole}
                    onChange={(e) => setPilotRole(e.target.value)}
                    className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-md focus:outline-none focus:border-teal-700"
                  >
                    <option>Phenotyping Lab</option>
                    <option>Seed & Breeding Company</option>
                    <option>Agricultural AI Team</option>
                    <option>Greenhouse / Vertical Farm</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Engagement
                  </label>
                  <select
                    value={pilotEngagement}
                    onChange={(e) => setPilotEngagement(e.target.value)}
                    className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-md focus:outline-none focus:border-teal-700"
                  >
                    <option>Validation Audit (Fixed-Fee)</option>
                    <option>Shadow-Mode Pilot (6-8 Weeks)</option>
                    <option>Research Collaboration</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Sensor & Trial Details
                </label>
                <textarea
                  rows={3}
                  value={pilotNotes}
                  onChange={(e) => setPilotNotes(e.target.value)}
                  placeholder="Sensor band count, wavelength range, number of plants/genotypes, and target stress trait..."
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-md focus:outline-none focus:border-teal-700"
                />
              </div>

              <button
                type="submit"
                disabled={pilotSubmitting}
                className="w-full px-4 py-2.5 text-sm font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-md transition-colors disabled:opacity-50"
              >
                {pilotSubmitting ? 'Submitting Request...' : 'Submit Pilot Request'}
              </button>
            </form>
          </div>
        </div>
      </section>

      <footer className="bg-slate-50 border-t border-slate-200 py-8">
        <div className="max-w-7xl mx-auto px-6 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-slate-500">
          <div>
            TerraSpectra · Primary cohort attribution: Zenodo 10.5281/zenodo.22755812 (CC-BY-4.0) ·
            Synthetic benchmark: Apache-2.0
          </div>
          <div className="flex items-center gap-6">
            <a href="#leakage-lab" className="hover:text-slate-900">
              Leakage Lab
            </a>
            <a href="#methodology" className="hover:text-slate-900">
              Methodology
            </a>
            <button
              type="button"
              onClick={session ? onEnterWorkbench : onOpenAuth}
              className="hover:text-slate-900"
            >
              Workbench Sign In
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
};
