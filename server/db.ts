import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import { getDemoCohorts, predictSpectrum } from './mlEngine.ts';

const DATA_DIR = path.resolve(process.cwd(), 'data');
if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

const DB_PATH = path.join(DATA_DIR, 'terraspectra.db');
export const db = new DatabaseSync(DB_PATH);

// In-memory session secret fallback if SESSION_SECRET env var is unset
const SESSION_SECRET =
  process.env.SESSION_SECRET && process.env.SESSION_SECRET.length >= 16
    ? process.env.SESSION_SECRET
    : crypto.randomBytes(32).toString('hex');

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, keyHex] = parts;
  const expectedBuf = Buffer.from(keyHex, 'hex');
  const derivedBuf = crypto.scryptSync(password, salt, 64);
  if (expectedBuf.length !== derivedBuf.length) return false;
  return crypto.timingSafeEqual(expectedBuf, derivedBuf);
}

export function createSessionToken(userId: number, tenantId: number, role: string): string {
  const sessionId = crypto.randomBytes(24).toString('hex');
  const expiresAt = new Date(Date.now() + 1000 * 60 * 60 * 24 * 7).toISOString(); // 7 days
  db.prepare(
    `INSERT INTO sessions (id, user_id, tenant_id, role, expires_at, created_at)
     VALUES (?, ?, ?, ?, ?, ?)`
  ).run(sessionId, userId, tenantId, role, expiresAt, new Date().toISOString());

  const payload = `${sessionId}.${userId}.${tenantId}.${role}`;
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(payload).digest('hex');
  return `${payload}.${sig}`;
}

export interface SessionContext {
  sessionId: string;
  userId: number;
  tenantId: number;
  tenantName: string;
  email: string;
  name: string;
  role: 'researcher' | 'admin';
}

export function verifySessionToken(token: string | undefined): SessionContext | null {
  if (!token) return null;
  const parts = token.split('.');
  if (parts.length !== 5) return null;
  const [sessionId, userIdStr, tenantIdStr, role, sig] = parts;
  const payload = `${sessionId}.${userIdStr}.${tenantIdStr}.${role}`;
  const expectedSig = crypto.createHmac('sha256', SESSION_SECRET).update(payload).digest('hex');

  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }

  const row = db
    .prepare(
      `SELECT s.id as session_id, s.expires_at, u.id as user_id, u.tenant_id, u.email, u.name, u.role, t.name as tenant_name
       FROM sessions s
       JOIN users u ON u.id = s.user_id
       JOIN tenants t ON t.id = u.tenant_id
       WHERE s.id = ? AND u.id = ? AND u.tenant_id = ?`
    )
    .get(sessionId, Number(userIdStr), Number(tenantIdStr)) as
    | {
        session_id: string;
        expires_at: string;
        user_id: number;
        tenant_id: number;
        email: string;
        name: string;
        role: 'researcher' | 'admin';
        tenant_name: string;
      }
    | undefined;

  if (!row) return null;
  if (new Date(row.expires_at).getTime() < Date.now()) {
    db.prepare(`DELETE FROM sessions WHERE id = ?`).run(sessionId);
    return null;
  }

  return {
    sessionId: row.session_id,
    userId: row.user_id,
    tenantId: row.tenant_id,
    tenantName: row.tenant_name,
    email: row.email,
    name: row.name,
    role: row.role,
  };
}

export function revokeSession(sessionId: string): void {
  db.prepare(`DELETE FROM sessions WHERE id = ?`).run(sessionId);
}

export function logAudit(
  tenantId: number | null,
  userId: number | null,
  action: string,
  resource: string,
  details: Record<string, unknown>
): void {
  db.prepare(
    `INSERT INTO audit_logs (tenant_id, user_id, action, resource, details_json, created_at)
     VALUES (?, ?, ?, ?, ?, ?)`
  ).run(tenantId, userId, action, resource, JSON.stringify(details), new Date().toISOString());
}

export function hashApiKey(rawKey: string): string {
  return crypto.createHash('sha256').update(rawKey).digest('hex');
}

export interface ApiKeyContext {
  keyId: number;
  tenantId: number;
  tenantName: string;
  userId: number;
  label: string;
}

export function verifyApiKeyHeader(rawKey: string | undefined): ApiKeyContext | null {
  if (!rawKey || !rawKey.startsWith('ts_live_') || rawKey.length < 24) return null;
  const candidateHash = hashApiKey(rawKey.trim());
  const prefix = rawKey.trim().slice(0, 14);
  const rows = db
    .prepare(
      `SELECT k.id, k.tenant_id, k.user_id, k.label, k.key_hash, t.name as tenant_name
       FROM api_keys k
       JOIN tenants t ON t.id = k.tenant_id
       WHERE k.key_prefix = ?`
    )
    .all(prefix) as Array<{
    id: number;
    tenant_id: number;
    user_id: number;
    label: string;
    key_hash: string;
    tenant_name: string;
  }>;

  const candBuf = Buffer.from(candidateHash, 'hex');
  for (const row of rows) {
    const storedBuf = Buffer.from(row.key_hash, 'hex');
    if (candBuf.length === storedBuf.length && crypto.timingSafeEqual(candBuf, storedBuf)) {
      db.prepare(`UPDATE api_keys SET last_used_at = ? WHERE id = ?`).run(new Date().toISOString(), row.id);
      return {
        keyId: row.id,
        tenantId: row.tenant_id,
        tenantName: row.tenant_name,
        userId: row.user_id,
        label: row.label,
      };
    }
  }
  return null;
}

export function isAdminClaimed(): boolean {
  if (process.env.ADMIN_PASSCODE && process.env.ADMIN_PASSCODE.trim().length > 0) {
    return true;
  }
  const row = db.prepare(`SELECT id FROM users WHERE role = 'admin' LIMIT 1`).get() as
    | { id: number }
    | undefined;
  return Boolean(row);
}

export function initializeDatabase(): void {
  db.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA foreign_keys = ON;

    CREATE TABLE IF NOT EXISTS tenants (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL UNIQUE,
      plan TEXT NOT NULL DEFAULT 'Phenotyping Lab',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      tenant_id INTEGER NOT NULL,
      email TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      role TEXT NOT NULL DEFAULT 'researcher',
      password_hash TEXT NOT NULL,
      created_at TEXT NOT NULL,
      FOREIGN KEY (tenant_id) REFERENCES tenants(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS sessions (
      id TEXT PRIMARY KEY,
      user_id INTEGER NOT NULL,
      tenant_id INTEGER NOT NULL,
      role TEXT NOT NULL,
      expires_at TEXT NOT NULL,
      created_at TEXT NOT NULL,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS trials (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      tenant_id INTEGER NOT NULL,
      user_id INTEGER NOT NULL,
      name TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      sensor_type TEXT NOT NULL,
      band_count INTEGER NOT NULL,
      plant_count INTEGER NOT NULL,
      scan_count INTEGER NOT NULL,
      consent_agreed INTEGER NOT NULL DEFAULT 1,
      retention_days INTEGER NOT NULL DEFAULT 90,
      retraining_opt_in INTEGER NOT NULL DEFAULT 0,
      is_synthetic INTEGER NOT NULL DEFAULT 0,
      dataset_tag TEXT NOT NULL DEFAULT 'USER_UPLOAD',
      created_at TEXT NOT NULL,
      FOREIGN KEY (tenant_id) REFERENCES tenants(id) ON DELETE CASCADE,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS spectral_scans (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      trial_id INTEGER NOT NULL,
      tenant_id INTEGER NOT NULL,
      plant_id TEXT NOT NULL,
      genotype TEXT NOT NULL DEFAULT 'Unknown',
      treatment TEXT NOT NULL DEFAULT 'Unlabeled',
      scan_date TEXT NOT NULL,
      day_index INTEGER NOT NULL,
      wavelengths_json TEXT NOT NULL,
      raw_reflectance_json TEXT NOT NULL,
      sanitized_reflectance_json TEXT NOT NULL,
      indices_json TEXT NOT NULL,
      prediction_json TEXT NOT NULL,
      ood_score REAL NOT NULL,
      created_at TEXT NOT NULL,
      FOREIGN KEY (trial_id) REFERENCES trials(id) ON DELETE CASCADE,
      FOREIGN KEY (tenant_id) REFERENCES tenants(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS pilot_requests (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      full_name TEXT NOT NULL,
      email TEXT NOT NULL,
      organization TEXT NOT NULL,
      role_type TEXT NOT NULL,
      engagement_type TEXT NOT NULL,
      notes TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT 'new',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS audit_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      tenant_id INTEGER,
      user_id INTEGER,
      action TEXT NOT NULL,
      resource TEXT NOT NULL,
      details_json TEXT NOT NULL DEFAULT '{}',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS alert_rules (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      tenant_id INTEGER NOT NULL,
      trial_id INTEGER NOT NULL,
      email_recipient TEXT NOT NULL DEFAULT '',
      stress_threshold REAL NOT NULL DEFAULT 0.60,
      ndvi_floor REAL NOT NULL DEFAULT 0.62,
      enabled INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL,
      UNIQUE(tenant_id, trial_id),
      FOREIGN KEY (tenant_id) REFERENCES tenants(id) ON DELETE CASCADE,
      FOREIGN KEY (trial_id) REFERENCES trials(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS api_keys (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      tenant_id INTEGER NOT NULL,
      user_id INTEGER NOT NULL,
      label TEXT NOT NULL,
      key_prefix TEXT NOT NULL,
      key_hash TEXT NOT NULL,
      last_used_at TEXT,
      created_at TEXT NOT NULL,
      FOREIGN KEY (tenant_id) REFERENCES tenants(id) ON DELETE CASCADE,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS analytics_events (
      event_name TEXT PRIMARY KEY,
      count INTEGER NOT NULL DEFAULT 0,
      updated_at TEXT NOT NULL
    );
  `);

  // Seed default non-admin sandbox tenant & researcher account if empty
  const existingTenant = db
    .prepare(`SELECT id FROM tenants WHERE name = ?`)
    .get('Phenotype Lab Alpha') as { id: number } | undefined;

  if (!existingTenant) {
    const now = new Date().toISOString();
    const tenantRes = db
      .prepare(`INSERT INTO tenants (name, plan, created_at) VALUES (?, ?, ?)`)
      .run('Phenotype Lab Alpha', 'Trial Analytics Sandbox', now);
    const tenantId = Number(tenantRes.lastInsertRowid);

    const userRes = db
      .prepare(
        `INSERT INTO users (tenant_id, email, name, role, password_hash, created_at)
         VALUES (?, ?, ?, 'researcher', ?, ?)`
      )
      .run(
        tenantId,
        'researcher@terraspectra.org',
        'Dr. Maya Lin (Demo Researcher)',
        hashPassword('TerraDemo2026!'),
        now
      );
    const userId = Number(userRes.lastInsertRowid);

    const { zenodoCohortScans, syntheticBenchmarkScans } = getDemoCohorts();

    // Seed Trial 1: Zenodo-derived Abiotic Drought Phenotyping Cohort
    const zenodoPlants = new Set(zenodoCohortScans.map((s) => s.plantId)).size;
    const trial1Res = db
      .prepare(
        `INSERT INTO trials (
          tenant_id, user_id, name, description, sensor_type, band_count,
          plant_count, scan_count, consent_agreed, retention_days, retraining_opt_in,
          is_synthetic, dataset_tag, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, 365, 0, 0, 'ZENODO_ABIOTIC_DROUGHT', ?)`
      )
      .run(
        tenantId,
        userId,
        'Zenodo Drought Cohort (10-Band Multispectral)',
        'Representative plant-grouped cohort derived from Zenodo 10.5281/zenodo.22755812 (CC-BY-4.0). Labels represent abiotic water/drought stress (Control 40% vs Drought 10%).',
        '10-Band Multispectral (365-970 nm)',
        10,
        zenodoPlants,
        zenodoCohortScans.length,
        now
      );
    const trial1Id = Number(trial1Res.lastInsertRowid);

    const insertScan = db.prepare(
      `INSERT INTO spectral_scans (
        trial_id, tenant_id, plant_id, genotype, treatment, scan_date, day_index,
        wavelengths_json, raw_reflectance_json, sanitized_reflectance_json,
        indices_json, prediction_json, ood_score, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );

    for (const scan of zenodoCohortScans) {
      const pred = predictSpectrum(scan.wavelengths, scan.reflectance);
      insertScan.run(
        trial1Id,
        tenantId,
        scan.plantId,
        scan.genotype,
        scan.treatment,
        scan.scanDate,
        scan.dayIndex,
        JSON.stringify(scan.wavelengths),
        JSON.stringify(scan.reflectance),
        JSON.stringify(pred.preprocessed.sanitized),
        JSON.stringify(pred.preprocessed.indices),
        JSON.stringify({
          predictedClass: pred.predictedClass,
          plainVerdict: pred.plainVerdict,
          actionHint: pred.actionHint,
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

    // Seed Trial 2: Companion Synthetic 61-Band Benchmark
    const synPlants = new Set(syntheticBenchmarkScans.map((s) => s.plantId)).size;
    const trial2Res = db
      .prepare(
        `INSERT INTO trials (
          tenant_id, user_id, name, description, sensor_type, band_count,
          plant_count, scan_count, consent_agreed, retention_days, retraining_opt_in,
          is_synthetic, dataset_tag, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, 90, 0, 1, 'SYNTHETIC_CONTROLLED_STRESS', ?)`
      )
      .run(
        tenantId,
        userId,
        'Synthetic Leaf Disease Benchmark (61-Band)',
        'SYNTHETIC_CONTROLLED_STRESS (Apache-2.0). Generated 61-band spectra (400-1000 nm, 10 nm step) across 4 disease stages for sensor-agnostic pipeline validation only—not field data.',
        '61-Band Hyperspectral (400-1000 nm)',
        61,
        synPlants,
        syntheticBenchmarkScans.length,
        now
      );
    const trial2Id = Number(trial2Res.lastInsertRowid);

    for (const scan of syntheticBenchmarkScans) {
      const pred = predictSpectrum(scan.wavelengths, scan.reflectance);
      insertScan.run(
        trial2Id,
        tenantId,
        scan.plantId,
        scan.genotype,
        scan.treatment,
        scan.scanDate,
        scan.dayIndex,
        JSON.stringify(scan.wavelengths),
        JSON.stringify(scan.reflectance),
        JSON.stringify(pred.preprocessed.sanitized),
        JSON.stringify(pred.preprocessed.indices),
        JSON.stringify({
          predictedClass: pred.predictedClass,
          plainVerdict: pred.plainVerdict,
          actionHint: pred.actionHint,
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

    logAudit(tenantId, userId, 'WORKSPACE_SEEDED', 'trials', {
      trialsCreated: 2,
      zenodoScans: zenodoCohortScans.length,
      syntheticScans: syntheticBenchmarkScans.length,
    });
  }
}
