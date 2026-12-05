import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Check,
  Download,
  Info,
  Leaf,
  LineChart,
  ShieldCheck,
  Sliders,
  Sprout,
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
  { id: 'xgboost', label: 'XGBoost (Published Reference)', short: 'XGBoost' },
  { id: 'terraspectra_v2', label: 'TerraSpectra v2 (Ensemble)', short: 'Terra v2' },
  { id: 'random_forest', label: 'Random Forest', short: 'RF' },
  { id: 'svm_rbf', label: 'SVM (RBF)', short: 'SVM' },
  { id: 'pls_da', label: 'PLS-DA', short: 'PLS-DA' },
  { id: 'neural_mlp', label: 'Neural MLP', short: 'MLP' },
];

const FEATURE_SETS: Array<{ id: FeatureSetId; label: string; desc: string }> = [
  { id: 'A', label: 'Set A', desc: 'Clean bands only' },
  { id: 'B', label: 'Set B', desc: 'Savitzky–Golay + SNV' },
  { id: 'C', label: 'Set C', desc: 'Normalized + 1st Derivative' },
  { id: 'D', label: 'Set D', desc: 'Vegetation Indices (NDVI, OSAVI, NDRE, REP)' },
  { id: 'E', label: 'Set E', desc: 'Full Feature Fusion (Continuum + OSAVI + SNV)' },
];

const SENSOR_PRESETS: Array<{
  id: 'zenodo_10' | 'micasense_5' | 'sentinel2_8';
  name: string;
  scopeNote: string;
  wavelengths: number[];
  healthy: number[];
  stressed: number[];
  percentHealthy: number[];
}> = [
  {
    id: 'zenodo_10',
    name: '10-Band Leaf Probe (Trained Range)',
    scopeNote: 'Matches the 365–970 nm controlled cohort sensor',
    wavelengths: [365, 405, 450, 490, 515, 590, 660, 700, 850, 970],
    healthy: [0.048, 0.041, 0.048, 0.058, 0.145, 0.112, 0.058, 0.195, 0.525, 0.535],
    stressed: [0.061, 0.055, 0.066, 0.081, 0.128, 0.145, 0.121, 0.244, 0.405, 0.422],
    percentHealthy: [4.8, 4.1, 4.8, 5.8, 14.5, 11.2, 5.8, 19.5, 52.5, 53.5],
  },
  {
    id: 'micasense_5',
    name: '5-Band CSV Mapping Example',
    scopeNote: 'Maps custom 5-band CSV columns onto the canonical grid',
    wavelengths: [475, 560, 668, 717, 842],
    healthy: [0.052, 0.142, 0.056, 0.245, 0.522],
    stressed: [0.074, 0.128, 0.122, 0.275, 0.395],
    percentHealthy: [5.2, 14.2, 5.6, 24.5, 52.2],
  },
  {
    id: 'sentinel2_8',
    name: '8-Band CSV Mapping Example',
    scopeNote: 'Maps custom 8-band CSV columns onto the canonical grid',
    wavelengths: [443, 490, 560, 665, 705, 740, 783, 842],
    healthy: [0.046, 0.058, 0.144, 0.057, 0.205, 0.385, 0.495, 0.525],
    stressed: [0.068, 0.082, 0.129, 0.121, 0.254, 0.342, 0.398, 0.408],
    percentHealthy: [4.6, 5.8, 14.4, 5.7, 20.5, 38.5, 49.5, 52.5],
  },
];

const HERO_WAVELENGTHS = [365, 405, 450, 490, 515, 590, 660, 700, 850, 970];

function buildSimulatedSpectrum(severityPct: number, genotype: 'G1_Tolerant' | 'G2_Sensitive'): number[] {
  const s = Math.max(0, Math.min(1, severityPct / 100));
  const sensitivityMultiplier = genotype === 'G2_Sensitive' ? 1.14 : 0.86;
  const eff = Math.min(1, s * sensitivityMultiplier);
  return [
    0.048 + eff * 0.015,
    0.041 + eff * 0.016,
    0.048 + eff * 0.021,
    0.058 + eff * 0.025,
    0.145 - eff * 0.018,
    0.112 + eff * 0.036,
    0.058 + eff * 0.068,
    0.195 + eff * 0.052,
    0.525 - eff * 0.125,
    0.535 - eff * 0.115,
  ].map((v) => Number(Math.max(0.01, Math.min(0.95, v)).toFixed(4)));
}

function getSimpleTriage(pred: PredictionResult): {
  title: string;
  tone: 'emerald' | 'amber' | 'rose';
  note: string;
} {
  if (pred.oodStatus === 'out_of_distribution') {
    return {
      title: pred.plainVerdict || 'Check Sensor / Target',
      tone: 'rose',
      note:
        pred.actionHint ||
        'Target reflectance resembles soil or calibration error rather than leaf tissue. Verify target and re-scan.',
    };
  }
  if (pred.stressProbability >= 0.72) {
    return {
      title: pred.plainVerdict || 'Elevated Drought-Stress Signal',
      tone: 'amber',
      note:
        pred.actionHint ||
        'Decision support: chlorophyll absorption drop and NIR decline detected. Flag plant for trial-team moisture check.',
    };
  }
  if (pred.conformalSet.length > 1 || pred.stressProbability >= 0.45) {
    return {
      title: pred.plainVerdict || 'Borderline / Early Stress Signal',
      tone: 'amber',
      note:
        pred.actionHint ||
        'Conformal uncertainty set includes both classes. Log observation and re-scan on the next trial cycle.',
    };
  }
  return {
    title: pred.plainVerdict || 'Nominal Leaf Signature',
    tone: 'emerald',
    note:
      pred.actionHint ||
      'Strong chlorophyll absorption (660 nm) and healthy NIR plateau (850 nm) within control bounds.',
  };
}

const TermHint: React.FC<{ term: string; explanation: string; dark?: boolean }> = ({
  term,
  explanation,
  dark = false,
}) => {
  const [open, setOpen] = useState(false);
  return (
    <span className="relative inline-flex items-center gap-1">
      <span>{term}</span>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        onMouseEnter={() => setOpen(true)}
        onMouseLeave={() => setOpen(false)}
        onFocus={() => setOpen(true)}
        onBlur={() => setOpen(false)}
        aria-label={`Explain ${term}`}
        className={`inline-flex items-center justify-center rounded focus:outline-none ${
          dark ? 'text-emerald-300/80 hover:text-white' : 'text-slate-500 hover:text-emerald-800'
        }`}
      >
        <Info className="w-3.5 h-3.5" />
      </button>
      {open && (
        <span
          role="tooltip"
          className="absolute left-0 bottom-full mb-1.5 z-30 w-56 p-2.5 text-[11px] leading-snug font-sans font-normal text-white bg-slate-900 border border-slate-700 rounded-md shadow-lg text-left pointer-events-none"
        >
          <strong className="block text-emerald-300 mb-0.5">{term}</strong>
          {explanation}
        </span>
      )}
    </span>
  );
};

export const PublicSite: React.FC<PublicSiteProps> = ({
  session,
  onOpenAuth,
  onEnterWorkbench,
}) => {
  // Hero Interactive Simulator (mapped to dataset genotypes G1_Tolerant / G2_Sensitive)
  const [heroSeverity, setHeroSeverity] = useState<number>(60);
  const [heroGenotype, setHeroGenotype] = useState<'G1_Tolerant' | 'G2_Sensitive'>('G2_Sensitive');
  const heroHealthyBaseline = useMemo(() => buildSimulatedSpectrum(0, 'G1_Tolerant'), []);
  const heroActiveSpectrum = useMemo(
    () => buildSimulatedSpectrum(heroSeverity, heroGenotype),
    [heroSeverity, heroGenotype]
  );

  const heroStats = useMemo(() => {
    const r660 = heroActiveSpectrum[6];
    const r700 = heroActiveSpectrum[7];
    const r850 = heroActiveSpectrum[8];
    const ndvi = (r850 - r660) / (r850 + r660);
    const osavi = (1.16 * (r850 - r660)) / (r850 + r660 + 0.16);
    const ndre = (r850 - r700) / (r850 + r700);
    const stressProb = 1 / (1 + Math.exp(-(heroSeverity - 45) / 13));
    return { ndvi, osavi, ndre, stressProb };
  }, [heroActiveSpectrum, heroSeverity]);

  // Analyzer state
  const [demoMode, setDemoMode] = useState<'custom_solver' | 'samples'>('custom_solver');
  const [sensorPresetId, setSensorPresetId] = useState<'zenodo_10' | 'micasense_5' | 'sentinel2_8'>(
    'zenodo_10'
  );
  const activeSensor = SENSOR_PRESETS.find((p) => p.id === sensorPresetId) ?? SENSOR_PRESETS[0];

  const [customBands, setCustomBands] = useState<number[]>(SENSOR_PRESETS[0].stressed);
  const [customPasteText, setCustomPasteText] = useState<string>(
    SENSOR_PRESETS[0].stressed.join(', ')
  );
  const [customPrediction, setCustomPrediction] = useState<PredictionResult | null>(null);
  const [customLoading, setCustomLoading] = useState(false);
  const [customError, setCustomError] = useState<string | null>(null);

  const [demoSamples, setDemoSamples] = useState<DemoSample[]>([]);
  const [selectedPlantId, setSelectedPlantId] = useState<string>('');
  const [compareOverlayHealthy, setCompareOverlayHealthy] = useState<boolean>(true);
  const [spectrumMode, setSpectrumMode] = useState<'reflectance' | 'snv' | 'derivative'>(
    'reflectance'
  );
  const [demoTab, setDemoTab] = useState<'diagnosis' | 'forecast'>('diagnosis');
  const [irrigationSimPct, setIrrigationSimPct] = useState<number>(0);

  // Interactive Leakage Lab (defaults to XGBoost Set E to highlight 0.5758 -> 0.4877 drop)
  const [labView, setLabView] = useState<'simulator' | 'auditor'>('simulator');
  const [labModel, setLabModel] = useState<ModelName>('xgboost');
  const [labSet, setLabSet] = useState<FeatureSetId>('E');
  const [labSplit, setLabSplit] = useState<SplitStrategy>('grouped');
  const [labResult, setLabResult] = useState<LeakageLabResult | null>(null);
  const [labMatrix, setLabMatrix] = useState<LeakageMatrixCell[]>([]);
  const [labLoading, setLabLoading] = useState(false);

  const [modelCard, setModelCard] = useState<ModelCardData | null>(null);

  // Pilot request form
  const [pilotName, setPilotName] = useState('');
  const [pilotEmail, setPilotEmail] = useState('');
  const [pilotOrg, setPilotOrg] = useState('');
  const [pilotRole, setPilotRole] = useState('Seed & Breeding Program');
  const [pilotEngagement, setPilotEngagement] = useState('Shadow-Mode Trial Pilot');
  const [pilotNotes, setPilotNotes] = useState('');
  const [pilotConsent, setPilotConsent] = useState(false);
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

    api
      .predictDemoSpectrum(SENSOR_PRESETS[0].wavelengths, SENSOR_PRESETS[0].stressed)
      .then(setCustomPrediction)
      .catch(() => {});
  }, []);

  const runCustomSolver = async (wavelengths: number[], bands: number[]) => {
    setCustomError(null);
    setCustomLoading(true);
    try {
      const res = await api.predictDemoSpectrum(wavelengths, bands);
      setCustomPrediction(res);
    } catch (err) {
      setCustomError(err instanceof Error ? err.message : 'Unable to evaluate scan.');
    } finally {
      setCustomLoading(false);
    }
  };

  const handleSelectSensorPreset = (id: 'zenodo_10' | 'micasense_5' | 'sentinel2_8') => {
    const preset = SENSOR_PRESETS.find((p) => p.id === id) ?? SENSOR_PRESETS[0];
    setSensorPresetId(id);
    setCustomBands(preset.stressed);
    setCustomPasteText(preset.stressed.join(', '));
    runCustomSolver(preset.wavelengths, preset.stressed);
  };

  const handlePasteSolve = () => {
    const nums = customPasteText
      .split(/[,\s]+/)
      .map((s) => s.trim())
      .filter(Boolean)
      .map(Number);
    if (nums.length !== activeSensor.wavelengths.length || nums.some((n) => !Number.isFinite(n))) {
      setCustomError(
        `Enter ${activeSensor.wavelengths.length} numbers matching ${activeSensor.name} (0–1 or 0–100%).`
      );
      return;
    }
    setCustomBands(nums);
    runCustomSolver(activeSensor.wavelengths, nums);
  };

  const handlePilotSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pilotConsent) {
      setPilotError('Please confirm the privacy and evaluation consent checkbox before sending.');
      return;
    }
    setPilotError(null);
    setPilotConfirmation(null);
    setPilotSubmitting(true);
    try {
      api.trackEvent('cta_request_pilot');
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
      setPilotConsent(false);
    } catch (err) {
      setPilotError(err instanceof Error ? err.message : 'Unable to submit request.');
    } finally {
      setPilotSubmitting(false);
    }
  };

  const activeSample = demoSamples.find((s) => s.plantId === selectedPlantId) ?? demoSamples[0];
  const healthySample =
    demoSamples.find((s) => !s.isSynthetic && s.treatment.includes('Control')) ?? null;

  const sampleTriage = activeSample ? getSimpleTriage(activeSample.prediction) : null;
  const customTriage = customPrediction ? getSimpleTriage(customPrediction) : null;

  return (
    <div className="min-h-screen bg-[#F6FAF7] text-slate-900 overflow-x-hidden">
      {/* Top Bar Contract: strictly 3 zones separated by gap-8 */}
      <header className="sticky top-0 z-40 bg-white/95 backdrop-blur border-b border-emerald-200/70">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-3.5 flex items-center justify-between gap-8">
          <a
            href="#overview"
            className="inline-flex items-center gap-2 text-lg font-bold tracking-tight text-emerald-950 whitespace-nowrap shrink-0"
          >
            <svg viewBox="0 0 28 28" className="w-6 h-6 shrink-0" aria-hidden="true">
              <rect width="28" height="28" rx="6" fill="#064E3B" />
              <path
                d="M7 20C7 12.5 13 7 21 7C21 15 15.5 20 7 20Z"
                fill="#34D399"
                fillOpacity="0.9"
              />
              <path d="M8 19L18 10" stroke="#064E3B" strokeWidth="1.75" strokeLinecap="round" />
            </svg>
            <span>TerraSpectra</span>
          </a>

          <nav className="hidden lg:flex items-center gap-6 text-sm font-medium text-slate-700">
            <a
              href="#leakage-check"
              className="hover:text-emerald-900 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Leakage Check
            </a>
            <a
              href="#methodology"
              className="hover:text-emerald-900 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Methodology
            </a>
            <a
              href="#model-card"
              className="hover:text-emerald-900 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Model Card
            </a>
            <a
              href="#limitations"
              className="hover:text-emerald-900 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Limitations
            </a>
            <a
              href="#plans"
              className="hover:text-emerald-900 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Pilot Request
            </a>
          </nav>

          <div className="flex items-center shrink-0">
            <button
              type="button"
              onClick={() => {
                api.trackEvent('cta_open_workbench');
                if (session) onEnterWorkbench();
                else onOpenAuth();
              }}
              className="px-4 py-2 text-xs font-semibold text-white bg-emerald-800 hover:bg-emerald-900 rounded-md transition-colors whitespace-nowrap shrink-0"
            >
              Open Workbench
            </button>
          </div>
        </div>
      </header>

      {/* Hero Section: Breeders & Phenotyping Labs Audience, Honest Claims, 1 Primary CTA */}
      <section id="overview" className="bg-white border-b border-emerald-200/70">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-10 lg:py-14">
          <div className="grid lg:grid-cols-12 gap-8 lg:gap-10 items-stretch">
            <div className="lg:col-span-5 flex flex-col justify-between space-y-6">
              <div className="space-y-4">
                <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-900">
                  <Sprout className="w-4 h-4" />
                  <span>For Breeding Programs & Phenotyping Labs</span>
                </div>

                {/* Visible non-pill limits notice bar */}
                <div className="px-3 py-2 bg-amber-50 border border-amber-300/80 rounded-md text-xs font-medium text-amber-950">
                  Trained on drought stress in controlled conditions · 79 plants · 2 genotypes · 10 bands (365–970 nm)
                </div>

                <h1 className="text-3xl sm:text-4xl lg:text-[40px] font-bold tracking-tight text-emerald-950 leading-[1.12] [text-wrap:balance]">
                  Catch crop water stress earlier, with validation you can trust.
                </h1>

                <p className="text-base text-slate-700 leading-relaxed">
                  Upload leaf spectra from your multispectral sensor (CSV). Plant-grouped validation
                  ensures no plant is ever in both training and testing—giving trial teams honest
                  stress scores and forecasts for the next few scans.
                </p>
              </div>

              <div className="space-y-5">
                <div className="flex flex-wrap items-center gap-4">
                  <a
                    href="#leakage-check"
                    onClick={() => api.trackEvent('cta_leakage_lab')}
                    className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-emerald-800 hover:bg-emerald-900 rounded-md transition-colors whitespace-nowrap"
                  >
                    Try Interactive Leakage Lab
                    <ArrowRight className="w-4 h-4" />
                  </a>

                  <button
                    type="button"
                    onClick={() => {
                      api.trackEvent('cta_download_sample_csv');
                      api.downloadSampleCsv();
                    }}
                    className="inline-flex items-center gap-1.5 text-sm font-semibold text-emerald-900 hover:text-emerald-700 underline underline-offset-4 whitespace-nowrap"
                  >
                    <Download className="w-4 h-4" />
                    Download Sample CSV
                  </button>
                </div>

                {/* 3-Step Honest Workflow (high-contrast text-slate-700) */}
                <div className="pt-4 border-t border-emerald-100 grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                  <div>
                    <div className="font-semibold text-emerald-950">1. Mapped CSV Input</div>
                    <div className="text-slate-700 mt-0.5">
                      Works with your CSV, with a band-mapping step
                    </div>
                  </div>
                  <div>
                    <div className="font-semibold text-emerald-950">2. Plant-Grouped Splits</div>
                    <div className="text-slate-700 mt-0.5">
                      No plant in both train and test folds
                    </div>
                  </div>
                  <div>
                    <div className="font-semibold text-emerald-950">3. Next-Scan Outlook</div>
                    <div className="text-slate-700 mt-0.5">
                      Forecast the next few scans for trial teams
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Botanical Precision Spectral Simulator Card (explicitly labeled illustrative) */}
            <div className="lg:col-span-7 bg-[#0B1B15] text-emerald-50 border border-emerald-900/70 rounded-xl p-4 sm:p-6 flex flex-col justify-between space-y-4">
              <div className="px-3 py-1.5 bg-emerald-950/90 border border-emerald-800/80 rounded-md flex flex-wrap items-center justify-between gap-2 text-[11px] font-medium text-emerald-200">
                <span>Illustrative simulation, not model output</span>
                <span className="font-mono text-emerald-300/90">
                  Genotype Profile: {heroGenotype}
                </span>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-emerald-900/60">
                <div className="flex items-center gap-2.5">
                  <Leaf className="w-4 h-4 text-emerald-400 shrink-0" />
                  <div>
                    <div className="text-sm font-semibold text-white">
                      Interactive Spectral Response Explorer
                    </div>
                    <div className="text-xs text-emerald-200/90">
                      Compares simulated{' '}
                      <TermHint
                        term="NIR"
                        dark
                        explanation="Near-Infrared reflectance (780–970 nm). Healthy spongy leaf structure reflects strongly; drought stress lowers NIR reflectance."
                      />{' '}
                      and red-band shifts across Zenodo cohort genotypes
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-1 p-1 bg-emerald-950/90 border border-emerald-900 rounded-md text-xs">
                  <button
                    type="button"
                    onClick={() => setHeroGenotype('G1_Tolerant')}
                    className={`px-2.5 py-1 rounded transition-colors whitespace-nowrap ${
                      heroGenotype === 'G1_Tolerant'
                        ? 'bg-emerald-700 text-white font-semibold'
                        : 'text-emerald-200/80 hover:text-white'
                    }`}
                  >
                    G1_Tolerant
                  </button>
                  <button
                    type="button"
                    onClick={() => setHeroGenotype('G2_Sensitive')}
                    className={`px-2.5 py-1 rounded transition-colors whitespace-nowrap ${
                      heroGenotype === 'G2_Sensitive'
                        ? 'bg-emerald-700 text-white font-semibold'
                        : 'text-emerald-200/80 hover:text-white'
                    }`}
                  >
                    G2_Sensitive
                  </button>
                </div>
              </div>

              <SpectralCurveChart
                wavelengths={HERO_WAVELENGTHS}
                raw={heroActiveSpectrum}
                comparisonWavelengths={HERO_WAVELENGTHS}
                comparisonReflectance={heroHealthyBaseline}
                comparisonLabel="Control (Healthy) Baseline"
                dark
                height={225}
              />

              <div className="grid sm:grid-cols-12 gap-4 items-center pt-2 border-t border-emerald-900/60">
                <div className="sm:col-span-6 space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-emerald-100 font-medium">
                      Simulated Drought Severity ({heroGenotype})
                    </span>
                    <span className="font-mono font-bold text-emerald-300 tabular-nums">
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
                    aria-label="Simulated drought severity"
                    className="w-full accent-emerald-400 cursor-pointer"
                  />
                </div>

                <div className="sm:col-span-6 grid grid-cols-4 gap-2 text-center font-mono tabular-nums">
                  <div className="p-2 bg-[#07130F] border border-emerald-900/60 rounded">
                    <div className="text-[10px] font-sans text-emerald-200/90 flex justify-center">
                      <TermHint
                        term="NDVI"
                        dark
                        explanation="Normalized Difference Vegetation Index: compares NIR (850 nm) and Red (660 nm) light to measure canopy greenness."
                      />
                    </div>
                    <div className="text-xs font-semibold text-white mt-0.5">
                      {heroStats.ndvi.toFixed(2)}
                    </div>
                  </div>
                  <div className="p-2 bg-[#07130F] border border-emerald-900/60 rounded">
                    <div className="text-[10px] font-sans text-emerald-200/90 flex justify-center">
                      <TermHint
                        term="OSAVI"
                        dark
                        explanation="Optimized Soil-Adjusted Vegetation Index: adds a soil factor (0.16) so bare pot or soil background causes less drift."
                      />
                    </div>
                    <div className="text-xs font-semibold text-white mt-0.5">
                      {heroStats.osavi.toFixed(2)}
                    </div>
                  </div>
                  <div className="p-2 bg-[#07130F] border border-emerald-900/60 rounded">
                    <div className="text-[10px] font-sans text-emerald-200/90 flex justify-center">
                      <TermHint
                        term="NDRE"
                        dark
                        explanation="Normalized Difference Red-Edge: tracks chlorophyll changes using the 700 nm red-edge inflection region."
                      />
                    </div>
                    <div className="text-xs font-semibold text-emerald-300 mt-0.5">
                      {heroStats.ndre.toFixed(2)}
                    </div>
                  </div>
                  <div className="p-2 bg-[#07130F] border border-emerald-900/60 rounded">
                    <div className="text-[10px] font-sans text-emerald-200/90">Sim. Risk</div>
                    <div
                      className={`text-xs font-semibold mt-0.5 ${
                        heroStats.stressProb >= 0.6 ? 'text-amber-300' : 'text-emerald-300'
                      }`}
                    >
                      {(heroStats.stressProb * 100).toFixed(0)}%
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Honest 4-Metric Benchmark Bar */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mt-10 pt-8 border-t border-emerald-100">
            <div>
              <div className="text-xs text-slate-700 font-medium">
                XGBoost Set E (Plant-Grouped)
              </div>
              <div className="text-2xl font-mono font-bold tabular-nums text-emerald-950 mt-1">
                0.4877 F1
              </div>
              <div className="text-xs text-slate-700 mt-0.5">
                Drops from 0.5758 when naive leakage is removed
              </div>
            </div>
            <div>
              <div className="text-xs text-slate-700 font-medium">
                TerraSpectra v2 Ensemble
              </div>
              <div className="text-2xl font-mono font-bold tabular-nums text-emerald-900 mt-1">
                {modelCard
                  ? `${modelCard.headlineMetrics.classifierHonestGroupedF1.toFixed(4)}`
                  : '0.7580'}{' '}
                F1
              </div>
              <div className="text-xs text-slate-700 mt-0.5">
                With continuum + OSAVI + SNV on controlled cohort
              </div>
            </div>
            <div>
              <div className="text-xs text-slate-700 font-medium">
                Next 1–3 Scan Forecast (k=+3)
              </div>
              <div className="text-2xl font-mono font-bold tabular-nums text-emerald-950 mt-1">
                0.0327 MAE
              </div>
              <div className="text-xs text-slate-700 mt-0.5">
                52.5% lower NDVI error vs persistence baseline
              </div>
            </div>
            <div>
              <div className="text-xs text-slate-700 font-medium">
                Plant Split Overlap
              </div>
              <div className="text-2xl font-mono font-bold tabular-nums text-emerald-950 mt-1">
                0 / 79 Plants
              </div>
              <div className="text-xs text-slate-700 mt-0.5">
                No plant appears in both train and test folds
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Section 2: Interactive Leakage Lab (Highlight 0.5758 Leaky vs 0.4877 Plant-Grouped) */}
      <section id="leakage-check" className="max-w-7xl mx-auto px-4 sm:px-6 py-12 sm:py-14">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-6">
          <div className="max-w-2xl">
            <div className="text-xs font-semibold text-emerald-900 mb-1">
              Interactive Leakage Lab
            </div>
            <h2 className="text-2xl sm:text-3xl font-bold text-emerald-950 tracking-tight [text-wrap:balance]">
              See How Data Leakage Inflates Accuracy (0.5758 → 0.4877)
            </h2>
            <p className="text-sm text-slate-700 mt-1.5 leading-relaxed">
              Toggle between a naive random row split and a plant-grouped split to inspect how
              memorizing repeated plants overstates{' '}
              <TermHint
                term="Macro-F1"
                explanation="Unweighted average F1 score across Control and Drought classes. 0.50 represents near-random balanced guessing."
              />
              , or audit your own CSV for overlap.
            </p>
          </div>

          <div className="flex items-center gap-1 p-1 bg-emerald-100/80 rounded-md text-xs font-medium shrink-0 self-start md:self-auto">
            <button
              type="button"
              onClick={() => setLabView('simulator')}
              className={`px-3.5 py-2 rounded transition-colors whitespace-nowrap ${
                labView === 'simulator'
                  ? 'bg-white text-emerald-950 font-semibold'
                  : 'text-slate-700 hover:text-emerald-950'
              }`}
            >
              Interactive Leakage Lab
            </button>
            <button
              type="button"
              onClick={() => setLabView('auditor')}
              className={`px-3.5 py-2 rounded transition-colors whitespace-nowrap ${
                labView === 'auditor'
                  ? 'bg-white text-emerald-950 font-semibold'
                  : 'text-slate-700 hover:text-emerald-950'
              }`}
            >
              Audit Your CSV
            </button>
          </div>
        </div>

        <div className="bg-white border border-emerald-200/80 rounded-xl p-5 sm:p-6">
          {labView === 'auditor' ? (
            <LeakageAuditorTool />
          ) : (
            <div className="space-y-6">
              {/* Highlighted Quick Compare Bar: Naive 0.5758 vs Honest 0.4877 */}
              <div className="p-4 bg-[#F6FAF7] border border-emerald-200 rounded-lg flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="text-xs text-slate-800 space-y-1">
                  <div className="font-bold text-emerald-950">
                    Quick Proof: XGBoost Set E Validation Comparison
                  </div>
                  <div className="text-slate-700">
                    Random row splitting puts scans from the same plant in both train and test,
                    inflating Macro-F1 from <strong>0.4877</strong> to <strong>0.5758</strong>.
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      api.trackEvent('tab_leakage_naive');
                      setLabModel('xgboost');
                      setLabSet('E');
                      setLabSplit('naive');
                    }}
                    className={`px-3 py-1.5 text-xs font-semibold rounded-md border transition-colors whitespace-nowrap ${
                      labModel === 'xgboost' && labSet === 'E' && labSplit === 'naive'
                        ? 'bg-rose-700 text-white border-rose-700'
                        : 'bg-white text-rose-800 border-rose-300 hover:bg-rose-50'
                    }`}
                  >
                    Naive Split (0.5758)
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      api.trackEvent('tab_leakage_grouped');
                      setLabModel('xgboost');
                      setLabSet('E');
                      setLabSplit('grouped');
                    }}
                    className={`px-3 py-1.5 text-xs font-semibold rounded-md border transition-colors whitespace-nowrap ${
                      labModel === 'xgboost' && labSet === 'E' && labSplit === 'grouped'
                        ? 'bg-emerald-800 text-white border-emerald-800'
                        : 'bg-white text-emerald-900 border-emerald-300 hover:bg-emerald-50'
                    }`}
                  >
                    Plant-Grouped Split (0.4877)
                  </button>
                </div>
              </div>

              <div className="grid lg:grid-cols-3 gap-5 pb-5 border-b border-slate-200">
                <div>
                  <label className="block text-xs font-semibold text-slate-800 mb-2">
                    1. Split Strategy
                  </label>
                  <div className="flex flex-col sm:flex-row gap-1 p-1 bg-slate-100 rounded-md">
                    {(
                      [
                        { id: 'grouped', label: 'Plant-Grouped' },
                        { id: 'naive', label: 'Naive Random' },
                        { id: 'label_shuffle', label: 'Label Shuffle' },
                      ] as const
                    ).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => {
                          if (opt.id === 'naive') api.trackEvent('tab_leakage_naive');
                          if (opt.id === 'grouped') api.trackEvent('tab_leakage_grouped');
                          setLabSplit(opt.id);
                        }}
                        className={`flex-1 py-2 px-2 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 ${
                          labSplit === opt.id
                            ? opt.id === 'naive'
                              ? 'bg-rose-700 text-white'
                              : 'bg-white text-emerald-950 font-semibold'
                            : 'text-slate-700 hover:text-slate-900'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-800 mb-2">
                    2. Model Family
                  </label>
                  <select
                    value={labModel}
                    onChange={(e) => setLabModel(e.target.value as ModelName)}
                    className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-md focus:outline-none focus:border-emerald-700"
                  >
                    {MODEL_OPTIONS.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-800 mb-2">
                    3. Spectral Feature Set
                  </label>
                  <select
                    value={labSet}
                    onChange={(e) => setLabSet(e.target.value as FeatureSetId)}
                    className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-md focus:outline-none focus:border-emerald-700"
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
                  <div className="lg:col-span-5 space-y-4">
                    <div className="grid grid-cols-2 gap-4">
                      <div className="p-4 bg-slate-50 border border-slate-200 rounded-md">
                        <div className="text-xs text-slate-700 font-medium">Measured Macro-F1</div>
                        <div
                          className={`text-3xl font-mono font-bold tabular-nums mt-1 ${
                            labResult.splitStrategy === 'naive'
                              ? 'text-rose-700'
                              : labResult.splitStrategy === 'label_shuffle'
                              ? 'text-slate-800'
                              : 'text-emerald-800'
                          }`}
                        >
                          {labLoading ? '...' : labResult.macroF1.toFixed(4)}
                        </div>
                        <div className="text-xs text-slate-700 mt-1 font-mono tabular-nums">
                          {(labResult.macroF1 * 100).toFixed(1)}% · ECE:{' '}
                          {labResult.expectedCalibrationError.toFixed(3)}
                        </div>
                      </div>

                      <div className="p-4 bg-slate-50 border border-slate-200 rounded-md">
                        <div className="text-xs text-slate-700 font-medium">Overlapping Plants</div>
                        <div
                          className={`text-3xl font-mono font-bold tabular-nums mt-1 ${
                            labResult.overlappingPlantsCount > 0 ? 'text-rose-700' : 'text-emerald-800'
                          }`}
                        >
                          {labResult.overlappingPlantsCount}/79
                        </div>
                        <div className="text-xs text-slate-700 mt-1 font-mono tabular-nums">
                          {labResult.plantOverlapPct.toFixed(0)}% plant overlap
                        </div>
                      </div>
                    </div>

                    <div
                      className={`p-4 rounded-md border text-xs leading-relaxed ${
                        labResult.splitStrategy === 'naive'
                          ? 'bg-rose-50 border-rose-200 text-rose-950'
                          : labResult.splitStrategy === 'label_shuffle'
                          ? 'bg-slate-100 border-slate-300 text-slate-900'
                          : 'bg-emerald-50 border-emerald-200 text-emerald-950'
                      }`}
                    >
                      <div className="font-semibold mb-1 flex items-center gap-1.5">
                        {labResult.splitStrategy === 'naive' ? (
                          <AlertTriangle className="w-4 h-4 text-rose-700 shrink-0" />
                        ) : (
                          <ShieldCheck className="w-4 h-4 text-emerald-800 shrink-0" />
                        )}
                        Validation Verdict
                      </div>
                      {labResult.verdict}
                    </div>

                    {labMatrix.length > 0 && (
                      <div className="space-y-2 pt-1">
                        <div className="text-xs font-semibold text-slate-800">
                          6 × 5 Benchmark Matrix (Click any score)
                        </div>
                        <div className="overflow-x-auto">
                          <table className="w-full text-[11px] font-mono tabular-nums border border-slate-200">
                            <thead className="bg-slate-50 text-slate-700">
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
                                  <td className="px-2 py-1.5 font-sans font-medium text-slate-800">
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
                                                : 'bg-emerald-800 text-white font-bold'
                                              : 'hover:bg-slate-100 text-slate-900'
                                          }`}
                                        >
                                          {val?.toFixed(4)}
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
                    <LeakageFoldChart result={labResult} />
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </section>

      {/* Section 3: Leaf Spectral Analyzer & Next 1-3 Scans Forecast */}
      <section id="analyzer" className="max-w-7xl mx-auto px-4 sm:px-6 pb-14">
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 mb-6">
          <div className="max-w-2xl">
            <div className="text-xs font-semibold text-emerald-900 mb-1">
              Decision Support for Trial Teams
            </div>
            <h2 className="text-2xl sm:text-3xl font-bold text-emerald-950 tracking-tight [text-wrap:balance]">
              Leaf Spectrum Analyzer & Next-Scan Forecast
            </h2>
            <p className="text-sm text-slate-700 mt-1.5 leading-relaxed">
              Test leaf spectra interactively with uncertainty intervals and wavelength attribution,
              download our 10-band sample CSV in one click, or inspect cohort forecasts for the next
              few scans (k = 1–3).
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => {
                api.trackEvent('cta_download_sample_csv');
                api.downloadSampleCsv();
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-emerald-950 bg-white hover:bg-emerald-50 border border-emerald-300 rounded-md whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              Sample 10-Band CSV
            </button>

            <div className="flex items-center gap-1 p-1 bg-emerald-100/80 rounded-md text-xs font-medium">
              <button
                type="button"
                onClick={() => {
                  api.trackEvent('tab_custom_analyzer');
                  setDemoMode('custom_solver');
                }}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded transition-colors whitespace-nowrap ${
                  demoMode === 'custom_solver'
                    ? 'bg-white text-emerald-950 font-semibold'
                    : 'text-slate-700 hover:text-emerald-950'
                }`}
              >
                <Sliders className="w-3.5 h-3.5" />
                Check Your Scan
              </button>
              <button
                type="button"
                onClick={() => setDemoMode('samples')}
                className={`px-3.5 py-2 rounded transition-colors whitespace-nowrap ${
                  demoMode === 'samples'
                    ? 'bg-white text-emerald-950 font-semibold'
                    : 'text-slate-700 hover:text-emerald-950'
                }`}
              >
                Cohort & Next Scans
              </button>
            </div>
          </div>
        </div>

        <div className="bg-white border border-emerald-200/80 rounded-xl p-5 sm:p-6">
          {demoMode === 'custom_solver' && (
            <div className="grid lg:grid-cols-12 gap-8 items-start">
              <div className="lg:col-span-6 space-y-4">
                <div className="space-y-2">
                  <label className="block text-xs font-semibold text-slate-800">
                    1. Select Band Preset (Supports 0–1 or 0–100% CSV Scale)
                  </label>
                  <div className="grid sm:grid-cols-3 gap-2">
                    {SENSOR_PRESETS.map((preset) => (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() => handleSelectSensorPreset(preset.id)}
                        className={`p-2.5 text-left rounded-md border text-xs transition-colors ${
                          sensorPresetId === preset.id
                            ? 'bg-emerald-50 border-emerald-600 text-emerald-950 font-semibold'
                            : 'bg-slate-50 border-slate-200 text-slate-800 hover:bg-slate-100'
                        }`}
                      >
                        <div className="truncate">{preset.name.split(' (')[0]}</div>
                        <div className="text-[11px] font-mono text-slate-700">
                          {preset.wavelengths.length} bands
                        </div>
                      </button>
                    ))}
                  </div>
                  <div className="text-[11px] text-slate-700">{activeSensor.scopeNote}</div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
                  <span className="text-xs font-semibold text-slate-800">
                    2. Load Reference Pattern
                  </span>
                  <div className="flex flex-wrap items-center gap-1.5 text-xs">
                    <button
                      type="button"
                      onClick={() => {
                        setCustomBands(activeSensor.healthy);
                        setCustomPasteText(activeSensor.healthy.join(', '));
                        runCustomSolver(activeSensor.wavelengths, activeSensor.healthy);
                      }}
                      className="px-2.5 py-1 bg-emerald-50 text-emerald-950 border border-emerald-200 rounded hover:bg-emerald-100"
                    >
                      Control Leaf
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setCustomBands(activeSensor.percentHealthy);
                        setCustomPasteText(activeSensor.percentHealthy.join(', '));
                        runCustomSolver(activeSensor.wavelengths, activeSensor.percentHealthy);
                      }}
                      className="px-2.5 py-1 bg-slate-50 text-slate-800 border border-slate-300 rounded hover:bg-slate-100"
                    >
                      0–100% Scale
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setCustomBands(activeSensor.stressed);
                        setCustomPasteText(activeSensor.stressed.join(', '));
                        runCustomSolver(activeSensor.wavelengths, activeSensor.stressed);
                      }}
                      className="px-2.5 py-1 bg-amber-50 text-amber-950 border border-amber-200 rounded hover:bg-amber-100"
                    >
                      Drought Stress
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const soil = activeSensor.wavelengths.map(() => 0.32);
                        setCustomBands(soil);
                        setCustomPasteText(soil.join(', '));
                        runCustomSolver(activeSensor.wavelengths, soil);
                      }}
                      className="px-2.5 py-1 bg-rose-50 text-rose-900 border border-rose-200 rounded hover:bg-rose-100"
                    >
                      Bare Soil Guard
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                  {activeSensor.wavelengths.map((nm, i) => (
                    <div key={nm} className="p-2 bg-slate-50 border border-slate-200 rounded text-xs">
                      <div className="flex justify-between font-mono text-[11px] mb-1">
                        <span className="font-semibold text-slate-900">{nm}nm</span>
                        <span className="text-slate-700 tabular-nums">
                          {customBands[i] !== undefined ? customBands[i].toFixed(2) : '0.10'}
                        </span>
                      </div>
                      <input
                        type="range"
                        min={0.01}
                        max={customBands[i] > 1.2 ? 95 : 0.85}
                        step={customBands[i] > 1.2 ? 0.5 : 0.01}
                        value={customBands[i] ?? 0.1}
                        onChange={(e) => {
                          const next = [...customBands];
                          next[i] = Number(e.target.value);
                          setCustomBands(next);
                          setCustomPasteText(next.map((v) => v.toFixed(3)).join(', '));
                        }}
                        onMouseUp={() => runCustomSolver(activeSensor.wavelengths, customBands)}
                        onTouchEnd={() => runCustomSolver(activeSensor.wavelengths, customBands)}
                        className="w-full accent-emerald-700"
                      />
                    </div>
                  ))}
                </div>

                <div className="space-y-2 pt-2 border-t border-slate-200">
                  <label className="block text-xs font-medium text-slate-800">
                    Or Paste Reflectance Row ({activeSensor.wavelengths.length} bands, 0–1 or 0–100%):
                  </label>
                  <div className="flex flex-col sm:flex-row gap-2">
                    <input
                      type="text"
                      value={customPasteText}
                      onChange={(e) => setCustomPasteText(e.target.value)}
                      className="flex-1 px-3 py-2 text-xs font-mono bg-white border border-slate-300 rounded-md focus:outline-none focus:border-emerald-700"
                    />
                    <button
                      type="button"
                      disabled={customLoading}
                      onClick={handlePasteSolve}
                      className="px-4 py-2 text-xs font-semibold text-white bg-emerald-800 hover:bg-emerald-900 rounded-md whitespace-nowrap"
                    >
                      {customLoading ? 'Scoring...' : 'Evaluate Spectrum'}
                    </button>
                  </div>
                  {customError && <div className="text-xs text-rose-700">{customError}</div>}
                </div>
              </div>

              <div className="lg:col-span-6 space-y-4">
                {customPrediction && (
                  <div className="bg-slate-50/70 border border-emerald-200/80 rounded-lg p-5 space-y-4">
                    <div className="flex items-start justify-between gap-4">
                      <div>
                        <div className="text-xs text-slate-700">
                          {customPrediction.modelVersion || 'TerraSpectra v2 Ensemble'}
                          {customPrediction.preprocessed.autoScaledFromPercent
                            ? ' · Auto-scaled from %'
                            : ''}
                        </div>
                        <div className="text-xl font-bold text-emerald-950 mt-0.5">
                          {customTriage?.title}
                        </div>
                        <div className="text-xs font-mono text-slate-700 mt-1">
                          90% Conformal Set: [{customPrediction.conformalSet.join(' | ')}] · Width{' '}
                          {customPrediction.uncertaintyWidth.toFixed(2)}
                        </div>
                      </div>
                      <div className="text-right font-mono tabular-nums">
                        <div className="text-xs font-sans text-slate-700">Stress Prob.</div>
                        <div
                          className={`text-2xl font-bold ${
                            customPrediction.stressProbability >= 0.6
                              ? 'text-amber-700'
                              : 'text-emerald-800'
                          }`}
                        >
                          {(customPrediction.stressProbability * 100).toFixed(0)}%
                        </div>
                      </div>
                    </div>

                    {customTriage && (
                      <div
                        className={`p-3.5 border rounded-md text-xs ${
                          customTriage.tone === 'rose'
                            ? 'bg-rose-50 border-rose-200 text-rose-950'
                            : customTriage.tone === 'amber'
                            ? 'bg-amber-50 border-amber-200 text-amber-950'
                            : 'bg-emerald-50 border-emerald-200 text-emerald-950'
                        }`}
                      >
                        {customTriage.note}
                      </div>
                    )}

                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-center font-mono tabular-nums text-xs">
                      <div className="p-2.5 bg-white border border-slate-200 rounded">
                        <div className="text-[10px] font-sans text-slate-700 flex justify-center">
                          <TermHint
                            term="OSAVI"
                            explanation="Soil-adjusted vegetation index designed to suppress soil background glare."
                          />
                        </div>
                        <div className="font-bold text-slate-900 mt-0.5">
                          {(
                            customPrediction.preprocessed.indices.osavi ??
                            customPrediction.preprocessed.indices.ndvi
                          ).toFixed(3)}
                        </div>
                      </div>
                      <div className="p-2.5 bg-white border border-slate-200 rounded">
                        <div className="text-[10px] font-sans text-slate-700">NDVI</div>
                        <div className="font-bold text-slate-900 mt-0.5">
                          {customPrediction.preprocessed.indices.ndvi.toFixed(3)}
                        </div>
                      </div>
                      <div className="p-2.5 bg-white border border-slate-200 rounded">
                        <div className="text-[10px] font-sans text-slate-700">Chlorophyll CI</div>
                        <div className="font-bold text-slate-900 mt-0.5">
                          {(customPrediction.preprocessed.indices.ciRedEdge ?? 1.2).toFixed(2)}
                        </div>
                      </div>
                      <div className="p-2.5 bg-white border border-slate-200 rounded">
                        <div className="text-[10px] font-sans text-slate-700 flex justify-center">
                          <TermHint
                            term="Red-Edge"
                            explanation="Wavelength inflection point (~690–740 nm) between chlorophyll red absorption and high NIR reflectance. Shifts blueward under stress."
                          />
                        </div>
                        <div className="font-bold text-emerald-800 mt-0.5">
                          {customPrediction.preprocessed.indices.rep.toFixed(0)} nm
                        </div>
                      </div>
                    </div>

                    <SpectralCurveChart
                      wavelengths={activeSensor.wavelengths}
                      raw={customBands.map((v) =>
                        customPrediction.preprocessed.autoScaledFromPercent ? v / 100 : v
                      )}
                      preprocessed={customPrediction.preprocessed}
                      comparisonWavelengths={activeSensor.wavelengths}
                      comparisonReflectance={activeSensor.healthy}
                      comparisonLabel="Control Leaf Reference"
                      height={190}
                    />

                    <div>
                      <div className="text-xs font-semibold text-slate-800 mb-2">
                        Why the Model Scored This (Top Wavelength Drivers)
                      </div>
                      <ShapAttributionChart attributions={customPrediction.shapAttributions} />
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}

          {demoMode === 'samples' && activeSample && (
            <div className="space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-4 p-3.5 bg-emerald-50/70 border border-emerald-200 rounded-lg">
                <div className="flex flex-wrap items-center gap-3">
                  <label className="text-xs font-semibold text-emerald-950" htmlFor="demo-plant-select">
                    Cohort Plant:
                  </label>
                  <select
                    id="demo-plant-select"
                    value={selectedPlantId}
                    onChange={(e) => {
                      setSelectedPlantId(e.target.value);
                      setIrrigationSimPct(0);
                    }}
                    className="px-3 py-1.5 text-xs font-medium bg-white border border-emerald-200 rounded-md focus:outline-none focus:border-emerald-700"
                  >
                    {demoSamples.map((s) => (
                      <option key={s.plantId} value={s.plantId}>
                        {s.plantId} ({s.genotype}) · {s.treatment} ({s.bandCount}-band
                        {s.isSynthetic ? ' · Synthetic' : ' · Real Cohort'})
                      </option>
                    ))}
                  </select>
                </div>

                {!activeSample.isSynthetic && healthySample && demoTab === 'diagnosis' && (
                  <label className="flex items-center gap-2 text-xs text-slate-800 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={compareOverlayHealthy}
                      onChange={(e) => setCompareOverlayHealthy(e.target.checked)}
                      className="accent-emerald-700"
                    />
                    <span>Compare with Control Plant ({healthySample.plantId})</span>
                  </label>
                )}
              </div>

              <div className="grid lg:grid-cols-12 gap-8 items-start">
                <div className="lg:col-span-7 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-md text-xs font-medium">
                      <button
                        type="button"
                        onClick={() => setDemoTab('diagnosis')}
                        className={`px-3 py-1.5 rounded transition-colors whitespace-nowrap ${
                          demoTab === 'diagnosis'
                            ? 'bg-white text-emerald-950 font-semibold'
                            : 'text-slate-700 hover:text-slate-900'
                        }`}
                      >
                        Leaf Spectrum
                      </button>
                      <button
                        type="button"
                        onClick={() => setDemoTab('forecast')}
                        className={`px-3 py-1.5 rounded transition-colors whitespace-nowrap ${
                          demoTab === 'forecast'
                            ? 'bg-white text-emerald-950 font-semibold'
                            : 'text-slate-700 hover:text-slate-900'
                        }`}
                      >
                        Forecast Next 1–3 Scans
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
                                ? 'bg-white text-slate-900 font-semibold'
                                : 'text-slate-700 hover:text-slate-900'
                            }`}
                          >
                            {m === 'reflectance' ? 'Reflectance' : m === 'snv' ? 'SNV' : 'Slope (SG)'}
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
                        healthySample ? `Control Plant (${healthySample.plantId})` : undefined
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
                      <div className="p-3.5 bg-emerald-50/70 border border-emerald-200 rounded-md flex flex-wrap items-center justify-between gap-3 text-xs">
                        <div>
                          <span className="font-semibold text-emerald-950">
                            Hypothetical Recovery Slider:
                          </span>{' '}
                          <span className="text-slate-700">
                            Exploratory trend check across k = +1..+3 scan horizons (decision support only)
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
                            aria-label="Exploratory recovery simulation percentage"
                            className="w-32 accent-emerald-700"
                          />
                          <span className="font-mono font-bold text-emerald-900 w-10 text-right tabular-nums">
                            {irrigationSimPct}%
                          </span>
                        </div>
                      </div>
                    </div>
                  )}
                </div>

                <div className="lg:col-span-5 bg-slate-50 border border-slate-200 rounded-lg p-5 space-y-5">
                  <div className="flex items-start justify-between gap-4 pb-4 border-b border-slate-200">
                    <div>
                      <div className="text-xs text-slate-700">
                        {activeSample.plantId} · {activeSample.genotype} · {activeSample.latestScan.scanDate}
                      </div>
                      <div className="text-lg font-bold text-emerald-950 mt-0.5">
                        {sampleTriage?.title}
                      </div>
                      <div className="text-xs font-mono text-slate-700 mt-1">
                        90% Conformal: [{activeSample.prediction.conformalSet.join(' | ')}]
                      </div>
                    </div>
                    <div className="text-right">
                      <div className="text-xs text-slate-700">Stress Risk</div>
                      <div className="text-2xl font-mono font-bold tabular-nums text-emerald-800">
                        {(activeSample.prediction.stressProbability * 100).toFixed(0)}%
                      </div>
                    </div>
                  </div>

                  {sampleTriage && (
                    <div
                      className={`p-3.5 border rounded-md text-xs ${
                        sampleTriage.tone === 'rose'
                          ? 'bg-rose-50 border-rose-200 text-rose-950'
                          : sampleTriage.tone === 'amber'
                          ? 'bg-amber-50 border-amber-200 text-amber-950'
                          : 'bg-emerald-50 border-emerald-200 text-emerald-950'
                      }`}
                    >
                      {sampleTriage.note}
                    </div>
                  )}

                  <div>
                    <div className="text-xs font-semibold text-slate-800 mb-2">
                      Key Spectral Drivers (SHAP)
                    </div>
                    <ShapAttributionChart attributions={activeSample.prediction.shapAttributions} />
                  </div>

                  <div className="pt-3 border-t border-slate-200 flex items-center justify-between text-xs">
                    <span className="text-slate-700">
                      Horizon k=+3 Forecast:{' '}
                      <strong className="font-mono text-slate-900">
                        {activeSample.forecast.horizons[2]?.rfPrediction.toFixed(3)} NDVI
                      </strong>
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        api.trackEvent('cta_open_workbench');
                        if (session) onEnterWorkbench();
                        else onOpenAuth();
                      }}
                      className="font-semibold text-emerald-900 hover:text-emerald-700 underline underline-offset-4"
                    >
                      Open Trial Workbench →
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      </section>

      {/* Section 4: Methodology & Visual "How Plant-Grouped Validation Works" Diagram */}
      <section id="methodology" className="bg-white border-y border-emerald-200/70 py-14">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 space-y-10">
          <div className="max-w-2xl">
            <div className="text-xs font-semibold text-emerald-900 mb-1">
              Methodology & Signal Hygiene
            </div>
            <h2 className="text-2xl sm:text-3xl font-bold text-emerald-950 tracking-tight">
              How Plant-Grouped Validation & Spectral Preprocessing Work
            </h2>
            <p className="text-sm text-slate-700 mt-1.5 leading-relaxed">
              Every scan passes through UV removal,{' '}
              <TermHint
                term="Savitzky–Golay"
                explanation="Polynomial smoothing filter that reduces high-frequency sensor noise while preserving absorption peaks and spectral derivatives."
              />{' '}
              smoothing,{' '}
              <TermHint
                term="SNV"
                explanation="Standard Normal Variate normalization: centers and scales each leaf spectrum so lighting brightness differences do not mimic plant stress."
              />{' '}
              scaling, and strict plant-grouped cross-validation.
            </p>
          </div>

          {/* Visual Validation Diagram */}
          <div className="p-5 sm:p-6 bg-[#F6FAF7] border border-emerald-200/80 rounded-xl">
            <div className="text-xs font-semibold text-emerald-950 mb-4">
              How Validation Works: Random Row Split (Leaky) vs. Plant-Grouped Split (Honest)
            </div>
            <div className="grid md:grid-cols-2 gap-6">
              <div className="p-4 bg-white border border-rose-200 rounded-lg space-y-3">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-bold text-rose-800">Leaky Naive Random Split</span>
                  <span className="font-mono font-semibold text-rose-700">XGBoost Set E: 0.5758 F1</span>
                </div>
                <svg viewBox="0 0 360 92" className="w-full h-auto" role="img" aria-label="Leaky random split diagram">
                  <rect x="4" y="8" width="160" height="76" rx="6" fill="#FFF1F2" stroke="#FECDD3" />
                  <text x="14" y="25" fontSize="10" fontWeight="bold" fill="#9F1239">TRAIN FOLD</text>
                  <rect x="14" y="34" width="66" height="18" rx="3" fill="#FDA4AF" />
                  <text x="20" y="46" fontSize="9" fill="#4C0519">P001 · Day 1</text>
                  <rect x="86" y="34" width="66" height="18" rx="3" fill="#FDA4AF" />
                  <text x="92" y="46" fontSize="9" fill="#4C0519">P001 · Day 9</text>
                  <rect x="14" y="58" width="66" height="18" rx="3" fill="#E2E8F0" />
                  <text x="20" y="70" fontSize="9" fill="#1E293B">P002 · Day 3</text>

                  <rect x="196" y="8" width="160" height="76" rx="6" fill="#FFF1F2" stroke="#FECDD3" />
                  <text x="206" y="25" fontSize="10" fontWeight="bold" fill="#9F1239">TEST FOLD</text>
                  <rect x="206" y="34" width="66" height="18" rx="3" fill="#FB7185" />
                  <text x="212" y="46" fontSize="9" fill="#FFFFFF">P001 · Day 5</text>
                  <rect x="278" y="34" width="66" height="18" rx="3" fill="#E2E8F0" />
                  <text x="284" y="46" fontSize="9" fill="#1E293B">P002 · Day 7</text>
                  <line x1="152" y1="43" x2="206" y2="43" stroke="#BE123C" strokeWidth="2" strokeDasharray="3 3" />
                  <text x="158" y="70" fontSize="9" fontWeight="bold" fill="#9F1239">Leakage!</text>
                </svg>
                <p className="text-xs text-slate-700 leading-relaxed">
                  Scans from the exact same plant (<code className="font-mono">P001</code>) land in
                  both training and testing—inflating scores via plant fingerprint memorization.
                </p>
              </div>

              <div className="p-4 bg-white border border-emerald-300 rounded-lg space-y-3">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-bold text-emerald-900">Honest Plant-Grouped Split</span>
                  <span className="font-mono font-semibold text-emerald-800">XGBoost Set E: 0.4877 F1</span>
                </div>
                <svg viewBox="0 0 360 92" className="w-full h-auto" role="img" aria-label="Plant-grouped validation diagram">
                  <rect x="4" y="8" width="160" height="76" rx="6" fill="#ECFDF5" stroke="#A7F3D0" />
                  <text x="14" y="25" fontSize="10" fontWeight="bold" fill="#065F46">TRAIN FOLD</text>
                  <rect x="14" y="34" width="66" height="18" rx="3" fill="#6EE7B7" />
                  <text x="20" y="46" fontSize="9" fill="#064E3B">P001 · Day 1</text>
                  <rect x="86" y="34" width="66" height="18" rx="3" fill="#6EE7B7" />
                  <text x="92" y="46" fontSize="9" fill="#064E3B">P001 · Day 5</text>
                  <rect x="14" y="58" width="66" height="18" rx="3" fill="#6EE7B7" />
                  <text x="20" y="70" fontSize="9" fill="#064E3B">P001 · Day 9</text>

                  <rect x="196" y="8" width="160" height="76" rx="6" fill="#ECFDF5" stroke="#A7F3D0" />
                  <text x="206" y="25" fontSize="10" fontWeight="bold" fill="#065F46">HELD-OUT TEST</text>
                  <rect x="206" y="34" width="66" height="18" rx="3" fill="#047857" />
                  <text x="212" y="46" fontSize="9" fill="#FFFFFF">P002 · Day 3</text>
                  <rect x="278" y="34" width="66" height="18" rx="3" fill="#047857" />
                  <text x="284" y="46" fontSize="9" fill="#FFFFFF">P002 · Day 7</text>
                  <text x="206" y="70" fontSize="9" fontWeight="bold" fill="#065F46">0% Plant Overlap</text>
                </svg>
                <p className="text-xs text-slate-700 leading-relaxed">
                  All scans from <code className="font-mono">P001</code> stay in training while{' '}
                  <code className="font-mono">P002</code> is strictly held out—measuring true
                  generalization to unseen plants.
                </p>
              </div>
            </div>
          </div>

          <div className="grid md:grid-cols-3 gap-6">
            <div className="p-5 bg-[#F6FAF7] border border-emerald-200/80 rounded-lg space-y-2">
              <Leaf className="w-5 h-5 text-emerald-800" />
              <h3 className="text-sm font-bold text-emerald-950">Sensor & Lighting Cleanup</h3>
              <p className="text-xs text-slate-700 leading-relaxed">
                Detects 0–100% vs 0–1.0 files, drops noisy UV bands (&lt;395 nm), applies{' '}
                <strong>Savitzky–Golay</strong> smoothing and <strong>SNV</strong> lighting
                normalization, and uses <strong>OSAVI</strong> for soil resistance.
              </p>
            </div>

            <div className="p-5 bg-[#F6FAF7] border border-emerald-200/80 rounded-lg space-y-2">
              <LineChart className="w-5 h-5 text-emerald-800" />
              <h3 className="text-sm font-bold text-emerald-950">Next 1–3 Scan Forecasting</h3>
              <p className="text-xs text-slate-700 leading-relaxed">
                Maps irregular trial scan dates onto calendar days and projects NDVI across{' '}
                <code className="font-mono">k = +1..+3</code> scan horizons with 90% prediction
                intervals for trial teams.
              </p>
            </div>

            <div className="p-5 bg-[#F6FAF7] border border-emerald-200/80 rounded-lg space-y-2">
              <ShieldCheck className="w-5 h-5 text-emerald-800" />
              <h3 className="text-sm font-bold text-emerald-950">Out-of-Distribution Guard</h3>
              <p className="text-xs text-slate-700 leading-relaxed">
                Automatically flags bare soil or off-target calibration anomalies (NDVI &lt; 0.16
                or high spectral z-distance) rather than outputting overconfident guesses.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Section 5: Model Card & Honest Limitations */}
      <section id="model-card" className="max-w-7xl mx-auto px-4 sm:px-6 pt-14 pb-8 space-y-8">
        <div>
          <div className="text-xs font-semibold text-emerald-900 mb-1">Transparency & Provenance</div>
          <h2 className="text-2xl sm:text-3xl font-bold text-emerald-950 tracking-tight">
            Model Card, Version & Training Data
          </h2>
          <p className="text-sm text-slate-700 mt-1">
            Full disclosure of dataset boundaries, release checks, and failure modes.
          </p>
        </div>

        {modelCard && (
          <div className="grid lg:grid-cols-12 gap-6">
            <div className="lg:col-span-5 bg-white border border-emerald-200/80 rounded-xl p-6 space-y-4 text-xs">
              <div className="pb-3 border-b border-slate-200 flex items-center justify-between">
                <span className="font-bold text-sm text-emerald-950">Model & Datasets</span>
                <span className="font-mono text-slate-700">{modelCard.version}</span>
              </div>
              <div className="space-y-2 text-slate-700">
                <div>
                  <strong className="text-slate-900">Primary Dataset:</strong>{' '}
                  {modelCard.primaryDataset.name} ({modelCard.primaryDataset.license})
                </div>
                <div>
                  <strong className="text-slate-900">Scope:</strong>{' '}
                  {modelCard.primaryDataset.cohortSize}
                </div>
                <div>
                  <strong className="text-slate-900">Bands:</strong>{' '}
                  {modelCard.primaryDataset.spectralBands}
                </div>
                <div>
                  <strong className="text-slate-900">Label Definition:</strong>{' '}
                  {modelCard.primaryDataset.labelDefinition}
                </div>
              </div>
              <div className="p-3 bg-amber-50 border border-amber-200 rounded-md text-amber-950">
                <strong>Companion Benchmark ({modelCard.companionDataset.tag}):</strong>{' '}
                {modelCard.companionDataset.cohortSize}. {modelCard.companionDataset.warning}
              </div>
            </div>

            <div className="lg:col-span-7 bg-white border border-emerald-200/80 rounded-xl p-6 space-y-3">
              <div className="flex items-center justify-between pb-3 border-b border-slate-200 text-xs">
                <span className="font-bold text-sm text-emerald-950">Validation Release Gates</span>
                <span className="font-mono text-emerald-800 font-semibold">All 5 Gates Passing</span>
              </div>
              <div className="divide-y divide-slate-100">
                {modelCard.releaseGates.map((g) => (
                  <div key={g.id} className="py-3 grid sm:grid-cols-12 gap-2 items-center text-xs">
                    <div className="sm:col-span-7 font-medium text-slate-900">{g.gate}</div>
                    <div className="sm:col-span-3 text-slate-700">{g.evidence}</div>
                    <div className="sm:col-span-2 sm:text-right font-mono font-semibold text-emerald-800">
                      Passing
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* Dedicated Limitations & Privacy / Data Retention Block */}
        <div
          id="limitations"
          className="grid md:grid-cols-2 gap-6 bg-white border border-amber-300/80 rounded-xl p-6"
        >
          <div className="space-y-3">
            <div className="flex items-center gap-2 text-sm font-bold text-amber-950">
              <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0" />
              <span>Known Limitations & Scope Boundaries</span>
            </div>
            <ul className="list-disc pl-5 space-y-2 text-xs text-slate-700 leading-relaxed">
              {(modelCard?.limitations ?? [
                'Trained on drought stress in controlled conditions (79 plants, 2 genotypes, 10 bands 365–970 nm).',
                'Honest XGBoost Set E classification Macro-F1 is 0.4877 (near chance at early onset); use as decision support for trial teams.',
                'Drone, satellite, and open-field generalization has not yet been validated across external trials.',
              ]).map((lim, idx) => (
                <li key={idx}>{lim}</li>
              ))}
            </ul>
          </div>

          <div className="space-y-3 md:border-l md:border-slate-200 md:pl-6">
            <div className="flex items-center gap-2 text-sm font-bold text-emerald-950">
              <ShieldCheck className="w-4 h-4 text-emerald-800 shrink-0" />
              <span>Privacy & Data-Retention Policy</span>
            </div>
            <ul className="list-disc pl-5 space-y-2 text-xs text-slate-700 leading-relaxed">
              <li>
                <strong>Strict Tenant Separation:</strong> Each breeding program or lab operates in
                an isolated tenant workspace with hashed API keys and auditable access logs.
              </li>
              <li>
                <strong>Configurable Retention & Consent:</strong> Uploading any trial CSV requires an
                explicit data-processing consent checkbox and retention choice (30, 90, or 365 days).
              </li>
              <li>
                <strong>No Silent Retraining:</strong> Model retraining opt-in defaults strictly to{' '}
                <code className="font-mono">OFF</code>. Privacy-friendly page click analytics store
                aggregate button counts only—zero cookies or personal identifiers.
              </li>
            </ul>
          </div>
        </div>
      </section>

      {/* Section 6: Plans & Pilot Request */}
      <section id="plans" className="max-w-7xl mx-auto px-4 sm:px-6 py-12 sm:py-14">
        <div className="mb-8 max-w-2xl">
          <h2 className="text-2xl sm:text-3xl font-bold text-emerald-950 tracking-tight">
            Run a Validation Pilot With Your Trial Team
          </h2>
          <p className="text-sm text-slate-700 mt-1.5">
            Start in the Workbench sandbox with our sample cohort, or scope a fixed-duration
            leakage audit and calibration pilot priced from your trial volume.
          </p>
        </div>

        <div className="grid lg:grid-cols-12 gap-8 items-start">
          <div className="lg:col-span-7 grid sm:grid-cols-2 gap-5">
            <div className="p-6 bg-white border border-emerald-200/80 rounded-xl flex flex-col justify-between space-y-5">
              <div className="space-y-3">
                <div className="text-xs font-semibold text-emerald-900">
                  For Breeding & Phenotyping Labs
                </div>
                <h3 className="text-lg font-bold text-emerald-950">Trial Analytics Workbench</h3>
                <ul className="space-y-2 text-xs text-slate-700 pt-1">
                  <li className="flex items-start gap-2">
                    <Check className="w-4 h-4 text-emerald-700 shrink-0" />
                    <span>Band-mapping CSV uploader with consent & retention controls</span>
                  </li>
                  <li className="flex items-start gap-2">
                    <Check className="w-4 h-4 text-emerald-700 shrink-0" />
                    <span>Multi-plant stress heatmap, threshold alerts, and k=+1..+3 forecasts</span>
                  </li>
                  <li className="flex items-start gap-2">
                    <Check className="w-4 h-4 text-emerald-700 shrink-0" />
                    <span>Tenant API keys for programmatic <code className="font-mono">/api/v1/predict</code> calls</span>
                  </li>
                </ul>
              </div>
              <button
                type="button"
                onClick={() => {
                  api.trackEvent('cta_open_workbench');
                  if (session) onEnterWorkbench();
                  else onOpenAuth();
                }}
                className="w-full py-2 text-xs font-semibold text-emerald-950 bg-emerald-50 hover:bg-emerald-100 border border-emerald-300 rounded-md"
              >
                Open Workbench Sandbox
              </button>
            </div>

            <div className="p-6 bg-white border border-emerald-200/80 rounded-xl flex flex-col justify-between space-y-5">
              <div className="space-y-3">
                <div className="text-xs font-semibold text-slate-700">For Ag-AI & Assay Teams</div>
                <h3 className="text-lg font-bold text-emerald-950">
                  Shadow Pilot & Leakage Audit
                </h3>
                <ul className="space-y-2 text-xs text-slate-700 pt-1">
                  <li className="flex items-start gap-2">
                    <Check className="w-4 h-4 text-emerald-700 shrink-0" />
                    <span>Verify plant-grouped generalization on your genotype cohort</span>
                  </li>
                  <li className="flex items-start gap-2">
                    <Check className="w-4 h-4 text-emerald-700 shrink-0" />
                    <span>Custom band calibration & OOD soil-glare threshold tuning</span>
                  </li>
                  <li className="flex items-start gap-2">
                    <Check className="w-4 h-4 text-emerald-700 shrink-0" />
                    <span>Scoped pilot pricing based on annual plot count & sensor setup</span>
                  </li>
                </ul>
              </div>
              <div className="pt-3 border-t border-slate-100 text-xs text-slate-700">
                Pilot pricing tailored after discovery call & sample CSV review
              </div>
            </div>
          </div>

          <form
            onSubmit={handlePilotSubmit}
            className="lg:col-span-5 p-6 bg-white border border-emerald-200/80 rounded-xl space-y-4"
          >
            <h3 className="text-base font-bold text-emerald-950">Request a Pilot or Audit</h3>

            {pilotConfirmation && (
              <div className="p-3 bg-emerald-50 border border-emerald-200 rounded text-xs text-emerald-900">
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
                <label className="block text-xs font-medium text-slate-800 mb-1">Full Name</label>
                <input
                  type="text"
                  required
                  value={pilotName}
                  onChange={(e) => setPilotName(e.target.value)}
                  placeholder="Jordan Patel"
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-md focus:outline-none focus:border-emerald-700"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-800 mb-1">Work Email</label>
                <input
                  type="email"
                  required
                  value={pilotEmail}
                  onChange={(e) => setPilotEmail(e.target.value)}
                  placeholder="jordan@breedinglab.org"
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-md focus:outline-none focus:border-emerald-700"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-800 mb-1">
                Program / Organization
              </label>
              <input
                type="text"
                required
                value={pilotOrg}
                onChange={(e) => setPilotOrg(e.target.value)}
                placeholder="Alpine Seed Phenotyping"
                className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-md focus:outline-none focus:border-emerald-700"
              />
            </div>

            <div className="grid sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-800 mb-1">Team Role</label>
                <select
                  value={pilotRole}
                  onChange={(e) => setPilotRole(e.target.value)}
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-md focus:outline-none focus:border-emerald-700"
                >
                  <option>Seed & Breeding Program</option>
                  <option>Phenotyping Lab</option>
                  <option>Agricultural AI Team</option>
                  <option>Agronomy Research Group</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-800 mb-1">
                  Engagement Scope
                </label>
                <select
                  value={pilotEngagement}
                  onChange={(e) => setPilotEngagement(e.target.value)}
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-md focus:outline-none focus:border-emerald-700"
                >
                  <option>Shadow-Mode Trial Pilot</option>
                  <option>Leakage Validation Audit</option>
                  <option>Academic Research Evaluation</option>
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-800 mb-1">
                Sensor & Trial Details (Optional)
              </label>
              <textarea
                rows={2}
                value={pilotNotes}
                onChange={(e) => setPilotNotes(e.target.value)}
                placeholder="e.g., 10-band handheld spectrometer, 120 genotypes in controlled greenhouse..."
                className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-md focus:outline-none focus:border-emerald-700"
              />
            </div>

            <label className="flex items-start gap-2 text-xs text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={pilotConsent}
                onChange={(e) => setPilotConsent(e.target.checked)}
                className="mt-0.5 accent-emerald-700"
              />
              <span>
                I consent to TerraSpectra storing this request solely to coordinate pilot scoping
                (zero marketing lists or third-party sharing).
              </span>
            </label>

            <button
              type="submit"
              disabled={pilotSubmitting}
              className="w-full px-4 py-2.5 text-sm font-semibold text-white bg-emerald-800 hover:bg-emerald-900 rounded-md transition-colors disabled:opacity-50"
            >
              {pilotSubmitting ? 'Sending...' : 'Request Pilot / Audit'}
            </button>
          </form>
        </div>
      </section>

      <footer className="bg-white border-t border-emerald-200/70 py-7">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-slate-700">
          <div>
            TerraSpectra · Controlled-Drought Plant-Grouped Spectral Validation · Decision Support
          </div>
          <div className="flex flex-wrap items-center gap-6">
            <a href="#leakage-check" className="hover:text-emerald-900">
              Leakage Check
            </a>
            <a href="#model-card" className="hover:text-emerald-900">
              Model Card
            </a>
            <a href="#limitations" className="hover:text-emerald-900">
              Limitations
            </a>
            <button
              type="button"
              onClick={() => {
                api.trackEvent('cta_open_workbench');
                if (session) onEnterWorkbench();
                else onOpenAuth();
              }}
              className="hover:text-emerald-900 font-medium"
            >
              Workbench Sign In
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
};
