import React, { useEffect, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  BarChart3,
  Bell,
  Check,
  Clock,
  Copy,
  Download,
  FileText,
  FolderKanban,
  Grid3x3,
  KeyRound,
  LogOut,
  Menu,
  Plus,
  Printer,
  Shield,
  Sliders,
  Trash2,
  X,
} from 'lucide-react';
import { api } from '../api';
import type {
  AlertRuleConfig,
  ApiKeyRecord,
  DatasetAuditReport,
  EarlyDetectionCohortResponse,
  ForecastResponse,
  ModelCardData,
  PredictionResult,
  SessionInfo,
  TrialRecord,
  TrialScanRecord,
  TriggeredAlertItem,
} from '../types';
import { NdviForecastChart, ShapAttributionChart, SpectralCurveChart } from './Charts';
import { UploadWizard } from './UploadWizard';

type WorkbenchTab =
  | 'trials'
  | 'heatmap'
  | 'prediction'
  | 'forecast'
  | 'explorer'
  | 'early_detection'
  | 'alerts'
  | 'api_access'
  | 'batch_export'
  | 'model_card'
  | 'admin';

interface WorkbenchProps {
  session: SessionInfo;
  onExitToPublic: () => void;
  onSignOut: () => void;
}

export const Workbench: React.FC<WorkbenchProps> = ({
  session,
  onExitToPublic,
  onSignOut,
}) => {
  const [activeTab, setActiveTab] = useState<WorkbenchTab>('prediction');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [showUploadWizard, setShowUploadWizard] = useState(false);

  // Trials & Scans
  const [trials, setTrials] = useState<TrialRecord[]>([]);
  const [selectedTrialId, setSelectedTrialId] = useState<number | null>(null);
  const [scans, setScans] = useState<TrialScanRecord[]>([]);
  const [loadingTrials, setLoadingTrials] = useState(true);
  const [loadingScans, setLoadingScans] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Prediction & SHAP state
  const [selectedScanId, setSelectedScanId] = useState<number | null>(null);
  const [spectrumMode, setSpectrumMode] = useState<'reflectance' | 'snv' | 'derivative'>('reflectance');
  const [customTestResult, setCustomTestResult] = useState<PredictionResult | null>(null);
  const [redShiftPct, setRedShiftPct] = useState<number>(0);
  const [overlayHealthyInPred, setOverlayHealthyInPred] = useState<boolean>(true);

  // Trial Leakage Audit state
  const [trialAudit, setTrialAudit] = useState<{ trialId: number; report: DatasetAuditReport } | null>(null);

  // Forecast state
  const [forecastPlantId, setForecastPlantId] = useState<string>('');
  const [comparePlantId, setComparePlantId] = useState<string>('');
  const [ablationMode, setAblationMode] = useState<'full_lag' | 'ndvi_lag_only'>('full_lag');
  const [forecastData, setForecastData] = useState<ForecastResponse | null>(null);
  const [compareForecastData, setCompareForecastData] = useState<ForecastResponse | null>(null);
  const [irrigationRecoveryPct, setIrrigationRecoveryPct] = useState<number>(0);

  // Spectrum Explorer filters
  const [filterTreatment, setFilterTreatment] = useState<string>('');
  const [filterGenotype, setFilterGenotype] = useState<string>('');
  const [filterDate, setFilterDate] = useState<string>('');

  // Early Detection cohort
  const [earlyCohort, setEarlyCohort] = useState<EarlyDetectionCohortResponse | null>(null);

  // Batch scoring status
  const [batchSummary, setBatchSummary] = useState<{
    totalScans: number;
    stressedCount: number;
    healthyCount: number;
    ambiguousCount: number;
    oodCount: number;
  } | null>(null);
  const [batchRunning, setBatchRunning] = useState(false);

  // Model Card & Audit / Admin
  const [modelCard, setModelCard] = useState<ModelCardData | null>(null);
  const [auditLogs, setAuditLogs] = useState<
    Array<{
      id: number;
      action: string;
      resource: string;
      details_json: string;
      created_at: string;
      user_email: string | null;
      tenant_name: string | null;
    }>
  >([]);
  const [adminOverview, setAdminOverview] = useState<Awaited<
    ReturnType<typeof api.getAdminOverview>
  > | null>(null);

  // Stress Heatmap filter
  const [heatmapGenotypeFilter, setHeatmapGenotypeFilter] = useState<string>('');

  // Threshold Alerts state
  const [alertRule, setAlertRule] = useState<AlertRuleConfig | null>(null);
  const [triggeredAlerts, setTriggeredAlerts] = useState<TriggeredAlertItem[]>([]);
  const [savingAlertRule, setSavingAlertRule] = useState(false);
  const [alertSaveNotice, setAlertSaveNotice] = useState<string | null>(null);

  // Lab API Access state
  const [apiKeys, setApiKeys] = useState<ApiKeyRecord[]>([]);
  const [newKeyLabel, setNewKeyLabel] = useState('Phenotyping LIMS Pipeline');
  const [freshRawKey, setFreshRawKey] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState(false);

  const loadTrials = async (selectId?: number) => {
    setLoadingTrials(true);
    try {
      const res = await api.getTrials();
      setTrials(res.trials);
      if (selectId) {
        setSelectedTrialId(selectId);
      } else if (res.trials.length > 0 && !selectedTrialId) {
        setSelectedTrialId(res.trials[0].id);
      } else if (res.trials.length === 0) {
        setSelectedTrialId(null);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to load trials.');
    } finally {
      setLoadingTrials(false);
    }
  };

  useEffect(() => {
    loadTrials();
    api.getModelCard().then(setModelCard).catch(() => {});
  }, []);

  useEffect(() => {
    if (!selectedTrialId) {
      setScans([]);
      return;
    }
    setLoadingScans(true);
    setCustomTestResult(null);
    setRedShiftPct(0);
    setBatchSummary(null);

    api
      .getTrialScans(selectedTrialId)
      .then((res) => {
        setScans(res.scans);
        if (res.scans.length > 0) {
          // Pick a stressed late-stage scan first for immediate clarity
          const stressed = res.scans.find((s) => s.prediction.stressProbability >= 0.65);
          setSelectedScanId(stressed?.id ?? res.scans[0].id);
          setForecastPlantId(stressed?.plantId ?? res.scans[0].plantId);
        } else {
          setSelectedScanId(null);
          setForecastPlantId('');
        }
      })
      .catch((err) => setErrorMsg(err instanceof Error ? err.message : 'Failed to load scans.'))
      .finally(() => setLoadingScans(false));
  }, [selectedTrialId]);

  // Fetch forecast when plant or ablation changes
  useEffect(() => {
    if (!selectedTrialId || !forecastPlantId) {
      setForecastData(null);
      return;
    }
    api
      .getPlantForecast(selectedTrialId, forecastPlantId, ablationMode)
      .then(setForecastData)
      .catch(() => setForecastData(null));
  }, [selectedTrialId, forecastPlantId, ablationMode]);

  useEffect(() => {
    if (!selectedTrialId || !comparePlantId || comparePlantId === forecastPlantId) {
      setCompareForecastData(null);
      return;
    }
    api
      .getPlantForecast(selectedTrialId, comparePlantId, ablationMode)
      .then(setCompareForecastData)
      .catch(() => setCompareForecastData(null));
  }, [selectedTrialId, comparePlantId, forecastPlantId, ablationMode]);

  // Fetch early detection, alerts, API keys, or admin overview when tab opens
  useEffect(() => {
    if (activeTab === 'early_detection' && selectedTrialId) {
      api.getEarlyDetection(selectedTrialId).then(setEarlyCohort).catch(() => setEarlyCohort(null));
    }
    if (activeTab === 'alerts' && selectedTrialId) {
      api
        .getTrialAlerts(selectedTrialId)
        .then((res) => {
          setAlertRule(res.rule);
          setTriggeredAlerts(res.triggeredAlerts);
        })
        .catch(() => {
          setAlertRule(null);
          setTriggeredAlerts([]);
        });
    }
    if (activeTab === 'api_access') {
      api
        .getApiKeys()
        .then((res) => setApiKeys(res.keys))
        .catch(() => setApiKeys([]));
    }
    if (activeTab === 'admin') {
      api
        .getAuditLogs()
        .then((r) => setAuditLogs(r.logs))
        .catch(() => {});
      if (session.role === 'admin') {
        api.getAdminOverview().then(setAdminOverview).catch(() => {});
      }
    }
  }, [activeTab, selectedTrialId, session.role]);

  const activeTrial = trials.find((t) => t.id === selectedTrialId) ?? null;
  const activeScan = scans.find((s) => s.id === selectedScanId) ?? scans[0] ?? null;

  const uniquePlants = Array.from(new Set(scans.map((s) => s.plantId)));
  const uniqueTreatments = Array.from(new Set(scans.map((s) => s.treatment)));
  const uniqueGenotypes = Array.from(new Set(scans.map((s) => s.genotype)));
  const uniqueDates = Array.from(new Set(scans.map((s) => s.scanDate)));

  const filteredScans = scans.filter((s) => {
    if (filterTreatment && s.treatment !== filterTreatment) return false;
    if (filterGenotype && s.genotype !== filterGenotype) return false;
    if (filterDate && s.scanDate !== filterDate) return false;
    return true;
  });

  const handlePerturbSpectrum = async (deltaPct: number) => {
    setRedShiftPct(deltaPct);
    if (!activeScan) return;
    if (deltaPct === 0) {
      setCustomTestResult(null);
      return;
    }
    const factor = deltaPct / 100;
    const perturbed = activeScan.rawReflectance.map((val, idx) => {
      const nm = activeScan.wavelengths[idx];
      if (nm >= 620 && nm <= 710) {
        return Math.max(0.01, Math.min(0.95, val * (1 + factor)));
      }
      if (nm >= 800) {
        return Math.max(0.01, Math.min(0.95, val * (1 - factor * 0.45)));
      }
      return val;
    });
    try {
      const res = await api.predictDemoSpectrum(activeScan.wavelengths, perturbed);
      setCustomTestResult(res);
    } catch {
      // ignore
    }
  };

  const handleBatchScore = async () => {
    if (!selectedTrialId) return;
    setBatchRunning(true);
    try {
      const summary = await api.batchScoreTrial(selectedTrialId);
      setBatchSummary(summary);
      const refreshed = await api.getTrialScans(selectedTrialId);
      setScans(refreshed.scans);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Batch scoring failed.');
    } finally {
      setBatchRunning(false);
    }
  };

  const handleConsentUpdate = async (trial: TrialRecord, retentionDays: number, retraining: boolean) => {
    try {
      await api.updateTrialConsent(trial.id, retentionDays, retraining);
      await loadTrials(trial.id);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to update consent settings.');
    }
  };

  const handleDeleteTrial = async (trialId: number) => {
    try {
      await api.deleteTrial(trialId);
      setSelectedTrialId(null);
      await loadTrials();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to delete trial.');
    }
  };

  const navItems: Array<{ id: WorkbenchTab; label: string; icon: React.ReactNode }> = [
    { id: 'trials', label: 'Trials & Upload', icon: <FolderKanban className="w-4 h-4" /> },
    { id: 'heatmap', label: 'Plant Heatmap', icon: <Grid3x3 className="w-4 h-4" /> },
    { id: 'prediction', label: 'Prediction & SHAP', icon: <Activity className="w-4 h-4" /> },
    { id: 'forecast', label: 'Next-Scan Forecast', icon: <BarChart3 className="w-4 h-4" /> },
    { id: 'explorer', label: 'Spectrum Explorer', icon: <Sliders className="w-4 h-4" /> },
    { id: 'early_detection', label: 'Early Warning Audit', icon: <Clock className="w-4 h-4" /> },
    { id: 'alerts', label: 'Threshold Alerts', icon: <Bell className="w-4 h-4" /> },
    { id: 'api_access', label: 'Lab API Access', icon: <KeyRound className="w-4 h-4" /> },
    { id: 'batch_export', label: 'Batch & Export', icon: <Download className="w-4 h-4" /> },
    { id: 'model_card', label: 'Model Card', icon: <FileText className="w-4 h-4" /> },
    { id: 'admin', label: 'Audit & Admin', icon: <Shield className="w-4 h-4" /> },
  ];

  const displayedPrediction = customTestResult
    ? customTestResult
    : activeScan
    ? {
        predictedClass: activeScan.prediction.predictedClass,
        plainVerdict: activeScan.prediction.plainVerdict,
        actionHint: activeScan.prediction.actionHint,
        stressProbability: activeScan.prediction.stressProbability,
        conformalSet: activeScan.prediction.conformalSet,
        uncertaintyWidth: activeScan.prediction.uncertaintyWidth,
        oodScore: activeScan.oodScore,
        oodStatus: activeScan.prediction.oodStatus,
        oodReason: activeScan.prediction.oodReason,
        preprocessed: activeScan.preprocessed,
        shapAttributions: activeScan.prediction.shapAttributions,
      }
    : null;

  return (
    <div className="min-h-screen bg-[#F6FAF7] text-slate-900 flex">
      {/* Left Sidebar (Desktop 256px) */}
      <aside className="hidden lg:flex lg:w-64 lg:flex-col bg-white border-r border-emerald-200/70 shrink-0 no-print">
        <div className="px-5 py-4 border-b border-emerald-200/70 flex items-center justify-between">
          <button
            type="button"
            onClick={onExitToPublic}
            className="text-base font-bold tracking-tight text-emerald-950 hover:text-emerald-700 whitespace-nowrap"
          >
            TerraSpectra
          </button>
          <span className="text-[11px] font-mono text-slate-500 uppercase">{session.role}</span>
        </div>

        <div className="px-4 py-3 border-b border-emerald-100 bg-emerald-50/40">
          <div className="text-[11px] text-slate-500">Workspace</div>
          <div className="text-xs font-semibold text-emerald-950 truncate">{session.tenantName}</div>
          <div className="text-[11px] text-slate-500 truncate">{session.email}</div>
        </div>

        <nav className="flex-1 p-3 space-y-1">
          {navItems.map((item) => {
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setActiveTab(item.id);
                  setShowUploadWizard(false);
                }}
                className={`w-full flex items-center gap-2.5 px-3 py-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-emerald-50 text-emerald-950 border border-emerald-200 font-semibold'
                    : 'text-slate-600 hover:text-emerald-950 hover:bg-emerald-50/50 border border-transparent'
                }`}
              >
                {item.icon}
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-3 border-t border-slate-200 space-y-1.5">
          <button
            type="button"
            onClick={onExitToPublic}
            className="w-full px-3 py-2 text-xs font-medium text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-md text-left"
          >
            ← Public Site & Leakage Lab
          </button>
          <button
            type="button"
            onClick={onSignOut}
            className="w-full flex items-center gap-2 px-3 py-2 text-xs font-medium text-rose-700 hover:bg-rose-50 rounded-md"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Sign Out</span>
          </button>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="fixed inset-0 bg-slate-900/40" onClick={() => setMobileMenuOpen(false)} />
          <div className="relative w-64 bg-white h-full border-r border-slate-200 flex flex-col z-10">
            <div className="px-4 py-3.5 border-b border-slate-200 flex items-center justify-between">
              <span className="font-bold text-slate-900">TerraSpectra</span>
              <button type="button" onClick={() => setMobileMenuOpen(false)} className="p-1">
                <X className="w-4 h-4" />
              </button>
            </div>
            <nav className="flex-1 p-3 space-y-1">
              {navItems.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setActiveTab(item.id);
                    setShowUploadWizard(false);
                    setMobileMenuOpen(false);
                  }}
                  className={`w-full flex items-center gap-2.5 px-3 py-2 text-xs font-medium rounded-md ${
                    activeTab === item.id
                      ? 'bg-teal-50 text-teal-900'
                      : 'text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  {item.icon}
                  <span>{item.label}</span>
                </button>
              ))}
            </nav>
            <div className="p-3 border-t border-slate-200">
              <button
                type="button"
                onClick={onSignOut}
                className="w-full flex items-center gap-2 px-3 py-2 text-xs font-medium text-rose-700"
              >
                <LogOut className="w-3.5 h-3.5" />
                Sign Out
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Contextual Top Bar */}
        <header className="bg-white border-b border-slate-200 px-6 py-3 flex items-center justify-between gap-4 no-print">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-1.5 text-slate-600 hover:text-slate-900 border border-slate-200 rounded"
              aria-label="Open navigation"
            >
              <Menu className="w-4 h-4" />
            </button>
            <div className="text-xs text-slate-500 truncate">
              <span>{session.tenantName}</span>
              <span className="mx-1.5">/</span>
              <span className="font-semibold text-slate-900">
                {navItems.find((n) => n.id === activeTab)?.label}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            {trials.length > 0 && (
              <select
                value={selectedTrialId ?? ''}
                onChange={(e) => setSelectedTrialId(Number(e.target.value))}
                aria-label="Active spectral trial"
                className="max-w-[240px] truncate px-2.5 py-1.5 text-xs bg-slate-50 border border-slate-300 rounded-md focus:outline-none focus:border-teal-700"
              >
                {trials.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name} {t.is_synthetic ? '(SYNTHETIC)' : ''}
                  </option>
                ))}
              </select>
            )}

            <button
              type="button"
              onClick={() => {
                setActiveTab('trials');
                setShowUploadWizard(true);
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-emerald-800 hover:bg-emerald-900 rounded-md whitespace-nowrap shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              Upload CSV
            </button>
          </div>
        </header>

        <main className="flex-1 p-6 max-w-6xl w-full mx-auto space-y-6">
          {errorMsg && (
            <div className="p-3 bg-rose-50 border border-rose-200 rounded text-xs text-rose-800 flex items-center justify-between">
              <span>{errorMsg}</span>
              <button type="button" onClick={() => setErrorMsg(null)} className="font-semibold">
                Dismiss
              </button>
            </div>
          )}

          {/* Synthetic Data Banner if active trial is synthetic */}
          {activeTrial?.is_synthetic === 1 &&
            ['prediction', 'forecast', 'explorer', 'early_detection', 'batch_export'].includes(
              activeTab
            ) && (
              <div className="p-3 bg-amber-50 border border-amber-300 rounded-md flex items-start gap-2.5 text-xs text-amber-950">
                <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                <div>
                  <strong>SYNTHETIC_CONTROLLED_STRESS:</strong> Active trial "{activeTrial.name}"
                  contains simulated spectra for pipeline validation only, not real field
                  measurements.
                </div>
              </div>
            )}

          {/* 1. Trials & Upload + Consent Controls */}
          {activeTab === 'trials' && (
            <div className="space-y-6">
              {showUploadWizard ? (
                <UploadWizard
                  onUploaded={async (newId) => {
                    setShowUploadWizard(false);
                    await loadTrials(newId);
                    setActiveTab('prediction');
                  }}
                  onCancel={() => setShowUploadWizard(false)}
                />
              ) : (
                <>
                  <div className="flex flex-wrap items-center justify-between gap-4">
                    <div>
                      <h1 className="text-xl font-bold text-slate-900">
                        Spectral Trials & Data-Retention Controls
                      </h1>
                      <p className="text-xs text-slate-500 mt-0.5">
                        Isolated to {session.tenantName}. Manage uploaded trials, retention periods,
                        and retraining opt-in consent.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setShowUploadWizard(true)}
                      className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-md"
                    >
                      <Plus className="w-4 h-4" />
                      New Spectral Upload
                    </button>
                  </div>

                  {loadingTrials ? (
                    <div className="p-8 bg-white border border-slate-200 rounded-lg text-xs text-slate-500">
                      Loading tenant trials...
                    </div>
                  ) : trials.length === 0 ? (
                    <div className="p-10 bg-white border border-slate-200 rounded-lg text-center space-y-3">
                      <div className="text-sm font-semibold text-slate-900">
                        No spectral trials in {session.tenantName} yet
                      </div>
                      <p className="text-xs text-slate-500 max-w-md mx-auto">
                        Upload a CSV with Plant_ID, Scan_Date, and spectral reflectance columns to
                        run preprocessing, SHAP diagnosis, and calendar-day NDVI forecasting.
                      </p>
                      <button
                        type="button"
                        onClick={() => setShowUploadWizard(true)}
                        className="px-4 py-2 text-xs font-semibold text-white bg-teal-700 rounded-md"
                      >
                        Upload First Trial CSV
                      </button>
                    </div>
                  ) : (
                    <div className="space-y-4">
                      {trials.map((t) => (
                        <div
                          key={t.id}
                          className={`p-5 bg-white border rounded-lg space-y-4 ${
                            selectedTrialId === t.id ? 'border-teal-600' : 'border-slate-200'
                          }`}
                        >
                          <div className="flex flex-wrap items-start justify-between gap-4">
                            <div>
                              <div className="flex items-center gap-2">
                                <h3 className="text-base font-bold text-slate-900">{t.name}</h3>
                                {t.is_synthetic === 1 && (
                                  <span className="text-[11px] font-mono font-semibold text-amber-800">
                                    · SYNTHETIC_CONTROLLED_STRESS
                                  </span>
                                )}
                              </div>
                              <p className="text-xs text-slate-600 mt-1 max-w-2xl">
                                {t.description || t.sensor_type}
                              </p>
                              <div className="text-xs font-mono tabular-nums text-slate-500 mt-2">
                                {t.plant_count} plants · {t.scan_count} scans · {t.band_count} bands ·{' '}
                                {t.sensor_type}
                              </div>
                            </div>

                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                onClick={async () => {
                                  try {
                                    const report = await api.auditTrial(t.id);
                                    setTrialAudit({ trialId: t.id, report });
                                  } catch (err) {
                                    setErrorMsg(
                                      err instanceof Error ? err.message : 'Audit failed.'
                                    );
                                  }
                                }}
                                className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 border border-slate-200 rounded"
                              >
                                Audit Leakage
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setSelectedTrialId(t.id);
                                  setActiveTab('prediction');
                                }}
                                className="px-3 py-1.5 text-xs font-semibold text-teal-800 bg-teal-50 hover:bg-teal-100 border border-teal-200 rounded"
                              >
                                Inspect Trial
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDeleteTrial(t.id)}
                                className="p-1.5 text-slate-400 hover:text-rose-700 rounded"
                                aria-label={`Delete trial ${t.name}`}
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </div>
                          </div>

                          {trialAudit && trialAudit.trialId === t.id && (
                            <div className="p-4 bg-slate-50 border border-slate-200 rounded-md space-y-2.5 text-xs">
                              <div className="flex items-center justify-between">
                                <span className="font-semibold text-slate-900">
                                  Leakage & Hygiene Audit — Risk: {trialAudit.report.riskLevel} ·
                                  Naive Overlap: {trialAudit.report.naiveRandomOverlapPct}% (
                                  {trialAudit.report.meanScansPerPlant} scans/plant)
                                </span>
                                <button
                                  type="button"
                                  onClick={() => setTrialAudit(null)}
                                  className="text-slate-500 hover:text-slate-800"
                                >
                                  Close
                                </button>
                              </div>
                              <div className="grid sm:grid-cols-2 gap-2">
                                {trialAudit.report.findings.map((f, idx) => (
                                  <div
                                    key={idx}
                                    className="p-2.5 bg-white border border-slate-200 rounded"
                                  >
                                    <div className="font-semibold text-slate-800">{f.title}</div>
                                    <div className="text-slate-600 mt-0.5">{f.detail}</div>
                                  </div>
                                ))}
                              </div>
                            </div>
                          )}

                          <div className="pt-3 border-t border-slate-200 flex flex-wrap items-center justify-between gap-4 text-xs">
                            <div className="flex flex-wrap items-center gap-4">
                              <label className="flex items-center gap-2 text-slate-700">
                                <span>Retention:</span>
                                <select
                                  value={t.retention_days}
                                  onChange={(e) =>
                                    handleConsentUpdate(
                                      t,
                                      Number(e.target.value),
                                      Boolean(t.retraining_opt_in)
                                    )
                                  }
                                  className="px-2 py-1 text-xs bg-slate-50 border border-slate-300 rounded"
                                >
                                  <option value={30}>30 days</option>
                                  <option value={90}>90 days</option>
                                  <option value={365}>365 days</option>
                                </select>
                              </label>

                              <label className="flex items-center gap-2 text-slate-700 cursor-pointer">
                                <input
                                  type="checkbox"
                                  checked={Boolean(t.retraining_opt_in)}
                                  onChange={(e) =>
                                    handleConsentUpdate(t, t.retention_days, e.target.checked)
                                  }
                                  className="accent-teal-700"
                                />
                                <span>Opt-in for de-identified retraining</span>
                              </label>
                            </div>

                            <div className="text-slate-500 font-mono">
                              Consent Verified · Uploaded {t.created_at.slice(0, 10)}
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </>
              )}
            </div>
          )}

          {/* 2. Prediction & SHAP View */}
          {activeTab === 'prediction' && (
            <div className="space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <h1 className="text-xl font-bold text-slate-900">
                    Spectral Stress Prediction, Calibration & SHAP
                  </h1>
                  <p className="text-xs text-slate-500">
                    Inspect calibrated probability, 90% conformal uncertainty, OOD guard distance, and
                    wavelength attributions
                  </p>
                </div>

                {scans.length > 0 && (
                  <select
                    value={activeScan?.id ?? ''}
                    onChange={(e) => {
                      setSelectedScanId(Number(e.target.value));
                      setCustomTestResult(null);
                      setRedShiftPct(0);
                    }}
                    className="px-3 py-2 text-xs bg-white border border-slate-300 rounded-md"
                  >
                    {scans.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.plantId} · {s.scanDate} ({s.treatment})
                      </option>
                    ))}
                  </select>
                )}
              </div>

              {loadingScans ? (
                <div className="p-8 bg-white border border-slate-200 rounded-lg text-xs text-slate-500">
                  Loading spectral scans...
                </div>
              ) : activeScan && displayedPrediction ? (
                <div className="grid lg:grid-cols-12 gap-6 items-start">
                  <div className="lg:col-span-7 bg-white border border-slate-200 rounded-lg p-5 space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="text-xs font-semibold text-slate-800">
                        {activeScan.plantId} · {activeScan.genotype} · {activeScan.scanDate} (Day{' '}
                        {activeScan.dayIndex})
                      </div>
                      <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-md text-xs">
                        {(['reflectance', 'snv', 'derivative'] as const).map((m) => (
                          <button
                            key={m}
                            type="button"
                            onClick={() => setSpectrumMode(m)}
                            className={`px-2.5 py-1 rounded ${
                              spectrumMode === m ? 'bg-white text-slate-900 font-medium' : 'text-slate-600'
                            }`}
                          >
                            {m === 'reflectance' ? 'Reflectance' : m === 'snv' ? 'SNV' : '1st Deriv'}
                          </button>
                        ))}
                      </div>
                    </div>

                    <SpectralCurveChart
                      wavelengths={activeScan.wavelengths}
                      raw={activeScan.rawReflectance}
                      preprocessed={displayedPrediction.preprocessed}
                      mode={spectrumMode}
                      showRawOverlay={spectrumMode === 'reflectance'}
                      comparisonWavelengths={
                        overlayHealthyInPred
                          ? scans.find(
                              (s) =>
                                s.id !== activeScan.id &&
                                (s.treatment.toLowerCase().includes('control') ||
                                  s.treatment === 'Healthy')
                            )?.wavelengths
                          : undefined
                      }
                      comparisonReflectance={
                        overlayHealthyInPred
                          ? scans.find(
                              (s) =>
                                s.id !== activeScan.id &&
                                (s.treatment.toLowerCase().includes('control') ||
                                  s.treatment === 'Healthy')
                            )?.rawReflectance
                          : undefined
                      }
                      comparisonLabel="Healthy Control Reference"
                    />

                    <div className="flex items-center justify-between text-xs text-slate-600">
                      <label className="inline-flex items-center gap-2 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={overlayHealthyInPred}
                          onChange={(e) => setOverlayHealthyInPred(e.target.checked)}
                          className="accent-teal-700"
                        />
                        <span>Overlay Healthy Control Baseline</span>
                      </label>
                      <span className="font-mono text-[11px] text-slate-500">
                        BadBandDropper: {displayedPrediction.preprocessed.droppedBadBands.length > 0 ? `${displayedPrediction.preprocessed.droppedBadBands.join(', ')} nm removed` : 'No UV band'}
                      </span>
                    </div>

                    {/* What-if Red/NIR Sensitivity Scrubber */}
                    <div className="pt-3 border-t border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="text-xs text-slate-600">
                        <strong>Sensitivity Probe:</strong> Simulate Red-Edge stress shift ({redShiftPct >= 0 ? `+${redShiftPct}` : redShiftPct}%)
                      </div>
                      <div className="flex items-center gap-3">
                        <input
                          type="range"
                          min={-25}
                          max={45}
                          step={5}
                          value={redShiftPct}
                          onChange={(e) => handlePerturbSpectrum(Number(e.target.value))}
                          className="w-40 accent-teal-700"
                        />
                        {redShiftPct !== 0 && (
                          <button
                            type="button"
                            onClick={() => handlePerturbSpectrum(0)}
                            className="text-xs text-teal-800 underline"
                          >
                            Reset
                          </button>
                        )}
                      </div>
                    </div>

                    <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
                      {[
                        {
                          label: 'OSAVI',
                          val: (
                            displayedPrediction.preprocessed.indices.osavi ??
                            displayedPrediction.preprocessed.indices.ndvi
                          ).toFixed(3),
                        },
                        { label: 'NDVI', val: displayedPrediction.preprocessed.indices.ndvi.toFixed(3) },
                        { label: 'NDRE', val: displayedPrediction.preprocessed.indices.ndre.toFixed(3) },
                        {
                          label: 'CI-RE',
                          val: (displayedPrediction.preprocessed.indices.ciRedEdge ?? 1.2).toFixed(2),
                        },
                        { label: 'PRI', val: displayedPrediction.preprocessed.indices.pri.toFixed(3) },
                        { label: 'REP', val: `${displayedPrediction.preprocessed.indices.rep.toFixed(1)}nm` },
                      ].map((i) => (
                        <div key={i.label} className="p-2 bg-slate-50 border border-slate-200 rounded text-center">
                          <div className="text-[11px] text-slate-500">{i.label}</div>
                          <div className="text-xs font-mono font-semibold tabular-nums text-slate-900">
                            {i.val}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="lg:col-span-5 bg-white border border-slate-200 rounded-lg p-5 space-y-5">
                    <div className="flex items-start justify-between pb-4 border-b border-slate-200">
                      <div>
                        <div className="text-xs text-slate-500">
                          Reference: {activeScan.treatment}
                        </div>
                        <div className="text-lg font-bold text-emerald-950 mt-0.5">
                          {displayedPrediction.plainVerdict || displayedPrediction.predictedClass}
                        </div>
                      </div>
                      <div className="text-right">
                        <div className="text-xs text-slate-500">Stress Risk</div>
                        <div className="text-2xl font-mono font-bold tabular-nums text-emerald-800">
                          {(displayedPrediction.stressProbability * 100).toFixed(1)}%
                        </div>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-3 text-xs">
                      <div className="p-3 bg-slate-50 border border-slate-200 rounded">
                        <div className="text-slate-500">90% Conformal Set</div>
                        <div className="font-mono font-semibold text-slate-900 mt-1">
                          {displayedPrediction.conformalSet.join(' / ')}
                        </div>
                        <div className="text-[11px] text-slate-500 font-mono mt-0.5">
                          Width: {displayedPrediction.uncertaintyWidth.toFixed(3)}
                        </div>
                      </div>

                      <div className="p-3 bg-slate-50 border border-slate-200 rounded">
                        <div className="text-slate-500">Sensor Target Check</div>
                        <div
                          className={`font-mono font-semibold mt-1 ${
                            displayedPrediction.oodStatus === 'in_distribution'
                              ? 'text-emerald-800'
                              : 'text-amber-700'
                          }`}
                        >
                          z = {(displayedPrediction.oodScore ?? 0).toFixed(2)} (
                          {displayedPrediction.oodStatus === 'in_distribution'
                            ? 'Valid Leaf'
                            : displayedPrediction.oodStatus}
                          )
                        </div>
                      </div>
                    </div>

                    <div
                      className={`p-3 border rounded-md text-xs space-y-1 ${
                        displayedPrediction.oodStatus === 'out_of_distribution'
                          ? 'bg-rose-50 border-rose-200 text-rose-950'
                          : displayedPrediction.conformalSet.length > 1 ||
                            displayedPrediction.predictedClass === 'Drought Stress'
                          ? 'bg-amber-50 border-amber-200 text-amber-950'
                          : 'bg-emerald-50 border-emerald-200 text-emerald-950'
                      }`}
                    >
                      <div className="font-semibold">
                        {displayedPrediction.actionHint ||
                          (displayedPrediction.oodStatus === 'out_of_distribution'
                            ? 'OOD / Sensor Calibration Alert'
                            : displayedPrediction.predictedClass === 'Drought Stress'
                            ? 'Stress Action Flagged — Inspect Irrigation & Red-Edge'
                            : 'Nominal Canopy Signature')}
                      </div>
                      <p className="leading-relaxed opacity-90">{displayedPrediction.oodReason}</p>
                    </div>

                    <div>
                      <div className="text-xs font-semibold text-slate-800 mb-2">
                        SHAP Feature Contributions
                      </div>
                      <ShapAttributionChart attributions={displayedPrediction.shapAttributions} />
                    </div>
                  </div>
                </div>
              ) : (
                <div className="p-8 bg-white border border-slate-200 rounded-lg text-xs text-slate-500">
                  Select or upload a trial to inspect predictions.
                </div>
              )}
            </div>
          )}

          {/* 3. NDVI Forecast View */}
          {activeTab === 'forecast' && (
            <div className="space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <h1 className="text-xl font-bold text-slate-900">
                    Next 1–3 Scan Horizon NDVI Forecast (Calendar-Day Mapped)
                  </h1>
                  <p className="text-xs text-slate-700">
                    Lag-Feature RF (W=3) vs Ridge, Linear-Trend, and Persistence with 90% prediction
                    intervals (decision support for trial teams)
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-3">
                  <select
                    value={forecastPlantId}
                    onChange={(e) => setForecastPlantId(e.target.value)}
                    className="px-3 py-2 text-xs bg-white border border-slate-300 rounded-md"
                  >
                    {uniquePlants.map((pid) => (
                      <option key={pid} value={pid}>
                        Primary: Plant {pid}
                      </option>
                    ))}
                  </select>

                  <select
                    value={comparePlantId}
                    onChange={(e) => setComparePlantId(e.target.value)}
                    className="px-3 py-2 text-xs bg-white border border-slate-300 rounded-md"
                  >
                    <option value="">Compare: None</option>
                    {uniquePlants
                      .filter((pid) => pid !== forecastPlantId)
                      .map((pid) => (
                        <option key={pid} value={pid}>
                          Compare: Plant {pid}
                        </option>
                      ))}
                  </select>

                  <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-md text-xs">
                    <button
                      type="button"
                      onClick={() => setAblationMode('full_lag')}
                      className={`px-3 py-1 rounded ${
                        ablationMode === 'full_lag' ? 'bg-white text-slate-900 font-medium' : 'text-slate-600'
                      }`}
                    >
                      Full Lag (NDVI + NDRE/PRI)
                    </button>
                    <button
                      type="button"
                      onClick={() => setAblationMode('ndvi_lag_only')}
                      className={`px-3 py-1 rounded ${
                        ablationMode === 'ndvi_lag_only'
                          ? 'bg-white text-slate-900 font-medium'
                          : 'text-slate-600'
                      }`}
                    >
                      Ablated (NDVI Lags Only)
                    </button>
                  </div>
                </div>
              </div>

              {forecastData ? (
                <div className="space-y-6">
                  <div className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
                    <NdviForecastChart
                      forecast={forecastData}
                      comparisonForecast={compareForecastData}
                      interventionRecoveryPct={irrigationRecoveryPct}
                      height={310}
                    />
                    <div className="pt-3 border-t border-slate-200 flex flex-wrap items-center justify-between gap-3 text-xs">
                      <span className="text-slate-600">
                        <strong>Irrigation / Mitigation Simulator:</strong> Model k=+1..+3 NDVI
                        recovery response
                      </span>
                      <div className="flex items-center gap-3">
                        <input
                          type="range"
                          min={0}
                          max={100}
                          step={10}
                          value={irrigationRecoveryPct}
                          onChange={(e) => setIrrigationRecoveryPct(Number(e.target.value))}
                          className="w-40 accent-emerald-600"
                        />
                        <span className="font-mono font-semibold text-emerald-700 w-10 text-right tabular-nums">
                          {irrigationRecoveryPct}%
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="grid md:grid-cols-2 gap-6">
                    <div className="bg-white border border-slate-200 rounded-lg p-5">
                      <h3 className="text-sm font-semibold text-slate-900 mb-3">
                        Horizon Table (Irregular Scan Cadence Mapped to Calendar Days)
                      </h3>
                      <table className="w-full text-xs font-mono tabular-nums">
                        <thead>
                          <tr className="border-b border-slate-200 text-slate-500 text-left">
                            <th className="py-2">Horizon</th>
                            <th className="py-2">Target Date</th>
                            <th className="py-2 text-right">Lag-RF</th>
                            <th className="py-2 text-right">Linear</th>
                            <th className="py-2 text-right">Persist.</th>
                            <th className="py-2 text-right">90% Interval</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {forecastData.horizons.map((h) => (
                            <tr key={h.step}>
                              <td className="py-2 font-semibold">
                                k=+{h.step} (+{h.calendarDaysAhead}d)
                              </td>
                              <td className="py-2 text-slate-600">{h.targetDate}</td>
                              <td className="py-2 text-right font-semibold text-teal-800">
                                {h.rfPrediction.toFixed(4)}
                              </td>
                              <td className="py-2 text-right text-amber-700">
                                {h.linearTrendBaseline.toFixed(4)}
                              </td>
                              <td className="py-2 text-right text-slate-500">
                                {h.persistenceBaseline.toFixed(4)}
                              </td>
                              <td className="py-2 text-right text-slate-600">
                                [{h.lower90.toFixed(3)}, {h.upper90.toFixed(3)}]
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>

                    <div className="bg-white border border-slate-200 rounded-lg p-5 space-y-3">
                      <h3 className="text-sm font-semibold text-slate-900">
                        Early-Detection Lead Time & Benchmark Gate
                      </h3>
                      <div className="grid grid-cols-2 gap-3 text-xs">
                        <div className="p-3 bg-slate-50 border border-slate-200 rounded">
                          <div className="text-slate-500">Flagged Stress Day</div>
                          <div className="font-mono font-semibold text-slate-900 mt-1">
                            {forecastData.earlyDetection.flaggedStressDay !== null
                              ? `Day ${forecastData.earlyDetection.flaggedStressDay} (${forecastData.earlyDetection.flaggedStressDate})`
                              : 'Not Flagged'}
                          </div>
                        </div>
                        <div className="p-3 bg-slate-50 border border-slate-200 rounded">
                          <div className="text-slate-500">Visible Onset Reference</div>
                          <div className="font-mono font-semibold text-slate-900 mt-1">
                            {forecastData.earlyDetection.visibleOnsetDay !== null
                              ? `Day ${forecastData.earlyDetection.visibleOnsetDay} (${forecastData.earlyDetection.visibleOnsetDate})`
                              : 'Not Reached'}
                          </div>
                        </div>
                      </div>
                      <p className="text-xs text-slate-600">
                        <strong>Visible Onset Rule:</strong>{' '}
                        {forecastData.earlyDetection.visibleOnsetRule}.{' '}
                        {forecastData.earlyDetection.leadTimeDays !== null && (
                          <span>
                            Measured lead time:{' '}
                            <strong className="font-mono text-teal-800">
                              +{forecastData.earlyDetection.leadTimeDays} calendar days
                            </strong>
                            .
                          </span>
                        )}
                      </p>
                      <div className="pt-2 border-t border-slate-200 text-xs text-slate-600 font-mono tabular-nums">
                        Cohort k=+3 Benchmark: RF MAE {forecastData.benchmarkMetrics.horizonK3.rfMae} (R²{' '}
                        {forecastData.benchmarkMetrics.horizonK3.rfR2}) vs Persistence MAE{' '}
                        {forecastData.benchmarkMetrics.horizonK3.persistenceMae} (
                        {forecastData.benchmarkMetrics.horizonK3.maeReductionPct}% reduction)
                      </div>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="p-8 bg-white border border-slate-200 rounded-lg text-xs text-slate-500">
                  Select a plant with historical scans to generate its calendar-day NDVI forecast.
                </div>
              )}
            </div>
          )}

          {/* 4. Spectrum Explorer */}
          {activeTab === 'explorer' && (
            <div className="space-y-6">
              <div>
                <h1 className="text-xl font-bold text-slate-900">Spectrum Explorer</h1>
                <p className="text-xs text-slate-500">
                  Filter scans by treatment, genotype, or date and inspect raw vs preprocessed overlays
                </p>
              </div>

              <div className="bg-white border border-slate-200 rounded-lg p-4 grid sm:grid-cols-3 gap-4 text-xs">
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Treatment / Stage</label>
                  <select
                    value={filterTreatment}
                    onChange={(e) => setFilterTreatment(e.target.value)}
                    className="w-full px-2.5 py-2 border border-slate-300 rounded-md bg-white"
                  >
                    <option value="">All Treatments ({scans.length})</option>
                    {uniqueTreatments.map((tr) => (
                      <option key={tr} value={tr}>
                        {tr}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Genotype</label>
                  <select
                    value={filterGenotype}
                    onChange={(e) => setFilterGenotype(e.target.value)}
                    className="w-full px-2.5 py-2 border border-slate-300 rounded-md bg-white"
                  >
                    <option value="">All Genotypes</option>
                    {uniqueGenotypes.map((g) => (
                      <option key={g} value={g}>
                        {g}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Scan Date</label>
                  <select
                    value={filterDate}
                    onChange={(e) => setFilterDate(e.target.value)}
                    className="w-full px-2.5 py-2 border border-slate-300 rounded-md bg-white"
                  >
                    <option value="">All Dates</option>
                    {uniqueDates.map((d) => (
                      <option key={d} value={d}>
                        {d}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {activeScan && (
                <div className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
                  <div className="flex items-center justify-between">
                    <div className="text-xs font-semibold text-slate-800">
                      Overlay: {activeScan.plantId} ({activeScan.treatment} · {activeScan.scanDate})
                    </div>
                    <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-md text-xs">
                      {(['reflectance', 'snv', 'derivative'] as const).map((m) => (
                        <button
                          key={m}
                          type="button"
                          onClick={() => setSpectrumMode(m)}
                          className={`px-2.5 py-1 rounded ${
                            spectrumMode === m ? 'bg-white text-slate-900 font-medium' : 'text-slate-600'
                          }`}
                        >
                          {m === 'reflectance' ? 'Raw vs SG' : m === 'snv' ? 'SNV' : '1st Deriv'}
                        </button>
                      ))}
                    </div>
                  </div>
                  <SpectralCurveChart
                    wavelengths={activeScan.wavelengths}
                    raw={activeScan.rawReflectance}
                    preprocessed={activeScan.preprocessed}
                    mode={spectrumMode}
                    showRawOverlay={spectrumMode === 'reflectance'}
                  />
                </div>
              )}

              <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
                <div className="overflow-x-auto max-h-96">
                  <table className="w-full text-xs">
                    <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 sticky top-0">
                      <tr>
                        <th className="px-4 py-2.5 text-left">Plant ID</th>
                        <th className="px-4 py-2.5 text-left">Genotype</th>
                        <th className="px-4 py-2.5 text-left">Treatment</th>
                        <th className="px-4 py-2.5 text-left">Date</th>
                        <th className="px-4 py-2.5 text-right">NDVI</th>
                        <th className="px-4 py-2.5 text-right">NDRE</th>
                        <th className="px-4 py-2.5 text-right">REP (nm)</th>
                        <th className="px-4 py-2.5 text-right">Stress Prob.</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 font-mono tabular-nums">
                      {filteredScans.slice(0, 60).map((s) => (
                        <tr
                          key={s.id}
                          onClick={() => setSelectedScanId(s.id)}
                          className={`cursor-pointer hover:bg-slate-50 ${
                            activeScan?.id === s.id ? 'bg-teal-50/70' : ''
                          }`}
                        >
                          <td className="px-4 py-2 font-semibold text-slate-900">{s.plantId}</td>
                          <td className="px-4 py-2 font-sans text-slate-600">{s.genotype}</td>
                          <td className="px-4 py-2 font-sans text-slate-600">{s.treatment}</td>
                          <td className="px-4 py-2 text-slate-600">{s.scanDate}</td>
                          <td className="px-4 py-2 text-right">{s.indices.ndvi.toFixed(3)}</td>
                          <td className="px-4 py-2 text-right">{s.indices.ndre.toFixed(3)}</td>
                          <td className="px-4 py-2 text-right">{s.indices.rep.toFixed(1)}</td>
                          <td
                            className={`px-4 py-2 text-right font-semibold ${
                              s.prediction.stressProbability >= 0.6
                                ? 'text-amber-700'
                                : 'text-teal-800'
                            }`}
                          >
                            {(s.prediction.stressProbability * 100).toFixed(1)}%
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* 5. Early-Detection Timeline */}
          {activeTab === 'early_detection' && (
            <div className="space-y-6">
              <div>
                <h1 className="text-xl font-bold text-slate-900">Early-Detection Lead-Time Audit</h1>
                <p className="text-xs text-slate-500">
                  Compares when TerraSpectra flagged stress against the explicit Visible Onset
                  reference across every plant in the trial
                </p>
              </div>

              {earlyCohort ? (
                <>
                  <div className="grid sm:grid-cols-3 gap-4">
                    <div className="p-4 bg-white border border-slate-200 rounded-lg">
                      <div className="text-xs text-slate-500">Mean Positive Lead Time</div>
                      <div className="text-2xl font-mono font-bold tabular-nums text-teal-800 mt-1">
                        +{earlyCohort.meanLeadTimeDays} days
                      </div>
                      <div className="text-[11px] text-slate-500 mt-0.5">
                        Ahead of Visible Onset threshold
                      </div>
                    </div>
                    <div className="p-4 bg-white border border-slate-200 rounded-lg">
                      <div className="text-xs text-slate-500">Control False-Alarm Rate</div>
                      <div className="text-2xl font-mono font-bold tabular-nums text-slate-900 mt-1">
                        {(earlyCohort.controlFalseAlarmRate * 100).toFixed(1)}%
                      </div>
                      <div className="text-[11px] text-slate-500 mt-0.5">
                        Evaluated on healthy/control plants
                      </div>
                    </div>
                    <div className="p-4 bg-white border border-slate-200 rounded-lg">
                      <div className="text-xs text-slate-500">Visible Onset Reference</div>
                      <div className="text-xs font-medium text-slate-800 mt-1">
                        {earlyCohort.visibleOnsetDefinition}
                      </div>
                    </div>
                  </div>

                  <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
                    <table className="w-full text-xs">
                      <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                        <tr>
                          <th className="px-4 py-2.5 text-left">Plant ID</th>
                          <th className="px-4 py-2.5 text-left">Genotype</th>
                          <th className="px-4 py-2.5 text-left">Treatment</th>
                          <th className="px-4 py-2.5 text-right">Flagged Day</th>
                          <th className="px-4 py-2.5 text-right">Visible Onset Day</th>
                          <th className="px-4 py-2.5 text-right">Lead Time</th>
                          <th className="px-4 py-2.5 text-left">Outcome</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 font-mono tabular-nums">
                        {earlyCohort.plants.map((p) => (
                          <tr key={p.plantId}>
                            <td className="px-4 py-2.5 font-semibold text-slate-900">{p.plantId}</td>
                            <td className="px-4 py-2.5 font-sans text-slate-600">{p.genotype}</td>
                            <td className="px-4 py-2.5 font-sans text-slate-600">{p.treatment}</td>
                            <td className="px-4 py-2.5 text-right">
                              {p.flaggedStressDay !== null ? `Day ${p.flaggedStressDay}` : '—'}
                            </td>
                            <td className="px-4 py-2.5 text-right">
                              {p.visibleOnsetDay !== null ? `Day ${p.visibleOnsetDay}` : '—'}
                            </td>
                            <td className="px-4 py-2.5 text-right font-semibold text-teal-800">
                              {p.leadTimeDays !== null ? `+${p.leadTimeDays}d` : '—'}
                            </td>
                            <td className="px-4 py-2.5 font-sans">
                              {p.status === 'early_warning_achieved'
                                ? 'Early warning achieved'
                                : p.status === 'onset_coincident'
                                ? 'Flagged at onset'
                                : 'No stress flagged'}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </>
              ) : (
                <div className="p-8 bg-white border border-slate-200 rounded-lg text-xs text-slate-500">
                  Loading early-detection timeline...
                </div>
              )}
            </div>
          )}

          {/* 6. Batch Scoring & Report Export */}
          {activeTab === 'batch_export' && (
            <div className="space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-4 no-print">
                <div>
                  <h1 className="text-xl font-bold text-slate-900">
                    Batch Scoring & Scientific Report Export
                  </h1>
                  <p className="text-xs text-slate-500">
                    Re-score every scan in the active trial and export CSV or PDF-ready reports
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2.5">
                  <button
                    type="button"
                    disabled={!selectedTrialId || batchRunning}
                    onClick={handleBatchScore}
                    className="px-4 py-2 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-md disabled:opacity-50"
                  >
                    {batchRunning ? 'Scoring Scans...' : 'Run Batch Scoring'}
                  </button>
                  <button
                    type="button"
                    disabled={!selectedTrialId}
                    onClick={() => selectedTrialId && api.downloadCsvExport(selectedTrialId)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-800 bg-white border border-slate-300 hover:bg-slate-50 rounded-md"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Export CSV
                  </button>
                  <button
                    type="button"
                    onClick={() => window.print()}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-800 bg-white border border-slate-300 hover:bg-slate-50 rounded-md"
                  >
                    <Printer className="w-3.5 h-3.5" />
                    Print / Save PDF
                  </button>
                </div>
              </div>

              {batchSummary && (
                <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 text-xs font-mono tabular-nums">
                  <div className="p-3 bg-white border border-slate-200 rounded">
                    <div className="text-slate-500 font-sans">Total Scored</div>
                    <div className="text-lg font-bold text-slate-900">{batchSummary.totalScans}</div>
                  </div>
                  <div className="p-3 bg-white border border-slate-200 rounded">
                    <div className="text-slate-500 font-sans">Predicted Stress</div>
                    <div className="text-lg font-bold text-amber-700">
                      {batchSummary.stressedCount}
                    </div>
                  </div>
                  <div className="p-3 bg-white border border-slate-200 rounded">
                    <div className="text-slate-500 font-sans">Predicted Control</div>
                    <div className="text-lg font-bold text-teal-800">
                      {batchSummary.healthyCount}
                    </div>
                  </div>
                  <div className="p-3 bg-white border border-slate-200 rounded">
                    <div className="text-slate-500 font-sans">Ambiguous Conformal</div>
                    <div className="text-lg font-bold text-slate-900">
                      {batchSummary.ambiguousCount}
                    </div>
                  </div>
                  <div className="p-3 bg-white border border-slate-200 rounded">
                    <div className="text-slate-500 font-sans">OOD Flagged</div>
                    <div className="text-lg font-bold text-rose-700">{batchSummary.oodCount}</div>
                  </div>
                </div>
              )}

              <div className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
                <div className="border-b border-slate-200 pb-3 flex items-center justify-between">
                  <div>
                    <h2 className="text-sm font-bold text-slate-900">
                      {activeTrial?.name ?? 'Trial Report'}
                    </h2>
                    <div className="text-xs text-slate-500">
                      Organization: {session.tenantName} · Dataset Tag: {activeTrial?.dataset_tag} ·
                      Generated {new Date().toISOString().slice(0, 10)}
                    </div>
                  </div>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-xs">
                    <thead className="border-b border-slate-200 text-slate-600">
                      <tr>
                        <th className="py-2 text-left">Plant</th>
                        <th className="py-2 text-left">Date</th>
                        <th className="py-2 text-right">NDVI</th>
                        <th className="py-2 text-right">NDRE</th>
                        <th className="py-2 text-right">REP</th>
                        <th className="py-2 text-left pl-4">Predicted Class</th>
                        <th className="py-2 text-right">Prob.</th>
                        <th className="py-2 text-left pl-4">90% Conformal Set</th>
                        <th className="py-2 text-right">OOD z</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 font-mono tabular-nums">
                      {scans.slice(0, 40).map((s) => (
                        <tr key={s.id}>
                          <td className="py-2 font-semibold">{s.plantId}</td>
                          <td className="py-2 text-slate-600">{s.scanDate}</td>
                          <td className="py-2 text-right">{s.indices.ndvi.toFixed(3)}</td>
                          <td className="py-2 text-right">{s.indices.ndre.toFixed(3)}</td>
                          <td className="py-2 text-right">{s.indices.rep.toFixed(1)}</td>
                          <td className="py-2 font-sans pl-4">{s.prediction.predictedClass}</td>
                          <td className="py-2 text-right">
                            {(s.prediction.stressProbability * 100).toFixed(1)}%
                          </td>
                          <td className="py-2 font-sans pl-4 text-slate-600">
                            {s.prediction.conformalSet.join(' / ')}
                          </td>
                          <td className="py-2 text-right">{s.oodScore.toFixed(2)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* 1B. Multi-Plant Stress Heatmap */}
          {activeTab === 'heatmap' && (
            <div className="space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <h1 className="text-xl font-bold text-slate-900">
                    Multi-Plant Stress Heatmap (Plant_ID × Scan_Date)
                  </h1>
                  <p className="text-xs text-slate-700">
                    Compare stress probability across all plants and dates at a glance. Click any
                    tile to inspect that spectrum and its SHAP drivers.
                  </p>
                </div>

                {uniqueGenotypes.length > 0 && (
                  <select
                    value={heatmapGenotypeFilter}
                    onChange={(e) => setHeatmapGenotypeFilter(e.target.value)}
                    className="px-3 py-2 text-xs bg-white border border-slate-300 rounded-md"
                  >
                    <option value="">All Genotypes ({uniquePlants.length} plants)</option>
                    {uniqueGenotypes.map((g) => (
                      <option key={g} value={g}>
                        Genotype: {g}
                      </option>
                    ))}
                  </select>
                )}
              </div>

              {scans.length === 0 ? (
                <div className="p-8 bg-white border border-slate-200 rounded-lg text-xs text-slate-600">
                  No scans in active trial. Upload a CSV to populate the plant heatmap.
                </div>
              ) : (
                <div className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
                  <div className="flex flex-wrap items-center gap-4 text-xs text-slate-700">
                    <span className="font-semibold">Stress Risk Scale:</span>
                    <span className="inline-flex items-center gap-1.5">
                      <span className="w-3.5 h-3.5 rounded bg-emerald-100 border border-emerald-300 inline-block" />
                      Low (&lt; 45%)
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <span className="w-3.5 h-3.5 rounded bg-amber-100 border border-amber-300 inline-block" />
                      Borderline (45–64%)
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <span className="w-3.5 h-3.5 rounded bg-rose-200 border border-rose-400 inline-block" />
                      Elevated (&ge; 65%)
                    </span>
                  </div>

                  <div className="overflow-x-auto">
                    <table className="w-full text-xs border-collapse">
                      <thead>
                        <tr className="border-b border-slate-200 text-slate-700">
                          <th className="py-2 pr-4 text-left font-semibold sticky left-0 bg-white">
                            Plant / Genotype
                          </th>
                          {uniqueDates.map((d) => (
                            <th
                              key={d}
                              className="px-2 py-2 text-center font-mono text-[11px] whitespace-nowrap"
                            >
                              {d}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {uniquePlants
                          .filter((pid) => {
                            if (!heatmapGenotypeFilter) return true;
                            const first = scans.find((s) => s.plantId === pid);
                            return first?.genotype === heatmapGenotypeFilter;
                          })
                          .map((pid) => {
                            const plantScans = scans.filter((s) => s.plantId === pid);
                            const meta = plantScans[0];
                            return (
                              <tr key={pid}>
                                <td className="py-2 pr-4 sticky left-0 bg-white whitespace-nowrap">
                                  <div className="font-mono font-semibold text-slate-900">
                                    {pid}
                                  </div>
                                  <div className="text-[11px] text-slate-600">
                                    {meta?.genotype} · {meta?.treatment}
                                  </div>
                                </td>
                                {uniqueDates.map((d) => {
                                  const cell = plantScans.find((s) => s.scanDate === d);
                                  if (!cell) {
                                    return (
                                      <td key={d} className="p-1 text-center text-slate-300">
                                        —
                                      </td>
                                    );
                                  }
                                  const prob = cell.prediction.stressProbability;
                                  const tileTone =
                                    prob >= 0.65
                                      ? 'bg-rose-200/90 border-rose-400 text-rose-950 hover:bg-rose-300'
                                      : prob >= 0.45
                                      ? 'bg-amber-100 border-amber-300 text-amber-950 hover:bg-amber-200'
                                      : 'bg-emerald-100 border-emerald-300 text-emerald-950 hover:bg-emerald-200';
                                  return (
                                    <td key={d} className="p-1 text-center">
                                      <button
                                        type="button"
                                        onClick={() => {
                                          setSelectedScanId(cell.id);
                                          setActiveTab('prediction');
                                        }}
                                        title={`${pid} (${d}) · Stress ${(prob * 100).toFixed(0)}% · NDVI ${cell.indices.ndvi.toFixed(3)}`}
                                        className={`w-14 py-1.5 px-1 rounded border font-mono text-[11px] font-semibold tabular-nums transition-colors ${tileTone}`}
                                      >
                                        {(prob * 100).toFixed(0)}%
                                      </button>
                                    </td>
                                  );
                                })}
                              </tr>
                            );
                          })}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* 6B. Threshold Alert Rules & Triggered Plants */}
          {activeTab === 'alerts' && (
            <div className="space-y-6">
              <div>
                <h1 className="text-xl font-bold text-slate-900">
                  Trial Threshold Alert Rules & Flagged Plants
                </h1>
                <p className="text-xs text-slate-700">
                  Configure stress-probability and NDVI floor alerts for{' '}
                  <strong>{activeTrial?.name ?? 'the active trial'}</strong>. Rules are saved per
                  organization trial and logged in the audit trail.
                </p>
              </div>

              {alertRule && (
                <div className="grid lg:grid-cols-12 gap-6 items-start">
                  <form
                    onSubmit={async (e) => {
                      e.preventDefault();
                      if (!selectedTrialId) return;
                      setSavingAlertRule(true);
                      setAlertSaveNotice(null);
                      try {
                        await api.saveTrialAlerts(selectedTrialId, {
                          emailRecipient: alertRule.emailRecipient,
                          stressThreshold: alertRule.stressThreshold,
                          ndviFloor: alertRule.ndviFloor,
                          enabled: alertRule.enabled,
                        });
                        const refreshed = await api.getTrialAlerts(selectedTrialId);
                        setAlertRule(refreshed.rule);
                        setTriggeredAlerts(refreshed.triggeredAlerts);
                        setAlertSaveNotice('Alert rule saved and evaluated against latest plant scans.');
                      } catch (err) {
                        setErrorMsg(
                          err instanceof Error ? err.message : 'Unable to save alert rule.'
                        );
                      } finally {
                        setSavingAlertRule(false);
                      }
                    }}
                    className="lg:col-span-5 bg-white border border-slate-200 rounded-lg p-5 space-y-4 text-xs"
                  >
                    <div className="flex items-center justify-between pb-3 border-b border-slate-200">
                      <span className="font-bold text-sm text-slate-900">Alert Thresholds</span>
                      <label className="inline-flex items-center gap-2 cursor-pointer font-medium text-slate-800">
                        <input
                          type="checkbox"
                          checked={alertRule.enabled}
                          onChange={(e) =>
                            setAlertRule({ ...alertRule, enabled: e.target.checked })
                          }
                          className="accent-emerald-700"
                        />
                        <span>Enabled</span>
                      </label>
                    </div>

                    {alertSaveNotice && (
                      <div className="p-2.5 bg-emerald-50 border border-emerald-200 rounded text-emerald-900">
                        {alertSaveNotice}
                      </div>
                    )}

                    <div>
                      <label className="block font-medium text-slate-800 mb-1">
                        Notification Email Recipient
                      </label>
                      <input
                        type="email"
                        required
                        value={alertRule.emailRecipient}
                        onChange={(e) =>
                          setAlertRule({ ...alertRule, emailRecipient: e.target.value })
                        }
                        className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md focus:outline-none focus:border-emerald-700"
                      />
                    </div>

                    <div>
                      <div className="flex justify-between font-medium text-slate-800 mb-1">
                        <span>Stress Probability Trigger</span>
                        <span className="font-mono font-bold text-emerald-800">
                          &ge; {(alertRule.stressThreshold * 100).toFixed(0)}%
                        </span>
                      </div>
                      <input
                        type="range"
                        min={0.35}
                        max={0.9}
                        step={0.05}
                        value={alertRule.stressThreshold}
                        onChange={(e) =>
                          setAlertRule({ ...alertRule, stressThreshold: Number(e.target.value) })
                        }
                        className="w-full accent-emerald-700"
                      />
                    </div>

                    <div>
                      <div className="flex justify-between font-medium text-slate-800 mb-1">
                        <span>NDVI Floor Trigger</span>
                        <span className="font-mono font-bold text-emerald-800">
                          &le; {alertRule.ndviFloor.toFixed(2)}
                        </span>
                      </div>
                      <input
                        type="range"
                        min={0.25}
                        max={0.8}
                        step={0.02}
                        value={alertRule.ndviFloor}
                        onChange={(e) =>
                          setAlertRule({ ...alertRule, ndviFloor: Number(e.target.value) })
                        }
                        className="w-full accent-emerald-700"
                      />
                    </div>

                    <button
                      type="submit"
                      disabled={savingAlertRule}
                      className="w-full py-2.5 text-xs font-semibold text-white bg-emerald-800 hover:bg-emerald-900 rounded-md disabled:opacity-50"
                    >
                      {savingAlertRule ? 'Saving...' : 'Save & Evaluate Thresholds'}
                    </button>
                  </form>

                  <div className="lg:col-span-7 bg-white border border-slate-200 rounded-lg p-5 space-y-4">
                    <div className="flex items-center justify-between pb-3 border-b border-slate-200">
                      <span className="text-sm font-bold text-slate-900">
                        Triggered Plant Alerts ({triggeredAlerts.length})
                      </span>
                      <span className="text-xs text-slate-600">
                        Digest target: <code className="font-mono">{alertRule.emailRecipient}</code>
                      </span>
                    </div>

                    {triggeredAlerts.length === 0 ? (
                      <div className="p-6 bg-emerald-50/50 border border-emerald-200 rounded text-xs text-emerald-900">
                        No plants in this trial currently breach the configured alert thresholds.
                      </div>
                    ) : (
                      <div className="overflow-x-auto">
                        <table className="w-full text-xs">
                          <thead className="bg-slate-50 border-b border-slate-200 text-slate-700">
                            <tr>
                              <th className="px-3 py-2 text-left">Plant</th>
                              <th className="px-3 py-2 text-left">Latest Scan</th>
                              <th className="px-3 py-2 text-right">NDVI</th>
                              <th className="px-3 py-2 text-right">Stress Prob.</th>
                              <th className="px-3 py-2 text-left">Trigger Reason</th>
                              <th className="px-3 py-2 text-right">Action</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {triggeredAlerts.map((al) => (
                              <tr key={al.plantId}>
                                <td className="px-3 py-2 font-mono font-semibold text-slate-900">
                                  {al.plantId}
                                </td>
                                <td className="px-3 py-2 font-mono text-slate-700">{al.scanDate}</td>
                                <td className="px-3 py-2 font-mono text-right">
                                  {al.ndvi.toFixed(3)}
                                </td>
                                <td className="px-3 py-2 font-mono text-right font-semibold text-amber-800">
                                  {(al.stressProbability * 100).toFixed(0)}%
                                </td>
                                <td className="px-3 py-2 text-slate-700">{al.reasons.join(' · ')}</td>
                                <td className="px-3 py-2 text-right">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      const match = scans.find((s) => s.plantId === al.plantId);
                                      if (match) setSelectedScanId(match.id);
                                      setActiveTab('prediction');
                                    }}
                                    className="font-semibold text-emerald-800 hover:underline"
                                  >
                                    Inspect
                                  </button>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* 6C. Lab API Access & Key Management */}
          {activeTab === 'api_access' && (
            <div className="space-y-6">
              <div>
                <h1 className="text-xl font-bold text-slate-900">
                  Phenotyping Lab API Access (<code className="font-mono">POST /api/v1/predict</code>)
                </h1>
                <p className="text-xs text-slate-700">
                  Generate tenant-isolated API keys for automated spectrometer or LIMS pipelines.
                  Keys are SHA-256 hashed at rest; raw tokens are displayed once on creation.
                </p>
              </div>

              <div className="grid lg:grid-cols-12 gap-6 items-start">
                <div className="lg:col-span-5 bg-white border border-slate-200 rounded-lg p-5 space-y-4">
                  <h3 className="text-sm font-bold text-slate-900">Create New API Key</h3>
                  <form
                    onSubmit={async (e) => {
                      e.preventDefault();
                      try {
                        const created = await api.createApiKey(newKeyLabel);
                        setFreshRawKey(created.rawKey);
                        setCopiedKey(false);
                        const list = await api.getApiKeys();
                        setApiKeys(list.keys);
                      } catch (err) {
                        setErrorMsg(
                          err instanceof Error ? err.message : 'Unable to create API key.'
                        );
                      }
                    }}
                    className="flex gap-2"
                  >
                    <input
                      type="text"
                      required
                      value={newKeyLabel}
                      onChange={(e) => setNewKeyLabel(e.target.value)}
                      placeholder="Key label (e.g., Greenhouse Scanner)"
                      className="flex-1 px-3 py-2 text-xs border border-slate-300 rounded-md focus:outline-none focus:border-emerald-700"
                    />
                    <button
                      type="submit"
                      className="px-3.5 py-2 text-xs font-semibold text-white bg-emerald-800 hover:bg-emerald-900 rounded-md whitespace-nowrap"
                    >
                      Generate Key
                    </button>
                  </form>

                  {freshRawKey && (
                    <div className="p-3.5 bg-amber-50 border border-amber-300 rounded-md space-y-2 text-xs">
                      <div className="font-semibold text-amber-950">
                        Copy your API key now—it will not be shown again:
                      </div>
                      <div className="flex items-center gap-2">
                        <code className="flex-1 p-2 bg-white border border-amber-200 rounded font-mono text-[11px] break-all text-slate-900">
                          {freshRawKey}
                        </code>
                        <button
                          type="button"
                          onClick={() => {
                            void navigator.clipboard?.writeText(freshRawKey);
                            setCopiedKey(true);
                          }}
                          className="p-2 bg-white border border-amber-300 rounded hover:bg-amber-100 text-amber-950"
                          aria-label="Copy API key"
                        >
                          {copiedKey ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                        </button>
                      </div>
                    </div>
                  )}

                  <div className="pt-2 border-t border-slate-200 space-y-2">
                    <div className="text-xs font-semibold text-slate-800">Active Tenant Keys</div>
                    {apiKeys.length === 0 ? (
                      <p className="text-xs text-slate-600">No API keys created yet.</p>
                    ) : (
                      <div className="divide-y divide-slate-100 text-xs">
                        {apiKeys.map((k) => (
                          <div key={k.id} className="py-2 flex items-center justify-between gap-2">
                            <div>
                              <div className="font-semibold text-slate-900">{k.label}</div>
                              <div className="font-mono text-[11px] text-slate-600">
                                {k.key_prefix}… · Created {k.created_at.slice(0, 10)}
                                {k.last_used_at ? ` · Last used ${k.last_used_at.slice(0, 10)}` : ''}
                              </div>
                            </div>
                            <button
                              type="button"
                              onClick={async () => {
                                await api.revokeApiKey(k.id);
                                const list = await api.getApiKeys();
                                setApiKeys(list.keys);
                              }}
                              className="px-2.5 py-1 text-rose-700 hover:bg-rose-50 border border-rose-200 rounded"
                            >
                              Revoke
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>

                <div className="lg:col-span-7 bg-[#0B1B15] text-emerald-50 border border-emerald-900 rounded-lg p-5 space-y-4 text-xs">
                  <div className="font-semibold text-white">
                    Example Lab Pipeline Integration (cURL & Python)
                  </div>
                  <pre className="p-3 bg-[#07130F] border border-emerald-900/80 rounded overflow-x-auto font-mono text-[11px] text-emerald-200">
{`curl -X POST http://localhost:3000/api/v1/predict \\
  -H "Content-Type: application/json" \\
  -H "X-API-Key: ${freshRawKey ?? 'ts_live_YOUR_API_KEY'}" \\
  -d '{
    "plantId": "GH-PLOT-04",
    "wavelengths": [365, 405, 450, 490, 515, 590, 660, 700, 850, 970],
    "reflectance": [0.061, 0.055, 0.066, 0.081, 0.128, 0.145, 0.121, 0.244, 0.405, 0.422]
  }'`}
                  </pre>
                  <p className="text-emerald-200/90 leading-relaxed">
                    Every API call returns calibrated drought-stress probability, 90% conformal
                    prediction set, vegetation indices (NDVI, OSAVI, NDRE, REP), out-of-distribution
                    check, and top SHAP spectral drivers—and records an audit event in your tenant
                    workspace.
                  </p>
                </div>
              </div>
            </div>
          )}

          {/* 7. Model Card Page */}
          {activeTab === 'model_card' && modelCard && (
            <div className="space-y-6">
              <div>
                <h1 className="text-xl font-bold text-slate-900">Model Card & Transparency Report</h1>
                <p className="text-xs text-slate-500">
                  {modelCard.modelName} · Version {modelCard.version}
                </p>
              </div>

              <div className="grid md:grid-cols-2 gap-6">
                <div className="bg-white border border-slate-200 rounded-lg p-5 space-y-2.5 text-xs">
                  <h3 className="text-sm font-bold text-slate-900">Primary Training Dataset</h3>
                  <p className="text-slate-700 font-medium">{modelCard.primaryDataset.name}</p>
                  <p className="text-slate-600">License: {modelCard.primaryDataset.license}</p>
                  <p className="text-slate-600">Cohort: {modelCard.primaryDataset.cohortSize}</p>
                  <p className="text-slate-600">Bands: {modelCard.primaryDataset.spectralBands}</p>
                  <p className="text-slate-700">
                    <strong>Labels:</strong> {modelCard.primaryDataset.labelDefinition}
                  </p>
                </div>

                <div className="bg-white border border-slate-200 rounded-lg p-5 space-y-2.5 text-xs">
                  <h3 className="text-sm font-bold text-slate-900">Companion Synthetic Benchmark</h3>
                  <p className="text-slate-700 font-medium">{modelCard.companionDataset.name}</p>
                  <p className="text-slate-600">
                    Tag: <code className="font-mono">{modelCard.companionDataset.tag}</code> (
                    {modelCard.companionDataset.license})
                  </p>
                  <p className="text-slate-600">Cohort: {modelCard.companionDataset.cohortSize}</p>
                  <p className="text-amber-800 font-medium">{modelCard.companionDataset.warning}</p>
                </div>
              </div>

              <div className="bg-white border border-slate-200 rounded-lg p-5 space-y-3">
                <h3 className="text-sm font-bold text-slate-900">Known Limitations</h3>
                <ul className="list-disc pl-5 space-y-1.5 text-xs text-slate-700">
                  {modelCard.limitations.map((lim, i) => (
                    <li key={i}>{lim}</li>
                  ))}
                </ul>
              </div>
            </div>
          )}

          {/* 8. Audit & Admin */}
          {activeTab === 'admin' && (
            <div className="space-y-6">
              <div>
                <h1 className="text-xl font-bold text-slate-900">
                  {session.role === 'admin' ? 'Platform Admin & Audit Log' : 'Tenant Audit Log'}
                </h1>
                <p className="text-xs text-slate-500">
                  Immutable event log for uploads, consent updates, batch scoring, and sessions
                </p>
              </div>

              {session.role === 'admin' && adminOverview && (
                <div className="space-y-6">
                  <div className="grid sm:grid-cols-4 gap-4 text-xs font-mono tabular-nums">
                    <div className="p-4 bg-white border border-slate-200 rounded-lg">
                      <div className="text-slate-500 font-sans">Tenants</div>
                      <div className="text-2xl font-bold text-slate-900 mt-1">
                        {adminOverview.tenants.length}
                      </div>
                    </div>
                    <div className="p-4 bg-white border border-slate-200 rounded-lg">
                      <div className="text-slate-500 font-sans">Users</div>
                      <div className="text-2xl font-bold text-slate-900 mt-1">
                        {adminOverview.users.length}
                      </div>
                    </div>
                    <div className="p-4 bg-white border border-slate-200 rounded-lg">
                      <div className="text-slate-500 font-sans">Trials Stored</div>
                      <div className="text-2xl font-bold text-slate-900 mt-1">
                        {adminOverview.trials.length}
                      </div>
                    </div>
                    <div className="p-4 bg-white border border-slate-200 rounded-lg">
                      <div className="text-slate-500 font-sans">Pilot Requests</div>
                      <div className="text-2xl font-bold text-teal-800 mt-1">
                        {adminOverview.pilotRequests.length}
                      </div>
                    </div>
                  </div>

                  <div className="bg-white border border-slate-200 rounded-lg p-5 space-y-3">
                    <h3 className="text-sm font-bold text-slate-900">Pilot & Audit Requests Inbox</h3>
                    {adminOverview.pilotRequests.length === 0 ? (
                      <p className="text-xs text-slate-500">No pilot requests submitted yet.</p>
                    ) : (
                      <div className="overflow-x-auto">
                        <table className="w-full text-xs">
                          <thead className="border-b border-slate-200 text-slate-600">
                            <tr>
                              <th className="py-2 text-left">Organization</th>
                              <th className="py-2 text-left">Contact</th>
                              <th className="py-2 text-left">Engagement</th>
                              <th className="py-2 text-left">Status</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {adminOverview.pilotRequests.map((pr) => (
                              <tr key={pr.id}>
                                <td className="py-2 font-medium text-slate-900">
                                  {pr.organization}
                                </td>
                                <td className="py-2 text-slate-600">
                                  {pr.full_name} ({pr.email})
                                </td>
                                <td className="py-2 text-slate-600">{pr.engagement_type}</td>
                                <td className="py-2">
                                  <select
                                    value={pr.status}
                                    onChange={async (e) => {
                                      await api.updatePilotStatus(pr.id, e.target.value);
                                      const refreshed = await api.getAdminOverview();
                                      setAdminOverview(refreshed);
                                    }}
                                    className="px-2 py-1 bg-slate-50 border border-slate-300 rounded text-xs"
                                  >
                                    <option value="new">new</option>
                                    <option value="contacted">contacted</option>
                                    <option value="scheduled">scheduled</option>
                                    <option value="closed">closed</option>
                                  </select>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>

                  {adminOverview.analyticsSummary && adminOverview.analyticsSummary.length > 0 && (
                    <div className="bg-white border border-slate-200 rounded-lg p-5 space-y-3">
                      <h3 className="text-sm font-bold text-slate-900">
                        Privacy-Friendly Landing Click Analytics (Zero Cookies / Aggregate Counts)
                      </h3>
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs font-mono tabular-nums">
                        {adminOverview.analyticsSummary.map((ev) => (
                          <div
                            key={ev.event_name}
                            className="p-3 bg-slate-50 border border-slate-200 rounded"
                          >
                            <div className="text-[11px] text-slate-700 truncate">{ev.event_name}</div>
                            <div className="text-lg font-bold text-emerald-800 mt-0.5">
                              {ev.count}
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}

              <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
                <div className="px-5 py-3 border-b border-slate-200 text-xs font-semibold text-slate-800">
                  Recent Audit Events
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-xs">
                    <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                      <tr>
                        <th className="px-4 py-2 text-left">Timestamp</th>
                        <th className="px-4 py-2 text-left">Action</th>
                        <th className="px-4 py-2 text-left">Actor</th>
                        <th className="px-4 py-2 text-left">Details</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 font-mono">
                      {auditLogs.map((log) => (
                        <tr key={log.id}>
                          <td className="px-4 py-2 text-slate-500 whitespace-nowrap">
                            {log.created_at.slice(0, 19).replace('T', ' ')}
                          </td>
                          <td className="px-4 py-2 font-semibold text-slate-900">{log.action}</td>
                          <td className="px-4 py-2 font-sans text-slate-600">
                            {log.user_email ?? 'Public Visitor'}
                          </td>
                          <td className="px-4 py-2 text-slate-500 truncate max-w-md">
                            {log.details_json}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}
        </main>
      </div>
    </div>
  );
};
