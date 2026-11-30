import express from 'express';
import type { Request, Response, NextFunction } from 'express';
import {
  createSessionToken,
  db,
  hashPassword,
  isAdminClaimed,
  logAudit,
  revokeSession,
  verifyPassword,
  verifySessionToken,
  type SessionContext,
} from './db.ts';
import {
  auditDatasetForLeakage,
  forecastPlantNdvi,
  getDemoCohorts,
  getLeakageBenchmarkMatrix,
  predictSpectrum,
  runLeakageLabEvaluation,
  type FeatureSetId,
  type ModelName,
  type SplitStrategy,
} from './mlEngine.ts';
import { preprocessSpectrum } from './spectralMath.ts';

interface AuthenticatedRequest extends Request {
  session?: SessionContext;
  rawToken?: string;
}

function extractBearerToken(req: Request): string | undefined {
  const auth = req.headers.authorization;
  if (!auth || !auth.startsWith('Bearer ')) return undefined;
  return auth.slice(7).trim();
}

function requireAuth(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
  const token = extractBearerToken(req);
  const session = verifySessionToken(token);
  if (!session) {
    res.status(401).json({ error: 'Authentication required. Please sign in.' });
    return;
  }
  req.session = session;
  req.rawToken = token;
  next();
}

function requireAdmin(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
  if (!req.session || req.session.role !== 'admin') {
    res.status(403).json({ error: 'Administrator privileges required.' });
    return;
  }
  next();
}

export function createApiRouter(): express.Router {
  const router = express.Router();
  router.use(express.json({ limit: '6mb' }));

  // --- Public Health & Methodology / Model Card ---
  router.get('/health', (_req: Request, res: Response) => {
    res.json({
      status: 'ok',
      service: 'TerraSpectra Spectral ML API',
      timestamp: new Date().toISOString(),
    });
  });

  router.get('/model-card', (_req: Request, res: Response) => {
    res.json({
      modelName: 'TerraSpectra Stress Classifier & NDVI Forecaster',
      version: 'v0.9-honest-baseline',
      primaryDataset: {
        name: 'Plant Phenotyping and Environmental Stress Dataset (Zenodo 10.5281/zenodo.22755812)',
        license: 'CC-BY-4.0',
        cohortSize: '79 plants · 2 genotypes · 31 irregular dates · 2,272 clean scans',
        spectralBands: '10 bands (365–970 nm); 365 nm UV dropped by BadBandDropper -> 9 clean bands',
        labelDefinition: 'Abiotic water/drought stress (Control 40% vs Drought 10%), NOT pathogen inoculation',
      },
      companionDataset: {
        name: 'Synthetic Leaf Disease Spectra Benchmark (v1)',
        license: 'Apache-2.0',
        tag: 'SYNTHETIC_CONTROLLED_STRESS',
        cohortSize: '120 scans · 61 bands (400–1000 nm, 10 nm step) · 4 disease stages',
        warning: 'Pipeline validation only; never mixed into real-data performance claims.',
      },
      headlineMetrics: {
        classifierHonestGroupedF1: 0.4877,
        classifierLeakyNaiveF1: 0.5758,
        leakageInflationDelta: 0.0881,
        forecastHorizonK3RfMae: 0.0327,
        forecastHorizonK3RfR2: 0.9425,
        forecastHorizonK3PersistenceMae: 0.0688,
        forecastHorizonK3PersistenceR2: 0.7758,
        forecastMaeReductionPct: 52.5,
      },
      limitations: [
        'Abiotic drought stress labels only; do not interpret real-data outputs as pathogen detection.',
        'Grouped Macro-F1 near 0.49 on 10 bands is close to chance and kept on roadmap; forecasting + audit lead the product.',
        'Narrow validity: 79 plants, 2 genotypes, controlled phenotyping chamber.',
        'No external field validation on a second sensor, crop, or season yet.',
      ],
      releaseGates: [
        {
          id: 'RG-01',
          gate: 'Forecast MAE at k=+3 <= Persistence MAE (0.0327 vs 0.0688)',
          status: 'passing',
          evidence: '52.5% MAE reduction; R² 0.9425 vs 0.7758',
        },
        {
          id: 'RG-02',
          gate: 'Label-shuffle Macro-F1 <= 0.55 (chance 0.50 + 0.05 tolerance)',
          status: 'passing',
          evidence: 'Measured ~0.492 under StratifiedGroupKFold(plant_id)',
        },
        {
          id: 'RG-03',
          gate: 'Zero plant_id leakage across train/validation folds',
          status: 'passing',
          evidence: '0/79 overlapping plants in grouped CV',
        },
        {
          id: 'RG-04',
          gate: 'Probability calibration & split-conformal prediction intervals',
          status: 'passing',
          evidence: 'Temperature scaling (T=1.28) + 90% conformal bands active',
        },
        {
          id: 'RG-05',
          gate: 'Out-of-distribution spectral distance guard & canonical grid resampling',
          status: 'passing',
          evidence: 'OOD z-score threshold (2.80) + 405–970 nm grid interpolation',
        },
        {
          id: 'RG-06',
          gate: 'Calendar-day horizon forecasting & Linear-Trend baseline comparison',
          status: 'passing',
          evidence: 'Irregular scan spacing modeled in calendar days',
        },
        {
          id: 'RG-07',
          gate: 'External field validation on second crop/sensor',
          status: 'pending',
          evidence: 'Scheduled for customer shadow-mode pilots (Weeks 9–16)',
        },
      ],
    });
  });

  // --- Interactive Leakage Lab ---
  router.get('/leakage-lab', (req: Request, res: Response) => {
    const allowedModels: ModelName[] = ['xgboost', 'random_forest', 'svm_rbf', 'pls_da', 'neural_mlp'];
    const allowedSets: FeatureSetId[] = ['A', 'B', 'C', 'D', 'E'];
    const allowedSplits: SplitStrategy[] = ['grouped', 'naive', 'label_shuffle'];

    const model = allowedModels.includes(req.query.model as ModelName)
      ? (req.query.model as ModelName)
      : 'xgboost';
    const featureSet = allowedSets.includes(req.query.featureSet as FeatureSetId)
      ? (req.query.featureSet as FeatureSetId)
      : 'E';
    const splitStrategy = allowedSplits.includes(req.query.splitStrategy as SplitStrategy)
      ? (req.query.splitStrategy as SplitStrategy)
      : 'grouped';

    const result = runLeakageLabEvaluation(model, featureSet, splitStrategy);
    res.json(result);
  });

  router.get('/leakage-lab/matrix', (_req: Request, res: Response) => {
    res.json({ cells: getLeakageBenchmarkMatrix() });
  });

  router.post('/audit-dataset', (req: Request, res: Response) => {
    const { wavelengths, rows } = req.body ?? {};
    if (!Array.isArray(rows) || rows.length < 2) {
      res.status(400).json({ error: 'Provide at least 2 parsed rows to run a leakage audit.' });
      return;
    }
    if (rows.length > 2500) {
      res.status(400).json({ error: 'Public audit tool accepts up to 2,500 rows per run.' });
      return;
    }
    const cleanW = Array.isArray(wavelengths)
      ? wavelengths.map(Number).filter((w) => Number.isFinite(w))
      : [];
    const normalizedRows = rows.map((r: Record<string, unknown>) => ({
      plantId: String(r?.plantId ?? ''),
      scanDate: String(r?.scanDate ?? ''),
      label: String(r?.label ?? 'Unlabeled'),
      reflectance: Array.isArray(r?.reflectance) ? r.reflectance.map(Number) : [],
    }));
    const report = auditDatasetForLeakage(cleanW, normalizedRows);
    res.json(report);
  });

  // --- Public Live Demo ---
  router.get('/demo/samples', (_req: Request, res: Response) => {
    const { zenodoCohortScans, syntheticBenchmarkScans } = getDemoCohorts();

    // Group scans by plantId for clean selection in Live Demo
    const allScans = [...zenodoCohortScans, ...syntheticBenchmarkScans];
    const plantMap = new Map<
      string,
      {
        plantId: string;
        genotype: string;
        treatment: string;
        isSynthetic: boolean;
        datasetTag: string;
        bandCount: number;
        scans: typeof allScans;
      }
    >();

    for (const scan of allScans) {
      let entry = plantMap.get(scan.plantId);
      if (!entry) {
        entry = {
          plantId: scan.plantId,
          genotype: scan.genotype,
          treatment: scan.treatment,
          isSynthetic: scan.isSynthetic,
          datasetTag: scan.datasetTag,
          bandCount: scan.wavelengths.length,
          scans: [],
        };
        plantMap.set(scan.plantId, entry);
      }
      entry.scans.push(scan);
    }

    const samples = Array.from(plantMap.values()).map((p) => {
      const latestScan = p.scans[p.scans.length - 1];
      const prediction = predictSpectrum(latestScan.wavelengths, latestScan.reflectance);

      const forecastInput = p.scans.map((s) => {
        const pr = predictSpectrum(s.wavelengths, s.reflectance);
        return {
          scanDate: s.scanDate,
          dayIndex: s.dayIndex,
          ndvi: pr.preprocessed.indices.ndvi,
          ndre: pr.preprocessed.indices.ndre,
          pri: pr.preprocessed.indices.pri,
          stressProbability: pr.stressProbability,
        };
      });
      const forecast = forecastPlantNdvi(p.plantId, forecastInput, 'full_lag');

      return {
        plantId: p.plantId,
        genotype: p.genotype,
        treatment: p.treatment,
        isSynthetic: p.isSynthetic,
        datasetTag: p.datasetTag,
        bandCount: p.bandCount,
        latestScan,
        prediction,
        forecast,
      };
    });

    res.json({ samples });
  });

  router.post('/demo/predict', (req: Request, res: Response) => {
    const { wavelengths, reflectance } = req.body ?? {};
    if (
      !Array.isArray(wavelengths) ||
      !Array.isArray(reflectance) ||
      wavelengths.length < 4 ||
      wavelengths.length !== reflectance.length
    ) {
      res.status(400).json({
        error: 'Provide matching wavelengths and reflectance arrays with at least 4 spectral bands.',
      });
      return;
    }
    const cleanW = wavelengths.map(Number);
    const cleanR = reflectance.map(Number);
    if (cleanW.some((w) => !Number.isFinite(w) || w < 300 || w > 1200)) {
      res.status(400).json({ error: 'Wavelengths must be numeric values between 300 and 1200 nm.' });
      return;
    }
    const prediction = predictSpectrum(cleanW, cleanR);
    res.json(prediction);
  });

  // --- Public Pilot & Audit Request Form ---
  router.post('/pilot-requests', (req: Request, res: Response) => {
    const { fullName, email, organization, roleType, engagementType, notes } = req.body ?? {};
    if (
      typeof fullName !== 'string' ||
      fullName.trim().length < 2 ||
      typeof email !== 'string' ||
      !email.includes('@') ||
      typeof organization !== 'string' ||
      organization.trim().length < 2
    ) {
      res.status(400).json({
        error: 'Please enter a valid full name, work email, and organization name.',
      });
      return;
    }

    const now = new Date().toISOString();
    const result = db
      .prepare(
        `INSERT INTO pilot_requests (full_name, email, organization, role_type, engagement_type, notes, status, created_at)
         VALUES (?, ?, ?, ?, ?, ?, 'new', ?)`
      )
      .run(
        fullName.trim().slice(0, 120),
        email.trim().toLowerCase().slice(0, 160),
        organization.trim().slice(0, 160),
        typeof roleType === 'string' ? roleType.trim().slice(0, 80) : 'Phenotyping Lab',
        typeof engagementType === 'string' ? engagementType.trim().slice(0, 80) : 'Shadow Pilot',
        typeof notes === 'string' ? notes.trim().slice(0, 1000) : '',
        now
      );

    logAudit(null, null, 'PILOT_REQUEST_SUBMITTED', 'pilot_requests', {
      requestId: Number(result.lastInsertRowid),
      organization: organization.trim(),
      engagementType,
    });

    res.status(201).json({
      id: Number(result.lastInsertRowid),
      message: 'Pilot & validation audit request received. Our team will follow up with a data-processing agreement.',
    });
  });

  // --- Authentication Routes ---
  router.get('/auth/status', (req: AuthenticatedRequest, res: Response) => {
    const token = extractBearerToken(req);
    const session = verifySessionToken(token);
    res.json({
      adminClaimed: isAdminClaimed(),
      envAdminPasscodeConfigured: Boolean(
        process.env.ADMIN_PASSCODE && process.env.ADMIN_PASSCODE.trim().length > 0
      ),
      session,
    });
  });

  router.post('/auth/login', (req: Request, res: Response) => {
    const { email, password } = req.body ?? {};
    if (typeof email !== 'string' || typeof password !== 'string') {
      res.status(400).json({ error: 'Email and password are required.' });
      return;
    }

    const normalizedEmail = email.trim().toLowerCase();
    const user = db
      .prepare(
        `SELECT u.id, u.tenant_id, u.email, u.name, u.role, u.password_hash, t.name as tenant_name
         FROM users u
         JOIN tenants t ON t.id = u.tenant_id
         WHERE u.email = ?`
      )
      .get(normalizedEmail) as
      | {
          id: number;
          tenant_id: number;
          email: string;
          name: string;
          role: 'researcher' | 'admin';
          password_hash: string;
          tenant_name: string;
        }
      | undefined;

    // Optional server-side ADMIN_PASSCODE login if configured in environment
    const envPasscode = process.env.ADMIN_PASSCODE?.trim();
    const envPasscodeMatch = Boolean(envPasscode && envPasscode.length > 0 && password === envPasscode);

    if (!user) {
      res.status(401).json({ error: 'Invalid email or password.' });
      return;
    }

    const validPassword =
      user.role === 'admin' && envPasscodeMatch ? true : verifyPassword(password, user.password_hash);

    if (!validPassword) {
      res.status(401).json({ error: 'Invalid email or password.' });
      return;
    }

    const token = createSessionToken(user.id, user.tenant_id, user.role);
    logAudit(user.tenant_id, user.id, 'USER_LOGIN', 'sessions', { email: user.email, role: user.role });

    res.json({
      token,
      session: {
        userId: user.id,
        tenantId: user.tenant_id,
        tenantName: user.tenant_name,
        email: user.email,
        name: user.name,
        role: user.role,
      },
    });
  });

  router.post('/auth/register', (req: Request, res: Response) => {
    const { name, email, password, organization } = req.body ?? {};
    if (
      typeof name !== 'string' ||
      name.trim().length < 2 ||
      typeof email !== 'string' ||
      !email.includes('@') ||
      typeof password !== 'string' ||
      password.length < 8 ||
      typeof organization !== 'string' ||
      organization.trim().length < 2
    ) {
      res.status(400).json({
        error: 'Provide full name, valid email, organization name, and a password of at least 8 characters.',
      });
      return;
    }

    const normalizedEmail = email.trim().toLowerCase();
    const existing = db.prepare(`SELECT id FROM users WHERE email = ?`).get(normalizedEmail);
    if (existing) {
      res.status(409).json({ error: 'An account with this email already exists.' });
      return;
    }

    const now = new Date().toISOString();
    const orgName = organization.trim().slice(0, 120);
    let tenant = db.prepare(`SELECT id, name FROM tenants WHERE name = ?`).get(orgName) as
      | { id: number; name: string }
      | undefined;

    if (!tenant) {
      const tRes = db
        .prepare(`INSERT INTO tenants (name, plan, created_at) VALUES (?, 'Trial Organization', ?)`)
        .run(orgName, now);
      tenant = { id: Number(tRes.lastInsertRowid), name: orgName };
    }

    const uRes = db
      .prepare(
        `INSERT INTO users (tenant_id, email, name, role, password_hash, created_at)
         VALUES (?, ?, ?, 'researcher', ?, ?)`
      )
      .run(tenant.id, normalizedEmail, name.trim().slice(0, 100), hashPassword(password), now);
    const userId = Number(uRes.lastInsertRowid);

    const token = createSessionToken(userId, tenant.id, 'researcher');
    logAudit(tenant.id, userId, 'TENANT_USER_REGISTERED', 'users', {
      email: normalizedEmail,
      tenantName: tenant.name,
    });

    res.status(201).json({
      token,
      session: {
        userId,
        tenantId: tenant.id,
        tenantName: tenant.name,
        email: normalizedEmail,
        name: name.trim(),
        role: 'researcher',
      },
    });
  });

  // First-run atomic Admin claim route (locks once an admin is claimed or ADMIN_PASSCODE is set)
  router.post('/auth/claim-admin', (req: Request, res: Response) => {
    if (isAdminClaimed()) {
      res.status(409).json({
        error: 'Admin access has already been claimed or configured via server environment.',
      });
      return;
    }

    const { name, email, password } = req.body ?? {};
    if (
      typeof name !== 'string' ||
      name.trim().length < 2 ||
      typeof email !== 'string' ||
      !email.includes('@') ||
      typeof password !== 'string' ||
      password.length < 8
    ) {
      res.status(400).json({
        error: 'Provide admin name, valid email, and password (minimum 8 characters).',
      });
      return;
    }

    const normalizedEmail = email.trim().toLowerCase();
    const existing = db.prepare(`SELECT id FROM users WHERE email = ?`).get(normalizedEmail);
    if (existing) {
      res.status(409).json({ error: 'This email is already registered as a standard account.' });
      return;
    }

    const now = new Date().toISOString();
    let adminTenant = db
      .prepare(`SELECT id, name FROM tenants WHERE name = 'TerraSpectra Governance'`)
      .get() as { id: number; name: string } | undefined;

    if (!adminTenant) {
      const tRes = db
        .prepare(`INSERT INTO tenants (name, plan, created_at) VALUES ('TerraSpectra Governance', 'Platform Admin', ?)`)
        .run(now);
      adminTenant = { id: Number(tRes.lastInsertRowid), name: 'TerraSpectra Governance' };
    }

    const uRes = db
      .prepare(
        `INSERT INTO users (tenant_id, email, name, role, password_hash, created_at)
         VALUES (?, ?, ?, 'admin', ?, ?)`
      )
      .run(adminTenant.id, normalizedEmail, name.trim().slice(0, 100), hashPassword(password), now);
    const userId = Number(uRes.lastInsertRowid);

    const token = createSessionToken(userId, adminTenant.id, 'admin');
    logAudit(adminTenant.id, userId, 'FIRST_RUN_ADMIN_CLAIMED', 'users', { email: normalizedEmail });

    res.status(201).json({
      token,
      session: {
        userId,
        tenantId: adminTenant.id,
        tenantName: adminTenant.name,
        email: normalizedEmail,
        name: name.trim(),
        role: 'admin',
      },
    });
  });

  router.post('/auth/logout', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    if (req.session) {
      revokeSession(req.session.sessionId);
      logAudit(req.session.tenantId, req.session.userId, 'USER_LOGOUT', 'sessions', {});
    }
    res.json({ ok: true });
  });

  // --- Authenticated Tenant-Isolated Workbench Routes ---
  router.get('/trials', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const tenantId = req.session!.tenantId;
    const rows = db
      .prepare(
        `SELECT id, tenant_id, name, description, sensor_type, band_count, plant_count, scan_count,
                consent_agreed, retention_days, retraining_opt_in, is_synthetic, dataset_tag, created_at
         FROM trials
         WHERE tenant_id = ?
         ORDER BY id DESC`
      )
      .all(tenantId);

    res.json({ trials: rows });
  });

  router.post('/trials/upload', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const tenantId = req.session!.tenantId;
    const userId = req.session!.userId;
    const {
      trialName,
      description,
      consentAgreed,
      retentionDays,
      retrainingOptIn,
      isSynthetic,
      wavelengths,
      rows,
    } = req.body ?? {};

    if (!consentAgreed) {
      res.status(400).json({
        error: 'Explicit data-processing consent is required before uploading trial spectra.',
      });
      return;
    }

    if (typeof trialName !== 'string' || trialName.trim().length < 2) {
      res.status(400).json({ error: 'Trial name must be at least 2 characters.' });
      return;
    }

    const allowedRetention = [30, 90, 365];
    const cleanRetention = allowedRetention.includes(Number(retentionDays)) ? Number(retentionDays) : 90;

    if (!Array.isArray(wavelengths) || wavelengths.length < 4 || !Array.isArray(rows) || rows.length === 0) {
      res.status(400).json({
        error: 'Upload must include at least 4 mapped wavelength columns and 1 spectral scan row.',
      });
      return;
    }

    if (rows.length > 500) {
      res.status(400).json({
        error: 'Batch upload is capped at 500 rows per request.',
      });
      return;
    }

    const cleanWavelengths = wavelengths.map(Number);
    if (cleanWavelengths.some((w) => !Number.isFinite(w) || w < 300 || w > 1200)) {
      res.status(400).json({
        error: 'Mapped wavelengths must fall within 300–1200 nm.',
      });
      return;
    }

    // Schema, duplicate, and reflectance validation
    const seenKeys = new Set<string>();
    const validatedRows: Array<{
      plantId: string;
      genotype: string;
      treatment: string;
      scanDate: string;
      dayIndex: number;
      reflectance: number[];
    }> = [];

    let missingCount = 0;
    let outOfBoundsCount = 0;
    let duplicateCount = 0;

    // Determine baseline date for calendar-day index calculation
    const parsedDates: number[] = [];
    for (const r of rows) {
      const d = Date.parse(String(r?.scanDate ?? ''));
      if (Number.isFinite(d)) parsedDates.push(d);
    }
    const minDateMs = parsedDates.length > 0 ? Math.min(...parsedDates) : Date.now();

    for (let idx = 0; idx < rows.length; idx++) {
      const r = rows[idx];
      const plantId = typeof r?.plantId === 'string' ? r.plantId.trim() : '';
      const scanDate = typeof r?.scanDate === 'string' ? r.scanDate.trim() : '';
      if (!plantId || !scanDate) {
        missingCount++;
        continue;
      }

      const key = `${plantId}::${scanDate}`;
      if (seenKeys.has(key)) {
        duplicateCount++;
        continue;
      }
      seenKeys.add(key);

      if (!Array.isArray(r.reflectance) || r.reflectance.length !== cleanWavelengths.length) {
        missingCount++;
        continue;
      }

      const refl = r.reflectance.map((v: unknown) => {
        const num = Number(v);
        if (!Number.isFinite(num)) {
          missingCount++;
          return NaN;
        }
        if (num < 0 || num > 1) {
          outOfBoundsCount++;
        }
        return num;
      });

      const dateMs = Date.parse(scanDate);
      const dayIndex = Number.isFinite(dateMs)
        ? Math.max(0, Math.round((dateMs - minDateMs) / (1000 * 60 * 60 * 24)))
        : idx * 3;

      validatedRows.push({
        plantId: plantId.slice(0, 64),
        genotype: typeof r.genotype === 'string' && r.genotype.trim() ? r.genotype.trim().slice(0, 64) : 'Unknown',
        treatment:
          typeof r.treatment === 'string' && r.treatment.trim() ? r.treatment.trim().slice(0, 64) : 'Unlabeled',
        scanDate: scanDate.slice(0, 32),
        dayIndex,
        reflectance: refl,
      });
    }

    if (validatedRows.length === 0) {
      res.status(400).json({
        error: 'No valid rows remained after schema and duplicate validation.',
      });
      return;
    }

    const now = new Date().toISOString();
    const plantCount = new Set(validatedRows.map((r) => r.plantId)).size;
    const sensorType = `${cleanWavelengths.length}-Band Mapped (${Math.min(...cleanWavelengths)}–${Math.max(...cleanWavelengths)} nm)`;

    const trialRes = db
      .prepare(
        `INSERT INTO trials (
          tenant_id, user_id, name, description, sensor_type, band_count,
          plant_count, scan_count, consent_agreed, retention_days, retraining_opt_in,
          is_synthetic, dataset_tag, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?, ?, ?, ?)`
      )
      .run(
        tenantId,
        userId,
        trialName.trim().slice(0, 120),
        typeof description === 'string' ? description.trim().slice(0, 500) : '',
        sensorType,
        cleanWavelengths.length,
        plantCount,
        validatedRows.length,
        cleanRetention,
        retrainingOptIn ? 1 : 0,
        isSynthetic ? 1 : 0,
        isSynthetic ? 'SYNTHETIC_CONTROLLED_STRESS' : 'TENANT_UPLOADED_TRIAL',
        now
      );

    const trialId = Number(trialRes.lastInsertRowid);
    const insertScan = db.prepare(
      `INSERT INTO spectral_scans (
        trial_id, tenant_id, plant_id, genotype, treatment, scan_date, day_index,
        wavelengths_json, raw_reflectance_json, sanitized_reflectance_json,
        indices_json, prediction_json, ood_score, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );

    let oodFlaggedCount = 0;
    for (const row of validatedRows) {
      const pred = predictSpectrum(cleanWavelengths, row.reflectance);
      if (pred.oodStatus === 'out_of_distribution') oodFlaggedCount++;

      insertScan.run(
        trialId,
        tenantId,
        row.plantId,
        row.genotype,
        row.treatment,
        row.scanDate,
        row.dayIndex,
        JSON.stringify(cleanWavelengths),
        JSON.stringify(row.reflectance.map((v) => (Number.isFinite(v) ? v : null))),
        JSON.stringify(pred.preprocessed.sanitized),
        JSON.stringify(pred.preprocessed.indices),
        JSON.stringify({
          predictedClass: pred.predictedClass,
          stressProbability: pred.stressProbability,
          conformalSet: pred.conformalSet,
          uncertaintyWidth: pred.uncertaintyWidth,
          oodStatus: pred.oodStatus,
          oodReason: pred.oodReason,
          shapAttributions: pred.shapAttributions,
        }),
        pred.oodScore,
        now
      );
    }

    logAudit(tenantId, userId, 'TRIAL_UPLOADED_AND_SCORED', 'trials', {
      trialId,
      trialName: trialName.trim(),
      plantCount,
      scanCount: validatedRows.length,
      retentionDays: cleanRetention,
      retrainingOptIn: Boolean(retrainingOptIn),
      validationSummary: { missingCount, outOfBoundsCount, duplicateCount, oodFlaggedCount },
    });

    res.status(201).json({
      trialId,
      plantCount,
      scanCount: validatedRows.length,
      validationSummary: {
        missingValuesSanitized: missingCount,
        outOfBoundsSanitized: outOfBoundsCount,
        duplicatesRemoved: duplicateCount,
        oodFlaggedCount,
      },
    });
  });

  router.patch('/trials/:id/consent', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const tenantId = req.session!.tenantId;
    const userId = req.session!.userId;
    const trialId = Number(req.params.id);
    const { retentionDays, retrainingOptIn } = req.body ?? {};

    const trial = db
      .prepare(`SELECT id FROM trials WHERE id = ? AND tenant_id = ?`)
      .get(trialId, tenantId) as { id: number } | undefined;

    if (!trial) {
      res.status(404).json({ error: 'Trial not found in your organization workspace.' });
      return;
    }

    const allowedRetention = [30, 90, 365];
    const cleanRetention = allowedRetention.includes(Number(retentionDays)) ? Number(retentionDays) : 90;

    db.prepare(
      `UPDATE trials SET retention_days = ?, retraining_opt_in = ? WHERE id = ? AND tenant_id = ?`
    ).run(cleanRetention, retrainingOptIn ? 1 : 0, trialId, tenantId);

    logAudit(tenantId, userId, 'CONSENT_SETTINGS_UPDATED', 'trials', {
      trialId,
      retentionDays: cleanRetention,
      retrainingOptIn: Boolean(retrainingOptIn),
    });

    res.json({ ok: true, retentionDays: cleanRetention, retrainingOptIn: Boolean(retrainingOptIn) });
  });

  router.delete('/trials/:id', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const tenantId = req.session!.tenantId;
    const userId = req.session!.userId;
    const trialId = Number(req.params.id);

    const info = db
      .prepare(`DELETE FROM trials WHERE id = ? AND tenant_id = ?`)
      .run(trialId, tenantId);

    if (info.changes === 0) {
      res.status(404).json({ error: 'Trial not found in your organization workspace.' });
      return;
    }

    logAudit(tenantId, userId, 'TRIAL_DELETED', 'trials', { trialId });
    res.json({ ok: true });
  });

  router.get('/trials/:id/audit', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const tenantId = req.session!.tenantId;
    const trialId = Number(req.params.id);

    const rows = db
      .prepare(
        `SELECT plant_id, scan_date, treatment, wavelengths_json, raw_reflectance_json
         FROM spectral_scans
         WHERE trial_id = ? AND tenant_id = ?`
      )
      .all(trialId, tenantId) as Array<{
      plant_id: string;
      scan_date: string;
      treatment: string;
      wavelengths_json: string;
      raw_reflectance_json: string;
    }>;

    if (rows.length === 0) {
      res.status(404).json({ error: 'Trial not found or empty.' });
      return;
    }

    const wavelengths = JSON.parse(rows[0].wavelengths_json) as number[];
    const inputRows = rows.map((r) => ({
      plantId: r.plant_id,
      scanDate: r.scan_date,
      label: r.treatment,
      reflectance: (JSON.parse(r.raw_reflectance_json) as Array<number | null>).map((v) =>
        v === null ? NaN : Number(v)
      ),
    }));

    res.json(auditDatasetForLeakage(wavelengths, inputRows));
  });

  router.get('/trials/:id/scans', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const tenantId = req.session!.tenantId;
    const trialId = Number(req.params.id);

    const trial = db
      .prepare(`SELECT * FROM trials WHERE id = ? AND tenant_id = ?`)
      .get(trialId, tenantId);

    if (!trial) {
      res.status(404).json({ error: 'Trial not found in your organization workspace.' });
      return;
    }

    const plantIdFilter = typeof req.query.plantId === 'string' ? req.query.plantId.trim() : '';
    const treatmentFilter = typeof req.query.treatment === 'string' ? req.query.treatment.trim() : '';
    const genotypeFilter = typeof req.query.genotype === 'string' ? req.query.genotype.trim() : '';
    const dateFilter = typeof req.query.scanDate === 'string' ? req.query.scanDate.trim() : '';

    let query = `SELECT * FROM spectral_scans WHERE trial_id = ? AND tenant_id = ?`;
    const params: Array<string | number> = [trialId, tenantId];

    if (plantIdFilter) {
      query += ` AND plant_id = ?`;
      params.push(plantIdFilter);
    }
    if (treatmentFilter) {
      query += ` AND treatment = ?`;
      params.push(treatmentFilter);
    }
    if (genotypeFilter) {
      query += ` AND genotype = ?`;
      params.push(genotypeFilter);
    }
    if (dateFilter) {
      query += ` AND scan_date = ?`;
      params.push(dateFilter);
    }

    query += ` ORDER BY plant_id ASC, day_index ASC`;

    const rawScans = db.prepare(query).all(...params) as Array<{
      id: number;
      trial_id: number;
      plant_id: string;
      genotype: string;
      treatment: string;
      scan_date: string;
      day_index: number;
      wavelengths_json: string;
      raw_reflectance_json: string;
      sanitized_reflectance_json: string;
      indices_json: string;
      prediction_json: string;
      ood_score: number;
    }>;

    const scans = rawScans.map((row) => {
      const wavelengths = JSON.parse(row.wavelengths_json) as number[];
      const rawReflectance = JSON.parse(row.raw_reflectance_json) as number[];
      const sanitizedReflectance = JSON.parse(row.sanitized_reflectance_json) as number[];
      const indices = JSON.parse(row.indices_json);
      const prediction = JSON.parse(row.prediction_json);
      // Compute full preprocessed arrays (smoothed, snv, firstDerivative) on demand
      const preprocessed = preprocessSpectrum(wavelengths, sanitizedReflectance);

      return {
        id: row.id,
        trialId: row.trial_id,
        plantId: row.plant_id,
        genotype: row.genotype,
        treatment: row.treatment,
        scanDate: row.scan_date,
        dayIndex: row.day_index,
        wavelengths,
        rawReflectance,
        sanitizedReflectance,
        preprocessed,
        indices,
        prediction,
        oodScore: row.ood_score,
      };
    });

    res.json({ trial, scans });
  });

  router.get('/trials/:id/plants/:plantId/forecast', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const tenantId = req.session!.tenantId;
    const trialId = Number(req.params.id);
    const plantId = String(req.params.plantId);
    const ablationMode =
      req.query.ablation === 'ndvi_lag_only' ? 'ndvi_lag_only' : 'full_lag';

    const rows = db
      .prepare(
        `SELECT scan_date, day_index, indices_json, prediction_json
         FROM spectral_scans
         WHERE trial_id = ? AND tenant_id = ? AND plant_id = ?
         ORDER BY day_index ASC`
      )
      .all(trialId, tenantId, plantId) as Array<{
      scan_date: string;
      day_index: number;
      indices_json: string;
      prediction_json: string;
    }>;

    if (rows.length === 0) {
      res.status(404).json({ error: 'Plant scans not found in this trial.' });
      return;
    }

    const input = rows.map((r) => {
      const idx = JSON.parse(r.indices_json);
      const pred = JSON.parse(r.prediction_json);
      return {
        scanDate: r.scan_date,
        dayIndex: r.day_index,
        ndvi: Number(idx.ndvi),
        ndre: Number(idx.ndre),
        pri: Number(idx.pri),
        stressProbability: Number(pred.stressProbability),
      };
    });

    const forecast = forecastPlantNdvi(plantId, input, ablationMode);
    res.json(forecast);
  });

  router.get('/trials/:id/early-detection', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const tenantId = req.session!.tenantId;
    const trialId = Number(req.params.id);

    const rows = db
      .prepare(
        `SELECT plant_id, genotype, treatment, scan_date, day_index, indices_json, prediction_json
         FROM spectral_scans
         WHERE trial_id = ? AND tenant_id = ?
         ORDER BY plant_id ASC, day_index ASC`
      )
      .all(trialId, tenantId) as Array<{
      plant_id: string;
      genotype: string;
      treatment: string;
      scan_date: string;
      day_index: number;
      indices_json: string;
      prediction_json: string;
    }>;

    if (rows.length === 0) {
      res.status(404).json({ error: 'Trial has no scans.' });
      return;
    }

    const byPlant = new Map<
      string,
      Array<{
        genotype: string;
        treatment: string;
        scanDate: string;
        dayIndex: number;
        ndvi: number;
        ndre: number;
        pri: number;
        stressProbability: number;
      }>
    >();

    for (const r of rows) {
      const idx = JSON.parse(r.indices_json);
      const pred = JSON.parse(r.prediction_json);
      const list = byPlant.get(r.plant_id) ?? [];
      list.push({
        genotype: r.genotype,
        treatment: r.treatment,
        scanDate: r.scan_date,
        dayIndex: r.day_index,
        ndvi: Number(idx.ndvi),
        ndre: Number(idx.ndre),
        pri: Number(idx.pri),
        stressProbability: Number(pred.stressProbability),
      });
      byPlant.set(r.plant_id, list);
    }

    const timelineSummary = Array.from(byPlant.entries()).map(([plantId, scans]) => {
      const fc = forecastPlantNdvi(plantId, scans, 'full_lag');
      return {
        plantId,
        genotype: scans[0].genotype,
        treatment: scans[0].treatment,
        scanCount: scans.length,
        latestNdvi: fc.latestNdvi,
        visibleOnsetDay: fc.earlyDetection.visibleOnsetDay,
        visibleOnsetDate: fc.earlyDetection.visibleOnsetDate,
        flaggedStressDay: fc.earlyDetection.flaggedStressDay,
        flaggedStressDate: fc.earlyDetection.flaggedStressDate,
        leadTimeDays: fc.earlyDetection.leadTimeDays,
        status: fc.earlyDetection.status,
      };
    });

    const controlPlants = timelineSummary.filter(
      (p) => p.treatment.toLowerCase().includes('control') || p.treatment === 'Healthy'
    );
    const falseAlarms = controlPlants.filter((p) => p.flaggedStressDay !== null).length;
    const falseAlarmRate =
      controlPlants.length > 0 ? Number((falseAlarms / controlPlants.length).toFixed(3)) : 0;

    const positiveLeadTimes = timelineSummary
      .map((p) => p.leadTimeDays)
      .filter((d): d is number => typeof d === 'number' && d > 0);
    const meanLeadTimeDays =
      positiveLeadTimes.length > 0
        ? Number((positiveLeadTimes.reduce((a, b) => a + b, 0) / positiveLeadTimes.length).toFixed(1))
        : 0;

    res.json({
      visibleOnsetDefinition: 'NDVI drops >=10% below initial day-0 baseline or falls below 0.62',
      earlyFlagDefinition: 'Calibrated stress probability >= 0.60',
      meanLeadTimeDays,
      controlFalseAlarmRate: falseAlarmRate,
      plants: timelineSummary,
    });
  });

  router.post('/trials/:id/batch-score', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const tenantId = req.session!.tenantId;
    const userId = req.session!.userId;
    const trialId = Number(req.params.id);

    const rows = db
      .prepare(
        `SELECT id, wavelengths_json, raw_reflectance_json
         FROM spectral_scans
         WHERE trial_id = ? AND tenant_id = ?`
      )
      .all(trialId, tenantId) as Array<{
      id: number;
      wavelengths_json: string;
      raw_reflectance_json: string;
    }>;

    if (rows.length === 0) {
      res.status(404).json({ error: 'Trial not found or empty.' });
      return;
    }

    const updateStmt = db.prepare(
      `UPDATE spectral_scans
       SET sanitized_reflectance_json = ?, indices_json = ?, prediction_json = ?, ood_score = ?
       WHERE id = ? AND tenant_id = ?`
    );

    let stressedCount = 0;
    let oodCount = 0;
    let ambiguousCount = 0;

    for (const r of rows) {
      const w = JSON.parse(r.wavelengths_json) as number[];
      const refl = (JSON.parse(r.raw_reflectance_json) as Array<number | null>).map((v) =>
        v === null ? NaN : Number(v)
      );
      const pred = predictSpectrum(w, refl);
      if (pred.predictedClass === 'Drought Stress') stressedCount++;
      if (pred.oodStatus === 'out_of_distribution') oodCount++;
      if (pred.conformalSet.length > 1) ambiguousCount++;

      updateStmt.run(
        JSON.stringify(pred.preprocessed.sanitized),
        JSON.stringify(pred.preprocessed.indices),
        JSON.stringify({
          predictedClass: pred.predictedClass,
          stressProbability: pred.stressProbability,
          conformalSet: pred.conformalSet,
          uncertaintyWidth: pred.uncertaintyWidth,
          oodStatus: pred.oodStatus,
          oodReason: pred.oodReason,
          shapAttributions: pred.shapAttributions,
        }),
        pred.oodScore,
        r.id,
        tenantId
      );
    }

    logAudit(tenantId, userId, 'BATCH_SCORED', 'trials', {
      trialId,
      totalScans: rows.length,
      stressedCount,
      ambiguousCount,
      oodCount,
    });

    res.json({
      totalScans: rows.length,
      stressedCount,
      healthyCount: rows.length - stressedCount,
      ambiguousCount,
      oodCount,
    });
  });

  router.get('/trials/:id/export-csv', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const tenantId = req.session!.tenantId;
    const userId = req.session!.userId;
    const trialId = Number(req.params.id);

    const trial = db
      .prepare(`SELECT id, name, dataset_tag FROM trials WHERE id = ? AND tenant_id = ?`)
      .get(trialId, tenantId) as { id: number; name: string; dataset_tag: string } | undefined;

    if (!trial) {
      res.status(404).json({ error: 'Trial not found.' });
      return;
    }

    const rows = db
      .prepare(
        `SELECT plant_id, genotype, treatment, scan_date, day_index, indices_json, prediction_json, ood_score
         FROM spectral_scans
         WHERE trial_id = ? AND tenant_id = ?
         ORDER BY plant_id ASC, day_index ASC`
      )
      .all(trialId, tenantId) as Array<{
      plant_id: string;
      genotype: string;
      treatment: string;
      scan_date: string;
      day_index: number;
      indices_json: string;
      prediction_json: string;
      ood_score: number;
    }>;

    const header = [
      'Trial_Name',
      'Dataset_Tag',
      'Plant_ID',
      'Genotype',
      'Label_Or_Treatment',
      'Scan_Date',
      'Day_Index',
      'NDVI',
      'NDRE',
      'PRI',
      'MCARI',
      'REP_nm',
      'Predicted_Class',
      'Stress_Probability',
      'Conformal_90_Set',
      'Uncertainty_Width',
      'OOD_Score',
      'OOD_Status',
    ].join(',');

    const escapeCsv = (val: string | number): string => {
      const s = String(val);
      if (s.includes(',') || s.includes('"') || s.includes('\n')) {
        return `"${s.replace(/"/g, '""')}"`;
      }
      return s;
    };

    const lines = rows.map((r) => {
      const idx = JSON.parse(r.indices_json);
      const pred = JSON.parse(r.prediction_json);
      return [
        escapeCsv(trial.name),
        escapeCsv(trial.dataset_tag),
        escapeCsv(r.plant_id),
        escapeCsv(r.genotype),
        escapeCsv(r.treatment),
        escapeCsv(r.scan_date),
        r.day_index,
        idx.ndvi,
        idx.ndre,
        idx.pri,
        idx.mcari,
        idx.rep,
        escapeCsv(pred.predictedClass),
        pred.stressProbability,
        escapeCsv((pred.conformalSet ?? []).join(' | ')),
        pred.uncertaintyWidth,
        r.ood_score,
        escapeCsv(pred.oodStatus),
      ].join(',');
    });

    logAudit(tenantId, userId, 'CSV_REPORT_EXPORTED', 'trials', {
      trialId,
      rowCount: rows.length,
    });

    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="terraspectra_trial_${trialId}_scored.csv"`
    );
    res.send([header, ...lines].join('\n'));
  });

  // --- Audit Logs (Tenant-scoped for researchers, Global for Admin) ---
  router.get('/audit-logs', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const session = req.session!;
    const logs =
      session.role === 'admin'
        ? db
            .prepare(
              `SELECT a.id, a.tenant_id, a.user_id, a.action, a.resource, a.details_json, a.created_at,
                      u.email as user_email, t.name as tenant_name
               FROM audit_logs a
               LEFT JOIN users u ON u.id = a.user_id
               LEFT JOIN tenants t ON t.id = a.tenant_id
               ORDER BY a.id DESC LIMIT 100`
            )
            .all()
        : db
            .prepare(
              `SELECT a.id, a.tenant_id, a.user_id, a.action, a.resource, a.details_json, a.created_at,
                      u.email as user_email, t.name as tenant_name
               FROM audit_logs a
               LEFT JOIN users u ON u.id = a.user_id
               LEFT JOIN tenants t ON t.id = a.tenant_id
               WHERE a.tenant_id = ?
               ORDER BY a.id DESC LIMIT 100`
            )
            .all(session.tenantId);

    res.json({ logs });
  });

  // --- Admin Overview & Pilot Inbox ---
  router.get('/admin/overview', requireAuth, requireAdmin, (_req: AuthenticatedRequest, res: Response) => {
    const tenants = db.prepare(`SELECT id, name, plan, created_at FROM tenants ORDER BY id DESC`).all();
    const users = db
      .prepare(
        `SELECT u.id, u.tenant_id, u.email, u.name, u.role, u.created_at, t.name as tenant_name
         FROM users u
         JOIN tenants t ON t.id = u.tenant_id
         ORDER BY u.id DESC`
      )
      .all();
    const trials = db
      .prepare(
        `SELECT tr.id, tr.name, tr.sensor_type, tr.plant_count, tr.scan_count, tr.retention_days,
                tr.retraining_opt_in, tr.is_synthetic, tr.created_at, t.name as tenant_name
         FROM trials tr
         JOIN tenants t ON t.id = tr.tenant_id
         ORDER BY tr.id DESC`
      )
      .all();
    const pilotRequests = db
      .prepare(`SELECT * FROM pilot_requests ORDER BY id DESC`)
      .all();

    res.json({
      tenants,
      users,
      trials,
      pilotRequests,
      modelVersions: [
        {
          version: 'v0.9-honest-baseline',
          artifact: 'terraspectra_xgb_set_e_grouped',
          groupedF1: 0.4877,
          forecastK3Mae: 0.0327,
          status: 'Active Production Baseline',
        },
        {
          version: 'v0.10-week3-candidate',
          artifact: 'terraspectra_1dcnn_gru_experimental',
          groupedF1: null,
          forecastK3Mae: null,
          status: 'Planned (Week 3 Roadmap)',
        },
      ],
    });
  });

  router.patch(
    '/admin/pilot-requests/:id',
    requireAuth,
    requireAdmin,
    (req: AuthenticatedRequest, res: Response) => {
      const id = Number(req.params.id);
      const { status } = req.body ?? {};
      const allowed = ['new', 'contacted', 'scheduled', 'closed'];
      if (!allowed.includes(status)) {
        res.status(400).json({ error: 'Invalid status value.' });
        return;
      }
      const info = db
        .prepare(`UPDATE pilot_requests SET status = ? WHERE id = ?`)
        .run(status, id);
      if (info.changes === 0) {
        res.status(404).json({ error: 'Pilot request not found.' });
        return;
      }
      logAudit(req.session!.tenantId, req.session!.userId, 'PILOT_STATUS_UPDATED', 'pilot_requests', {
        requestId: id,
        status,
      });
      res.json({ ok: true });
    }
  );

  return router;
}
