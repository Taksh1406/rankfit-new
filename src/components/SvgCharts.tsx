import React, {useState} from 'react';
import {Check, Sparkles, Trophy, X, AlertCircle} from 'lucide-react';
import type {RankInfo, ToastNotice} from '../types/rankfit';
import {TIERS} from '../utils/rankfitLogic';

export function ProgressRing({
  value,
  max,
  size = 104,
  strokeWidth = 9,
  color = 'var(--rf-ring-primary, #C8F135)',
  trackColor = 'var(--rf-ring-track, rgba(20, 25, 22, 0.09))',
  children,
}: {
  value: number;
  max: number;
  size?: number;
  strokeWidth?: number;
  color?: string;
  trackColor?: string;
  children?: React.ReactNode;
}) {
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const pct = max > 0 ? Math.max(0, Math.min(1, value / max)) : 0;
  const offset = circumference * (1 - pct);

  return (
    <div
      className="rf-ring-wrap relative inline-flex items-center justify-center shrink-0"
      style={{width: size, height: size}}
    >
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90 overflow-visible">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke={trackColor}
          strokeWidth={strokeWidth}
          className="rf-ring-track"
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke={color}
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          className="rf-ring-value"
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          style={{transition: 'stroke-dashoffset 450ms cubic-bezier(0.16, 1, 0.3, 1)'}}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
        {children}
      </div>
    </div>
  );
}

export function InteractiveBarChart({
  title,
  subtitle,
  data,
  unit = '',
  color = 'var(--rf-chart-bar, #141916)',
  accentColor = 'var(--rf-chart-accent, #C8F135)',
  emptyMessage = 'Log entries to build this chart.',
}: {
  title: string;
  subtitle: string;
  data: Array<{label: string; value: number | null}>;
  unit?: string;
  color?: string;
  accentColor?: string;
  emptyMessage?: string;
}) {
  const [hovered, setHovered] = useState<number | null>(null);
  const validValues = data.map(d => d.value).filter((v): v is number => typeof v === 'number' && Number.isFinite(v));
  const maxVal = validValues.reduce((m, v) => Math.max(m, v), 0);
  const avgVal = validValues.length > 0 ? validValues.reduce((s, v) => s + v, 0) / validValues.length : 0;
  const activeItem = hovered !== null ? data[hovered] : null;

  return (
    <div className="rf-card rf-chart-card rounded-2xl bg-surface border border-line p-5">
      <div className="flex items-start justify-between gap-4 mb-5">
        <div className="min-w-0">
          <h3 className="text-base font-bold text-ink leading-tight">{title}</h3>
          <p className="text-xs text-ink-subtle mt-1">{subtitle}</p>
        </div>
        <div className="text-right min-w-[82px] shrink-0">
          {activeItem ? (
            <>
              <div className="font-mono text-sm font-bold text-ink tabular-nums">
                {activeItem.value === null ? '—' : `${Math.round(activeItem.value).toLocaleString()}${unit ? ` ${unit}` : ''}`}
              </div>
              <div className="text-[11px] text-ink-subtle">{activeItem.label}</div>
            </>
          ) : validValues.length > 0 ? (
            <>
              <div className="font-mono text-sm font-bold text-ink tabular-nums">
                {Math.round(maxVal).toLocaleString()}{unit ? ` ${unit}` : ''}
              </div>
              <div className="text-[11px] text-ink-subtle tabular-nums">
                Peak · avg {Math.round(avgVal).toLocaleString()}
              </div>
            </>
          ) : null}
        </div>
      </div>

      {data.length === 0 || validValues.length === 0 ? (
        <div className="rf-empty h-[140px] flex items-center justify-center text-sm text-ink-subtle rounded-xl bg-canvas px-4 text-center">
          {emptyMessage}
        </div>
      ) : (
        <div className="relative overflow-x-auto pb-1">
          <div className="flex items-stretch gap-2">
            {/* Compact Y-axis scale */}
            <div className="hidden sm:flex flex-col justify-between h-[116px] pr-1 text-[10px] font-mono text-ink-subtle tabular-nums shrink-0 text-right min-w-[36px]">
              <span>{maxVal >= 1000 ? `${(maxVal / 1000).toFixed(1)}k` : Math.round(maxVal)}</span>
              <span>{maxVal >= 1000 ? `${(maxVal / 2000).toFixed(1)}k` : Math.round(maxVal / 2)}</span>
              <span>0</span>
            </div>

            <div className="flex-1 flex items-end gap-2 h-[148px] min-w-0">
              {data.map((item, idx) => {
                const isHover = hovered === idx;
                const isPeak = item.value !== null && item.value > 0 && item.value === maxVal;
                const heightPct = maxVal > 0 && item.value && item.value > 0
                  ? Math.max(9, (item.value / maxVal) * 100)
                  : 0;
                return (
                  <button
                    key={`${item.label}-${idx}`}
                    type="button"
                    onMouseEnter={() => setHovered(idx)}
                    onMouseLeave={() => setHovered(null)}
                    onFocus={() => setHovered(idx)}
                    onBlur={() => setHovered(null)}
                    aria-label={`${item.label}: ${item.value === null ? 'No data' : `${Math.round(item.value).toLocaleString()} ${unit}`}`}
                    className="flex-1 min-w-[30px] h-full flex flex-col items-center justify-end gap-2 group focus-visible:outline-offset-0"
                  >
                    <div className="rf-chart-track w-full max-w-[38px] h-[116px] rounded-lg bg-canvas flex items-end overflow-hidden p-0.5 transition-colors relative">
                      {item.value === null ? (
                        <div className="w-full h-full flex items-center justify-center text-[11px] font-mono text-ink-subtle/60">—</div>
                      ) : item.value === 0 ? (
                        <div
                          className="w-full rounded-sm transition-all duration-300 rf-chart-zero"
                          style={{
                            height: '3px',
                            backgroundColor: isHover ? accentColor : 'var(--rf-chart-zero, rgba(20, 25, 22, 0.14))',
                          }}
                        />
                      ) : (
                        <div
                          className={`w-full rounded-md transition-all duration-300 rf-chart-bar ${isHover || isPeak ? 'rf-chart-bar-peak' : ''}`}
                          style={{
                            height: `${heightPct}%`,
                            backgroundColor: isHover || isPeak ? accentColor : color,
                            opacity: hovered !== null && !isHover ? 0.45 : 1,
                          }}
                        />
                      )}
                    </div>
                    <span className="text-[11px] font-mono text-ink-subtle truncate max-w-full group-hover:text-ink transition-colors tabular-nums">
                      {item.label}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
          <div className="flex items-center justify-end gap-4 mt-3 text-[11px] text-ink-subtle">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-sm inline-block shrink-0" style={{backgroundColor: color}} />
              Value
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-sm inline-block shrink-0" style={{backgroundColor: accentColor}} />
              Peak / Focus
            </span>
          </div>
        </div>
      )}
    </div>
  );
}

export function TrendLineChart({
  title,
  subtitle,
  data,
  unit = '',
  strokeColor = 'var(--rf-line-stroke, #1F54C2)',
  accentColor = 'var(--rf-chart-accent, #C8F135)',
  emptyMessage = 'Log at least one qualifying set to chart this trend.',
}: {
  title: string;
  subtitle: string;
  data: Array<{label: string; value: number | null}>;
  unit?: string;
  strokeColor?: string;
  accentColor?: string;
  emptyMessage?: string;
}) {
  const [hovered, setHovered] = useState<number | null>(null);
  const points = data
    .map((d, idx) => ({idx, label: d.label, value: d.value}))
    .filter((d): d is {idx: number; label: string; value: number} => typeof d.value === 'number' && Number.isFinite(d.value));

  const minVal = points.length ? Math.min(...points.map(p => p.value)) : 0;
  const maxVal = points.length ? Math.max(...points.map(p => p.value)) : 0;
  const span = Math.max(1, maxVal - minVal);
  const yMin = Math.max(0, Math.floor((minVal - span * 0.2) / 2.5) * 2.5);
  const yMax = Math.ceil((maxVal + span * 0.2) / 2.5) * 2.5;
  const ySpan = Math.max(1, yMax - yMin);

  const W = 560;
  const H = 176;
  const padL = 44;
  const padR = 16;
  const padT = 16;
  const padB = 30;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;

  const getX = (i: number) =>
    data.length <= 1 ? padL + plotW / 2 : padL + (i / (data.length - 1)) * plotW;
  const getY = (val: number) => padT + (1 - (val - yMin) / ySpan) * plotH;

  const linePath = points
    .map((pt, i) => `${i === 0 ? 'M' : 'L'} ${getX(pt.idx).toFixed(1)} ${getY(pt.value).toFixed(1)}`)
    .join(' ');

  const areaPath =
    points.length >= 2
      ? `${linePath} L ${getX(points[points.length - 1].idx).toFixed(1)} ${(padT + plotH).toFixed(1)} L ${getX(points[0].idx).toFixed(1)} ${(padT + plotH).toFixed(1)} Z`
      : '';

  const activePoint =
    hovered !== null ? points.find(p => p.idx === hovered) ?? null : points[points.length - 1] ?? null;

  const delta =
    points.length >= 2 ? Math.round((points[points.length - 1].value - points[0].value) * 10) / 10 : null;

  const labelStep = data.length > 8 ? Math.ceil(data.length / 6) : 1;

  return (
    <div className="rf-card rf-chart-card rf-line-chart-card rounded-2xl bg-surface border border-line p-5">
      <div className="flex items-start justify-between gap-4 mb-4">
        <div className="min-w-0">
          <h3 className="text-base font-bold text-ink leading-tight">{title}</h3>
          <p className="text-xs text-ink-subtle mt-1">{subtitle}</p>
        </div>
        <div className="text-right shrink-0">
          {activePoint ? (
            <>
              <div className="font-mono text-sm font-bold text-ink tabular-nums">
                {Math.round(activePoint.value * 10) / 10}{unit ? ` ${unit}` : ''}
              </div>
              <div className="text-[11px] text-ink-subtle tabular-nums">
                {activePoint.label}
                {delta !== null && hovered === null && (
                  <span className="ml-1.5 font-semibold text-emerald">
                    {delta > 0 ? `+${delta}` : delta}{unit ? ` ${unit}` : ''}
                  </span>
                )}
              </div>
            </>
          ) : null}
        </div>
      </div>

      {points.length === 0 ? (
        <div className="rf-empty h-[160px] flex items-center justify-center text-sm text-ink-subtle rounded-xl bg-canvas px-4 text-center">
          {emptyMessage}
        </div>
      ) : (
        <div className="w-full overflow-x-auto">
          <svg
            viewBox={`0 0 ${W} ${H}`}
            className="w-full h-auto min-w-[320px] rf-line-svg"
            role="img"
            aria-label={`${title} trend chart`}
            onMouseLeave={() => setHovered(null)}
          >
            {/* Horizontal grid lines */}
            {[0, 0.5, 1].map(t => {
              const y = padT + t * plotH;
              const val = Math.round(yMax - t * ySpan);
              return (
                <g key={t}>
                  <line
                    x1={padL}
                    x2={W - padR}
                    y1={y}
                    y2={y}
                    stroke="var(--rf-chart-grid, rgba(20, 25, 22, 0.09))"
                    strokeWidth="1"
                    strokeDasharray={t === 1 ? undefined : '4 4'}
                  />
                  <text
                    x={padL - 8}
                    y={y + 4}
                    textAnchor="end"
                    fontSize="10"
                    fill="var(--color-ink-subtle)"
                    className="font-mono tabular-nums"
                  >
                    {val}
                  </text>
                </g>
              );
            })}

            {/* Area fill */}
            {areaPath && (
              <path
                d={areaPath}
                fill={strokeColor}
                opacity="0.14"
                className="rf-line-area"
              />
            )}

            {/* Trend line */}
            {points.length >= 2 && (
              <path
                d={linePath}
                fill="none"
                stroke={strokeColor}
                strokeWidth="2.75"
                strokeLinecap="round"
                strokeLinejoin="round"
                className="rf-line-path"
              />
            )}

            {/* X-axis tick labels */}
            {data.map((d, i) => {
              if (i % labelStep !== 0 && i !== data.length - 1) return null;
              return (
                <text
                  key={`xl-${d.label}-${i}`}
                  x={getX(i)}
                  y={H - 8}
                  textAnchor="middle"
                  fontSize="10"
                  fill="var(--color-ink-subtle)"
                  className="font-mono tabular-nums"
                >
                  {d.label}
                </text>
              );
            })}

            {/* Interactive data points */}
            {points.map(pt => {
              const cx = getX(pt.idx);
              const cy = getY(pt.value);
              const isFocus = activePoint?.idx === pt.idx;
              return (
                <g
                  key={`pt-${pt.idx}`}
                  onMouseEnter={() => setHovered(pt.idx)}
                  onFocus={() => setHovered(pt.idx)}
                  tabIndex={0}
                  role="button"
                  aria-label={`${pt.label}: ${Math.round(pt.value * 10) / 10} ${unit}`}
                  className="cursor-pointer focus:outline-none"
                >
                  <circle cx={cx} cy={cy} r={14} fill="transparent" />
                  {isFocus && (
                    <circle
                      cx={cx}
                      cy={cy}
                      r={7}
                      fill={accentColor}
                      opacity="0.32"
                    />
                  )}
                  <circle
                    cx={cx}
                    cy={cy}
                    r={isFocus ? 4.8 : 3.5}
                    fill={isFocus ? accentColor : 'var(--color-surface)'}
                    stroke={strokeColor}
                    strokeWidth="2.2"
                    className="rf-line-dot"
                  />
                </g>
              );
            })}
          </svg>
        </div>
      )}
    </div>
  );
}

export function RankLadder({info, exerciseName}: {info: RankInfo; exerciseName: string}) {
  return (
    <div className="rf-hero rf-rank-card rounded-2xl bg-ink text-white p-5">
      <div className="flex items-start justify-between gap-4">
        <div>
          <p className="text-xs text-white/70">Strength rank · {exerciseName}</p>
          <div className="flex items-baseline gap-2.5 mt-1">
            <h3 className="text-2xl font-extrabold text-volt leading-none">{info.tier}</h3>
            <span className="font-mono text-xs text-white/80 tabular-nums">
              Est. 1RM {info.estimated1Rm} kg
            </span>
          </div>
        </div>
        <div className="text-right shrink-0">
          {info.nextTier ? (
            <>
              <div className="font-mono text-sm font-bold text-white tabular-nums">+{info.kgToNext} kg</div>
              <div className="text-[11px] text-white/70">to {info.nextTier}</div>
            </>
          ) : (
            <div className="text-xs font-semibold text-volt">Max tier</div>
          )}
        </div>
      </div>

      <div className="grid grid-cols-6 gap-1.5 mt-4">
        {TIERS.map((tier, idx) => {
          const reached = idx <= info.tierIndex;
          const isCurrent = idx === info.tierIndex;
          return (
            <div key={tier} className="flex flex-col gap-1.5">
              <div className="h-2 rounded-full bg-white/15 overflow-hidden">
                <div
                  className="h-full rounded-full transition-all duration-300"
                  style={{
                    width: reached && !isCurrent ? '100%' : isCurrent ? `${Math.max(18, info.progressToNext)}%` : '0%',
                    backgroundColor: isCurrent
                      ? 'var(--rf-ring-primary, #C8F135)'
                      : reached
                        ? 'var(--rf-ring-fuel, #128F5B)'
                        : 'transparent',
                  }}
                />
              </div>
              <span className={`text-[10px] truncate ${isCurrent ? 'text-volt font-bold' : reached ? 'text-white/85' : 'text-white/45'}`}>
                {tier}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function ToastBanner({
  toast,
  onDismiss,
}: {
  toast: ToastNotice | null;
  onDismiss: () => void;
}) {
  if (!toast) return null;
  const isCelebration = toast.tone === 'celebration';
  const isError = toast.tone === 'error';

  return (
    <div className="fixed bottom-20 lg:bottom-6 right-4 left-4 sm:left-auto sm:w-auto sm:min-w-[300px] sm:max-w-[420px] z-50 animate-rf-pop">
      <div
        role={isError ? 'alert' : 'status'}
        className={`flex items-center gap-3 rounded-2xl px-4 py-3 shadow-lg border ${
          isCelebration
            ? 'bg-ink text-white border-ink rf-toast-celebration'
            : isError
              ? 'bg-[#FFF3F0] text-[#9E2A12] border-[#F6C8BC] rf-toast-error'
              : 'bg-surface text-ink border-line rf-toast-info'
        }`}
      >
        <div
          className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${
            isCelebration
              ? 'bg-volt text-ink'
              : isError
                ? 'bg-coral/15 text-coral'
                : 'bg-emerald/15 text-emerald'
          }`}
        >
          {isCelebration ? (
            <Trophy className="w-4 h-4" />
          ) : isError ? (
            <AlertCircle className="w-4 h-4" />
          ) : (
            <Check className="w-4 h-4" />
          )}
        </div>
        <div className="flex-1 min-w-0">
          <p className="text-sm font-medium leading-snug">{toast.message}</p>
          {toast.xpBadge && (
            <span className="inline-flex items-center gap-1 text-xs font-mono font-bold text-volt mt-0.5 tabular-nums">
              <Sparkles className="w-3 h-3" /> {toast.xpBadge}
            </span>
          )}
        </div>
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Dismiss notification"
          className={`p-1 rounded-lg transition-colors shrink-0 ${
            isCelebration ? 'text-white/60 hover:text-white' : 'text-ink-subtle hover:text-ink'
          }`}
        >
          <X className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
}
