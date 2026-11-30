import React, { useState } from 'react';
import { AlertTriangle, CheckCircle2, Copy, FileWarning, ShieldCheck, Upload } from 'lucide-react';
import { api } from '../api';
import type { DatasetAuditReport } from '../types';

const LEAKY_SAMPLE_CSV = `Plant_ID,Scan_Date,Treatment,R365,R405,R450,R515,R590,R660,R700,R850,R970
P001,2026-05-01,Control,0.052,0.041,0.048,0.145,0.112,0.058,0.195,0.525,0.535
P001,2026-05-03,Control,0.048,0.042,0.049,0.144,0.113,0.059,0.196,0.521,0.532
P001,2026-05-08,Control,0.061,0.040,0.047,0.147,0.110,0.056,0.193,0.529,0.539
P001,2026-05-14,Control,0.044,0.043,0.050,0.143,0.114,0.060,0.198,0.519,0.528
P002,2026-05-01,Drought,0.058,0.044,0.051,0.140,0.119,0.066,0.205,0.495,0.506
P002,2026-05-04,Drought,0.072,0.049,0.057,0.133,0.129,0.088,0.221,0.455,0.466
P002,2026-05-09,Drought,0.031,0.054,0.063,0.128,0.139,0.106,0.236,0.422,0.433
P002,2026-05-15,Drought,1.080,0.059,0.069,0.122,0.148,0.122,0.248,0.395,0.406
P003,2026-05-01,Control,0.047,0.042,0.049,0.146,0.111,0.057,0.194,0.526,0.536
P003,2026-05-05,Control,0.049,0.043,0.050,0.145,0.112,0.058,0.195,0.523,0.533
P003,2026-05-11,Control,0.045,0.041,0.048,0.147,0.110,0.056,0.192,0.528,0.538
P004,2026-05-01,Drought,0.053,0.045,0.052,0.139,0.121,0.069,0.208,0.489,0.499
P004,2026-05-06,Drought,0.067,0.051,0.059,0.131,0.133,0.092,0.225,0.448,0.458
P004,2026-05-12,Drought,0.041,0.056,0.065,0.125,0.143,0.113,0.241,0.410,0.421`;

const CLEAN_SAMPLE_CSV = `Plant_ID,Scan_Date,Treatment,R405,R450,R515,R590,R660,R700,R850,R970
P101,2026-05-10,Control,0.041,0.048,0.145,0.112,0.058,0.195,0.525,0.535
P102,2026-05-10,Drought,0.054,0.063,0.128,0.139,0.106,0.236,0.422,0.433
P103,2026-05-10,Control,0.042,0.049,0.144,0.113,0.059,0.196,0.521,0.532
P104,2026-05-10,Drought,0.057,0.067,0.124,0.144,0.115,0.242,0.408,0.419
P105,2026-05-10,Control,0.040,0.047,0.147,0.110,0.056,0.193,0.529,0.539
P106,2026-05-10,Drought,0.052,0.060,0.132,0.131,0.091,0.224,0.450,0.461`;

export const LeakageAuditorTool: React.FC = () => {
  const [csvText, setCsvText] = useState(LEAKY_SAMPLE_CSV);
  const [report, setReport] = useState<DatasetAuditReport | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copiedCode, setCopiedCode] = useState(false);

  const runAudit = async (rawText: string) => {
    setError(null);
    setLoading(true);
    try {
      const lines = rawText
        .split(/\r?\n/)
        .map((l) => l.trim())
        .filter((l) => l.length > 0);
      if (lines.length < 3) {
        throw new Error('Provide a header row and at least 2 scan rows.');
      }

      const headers = lines[0].split(',').map((h) => h.trim());
      const lower = headers.map((h) => h.toLowerCase());
      const plantIdx = Math.max(
        0,
        lower.findIndex((h) => h.includes('plant'))
      );
      const dateIdx = lower.findIndex((h) => h.includes('date') || h.includes('time'));
      const labelIdx = lower.findIndex(
        (h) => h.includes('treat') || h.includes('label') || h.includes('class') || h.includes('stage')
      );

      const bandCols: Array<{ idx: number; nm: number }> = [];
      headers.forEach((h, idx) => {
        if (idx === plantIdx || idx === dateIdx || idx === labelIdx) return;
        const m = h.match(/(\d{3,4})/);
        if (m) {
          const nm = Number(m[1]);
          if (nm >= 300 && nm <= 1200) bandCols.push({ idx, nm });
        }
      });

      const wavelengths = bandCols.map((b) => b.nm);
      const rows = lines.slice(1).map((line) => {
        const cols = line.split(',').map((c) => c.trim());
        return {
          plantId: cols[plantIdx] ?? '',
          scanDate: dateIdx >= 0 ? cols[dateIdx] ?? '' : '',
          label: labelIdx >= 0 ? cols[labelIdx] ?? 'Unlabeled' : 'Unlabeled',
          reflectance: bandCols.map((b) => Number(cols[b.idx])),
        };
      });

      const res = await api.auditDataset(wavelengths, rows);
      setReport(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to audit CSV.');
    } finally {
      setLoading(false);
    }
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    setCsvText(text);
    await runAudit(text);
  };

  const pythonSnippet = `from sklearn.model_selection import StratifiedGroupKFold
cv = StratifiedGroupKFold(n_splits=5)
for train_idx, val_idx in cv.split(X, y, groups=df["Plant_ID"]):
    # Fit SNV/PCA/selectors strictly on X[train_idx]
    ...`;

  const handleCopySnippet = () => {
    navigator.clipboard?.writeText(pythonSnippet).catch(() => {});
    setCopiedCode(true);
    setTimeout(() => setCopiedCode(false), 1800);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-sm font-bold text-slate-900">
            Dataset Leakage & Spectral Hygiene Auditor
          </h3>
          <p className="text-xs text-slate-600">
            Paste or upload your phenotyping CSV to detect plant replicate overlap, irregular scan
            gaps, UV bad bands, and reflectance bounds errors before training.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setCsvText(LEAKY_SAMPLE_CSV);
              runAudit(LEAKY_SAMPLE_CSV);
            }}
            className="px-2.5 py-1.5 text-xs font-medium bg-rose-50 text-rose-800 border border-rose-200 rounded hover:bg-rose-100"
          >
            Test Leaky Replicate CSV
          </button>
          <button
            type="button"
            onClick={() => {
              setCsvText(CLEAN_SAMPLE_CSV);
              runAudit(CLEAN_SAMPLE_CSV);
            }}
            className="px-2.5 py-1.5 text-xs font-medium bg-teal-50 text-teal-800 border border-teal-200 rounded hover:bg-teal-100"
          >
            Test Clean Single-Plant CSV
          </button>
          <label className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium bg-white border border-slate-300 rounded hover:bg-slate-50 cursor-pointer">
            <Upload className="w-3.5 h-3.5" />
            Upload CSV
            <input type="file" accept=".csv,text/csv" onChange={handleFileUpload} className="hidden" />
          </label>
        </div>
      </div>

      <div className="grid lg:grid-cols-12 gap-5 items-start">
        <div className="lg:col-span-5 space-y-3">
          <textarea
            rows={9}
            value={csvText}
            onChange={(e) => setCsvText(e.target.value)}
            spellCheck={false}
            aria-label="CSV input for leakage audit"
            className="w-full p-3 font-mono text-[11px] bg-slate-950 text-slate-100 border border-slate-800 rounded-md focus:outline-none focus:border-teal-500"
          />
          {error && (
            <div className="p-2.5 bg-rose-50 border border-rose-200 rounded text-xs text-rose-800">
              {error}
            </div>
          )}
          <button
            type="button"
            disabled={loading}
            onClick={() => runAudit(csvText)}
            className="w-full py-2.5 px-4 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-md transition-colors disabled:opacity-50"
          >
            {loading ? 'Auditing Dataset...' : 'Run Leakage & Spectral Audit'}
          </button>
        </div>

        <div className="lg:col-span-7">
          {!report ? (
            <div className="p-8 bg-slate-50 border border-slate-200 rounded-md text-center space-y-2">
              <FileWarning className="w-6 h-6 text-slate-400 mx-auto" />
              <div className="text-xs font-semibold text-slate-800">
                Click "Run Leakage & Spectral Audit" to inspect your CSV
              </div>
              <p className="text-xs text-slate-500 max-w-md mx-auto">
                Simulates an 80/20 random split on your rows to quantify Plant_ID cross-fold leakage
                and scans every band for UV noise or bounds violations.
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs font-mono tabular-nums">
                <div className="p-3 bg-slate-50 border border-slate-200 rounded">
                  <div className="text-slate-500 font-sans">Leakage Risk</div>
                  <div
                    className={`text-base font-bold mt-0.5 ${
                      report.riskLevel === 'HIGH'
                        ? 'text-rose-700'
                        : report.riskLevel === 'MODERATE'
                        ? 'text-amber-700'
                        : 'text-teal-800'
                    }`}
                  >
                    {report.riskLevel}
                  </div>
                </div>
                <div className="p-3 bg-slate-50 border border-slate-200 rounded">
                  <div className="text-slate-500 font-sans">Random Split Overlap</div>
                  <div
                    className={`text-base font-bold mt-0.5 ${
                      report.naiveOverlappingPlants > 0 ? 'text-rose-700' : 'text-teal-800'
                    }`}
                  >
                    {report.naiveRandomOverlapPct}%
                  </div>
                </div>
                <div className="p-3 bg-slate-50 border border-slate-200 rounded">
                  <div className="text-slate-500 font-sans">Scans / Plant</div>
                  <div className="text-base font-bold text-slate-900 mt-0.5">
                    {report.meanScansPerPlant}x
                  </div>
                </div>
                <div className="p-3 bg-slate-50 border border-slate-200 rounded">
                  <div className="text-slate-500 font-sans">Grouped CV Overlap</div>
                  <div className="text-base font-bold text-teal-800 mt-0.5">0.0%</div>
                </div>
              </div>

              <div className="space-y-2">
                {report.findings.map((f, i) => (
                  <div
                    key={i}
                    className={`p-3 border rounded text-xs flex items-start gap-2.5 ${
                      f.severity === 'critical'
                        ? 'bg-rose-50 border-rose-200 text-rose-950'
                        : f.severity === 'warning'
                        ? 'bg-amber-50 border-amber-200 text-amber-950'
                        : 'bg-teal-50/70 border-teal-200 text-teal-950'
                    }`}
                  >
                    {f.severity === 'critical' ? (
                      <AlertTriangle className="w-4 h-4 text-rose-700 shrink-0 mt-0.5" />
                    ) : f.severity === 'warning' ? (
                      <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                    ) : (
                      <CheckCircle2 className="w-4 h-4 text-teal-700 shrink-0 mt-0.5" />
                    )}
                    <div>
                      <div className="font-semibold">{f.title}</div>
                      <div className="mt-0.5 opacity-90">{f.detail}</div>
                    </div>
                  </div>
                ))}
              </div>

              <div className="p-3 bg-slate-950 text-slate-200 rounded-md text-[11px] font-mono relative">
                <div className="flex items-center justify-between text-slate-400 mb-1.5">
                  <span className="inline-flex items-center gap-1.5">
                    <ShieldCheck className="w-3.5 h-3.5 text-teal-400" />
                    Enforced Leak-Free Split Fix
                  </span>
                  <button
                    type="button"
                    onClick={handleCopySnippet}
                    className="inline-flex items-center gap-1 text-teal-300 hover:text-teal-200"
                  >
                    <Copy className="w-3 h-3" />
                    {copiedCode ? 'Copied' : 'Copy'}
                  </button>
                </div>
                <pre className="overflow-x-auto leading-relaxed">{pythonSnippet}</pre>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
