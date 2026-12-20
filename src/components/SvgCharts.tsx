import React, {useState} from 'react';
import {Check, Sparkles, Trophy, X, AlertCircle} from 'lucide-react';
import type {RankInfo, ToastNotice} from '../types/rankfit';
import {TIERS} from '../utils/rankfitLogic';

export function ProgressRing({
  value,
  max,
  size = 104,
  strokeWidth = 9,
  color = '#C8F135',
  trackColor = 'var(--rf-ring-track, rgba(20, 25, 22, 0.08))',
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
    <div className="relative inline-flex items-center justify-center shrink-0" style={{width: size, height: size}}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90">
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
  const activeItem = hovered !== null ? data[hovered] : null;

  return (
    <div className="rounded-2xl bg-surface border border-line p-5">
      <div className="flex items-start justify-between gap-4 mb-5">
        <div>
          <h3 className="text-base font-bold text-ink leading-tight">{title}</h3>
          <p className="text-xs text-ink-subtle mt-1">{subtitle}</p>
        </div>
        <div className="text-right min-w-[76px] shrink-0">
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
              <div className="text-[11px] text-ink-subtle">Peak</div>
            </>
          ) : null}
        </div>
      </div>

      {data.length === 0 || validValues.length === 0 ? (
        <div className="h-[132px] flex items-center justify-center text-sm text-ink-subtle rounded-xl bg-canvas">
          {emptyMessage}
        </div>
      ) : (
        <div className="relative overflow-x-auto pb-1">
          <div className="flex items-end gap-2 h-[146px] min-w-full">
            {data.map((item, idx) => {
              const isHover = hovered === idx;
              const isPeak = item.value !== null && item.value > 0 && item.value === maxVal;
              const heightPct = maxVal > 0 && item.value && item.value > 0
                ? Math.max(8, (item.value / maxVal) * 100)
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
                  className="flex-1 min-w-[34px] h-full flex flex-col items-center justify-end gap-2 group focus-visible:outline-offset-0"
                >
                  <div className="w-full max-w-[34px] h-[112px] rounded-lg bg-canvas flex items-end overflow-hidden p-0.5 transition-colors">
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
                  <span className="text-[11px] font-mono text-ink-subtle truncate max-w-full group-hover:text-ink transition-colors">
                    {item.label}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

export function RankLadder({info, exerciseName}: {info: RankInfo; exerciseName: string}) {
  return (
    <div className="rounded-2xl bg-ink text-white p-5">
      <div className="flex items-start justify-between gap-4">
        <div>
          <p className="text-xs text-white/65">Strength rank · {exerciseName}</p>
          <div className="flex items-baseline gap-2.5 mt-1">
            <h3 className="text-2xl font-extrabold text-volt leading-none">{info.tier}</h3>
            <span className="font-mono text-xs text-white/75 tabular-nums">
              Est. 1RM {info.estimated1Rm} kg
            </span>
          </div>
        </div>
        <div className="text-right shrink-0">
          {info.nextTier ? (
            <>
              <div className="font-mono text-sm font-bold text-white tabular-nums">+{info.kgToNext} kg</div>
              <div className="text-[11px] text-white/65">to {info.nextTier}</div>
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
                    backgroundColor: isCurrent ? '#C8F135' : reached ? '#128F5B' : 'transparent',
                  }}
                />
              </div>
              <span className={`text-[10px] truncate ${isCurrent ? 'text-volt font-bold' : reached ? 'text-white/80' : 'text-white/40'}`}>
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
