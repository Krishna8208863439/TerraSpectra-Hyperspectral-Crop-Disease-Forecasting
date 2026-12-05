import React, { useState } from 'react';
import type {
  ForecastResponse,
  LeakageLabResult,
  PreprocessedSpectrum,
  ShapContribution,
  SplitStrategy,
} from '../types';

interface SpectralCurveChartProps {
  wavelengths: number[];
  raw: number[];
  preprocessed?: PreprocessedSpectrum;
  mode?: 'reflectance' | 'snv' | 'derivative';
  showRawOverlay?: boolean;
  comparisonWavelengths?: number[];
  comparisonReflectance?: number[];
  comparisonLabel?: string;
  dark?: boolean;
  height?: number;
}

export const SpectralCurveChart: React.FC<SpectralCurveChartProps> = ({
  wavelengths,
  raw,
  preprocessed,
  mode = 'reflectance',
  showRawOverlay = true,
  comparisonWavelengths,
  comparisonReflectance,
  comparisonLabel = 'Healthy Reference Baseline',
  dark = false,
  height = 280,
}) => {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  const width = 680;
  const pad = { top: 26, right: 24, bottom: 40, left: 56 };
  const plotW = width - pad.left - pad.right;
  const plotH = height - pad.top - pad.bottom;

  const activeWavelengths =
    mode === 'reflectance' && showRawOverlay
      ? wavelengths
      : preprocessed?.wavelengths ?? wavelengths;

  let primarySeries: number[] = raw;
  let secondaryRawSeries: number[] | null = null;
  let yLabel = 'Reflectance';

  if (mode === 'reflectance' && preprocessed) {
    primarySeries = preprocessed.smoothed;
    if (showRawOverlay) {
      secondaryRawSeries = raw;
    }
  } else if (mode === 'snv' && preprocessed) {
    primarySeries = preprocessed.snv;
    yLabel = 'SNV (z-score)';
  } else if (mode === 'derivative' && preprocessed) {
    primarySeries = preprocessed.firstDerivative;
    yLabel = 'dR / dλ (×100)';
  }

  const allVals = [
    ...primarySeries,
    ...(secondaryRawSeries ?? []),
    ...(mode === 'reflectance' && comparisonReflectance ? comparisonReflectance : []),
  ].filter((v) => Number.isFinite(v));
  const rawMin = allVals.length ? Math.min(...allVals) : 0;
  const rawMax = allVals.length ? Math.max(...allVals) : 1;
  const minY = mode === 'reflectance' ? 0 : Math.floor((rawMin - 0.25) * 10) / 10;
  const maxY =
    mode === 'reflectance'
      ? Math.max(0.65, Math.ceil((rawMax + 0.08) * 10) / 10)
      : Math.ceil((rawMax + 0.25) * 10) / 10;
  const ySpan = Math.max(0.05, maxY - minY);

  const minW = Math.min(...wavelengths, 365);
  const maxW = Math.max(...wavelengths, 1000);
  const wSpan = Math.max(10, maxW - minW);

  const xOf = (nm: number) => pad.left + ((nm - minW) / wSpan) * plotW;
  const yOf = (val: number) => pad.top + (1 - (val - minY) / ySpan) * plotH;

  const buildPath = (ws: number[], vals: number[]) =>
    ws
      .map((w, i) => {
        const v = Number.isFinite(vals[i]) ? vals[i] : 0;
        return `${i === 0 ? 'M' : 'L'} ${xOf(w).toFixed(1)} ${yOf(v).toFixed(1)}`;
      })
      .join(' ');

  const primaryW = preprocessed?.wavelengths ?? wavelengths;
  const primaryPath = buildPath(primaryW, primarySeries);
  const secondaryPath = secondaryRawSeries ? buildPath(wavelengths, secondaryRawSeries) : null;
  const comparisonPath =
    mode === 'reflectance' && comparisonReflectance && comparisonWavelengths
      ? buildPath(comparisonWavelengths, comparisonReflectance)
      : null;

  const areaPath =
    mode === 'reflectance' && primaryW.length > 1
      ? `${primaryPath} L ${xOf(primaryW[primaryW.length - 1]).toFixed(1)} ${yOf(minY).toFixed(
          1
        )} L ${xOf(primaryW[0]).toFixed(1)} ${yOf(minY).toFixed(1)} Z`
      : null;

  const yTicks = [0, 0.25, 0.5, 0.75, 1].map((t) => minY + t * ySpan);
  const xTicks = [400, 500, 600, 700, 800, 900, 1000].filter(
    (w) => w >= minW - 20 && w <= maxW + 20
  );

  const activeHoverW =
    hoverIdx !== null && primaryW[hoverIdx] !== undefined ? primaryW[hoverIdx] : null;
  const activeHoverVal =
    hoverIdx !== null && primarySeries[hoverIdx] !== undefined ? primarySeries[hoverIdx] : null;

  const strokePrimary =
    mode === 'derivative'
      ? '#F59E0B'
      : mode === 'snv'
      ? '#0EA5E9'
      : dark
      ? '#34D399'
      : '#047857';

  return (
    <div className="relative w-full">
      <div
        className={`flex flex-wrap items-center justify-between gap-2 mb-2 text-xs ${
          dark ? 'text-slate-300' : 'text-slate-600'
        }`}
      >
        <div className="flex flex-wrap items-center gap-4">
          <span
            className={`inline-flex items-center gap-1.5 font-medium ${
              dark ? 'text-white' : 'text-slate-800'
            }`}
          >
            <span
              className="inline-block w-3 h-0.5"
              style={{ backgroundColor: strokePrimary }}
            />
            {mode === 'reflectance'
              ? 'Savitzky-Golay Smoothed'
              : mode === 'snv'
              ? 'SNV Normalized (mean 0, std 1)'
              : '1st Derivative (dR/dλ)'}
          </span>
          {comparisonPath && (
            <span
              className={`inline-flex items-center gap-1.5 ${
                dark ? 'text-emerald-300' : 'text-emerald-700'
              }`}
            >
              <span className="inline-block w-3 h-0 border-t-2 border-dotted border-emerald-500" />
              {comparisonLabel}
            </span>
          )}
          {secondaryRawSeries && (
            <span className="inline-flex items-center gap-1.5 opacity-75">
              <span className="inline-block w-3 h-0 border-t border-dashed border-slate-400" />
              Raw Input
            </span>
          )}
        </div>
        <div
          className={`font-mono tabular-nums px-2 py-0.5 rounded border ${
            dark
              ? 'text-teal-200 bg-slate-800 border-slate-700'
              : 'text-slate-700 bg-slate-100 border-slate-200'
          }`}
        >
          {activeHoverW !== null && activeHoverVal !== null
            ? `λ = ${activeHoverW} nm · ${yLabel}: ${activeHoverVal.toFixed(4)}`
            : 'Hover band to probe reflectance'}
        </div>
      </div>

      <svg
        viewBox={`0 0 ${width} ${height}`}
        className={`w-full h-auto border rounded-md cursor-crosshair select-none ${
          dark ? 'bg-[#07130F] border-emerald-900/60' : 'bg-white border-emerald-200/80'
        }`}
        onMouseLeave={() => setHoverIdx(null)}
      >
        {/* UV Dropped Bad Band Zone (< 395 nm) */}
        {minW < 395 && (
          <g>
            <rect
              x={pad.left}
              y={pad.top}
              width={Math.max(0, xOf(395) - pad.left)}
              height={plotH}
              fill={dark ? '#450A0A' : '#FEF2F2'}
              fillOpacity={dark ? 0.45 : 1}
            />
            <text
              x={pad.left + 4}
              y={pad.top + 12}
              className={`${dark ? 'fill-rose-300' : 'fill-rose-700'} text-[9px] font-mono`}
            >
              365nm dropped
            </text>
          </g>
        )}

        {/* Red-Edge reference band 680-740 nm */}
        <rect
          x={xOf(680)}
          y={pad.top}
          width={Math.max(4, xOf(740) - xOf(680))}
          height={plotH}
          fill={dark ? '#134E4A' : '#F0FDFA'}
          fillOpacity={dark ? 0.3 : 1}
        />
        <text
          x={xOf(684)}
          y={pad.top + 12}
          className={`${dark ? 'fill-teal-300' : 'fill-teal-800'} text-[9px] font-mono`}
        >
          Red-Edge
        </text>

        {/* Chlorophyll 660nm and NIR 850nm guide labels */}
        <line
          x1={xOf(660)}
          y1={pad.top}
          x2={xOf(660)}
          y2={pad.top + plotH}
          stroke={dark ? '#334155' : '#E2E8F0'}
          strokeDasharray="2 3"
        />
        <line
          x1={xOf(850)}
          y1={pad.top}
          x2={xOf(850)}
          y2={pad.top + plotH}
          stroke={dark ? '#334155' : '#E2E8F0'}
          strokeDasharray="2 3"
        />

        {/* Horizontal Grid */}
        {yTicks.map((tick, idx) => (
          <g key={idx}>
            <line
              x1={pad.left}
              y1={yOf(tick)}
              x2={width - pad.right}
              y2={yOf(tick)}
              stroke={dark ? '#1E293B' : '#E2E8F0'}
              strokeWidth={1}
            />
            <text
              x={pad.left - 8}
              y={yOf(tick) + 3}
              textAnchor="end"
              className={`${dark ? 'fill-slate-400' : 'fill-slate-500'} text-[10px] font-mono tabular-nums`}
            >
              {tick.toFixed(2)}
            </text>
          </g>
        ))}

        {/* Vertical Wavelength Grid */}
        {xTicks.map((nm) => (
          <g key={nm}>
            <line
              x1={xOf(nm)}
              y1={pad.top}
              x2={xOf(nm)}
              y2={pad.top + plotH}
              stroke={dark ? '#0F172A' : '#F1F5F9'}
              strokeWidth={1}
            />
            <text
              x={xOf(nm)}
              y={height - 14}
              textAnchor="middle"
              className={`${dark ? 'fill-slate-400' : 'fill-slate-500'} text-[10px] font-mono tabular-nums`}
            >
              {nm}
            </text>
          </g>
        ))}

        <text
          x={width / 2}
          y={height - 2}
          textAnchor="middle"
          className={`${dark ? 'fill-slate-400' : 'fill-slate-500'} text-[10px]`}
        >
          Wavelength (nm)
        </text>

        {/* Zero line for SNV / derivative */}
        {minY < 0 && maxY > 0 && (
          <line
            x1={pad.left}
            y1={yOf(0)}
            x2={width - pad.right}
            y2={yOf(0)}
            stroke="#94A3B8"
            strokeDasharray="3 3"
            strokeWidth={1}
          />
        )}

        {areaPath && (
          <path d={areaPath} fill={strokePrimary} fillOpacity={dark ? 0.14 : 0.08} />
        )}

        {/* Healthy Reference Overlay */}
        {comparisonPath && (
          <path
            d={comparisonPath}
            fill="none"
            stroke="#10B981"
            strokeWidth={1.75}
            strokeDasharray="3 3"
          />
        )}

        {/* Secondary Raw Curve */}
        {secondaryPath && (
          <path
            d={secondaryPath}
            fill="none"
            stroke={dark ? '#64748B' : '#94A3B8'}
            strokeWidth={1.5}
            strokeDasharray="4 3"
          />
        )}

        {/* Primary Processed Curve */}
        <path
          d={primaryPath}
          fill="none"
          stroke={strokePrimary}
          strokeWidth={2.5}
          className="transition-all duration-150"
        />

        {/* Data points & hover columns */}
        {primaryW.map((w, i) => {
          const val = primarySeries[i];
          if (!Number.isFinite(val)) return null;
          const cx = xOf(w);
          const cy = yOf(val);
          const isHovered = hoverIdx === i;
          return (
            <g key={w} onMouseEnter={() => setHoverIdx(i)}>
              {isHovered && (
                <line
                  x1={cx}
                  y1={pad.top}
                  x2={cx}
                  y2={pad.top + plotH}
                  stroke={strokePrimary}
                  strokeWidth={1}
                  strokeDasharray="2 2"
                />
              )}
              <circle
                cx={cx}
                cy={cy}
                r={isHovered ? 5 : activeWavelengths.length > 20 ? 2 : 3.5}
                fill={isHovered ? strokePrimary : dark ? '#0F172A' : '#FFFFFF'}
                stroke={strokePrimary}
                strokeWidth={1.75}
              />
              <rect
                x={cx - Math.max(6, plotW / (primaryW.length * 2))}
                y={pad.top}
                width={Math.max(12, plotW / primaryW.length)}
                height={plotH}
                fill="transparent"
              />
            </g>
          );
        })}
      </svg>
    </div>
  );
};

interface NdviForecastChartProps {
  forecast: ForecastResponse;
  comparisonForecast?: ForecastResponse | null;
  interventionRecoveryPct?: number;
  height?: number;
}

export const NdviForecastChart: React.FC<NdviForecastChartProps> = ({
  forecast,
  comparisonForecast = null,
  interventionRecoveryPct = 0,
  height = 300,
}) => {
  const [hoveredHorizon, setHoveredHorizon] = useState<number | null>(null);

  const width = 680;
  const pad = { top: 24, right: 28, bottom: 42, left: 52 };
  const plotW = width - pad.left - pad.right;
  const plotH = height - pad.top - pad.bottom;

  const hist = forecast.historical;
  const latestDay = hist[hist.length - 1]?.dayIndex ?? 0;
  const firstDay = hist[0]?.dayIndex ?? 0;

  const horizonPoints = forecast.horizons.map((h) => {
    const recoveryLift =
      interventionRecoveryPct > 0
        ? Math.max(0, (h.persistenceBaseline - h.rfPrediction + 0.025) * (interventionRecoveryPct / 100) * (h.step / 3))
        : 0;
    return {
      ...h,
      dayIndex: latestDay + h.calendarDaysAhead,
      intervenedPrediction: Number(Math.min(0.92, h.rfPrediction + recoveryLift).toFixed(4)),
    };
  });

  const compHist = comparisonForecast?.historical ?? [];
  const compLatestDay = compHist[compHist.length - 1]?.dayIndex ?? latestDay;
  const compHorizons =
    comparisonForecast?.horizons.map((h) => ({
      ...h,
      dayIndex: compLatestDay + h.calendarDaysAhead,
    })) ?? [];

  const maxDay = Math.max(
    horizonPoints[horizonPoints.length - 1]?.dayIndex ?? latestDay + 9,
    compHorizons[compHorizons.length - 1]?.dayIndex ?? 0
  );
  const daySpan = Math.max(5, maxDay - firstDay);

  const allY = [
    ...hist.map((h) => h.ndvi),
    ...compHist.map((h) => h.ndvi),
    ...horizonPoints.flatMap((h) => [
      h.rfPrediction,
      h.intervenedPrediction,
      h.linearTrendBaseline,
      h.persistenceBaseline,
      h.lower90,
      h.upper90,
    ]),
    ...compHorizons.map((h) => h.rfPrediction),
  ];
  const minY = Math.max(0, Math.floor((Math.min(...allY) - 0.06) * 10) / 10);
  const maxY = Math.min(1, Math.ceil((Math.max(...allY) + 0.06) * 10) / 10);
  const ySpan = Math.max(0.15, maxY - minY);

  const xOf = (day: number) => pad.left + ((day - firstDay) / daySpan) * plotW;
  const yOf = (val: number) => pad.top + (1 - (val - minY) / ySpan) * plotH;

  const histPath = hist
    .map((h, i) => `${i === 0 ? 'M' : 'L'} ${xOf(h.dayIndex).toFixed(1)} ${yOf(h.ndvi).toFixed(1)}`)
    .join(' ');

  const latestPt = hist[hist.length - 1];
  const rfPath =
    `M ${xOf(latestPt.dayIndex).toFixed(1)} ${yOf(latestPt.ndvi).toFixed(1)} ` +
    horizonPoints
      .map((h) => `L ${xOf(h.dayIndex).toFixed(1)} ${yOf(h.rfPrediction).toFixed(1)}`)
      .join(' ');

  const intervenedPath =
    interventionRecoveryPct > 0
      ? `M ${xOf(latestPt.dayIndex).toFixed(1)} ${yOf(latestPt.ndvi).toFixed(1)} ` +
        horizonPoints
          .map((h) => `L ${xOf(h.dayIndex).toFixed(1)} ${yOf(h.intervenedPrediction).toFixed(1)}`)
          .join(' ')
      : null;

  const linearPath =
    `M ${xOf(latestPt.dayIndex).toFixed(1)} ${yOf(latestPt.ndvi).toFixed(1)} ` +
    horizonPoints
      .map((h) => `L ${xOf(h.dayIndex).toFixed(1)} ${yOf(h.linearTrendBaseline).toFixed(1)}`)
      .join(' ');

  const persistencePath =
    `M ${xOf(latestPt.dayIndex).toFixed(1)} ${yOf(latestPt.ndvi).toFixed(1)} ` +
    horizonPoints
      .map((h) => `L ${xOf(h.dayIndex).toFixed(1)} ${yOf(h.persistenceBaseline).toFixed(1)}`)
      .join(' ');

  const compFullPath =
    comparisonForecast && compHist.length > 0
      ? compHist
          .map(
            (h, i) =>
              `${i === 0 ? 'M' : 'L'} ${xOf(h.dayIndex).toFixed(1)} ${yOf(h.ndvi).toFixed(1)}`
          )
          .join(' ') +
        ' ' +
        compHorizons
          .map((h) => `L ${xOf(h.dayIndex).toFixed(1)} ${yOf(h.rfPrediction).toFixed(1)}`)
          .join(' ')
      : null;

  const upperCoords = [
    `${xOf(latestPt.dayIndex).toFixed(1)},${yOf(latestPt.ndvi).toFixed(1)}`,
    ...horizonPoints.map((h) => `${xOf(h.dayIndex).toFixed(1)},${yOf(h.upper90).toFixed(1)}`),
  ];
  const lowerCoords = [
    ...horizonPoints
      .slice()
      .reverse()
      .map((h) => `${xOf(h.dayIndex).toFixed(1)},${yOf(h.lower90).toFixed(1)}`),
    `${xOf(latestPt.dayIndex).toFixed(1)},${yOf(latestPt.ndvi).toFixed(1)}`,
  ];
  const conformalPolygon = [...upperCoords, ...lowerCoords].join(' ');

  const yTicks = [0, 0.25, 0.5, 0.75, 1].map((t) => minY + t * ySpan);
  const activeHorizon =
    hoveredHorizon !== null
      ? horizonPoints.find((h) => h.step === hoveredHorizon) ?? horizonPoints[2]
      : horizonPoints[2];

  return (
    <div className="w-full">
      <div className="flex flex-wrap items-center justify-between gap-2 mb-2 text-xs text-slate-600">
        <div className="flex flex-wrap items-center gap-3.5">
          <span className="inline-flex items-center gap-1.5 font-medium text-slate-800">
            <span className="inline-block w-3 h-0.5 bg-slate-900" />
            {forecast.plantId} Observed
          </span>
          <span className="inline-flex items-center gap-1.5 font-medium text-teal-800">
            <span className="inline-block w-3 h-0.5 bg-teal-700" />
            Lag-RF (+90% Conformal)
          </span>
          {intervenedPath && (
            <span className="inline-flex items-center gap-1.5 font-medium text-emerald-700">
              <span className="inline-block w-3 h-0.5 bg-emerald-500" />
              Irrigation Recovery Sim
            </span>
          )}
          {compFullPath && comparisonForecast && (
            <span className="inline-flex items-center gap-1.5 font-medium text-indigo-700">
              <span className="inline-block w-3 h-0 border-t-2 border-dashed border-indigo-500" />
              Compare: {comparisonForecast.plantId}
            </span>
          )}
          <span className="inline-flex items-center gap-1.5 text-amber-700">
            <span className="inline-block w-3 h-0 border-t border-dotted border-amber-600" />
            Linear-Trend
          </span>
          <span className="inline-flex items-center gap-1.5 text-slate-500">
            <span className="inline-block w-3 h-0 border-t border-dashed border-slate-500" />
            Persistence
          </span>
        </div>
        {activeHorizon && (
          <div className="font-mono tabular-nums text-slate-700 bg-slate-100 px-2 py-0.5 rounded border border-slate-200">
            k=+{activeHorizon.step} (+{activeHorizon.calendarDaysAhead}d · {activeHorizon.targetDate}): RF{' '}
            {activeHorizon.rfPrediction.toFixed(3)} [{activeHorizon.lower90.toFixed(3)},{' '}
            {activeHorizon.upper90.toFixed(3)}]
          </div>
        )}
      </div>

      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="w-full h-auto bg-white border border-slate-200 rounded-md select-none"
      >
        <rect
          x={xOf(latestDay)}
          y={pad.top}
          width={Math.max(10, width - pad.right - xOf(latestDay))}
          height={plotH}
          fill="#F8FAFC"
        />
        <line
          x1={xOf(latestDay)}
          y1={pad.top}
          x2={xOf(latestDay)}
          y2={pad.top + plotH}
          stroke="#CBD5E1"
          strokeDasharray="3 3"
        />
        <text x={xOf(latestDay) + 6} y={pad.top + 12} className="fill-slate-500 text-[9px] font-mono">
          Forecast Horizon (Calendar Days)
        </text>

        {yTicks.map((t, i) => (
          <g key={i}>
            <line
              x1={pad.left}
              y1={yOf(t)}
              x2={width - pad.right}
              y2={yOf(t)}
              stroke="#E2E8F0"
              strokeWidth={1}
            />
            <text
              x={pad.left - 8}
              y={yOf(t) + 3}
              textAnchor="end"
              className="fill-slate-500 text-[10px] font-mono tabular-nums"
            >
              {t.toFixed(2)}
            </text>
          </g>
        ))}

        {forecast.earlyDetection.flaggedStressDay !== null && (
          <g>
            <line
              x1={xOf(forecast.earlyDetection.flaggedStressDay)}
              y1={pad.top}
              x2={xOf(forecast.earlyDetection.flaggedStressDay)}
              y2={pad.top + plotH}
              stroke="#0F766E"
              strokeWidth={1.25}
              strokeDasharray="2 2"
            />
            <text
              x={xOf(forecast.earlyDetection.flaggedStressDay) + 4}
              y={pad.top + plotH - 8}
              className="fill-teal-800 text-[9px] font-mono"
            >
              Flagged Day {forecast.earlyDetection.flaggedStressDay}
            </text>
          </g>
        )}
        {forecast.earlyDetection.visibleOnsetDay !== null && (
          <g>
            <line
              x1={xOf(forecast.earlyDetection.visibleOnsetDay)}
              y1={pad.top}
              x2={xOf(forecast.earlyDetection.visibleOnsetDay)}
              y2={pad.top + plotH}
              stroke="#DC2626"
              strokeWidth={1.25}
              strokeDasharray="2 2"
            />
            <text
              x={xOf(forecast.earlyDetection.visibleOnsetDay) + 4}
              y={pad.top + 24}
              className="fill-rose-700 text-[9px] font-mono"
            >
              Visible Onset Day {forecast.earlyDetection.visibleOnsetDay}
            </text>
          </g>
        )}

        <polygon points={conformalPolygon} fill="#0F766E" fillOpacity={0.14} />

        {compFullPath && (
          <path
            d={compFullPath}
            fill="none"
            stroke="#4F46E5"
            strokeWidth={1.75}
            strokeDasharray="5 3"
          />
        )}

        <path
          d={persistencePath}
          fill="none"
          stroke="#64748B"
          strokeWidth={1.5}
          strokeDasharray="4 4"
        />
        <path
          d={linearPath}
          fill="none"
          stroke="#D97706"
          strokeWidth={1.75}
          strokeDasharray="2 3"
        />
        <path d={histPath} fill="none" stroke="#0F172A" strokeWidth={2.25} />
        <path d={rfPath} fill="none" stroke="#0F766E" strokeWidth={2.5} />

        {intervenedPath && (
          <path d={intervenedPath} fill="none" stroke="#10B981" strokeWidth={2.25} />
        )}

        {hist.map((h) => (
          <g key={h.dayIndex}>
            <circle cx={xOf(h.dayIndex)} cy={yOf(h.ndvi)} r={3} fill="#0F172A" />
            <text
              x={xOf(h.dayIndex)}
              y={height - 14}
              textAnchor="middle"
              className="fill-slate-400 text-[9px] font-mono tabular-nums"
            >
              d{h.dayIndex}
            </text>
          </g>
        ))}

        {horizonPoints.map((h) => (
          <g
            key={h.step}
            className="cursor-pointer"
            onMouseEnter={() => setHoveredHorizon(h.step)}
          >
            <circle
              cx={xOf(h.dayIndex)}
              cy={yOf(h.rfPrediction)}
              r={hoveredHorizon === h.step ? 5.5 : 4}
              fill="#0F766E"
              stroke="#FFFFFF"
              strokeWidth={1.5}
            />
            {intervenedPath && (
              <circle
                cx={xOf(h.dayIndex)}
                cy={yOf(h.intervenedPrediction)}
                r={3.5}
                fill="#10B981"
                stroke="#FFFFFF"
                strokeWidth={1.25}
              />
            )}
            <text
              x={xOf(h.dayIndex)}
              y={height - 14}
              textAnchor="middle"
              className="fill-teal-800 text-[9px] font-mono font-semibold tabular-nums"
            >
              +{h.calendarDaysAhead}d
            </text>
          </g>
        ))}

        <text x={width / 2} y={height - 2} textAnchor="middle" className="fill-slate-500 text-[10px]">
          Trial Timeline (Calendar Days)
        </text>
      </svg>
    </div>
  );
};

interface ShapAttributionChartProps {
  attributions: ShapContribution[];
}

export const ShapAttributionChart: React.FC<ShapAttributionChartProps> = ({ attributions }) => {
  const top = attributions.slice(0, 8);
  const maxAbs = Math.max(0.25, ...top.map((a) => Math.abs(a.shapValue)));

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between text-xs text-slate-500 pb-1 border-b border-slate-200">
        <span>Feature / Band</span>
        <span>SHAP Logit Contribution (← Control · Stress →)</span>
      </div>
      {top.map((item) => {
        const pct = Math.min(48, (Math.abs(item.shapValue) / maxAbs) * 48);
        const isStress = item.shapValue >= 0;
        return (
          <div key={item.feature} className="grid grid-cols-12 items-center gap-2 text-xs py-0.5">
            <div className="col-span-4 truncate font-medium text-slate-700" title={item.feature}>
              {item.feature}
            </div>
            <div className="col-span-2 text-right font-mono tabular-nums text-slate-500">
              {item.value.toFixed(3)}
            </div>
            <div className="col-span-4 relative h-4 bg-slate-100 rounded-sm overflow-hidden">
              <div className="absolute left-1/2 top-0 bottom-0 w-px bg-slate-300" />
              <div
                className={`absolute top-0.5 bottom-0.5 rounded-xs transition-all duration-200 ${
                  isStress ? 'bg-amber-600' : 'bg-teal-700'
                }`}
                style={{
                  left: isStress ? '50%' : `${50 - pct}%`,
                  width: `${pct}%`,
                }}
              />
            </div>
            <div
              className={`col-span-2 text-right font-mono tabular-nums font-medium ${
                isStress ? 'text-amber-700' : 'text-teal-800'
              }`}
            >
              {item.shapValue >= 0 ? '+' : ''}
              {item.shapValue.toFixed(3)}
            </div>
          </div>
        );
      })}
    </div>
  );
};

interface PlantFoldAllocationMatrixProps {
  splitStrategy: SplitStrategy;
}

export const PlantFoldAllocationMatrix: React.FC<PlantFoldAllocationMatrixProps> = ({
  splitStrategy,
}) => {
  const plants = Array.from({ length: 25 }, (_, i) => {
    const id = `P${String(i + 1).padStart(2, '0')}`;
    const isValInGrouped = i >= 20; // last 5 plants strictly held out
    const state =
      splitStrategy === 'naive'
        ? i === 24
          ? 'val'
          : 'leaked' // 24/25 plants appear in BOTH train and val under random scan splitting
        : isValInGrouped
        ? 'val'
        : 'train';
    return { id, state };
  });

  return (
    <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-md space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <span className="font-semibold text-slate-800">
          Plant-ID Fold Allocation Visualizer (25 Sample Plants)
        </span>
        <div className="flex items-center gap-3 text-[11px]">
          <span className="inline-flex items-center gap-1 text-slate-600">
            <span className="w-2.5 h-2.5 rounded-xs bg-slate-300 inline-block" /> Train Only
          </span>
          <span className="inline-flex items-center gap-1 text-teal-800">
            <span className="w-2.5 h-2.5 rounded-xs bg-teal-700 inline-block" /> Held-Out Val
          </span>
          <span className="inline-flex items-center gap-1 text-rose-700">
            <span className="w-2.5 h-2.5 rounded-xs bg-rose-600 inline-block" /> Leaked (Train + Val)
          </span>
        </div>
      </div>

      <div className="grid grid-cols-5 sm:grid-cols-13 lg:grid-cols-13 gap-1.5 font-mono text-[10px]">
        {plants.map((p) => (
          <div
            key={p.id}
            title={
              p.state === 'leaked'
                ? `${p.id}: Replicates landed in BOTH train & validation folds!`
                : p.state === 'val'
                ? `${p.id}: Strictly held-out validation plant`
                : `${p.id}: Training fold only`
            }
            className={`py-1 text-center rounded transition-colors ${
              p.state === 'leaked'
                ? 'bg-rose-600 text-white font-semibold'
                : p.state === 'val'
                ? 'bg-teal-700 text-white font-semibold'
                : 'bg-slate-200 text-slate-700'
            }`}
          >
            {p.id}
          </div>
        ))}
      </div>
    </div>
  );
};

interface LeakageFoldChartProps {
  result: LeakageLabResult;
}

export const LeakageFoldChart: React.FC<LeakageFoldChartProps> = ({ result }) => {
  return (
    <div className="space-y-4">
      <PlantFoldAllocationMatrix splitStrategy={result.splitStrategy} />

      <div className="space-y-2">
        {result.foldScores.map((f) => {
          const widthPct = Math.min(100, Math.max(10, f.macroF1 * 100));
          const barColor =
            result.splitStrategy === 'naive'
              ? 'bg-rose-600'
              : result.splitStrategy === 'label_shuffle'
              ? 'bg-slate-400'
              : 'bg-teal-700';
          return (
            <div key={f.fold} className="grid grid-cols-12 items-center gap-3 text-xs">
              <span className="col-span-2 font-mono text-slate-600">Fold {f.fold}</span>
              <div className="col-span-6 h-5 bg-slate-100 rounded-sm overflow-hidden relative">
                <div
                  className="absolute top-0 bottom-0 w-px bg-slate-400 z-10"
                  style={{ left: '50%' }}
                  title="0.50 Chance Baseline"
                />
                <div
                  className={`h-full ${barColor} transition-all duration-200`}
                  style={{ width: `${widthPct}%` }}
                />
              </div>
              <span className="col-span-2 text-right font-mono tabular-nums font-semibold text-slate-900">
                {f.macroF1.toFixed(4)}
              </span>
              <span className="col-span-2 text-right font-mono tabular-nums text-slate-500">
                {f.overlapPlants} overlap
              </span>
            </div>
          );
        })}
      </div>

      <div className="pt-3 border-t border-slate-200">
        <div className="text-xs font-medium text-slate-700 mb-2">
          Out-of-Fold Confusion Matrix (2,272 Zenodo Scans)
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs font-mono tabular-nums">
          <div className="p-2.5 bg-slate-50 border border-slate-200 rounded">
            <div className="text-slate-500 text-[11px]">True Control (TN)</div>
            <div className="text-base font-semibold text-slate-900">{result.confusionMatrix.tn}</div>
          </div>
          <div className="p-2.5 bg-amber-50/70 border border-amber-200 rounded">
            <div className="text-amber-800 text-[11px]">False Stress (FP)</div>
            <div className="text-base font-semibold text-amber-900">{result.confusionMatrix.fp}</div>
          </div>
          <div className="p-2.5 bg-amber-50/70 border border-amber-200 rounded">
            <div className="text-amber-800 text-[11px]">Missed Stress (FN)</div>
            <div className="text-base font-semibold text-amber-900">{result.confusionMatrix.fn}</div>
          </div>
          <div className="p-2.5 bg-teal-50/70 border border-teal-200 rounded">
            <div className="text-teal-800 text-[11px]">True Stress (TP)</div>
            <div className="text-base font-semibold text-teal-900">{result.confusionMatrix.tp}</div>
          </div>
        </div>
      </div>
    </div>
  );
};
