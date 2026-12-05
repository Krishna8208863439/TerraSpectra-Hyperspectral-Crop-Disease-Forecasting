import React, { useState } from 'react';
import { Upload, FileSpreadsheet, CheckCircle2, AlertTriangle, Download } from 'lucide-react';
import { api } from '../api';

interface UploadWizardProps {
  onUploaded: (trialId: number) => void;
  onCancel: () => void;
}

interface ParsedCsv {
  headers: string[];
  rows: string[][];
}

function parseCsvText(text: string): ParsedCsv {
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0);
  if (lines.length < 2) {
    throw new Error('CSV must include a header row and at least 1 data row.');
  }

  const splitLine = (line: string): string[] => {
    const out: string[] = [];
    let cur = '';
    let inQuotes = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (ch === '"') {
        inQuotes = !inQuotes;
      } else if (ch === ',' && !inQuotes) {
        out.push(cur.trim());
        cur = '';
      } else {
        cur += ch;
      }
    }
    out.push(cur.trim());
    return out;
  };

  const headers = splitLine(lines[0]);
  const rows = lines.slice(1).map(splitLine);
  return { headers, rows };
}

const SAMPLE_CSV_TEMPLATE = `Plant_ID,Genotype,Treatment,Scan_Date,R365,R405,R450,R490,R515,R590,R660,R700,R850,R970
TR-101,G1_Tolerant,Control,2026-06-01,0.048,0.042,0.049,0.060,0.146,0.110,0.056,0.194,0.528,0.538
TR-101,G1_Tolerant,Control,2026-06-04,0.061,0.043,0.050,0.059,0.144,0.114,0.058,0.197,0.522,0.531
TR-101,G1_Tolerant,Control,2026-06-08,0.039,0.041,0.048,0.061,0.147,0.111,0.057,0.195,0.526,0.536
TR-101,G1_Tolerant,Control,2026-06-11,0.052,0.044,0.051,0.062,0.143,0.115,0.060,0.200,0.518,0.527
TR-102,G2_Sensitive,Drought,2026-06-01,0.045,0.044,0.051,0.063,0.141,0.118,0.064,0.201,0.509,0.519
TR-102,G2_Sensitive,Drought,2026-06-04,0.072,0.049,0.057,0.070,0.135,0.129,0.084,0.219,0.468,0.478
TR-102,G2_Sensitive,Drought,2026-06-08,0.031,0.053,0.063,0.077,0.130,0.139,0.104,0.233,0.432,0.443
TR-102,G2_Sensitive,Drought,2026-06-11,0.088,0.057,0.068,0.082,0.126,0.146,0.119,0.244,0.408,0.419`;

const MICASENSE_DRONE_CSV = `Plant_ID,Genotype,Treatment,Scan_Date,B475_Blue,B560_Green,B668_Red,B717_RedEdge,B842_NIR
PLOT-A1,Hybrid_Maize_1,Irrigated,2026-07-01,5.2,14.2,5.6,24.5,52.2
PLOT-A1,Hybrid_Maize_1,Irrigated,2026-07-05,5.3,14.0,5.8,24.1,51.9
PLOT-A1,Hybrid_Maize_1,Irrigated,2026-07-09,5.1,14.5,5.5,24.8,52.8
PLOT-B4,Hybrid_Maize_2,Dryland,2026-07-01,5.6,13.9,6.5,25.0,49.5
PLOT-B4,Hybrid_Maize_2,Dryland,2026-07-05,6.5,13.3,9.2,26.4,44.8
PLOT-B4,Hybrid_Maize_2,Dryland,2026-07-09,7.4,12.8,12.2,27.5,39.5`;

export const UploadWizard: React.FC<UploadWizardProps> = ({ onUploaded, onCancel }) => {
  const [step, setStep] = useState<1 | 2 | 3>(1);

  // Step 1: Consent & Retention
  const [trialName, setTrialName] = useState('Summer Canopy Trial 2026');
  const [description, setDescription] = useState('');
  const [consentAgreed, setConsentAgreed] = useState(false);
  const [retentionDays, setRetentionDays] = useState<30 | 90 | 365>(90);
  const [retrainingOptIn, setRetrainingOptIn] = useState(false);
  const [isSynthetic, setIsSynthetic] = useState(false);

  // Step 2: Parsed CSV
  const [parsed, setParsed] = useState<ParsedCsv | null>(null);
  const [parseError, setParseError] = useState<string | null>(null);

  // Step 3: Band Mapping
  const [plantCol, setPlantCol] = useState<string>('');
  const [dateCol, setDateCol] = useState<string>('');
  const [genotypeCol, setGenotypeCol] = useState<string>('');
  const [treatmentCol, setTreatmentCol] = useState<string>('');
  const [bandMappings, setBandMappings] = useState<Array<{ col: string; nm: number; enabled: boolean }>>([]);

  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const autoMapColumns = (csv: ParsedCsv) => {
    const lower = csv.headers.map((h) => h.toLowerCase());
    const findMatch = (keys: string[]) =>
      csv.headers.find((_, i) => keys.some((k) => lower[i].includes(k))) ?? '';

    const pCol = findMatch(['plant_id', 'plantid', 'plant']) || csv.headers[0];
    const dCol = findMatch(['scan_date', 'date', 'timestamp']) || csv.headers[1] || '';
    const gCol = findMatch(['genotype', 'cultivar', 'line']);
    const tCol = findMatch(['treatment', 'label', 'stress', 'stage']);

    setPlantCol(pCol);
    setDateCol(dCol);
    setGenotypeCol(gCol);
    setTreatmentCol(tCol);

    const metaCols = new Set([pCol, dCol, gCol, tCol].filter(Boolean));
    const bands: Array<{ col: string; nm: number; enabled: boolean }> = [];
    for (const h of csv.headers) {
      if (metaCols.has(h)) continue;
      const numMatch = h.match(/(\d{3,4})/);
      if (numMatch) {
        const nm = Number(numMatch[1]);
        if (nm >= 300 && nm <= 1200) {
          bands.push({ col: h, nm, enabled: true });
        }
      }
    }
    setBandMappings(bands);
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    setParseError(null);
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const csv = parseCsvText(text);
      setParsed(csv);
      autoMapColumns(csv);
      setStep(3);
    } catch (err) {
      setParseError(err instanceof Error ? err.message : 'Unable to parse CSV file.');
    }
  };

  const handleLoadSample = (template: string) => {
    setParseError(null);
    const csv = parseCsvText(template);
    setParsed(csv);
    autoMapColumns(csv);
    setStep(3);
  };

  const enabledBands = bandMappings.filter((b) => b.enabled).sort((a, b) => a.nm - b.nm);

  // Validation preview
  const validationStats = (() => {
    if (!parsed) return null;
    const pIdx = parsed.headers.indexOf(plantCol);
    const dIdx = parsed.headers.indexOf(dateCol);
    const seen = new Set<string>();
    let missingCells = 0;
    let outOfBounds = 0;
    let duplicates = 0;

    for (const r of parsed.rows) {
      const p = pIdx >= 0 ? r[pIdx] : '';
      const d = dIdx >= 0 ? r[dIdx] : '';
      const key = `${p}::${d}`;
      if (seen.has(key)) duplicates++;
      seen.add(key);

      for (const b of enabledBands) {
        const colIdx = parsed.headers.indexOf(b.col);
        const val = colIdx >= 0 ? Number(r[colIdx]) : NaN;
        if (!Number.isFinite(val)) missingCells++;
        else if (val < 0 || val > 1) outOfBounds++;
      }
    }

    return {
      rowCount: parsed.rows.length,
      uniquePlants: new Set(parsed.rows.map((r) => (pIdx >= 0 ? r[pIdx] : ''))).size,
      uvDroppedCount: enabledBands.filter((b) => b.nm < 395).length,
      missingCells,
      outOfBounds,
      duplicates,
    };
  })();

  const handleSubmitUpload = async () => {
    if (!parsed || enabledBands.length < 4) {
      setSubmitError('At least 4 spectral wavelength bands must be mapped and enabled.');
      return;
    }
    setSubmitError(null);
    setSubmitting(true);

    try {
      const pIdx = parsed.headers.indexOf(plantCol);
      const dIdx = parsed.headers.indexOf(dateCol);
      const gIdx = genotypeCol ? parsed.headers.indexOf(genotypeCol) : -1;
      const tIdx = treatmentCol ? parsed.headers.indexOf(treatmentCol) : -1;

      const wavelengths = enabledBands.map((b) => b.nm);
      const bandIndices = enabledBands.map((b) => parsed.headers.indexOf(b.col));

      const rows = parsed.rows.map((r) => ({
        plantId: pIdx >= 0 ? r[pIdx] : '',
        scanDate: dIdx >= 0 ? r[dIdx] : '',
        genotype: gIdx >= 0 ? r[gIdx] : 'Unknown',
        treatment: tIdx >= 0 ? r[tIdx] : 'Unlabeled',
        reflectance: bandIndices.map((idx) => Number(r[idx])),
      }));

      const res = await api.uploadTrial({
        trialName,
        description,
        consentAgreed,
        retentionDays,
        retrainingOptIn,
        isSynthetic,
        wavelengths,
        rows,
      });

      onUploaded(res.trialId);
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'Upload failed.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="bg-white border border-slate-200 rounded-lg p-6 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-slate-200">
        <div>
          <h2 className="text-lg font-bold text-slate-900">
            Upload Spectral Trial & Band-Mapping Wizard
          </h2>
          <p className="text-xs text-slate-500">
            Validates schema, wavelengths, missing reflectance, and enforces tenant consent settings
          </p>
        </div>

        <div className="flex items-center gap-2 text-xs font-mono">
          <span className={step === 1 ? 'text-teal-800 font-bold' : 'text-slate-400'}>
            1. Consent & Retention
          </span>
          <span className="text-slate-300">/</span>
          <span className={step === 2 ? 'text-teal-800 font-bold' : 'text-slate-400'}>
            2. CSV Input
          </span>
          <span className="text-slate-300">/</span>
          <span className={step === 3 ? 'text-teal-800 font-bold' : 'text-slate-400'}>
            3. Band Mapping
          </span>
        </div>
      </div>

      {/* Step 1: Upload Consent & Data-Retention Controls */}
      {step === 1 && (
        <div className="space-y-5 max-w-2xl">
          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Trial Name</label>
              <input
                type="text"
                value={trialName}
                onChange={(e) => setTrialName(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md focus:outline-none focus:border-teal-700"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Data Retention Period
              </label>
              <select
                value={retentionDays}
                onChange={(e) => setRetentionDays(Number(e.target.value) as 30 | 90 | 365)}
                className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-md focus:outline-none focus:border-teal-700"
              >
                <option value={30}>30 days (Short-term audit)</option>
                <option value={90}>90 days (Standard pilot)</option>
                <option value={365}>365 days (Seasonal archive)</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Trial Notes (Optional)
            </label>
            <input
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Greenhouse block B, drought onset day 10..."
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md focus:outline-none focus:border-teal-700"
            />
          </div>

          <div className="p-4 bg-emerald-50/60 border border-emerald-200 rounded-md space-y-3 text-xs">
            <div className="font-semibold text-emerald-950">
              Privacy & Data-Retention Statement
            </div>
            <p className="text-slate-700 leading-relaxed">
              Uploaded trial CSVs are stored solely inside your organization&apos;s tenant-isolated
              database partition and automatically expire after your chosen retention period. Your
              spectral files are never shared across tenants or used to train models unless you
              explicitly opt in below.
            </p>

            <label className="flex items-start gap-2.5 cursor-pointer pt-1">
              <input
                type="checkbox"
                checked={consentAgreed}
                onChange={(e) => setConsentAgreed(e.target.checked)}
                className="mt-0.5 accent-emerald-700"
              />
              <span className="text-slate-800">
                <strong>Required Data-Processing Consent:</strong> I confirm this organization owns
                or holds rights to process these spectra in our isolated tenant workspace under the
                selected {retentionDays}-day retention policy.
              </span>
            </label>

            <label className="flex items-start gap-2.5 cursor-pointer">
              <input
                type="checkbox"
                checked={retrainingOptIn}
                onChange={(e) => setRetrainingOptIn(e.target.checked)}
                className="mt-0.5 accent-emerald-700"
              />
              <span className="text-slate-700">
                Optional: Opt in to allow de-identified spectra to improve future TerraSpectra
                calibration models (defaults to OFF).
              </span>
            </label>

            <label className="flex items-start gap-2.5 cursor-pointer">
              <input
                type="checkbox"
                checked={isSynthetic}
                onChange={(e) => setIsSynthetic(e.target.checked)}
                className="mt-0.5 accent-amber-700"
              />
              <span className="text-slate-700">
                Mark dataset as <code className="font-mono">SYNTHETIC_CONTROLLED_STRESS</code> (must
                be checked for simulated spectra).
              </span>
            </label>
          </div>

          <div className="flex items-center justify-end gap-3">
            <button
              type="button"
              onClick={onCancel}
              className="px-4 py-2 text-xs font-medium text-slate-700 hover:text-slate-900"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={!consentAgreed || trialName.trim().length < 2}
              onClick={() => setStep(2)}
              className="px-4 py-2 text-xs font-semibold text-white bg-emerald-800 hover:bg-emerald-900 rounded-md disabled:opacity-40"
            >
              Continue to CSV Upload
            </button>
          </div>
        </div>
      )}

      {/* Step 2: CSV Upload */}
      {step === 2 && (
        <div className="space-y-5 max-w-2xl">
          {parseError && (
            <div className="p-3 bg-rose-50 border border-rose-200 rounded text-xs text-rose-800">
              {parseError}
            </div>
          )}

          <label className="flex flex-col items-center justify-center p-8 border-2 border-dashed border-slate-300 rounded-lg bg-slate-50 hover:bg-slate-100/70 cursor-pointer transition-colors">
            <Upload className="w-7 h-7 text-teal-700 mb-2" />
            <span className="text-sm font-medium text-slate-900">
              Select a spectral CSV file from your computer
            </span>
            <span className="text-xs text-slate-500 mt-1">
              Requires Plant_ID, Scan_Date, and at least 4 wavelength reflectance columns (300–1200
              nm)
            </span>
            <input type="file" accept=".csv,text/csv" onChange={handleFileChange} className="hidden" />
          </label>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-200">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => handleLoadSample(SAMPLE_CSV_TEMPLATE)}
                className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-emerald-900 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-md"
              >
                <FileSpreadsheet className="w-4 h-4" />
                Load 10-Band Trial CSV
              </button>
              <button
                type="button"
                onClick={() => handleLoadSample(MICASENSE_DRONE_CSV)}
                className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-slate-700 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-md"
              >
                <FileSpreadsheet className="w-4 h-4" />
                Load 5-Band Mapping Example (0–100%)
              </button>
              <button
                type="button"
                onClick={() => api.downloadSampleCsv()}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-emerald-900 hover:underline"
              >
                <Download className="w-3.5 h-3.5" />
                Download Sample CSV
              </button>
            </div>

            <button
              type="button"
              onClick={() => setStep(1)}
              className="px-4 py-2 text-xs font-medium text-slate-700 hover:text-slate-900"
            >
              ← Back
            </button>
          </div>
        </div>
      )}

      {/* Step 3: Band Mapping & Validation */}
      {step === 3 && parsed && (
        <div className="space-y-6">
          {submitError && (
            <div className="p-3 bg-rose-50 border border-rose-200 rounded text-xs text-rose-800">
              {submitError}
            </div>
          )}

          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Plant ID Column (Group Key)
              </label>
              <select
                value={plantCol}
                onChange={(e) => setPlantCol(e.target.value)}
                className="w-full px-2.5 py-2 text-xs bg-white border border-slate-300 rounded-md"
              >
                {parsed.headers.map((h) => (
                  <option key={h} value={h}>
                    {h}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Scan Date Column (Calendar)
              </label>
              <select
                value={dateCol}
                onChange={(e) => setDateCol(e.target.value)}
                className="w-full px-2.5 py-2 text-xs bg-white border border-slate-300 rounded-md"
              >
                {parsed.headers.map((h) => (
                  <option key={h} value={h}>
                    {h}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Genotype (Optional)
              </label>
              <select
                value={genotypeCol}
                onChange={(e) => setGenotypeCol(e.target.value)}
                className="w-full px-2.5 py-2 text-xs bg-white border border-slate-300 rounded-md"
              >
                <option value="">None</option>
                {parsed.headers.map((h) => (
                  <option key={h} value={h}>
                    {h}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Treatment / Label (Optional)
              </label>
              <select
                value={treatmentCol}
                onChange={(e) => setTreatmentCol(e.target.value)}
                className="w-full px-2.5 py-2 text-xs bg-white border border-slate-300 rounded-md"
              >
                <option value="">Unlabeled</option>
                {parsed.headers.map((h) => (
                  <option key={h} value={h}>
                    {h}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Band Mapping Grid */}
          <div>
            <div className="text-xs font-semibold text-slate-800 mb-2">
              Mapped Spectral Bands ({enabledBands.length} active · resampled onto canonical 405–970 nm grid)
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-2.5">
              {bandMappings.map((b, idx) => (
                <div
                  key={b.col}
                  className={`p-2.5 border rounded-md text-xs ${
                    b.enabled ? 'bg-slate-50 border-slate-300' : 'bg-white border-slate-200 opacity-50'
                  }`}
                >
                  <label className="flex items-center justify-between gap-1 font-medium text-slate-800 mb-1.5 cursor-pointer">
                    <span className="truncate">{b.col}</span>
                    <input
                      type="checkbox"
                      checked={b.enabled}
                      onChange={(e) => {
                        const next = [...bandMappings];
                        next[idx] = { ...b, enabled: e.target.checked };
                        setBandMappings(next);
                      }}
                      className="accent-teal-700"
                    />
                  </label>
                  <div className="flex items-center gap-1">
                    <input
                      type="number"
                      min={300}
                      max={1200}
                      value={b.nm}
                      onChange={(e) => {
                        const next = [...bandMappings];
                        next[idx] = { ...b, nm: Number(e.target.value) };
                        setBandMappings(next);
                      }}
                      className="w-full px-1.5 py-1 text-xs font-mono bg-white border border-slate-300 rounded"
                    />
                    <span className="text-[10px] text-slate-500">nm</span>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Validation Summary */}
          {validationStats && (
            <div className="p-4 bg-slate-50 border border-slate-200 rounded-md grid sm:grid-cols-5 gap-3 text-xs font-mono tabular-nums">
              <div>
                <div className="text-slate-500 font-sans">Scans</div>
                <div className="text-sm font-semibold text-slate-900">{validationStats.rowCount}</div>
              </div>
              <div>
                <div className="text-slate-500 font-sans">Unique Plants</div>
                <div className="text-sm font-semibold text-slate-900">
                  {validationStats.uniquePlants}
                </div>
              </div>
              <div>
                <div className="text-slate-500 font-sans">UV Bands Dropped</div>
                <div className="text-sm font-semibold text-amber-700">
                  {validationStats.uvDroppedCount} (&lt;395nm)
                </div>
              </div>
              <div>
                <div className="text-slate-500 font-sans">Sanitized Cells</div>
                <div className="text-sm font-semibold text-slate-900">
                  {validationStats.missingCells + validationStats.outOfBounds}
                </div>
              </div>
              <div>
                <div className="text-slate-500 font-sans">Duplicates Skipped</div>
                <div className="text-sm font-semibold text-slate-900">
                  {validationStats.duplicates}
                </div>
              </div>
            </div>
          )}

          <div className="flex items-center justify-between pt-2 border-t border-slate-200">
            <button
              type="button"
              onClick={() => setStep(2)}
              className="px-4 py-2 text-xs font-medium text-slate-600 hover:text-slate-900"
            >
              ← Choose Different CSV
            </button>

            <div className="flex items-center gap-3">
              {enabledBands.length < 4 && (
                <span className="inline-flex items-center gap-1 text-xs text-rose-700">
                  <AlertTriangle className="w-3.5 h-3.5" />
                  Map at least 4 bands
                </span>
              )}
              <button
                type="button"
                disabled={submitting || enabledBands.length < 4}
                onClick={handleSubmitUpload}
                className="inline-flex items-center gap-2 px-5 py-2 text-xs font-semibold text-white bg-emerald-800 hover:bg-emerald-900 rounded-md disabled:opacity-50"
              >
                <CheckCircle2 className="w-4 h-4" />
                {submitting ? 'Validating & Scoring...' : 'Import & Analyze Trial'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
