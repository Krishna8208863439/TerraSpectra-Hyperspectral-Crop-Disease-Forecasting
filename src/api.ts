import type {
  AlertRuleConfig,
  AnalyticsSummaryItem,
  ApiKeyRecord,
  DatasetAuditReport,
  DemoSample,
  EarlyDetectionCohortResponse,
  FeatureSetId,
  ForecastResponse,
  LeakageLabResult,
  LeakageMatrixCell,
  ModelCardData,
  ModelName,
  PredictionResult,
  SessionInfo,
  SplitStrategy,
  TrialRecord,
  TrialScanRecord,
  TriggeredAlertItem,
} from './types';

// In-memory Bearer session token (never persisted in localStorage/sessionStorage)
let inMemoryToken: string | null = null;

export function setAuthToken(token: string | null): void {
  inMemoryToken = token;
}

export function getAuthToken(): string | null {
  return inMemoryToken;
}

async function apiRequest<T>(url: string, options: RequestInit = {}): Promise<T> {
  const headers = new Headers(options.headers);
  if (!headers.has('Content-Type') && options.body) {
    headers.set('Content-Type', 'application/json');
  }
  if (inMemoryToken) {
    headers.set('Authorization', `Bearer ${inMemoryToken}`);
  }

  const res = await fetch(url, { ...options, headers });
  if (!res.ok) {
    let msg = `Request failed (${res.status})`;
    try {
      const errData = (await res.json()) as { error?: string };
      if (errData?.error) msg = errData.error;
    } catch {
      // ignore json parse error
    }
    throw new Error(msg);
  }
  return (await res.json()) as T;
}

export const api = {
  getLeakageLab: (model: ModelName, featureSet: FeatureSetId, splitStrategy: SplitStrategy) =>
    apiRequest<LeakageLabResult>(
      `/api/leakage-lab?model=${encodeURIComponent(model)}&featureSet=${encodeURIComponent(
        featureSet
      )}&splitStrategy=${encodeURIComponent(splitStrategy)}`
    ),

  getLeakageMatrix: () => apiRequest<{ cells: LeakageMatrixCell[] }>('/api/leakage-lab/matrix'),

  auditDataset: (
    wavelengths: number[],
    rows: Array<{ plantId: string; scanDate: string; label: string; reflectance: number[] }>
  ) =>
    apiRequest<DatasetAuditReport>('/api/audit-dataset', {
      method: 'POST',
      body: JSON.stringify({ wavelengths, rows }),
    }),

  getDemoSamples: () => apiRequest<{ samples: DemoSample[] }>('/api/demo/samples'),

  predictDemoSpectrum: (wavelengths: number[], reflectance: number[]) =>
    apiRequest<PredictionResult>('/api/demo/predict', {
      method: 'POST',
      body: JSON.stringify({ wavelengths, reflectance }),
    }),

  getModelCard: () => apiRequest<ModelCardData>('/api/model-card'),

  trackEvent: (event: string) => {
    void fetch('/api/analytics/event', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ event }),
    }).catch(() => {});
  },

  downloadSampleCsv: () => {
    const a = document.createElement('a');
    a.href = '/api/demo/sample-csv';
    a.download = 'terraspectra_sample_10band_cohort.csv';
    document.body.appendChild(a);
    a.click();
    a.remove();
  },

  submitPilotRequest: (payload: {
    fullName: string;
    email: string;
    organization: string;
    roleType: string;
    engagementType: string;
    notes: string;
  }) =>
    apiRequest<{ id: number; message: string }>('/api/pilot-requests', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  getAuthStatus: () =>
    apiRequest<{
      adminClaimed: boolean;
      envAdminPasscodeConfigured: boolean;
      session: SessionInfo | null;
    }>('/api/auth/status'),

  login: async (email: string, password: string) => {
    const res = await apiRequest<{ token: string; session: SessionInfo }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    });
    setAuthToken(res.token);
    return res.session;
  },

  register: async (payload: {
    name: string;
    email: string;
    password: string;
    organization: string;
  }) => {
    const res = await apiRequest<{ token: string; session: SessionInfo }>('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    setAuthToken(res.token);
    return res.session;
  },

  claimAdmin: async (payload: { name: string; email: string; password: string }) => {
    const res = await apiRequest<{ token: string; session: SessionInfo }>('/api/auth/claim-admin', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    setAuthToken(res.token);
    return res.session;
  },

  logout: async () => {
    try {
      await apiRequest<{ ok: boolean }>('/api/auth/logout', { method: 'POST' });
    } finally {
      setAuthToken(null);
    }
  },

  getTrials: () => apiRequest<{ trials: TrialRecord[] }>('/api/trials'),

  uploadTrial: (payload: {
    trialName: string;
    description: string;
    consentAgreed: boolean;
    retentionDays: number;
    retrainingOptIn: boolean;
    isSynthetic: boolean;
    wavelengths: number[];
    rows: Array<{
      plantId: string;
      genotype: string;
      treatment: string;
      scanDate: string;
      reflectance: number[];
    }>;
  }) =>
    apiRequest<{
      trialId: number;
      plantCount: number;
      scanCount: number;
      validationSummary: {
        missingValuesSanitized: number;
        outOfBoundsSanitized: number;
        duplicatesRemoved: number;
        oodFlaggedCount: number;
      };
    }>('/api/trials/upload', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  updateTrialConsent: (trialId: number, retentionDays: number, retrainingOptIn: boolean) =>
    apiRequest<{ ok: boolean }>(`/api/trials/${trialId}/consent`, {
      method: 'PATCH',
      body: JSON.stringify({ retentionDays, retrainingOptIn }),
    }),

  deleteTrial: (trialId: number) =>
    apiRequest<{ ok: boolean }>(`/api/trials/${trialId}`, { method: 'DELETE' }),

  getTrialScans: (
    trialId: number,
    filters?: { plantId?: string; treatment?: string; genotype?: string; scanDate?: string }
  ) => {
    const params = new URLSearchParams();
    if (filters?.plantId) params.set('plantId', filters.plantId);
    if (filters?.treatment) params.set('treatment', filters.treatment);
    if (filters?.genotype) params.set('genotype', filters.genotype);
    if (filters?.scanDate) params.set('scanDate', filters.scanDate);
    const qs = params.toString();
    return apiRequest<{ trial: TrialRecord; scans: TrialScanRecord[] }>(
      `/api/trials/${trialId}/scans${qs ? `?${qs}` : ''}`
    );
  },

  getPlantForecast: (
    trialId: number,
    plantId: string,
    ablation: 'full_lag' | 'ndvi_lag_only' = 'full_lag'
  ) =>
    apiRequest<ForecastResponse>(
      `/api/trials/${trialId}/plants/${encodeURIComponent(plantId)}/forecast?ablation=${ablation}`
    ),

  getEarlyDetection: (trialId: number) =>
    apiRequest<EarlyDetectionCohortResponse>(`/api/trials/${trialId}/early-detection`),

  batchScoreTrial: (trialId: number) =>
    apiRequest<{
      totalScans: number;
      stressedCount: number;
      healthyCount: number;
      ambiguousCount: number;
      oodCount: number;
    }>(`/api/trials/${trialId}/batch-score`, { method: 'POST' }),

  downloadCsvExport: async (trialId: number) => {
    const headers = new Headers();
    if (inMemoryToken) {
      headers.set('Authorization', `Bearer ${inMemoryToken}`);
    }
    const res = await fetch(`/api/trials/${trialId}/export-csv`, { headers });
    if (!res.ok) throw new Error('Failed to export CSV report.');
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `terraspectra_trial_${trialId}_scored.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  },

  getAuditLogs: () =>
    apiRequest<{
      logs: Array<{
        id: number;
        tenant_id: number | null;
        user_id: number | null;
        action: string;
        resource: string;
        details_json: string;
        created_at: string;
        user_email: string | null;
        tenant_name: string | null;
      }>;
    }>('/api/audit-logs'),

  getAdminOverview: () =>
    apiRequest<{
      tenants: Array<{ id: number; name: string; plan: string; created_at: string }>;
      users: Array<{
        id: number;
        tenant_id: number;
        email: string;
        name: string;
        role: string;
        created_at: string;
        tenant_name: string;
      }>;
      trials: Array<{
        id: number;
        name: string;
        sensor_type: string;
        plant_count: number;
        scan_count: number;
        retention_days: number;
        retraining_opt_in: number;
        is_synthetic: number;
        created_at: string;
        tenant_name: string;
      }>;
      pilotRequests: Array<{
        id: number;
        full_name: string;
        email: string;
        organization: string;
        role_type: string;
        engagement_type: string;
        notes: string;
        status: string;
        created_at: string;
      }>;
      modelVersions: Array<{
        version: string;
        artifact: string;
        groupedF1: number | null;
        forecastK3Mae: number | null;
        status: string;
      }>;
      analyticsSummary?: AnalyticsSummaryItem[];
    }>('/api/admin/overview'),

  updatePilotStatus: (id: number, status: string) =>
    apiRequest<{ ok: boolean }>(`/api/admin/pilot-requests/${id}`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    }),

  auditTrial: (trialId: number) =>
    apiRequest<DatasetAuditReport>(`/api/trials/${trialId}/audit`),

  getTrialAlerts: (trialId: number) =>
    apiRequest<{ rule: AlertRuleConfig; triggeredAlerts: TriggeredAlertItem[] }>(
      `/api/trials/${trialId}/alerts`
    ),

  saveTrialAlerts: (trialId: number, payload: Omit<AlertRuleConfig, 'trialId'>) =>
    apiRequest<{ ok: boolean; rule: AlertRuleConfig }>(`/api/trials/${trialId}/alerts`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  getApiKeys: () => apiRequest<{ keys: ApiKeyRecord[] }>('/api/api-keys'),

  createApiKey: (label: string) =>
    apiRequest<{
      id: number;
      label: string;
      keyPrefix: string;
      rawKey: string;
      createdAt: string;
    }>('/api/api-keys', {
      method: 'POST',
      body: JSON.stringify({ label }),
    }),

  revokeApiKey: (id: number) =>
    apiRequest<{ ok: boolean }>(`/api/api-keys/${id}`, { method: 'DELETE' }),
};
