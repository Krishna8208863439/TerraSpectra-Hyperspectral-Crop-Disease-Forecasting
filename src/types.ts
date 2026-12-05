export type ModelName =
  | 'terraspectra_v2'
  | 'xgboost'
  | 'random_forest'
  | 'svm_rbf'
  | 'pls_da'
  | 'neural_mlp';
export type FeatureSetId = 'A' | 'B' | 'C' | 'D' | 'E';
export type SplitStrategy = 'grouped' | 'naive' | 'label_shuffle';

export interface SessionInfo {
  userId: number;
  tenantId: number;
  tenantName: string;
  email: string;
  name: string;
  role: 'researcher' | 'admin';
}

export interface VegetationIndices {
  ndvi: number;
  ndre: number;
  pri: number;
  mcari: number;
  rep: number;
  osavi?: number;
  ciRedEdge?: number;
}

export interface PreprocessedSpectrum {
  wavelengths: number[];
  raw: number[];
  droppedBadBands: number[];
  sanitizedCount: number;
  autoScaledFromPercent?: boolean;
  sanitized: number[];
  smoothed: number[];
  snv: number[];
  continuumRemoved?: number[];
  firstDerivative: number[];
  indices: VegetationIndices;
}

export interface ShapContribution {
  feature: string;
  value: number;
  shapValue: number;
  direction: 'increases_stress' | 'decreases_stress';
}

export interface PredictionResult {
  predictedClass: 'Control (Healthy)' | 'Drought Stress';
  plainVerdict?: string;
  actionHint?: string;
  modelVersion?: string;
  stressProbability: number;
  rawScore?: number;
  calibrationNote?: string;
  conformalSet: string[];
  conformalConfidence?: number;
  uncertaintyWidth: number;
  oodScore?: number;
  oodStatus: 'in_distribution' | 'borderline' | 'out_of_distribution';
  oodReason: string;
  preprocessed: PreprocessedSpectrum;
  shapAttributions: ShapContribution[];
}

export interface ForecastHorizonPoint {
  step: number;
  calendarDaysAhead: number;
  targetDate: string;
  rfPrediction: number;
  ridgePrediction: number;
  linearTrendBaseline: number;
  persistenceBaseline: number;
  lower90: number;
  upper90: number;
  ablationDelta: number;
}

export interface ForecastResponse {
  plantId: string;
  latestScanDate: string;
  latestNdvi: number;
  windowSize: number;
  ablationMode: 'full_lag' | 'ndvi_lag_only';
  historical: Array<{
    scanDate: string;
    dayIndex: number;
    ndvi: number;
    ndre: number;
  }>;
  horizons: ForecastHorizonPoint[];
  benchmarkMetrics: {
    horizonK3: {
      rfMae: number;
      rfR2: number;
      persistenceMae: number;
      persistenceR2: number;
      linearTrendMae: number;
      maeReductionPct: number;
    };
  };
  earlyDetection: {
    visibleOnsetDay: number | null;
    visibleOnsetDate: string | null;
    visibleOnsetRule: string;
    flaggedStressDay: number | null;
    flaggedStressDate: string | null;
    leadTimeDays: number | null;
    status: 'early_warning_achieved' | 'onset_coincident' | 'no_stress_detected';
  };
  recommendedAction?: string;
}

export interface LeakageLabResult {
  model: ModelName;
  featureSet: FeatureSetId;
  splitStrategy: SplitStrategy;
  macroF1: number;
  accuracy: number;
  groupedReferenceF1: number;
  naiveReferenceF1: number;
  inflationDelta: number;
  plantOverlapPct: number;
  trainPlantsCount: number;
  valPlantsCount: number;
  overlappingPlantsCount: number;
  expectedCalibrationError: number;
  foldScores: Array<{ fold: number; macroF1: number; valPlants: number; overlapPlants: number }>;
  confusionMatrix: {
    tn: number;
    fp: number;
    fn: number;
    tp: number;
  };
  verdict: string;
}

export interface DemoSample {
  plantId: string;
  genotype: string;
  treatment: string;
  isSynthetic: boolean;
  datasetTag: string;
  bandCount: number;
  latestScan: {
    plantId: string;
    genotype: string;
    treatment: string;
    scanDate: string;
    dayIndex: number;
    wavelengths: number[];
    reflectance: number[];
    isSynthetic: boolean;
    datasetTag: string;
  };
  prediction: PredictionResult;
  forecast: ForecastResponse;
}

export interface TrialRecord {
  id: number;
  tenant_id: number;
  name: string;
  description: string;
  sensor_type: string;
  band_count: number;
  plant_count: number;
  scan_count: number;
  consent_agreed: number;
  retention_days: number;
  retraining_opt_in: number;
  is_synthetic: number;
  dataset_tag: string;
  created_at: string;
}

export interface TrialScanRecord {
  id: number;
  trialId: number;
  plantId: string;
  genotype: string;
  treatment: string;
  scanDate: string;
  dayIndex: number;
  wavelengths: number[];
  rawReflectance: number[];
  sanitizedReflectance: number[];
  preprocessed: PreprocessedSpectrum;
  indices: VegetationIndices;
  prediction: {
    predictedClass: 'Control (Healthy)' | 'Drought Stress';
    plainVerdict?: string;
    actionHint?: string;
    stressProbability: number;
    conformalSet: string[];
    uncertaintyWidth: number;
    oodStatus: 'in_distribution' | 'borderline' | 'out_of_distribution';
    oodReason: string;
    shapAttributions: ShapContribution[];
  };
  oodScore: number;
}

export interface EarlyDetectionCohortResponse {
  visibleOnsetDefinition: string;
  earlyFlagDefinition: string;
  meanLeadTimeDays: number;
  controlFalseAlarmRate: number;
  plants: Array<{
    plantId: string;
    genotype: string;
    treatment: string;
    scanCount: number;
    latestNdvi: number;
    visibleOnsetDay: number | null;
    visibleOnsetDate: string | null;
    flaggedStressDay: number | null;
    flaggedStressDate: string | null;
    leadTimeDays: number | null;
    status: 'early_warning_achieved' | 'onset_coincident' | 'no_stress_detected';
  }>;
}

export interface ModelCardData {
  modelName: string;
  version: string;
  primaryDataset: {
    name: string;
    license: string;
    cohortSize: string;
    spectralBands: string;
    labelDefinition: string;
  };
  companionDataset: {
    name: string;
    license: string;
    tag: string;
    cohortSize: string;
    warning: string;
  };
  headlineMetrics: {
    classifierHonestGroupedF1: number;
    classifierLeakyNaiveF1: number;
    leakageInflationDelta: number;
    xgbSetEHonestGroupedF1?: number;
    xgbSetELeakyNaiveF1?: number;
    forecastHorizonK3RfMae: number;
    forecastHorizonK3RfR2: number;
    forecastHorizonK3PersistenceMae: number;
    forecastHorizonK3PersistenceR2: number;
    forecastMaeReductionPct: number;
  };
  limitations: string[];
  releaseGates: Array<{
    id: string;
    gate: string;
    status: 'passing' | 'pending';
    evidence: string;
  }>;
}

export interface LeakageMatrixCell {
  model: ModelName;
  featureSet: FeatureSetId;
  groupedF1: number;
  naiveF1: number;
  inflation: number;
}

export interface DatasetAuditReport {
  totalRows: number;
  uniquePlants: number;
  meanScansPerPlant: number;
  maxScansPerPlant: number;
  naiveRandomOverlapPct: number;
  naiveOverlappingPlants: number;
  groupedOverlapPct: number;
  duplicatePlantDateCount: number;
  uvBandsDetected: number[];
  missingOrInvalidCells: number;
  irregularSpacingDetected: boolean;
  dayGapRange: { min: number; median: number; max: number } | null;
  classDistribution: Array<{ label: string; count: number; pct: number }>;
  riskLevel: 'HIGH' | 'MODERATE' | 'LOW';
  findings: Array<{ severity: 'critical' | 'warning' | 'pass'; title: string; detail: string }>;
  remediationSteps: string[];
}

export interface AlertRuleConfig {
  trialId: number;
  emailRecipient: string;
  stressThreshold: number;
  ndviFloor: number;
  enabled: boolean;
}

export interface TriggeredAlertItem {
  plantId: string;
  genotype: string;
  treatment: string;
  scanDate: string;
  ndvi: number;
  stressProbability: number;
  reasons: string[];
  severity: 'high' | 'moderate';
}

export interface ApiKeyRecord {
  id: number;
  label: string;
  key_prefix: string;
  last_used_at: string | null;
  created_at: string;
}

export interface AnalyticsSummaryItem {
  event_name: string;
  count: number;
  updated_at: string;
}

