import React, {useMemo, useState} from 'react';
import {Check, ChevronLeft, ChevronRight, Flame, Trophy} from 'lucide-react';
import type {RankFitState, TrainingPeriod} from '../types/rankfit';
import {
  formatFullDate,
  formatSetLoad,
  getAchievementProgress,
  getExerciseNames,
  getExerciseProgression,
  getExternalLoadVolume,
  getMuscleGroupDistribution,
  getPersonalRecordHistory,
  getQuestProgress,
  getTrainingDayCount,
  getTrainingSeries,
  getUnifiedProgressReports,
  getWorkoutCalendar,
  getWorkoutConsistency,
  getWorkoutHistory,
  getWorkoutStreaks,
  normalizeExerciseName,
  shiftMonth,
  WEEKDAYS,
  XP_PER_LEVEL,
} from '../utils/rankfitLogic';
import {InteractiveBarChart, ProgressRing, TrendLineChart} from './SvgCharts';

const HISTORY_DATES_PER_PAGE = 6;

export function ProgressView({
  state,
  currentDate,
  onSetChallengeFrequency,
}: {
  state: RankFitState;
  currentDate: string;
  onSetChallengeFrequency: (freq: 7 | 14) => void;
}) {
  const [reportPeriod, setReportPeriod] = useState<'weekly' | 'monthly'>('weekly');
  const [period, setPeriod] = useState<TrainingPeriod>('30d');
  const [selectedEx, setSelectedEx] = useState('');
  const [historyFilter, setHistoryFilter] = useState('');
  const [historyDatesShown, setHistoryDatesShown] = useState(HISTORY_DATES_PER_PAGE);

  const currentMonthStart = `${currentDate.slice(0, 7)}-01`;
  const [displayMonth, setDisplayMonth] = useState(currentMonthStart);
  const [selectedCalDate, setSelectedCalDate] = useState(currentDate);

  const unified = useMemo(() => getUnifiedProgressReports(state, currentDate), [state, currentDate]);
  const series = useMemo(() => getTrainingSeries(state.sets, period, currentDate), [state.sets, period, currentDate]);
  const totalVolume = useMemo(() => getExternalLoadVolume(state.sets, period, currentDate), [state.sets, period, currentDate]);
  const trainingDays = useMemo(() => getTrainingDayCount(state.sets, period, currentDate), [state.sets, period, currentDate]);
  const muscleDist = useMemo(() => getMuscleGroupDistribution(state.sets, period, currentDate), [state.sets, period, currentDate]);
  const exercises = useMemo(() => getExerciseNames(state.sets, currentDate), [state.sets, currentDate]);
  const activeEx = selectedEx && exercises.some(e => normalizeExerciseName(e) === normalizeExerciseName(selectedEx))
    ? selectedEx
    : exercises[0] || '';
  const progression = useMemo(
    () => (activeEx ? getExerciseProgression(state.sets, activeEx, period, currentDate) : null),
    [state.sets, activeEx, period, currentDate]
  );
  const prHistory = useMemo(() => getPersonalRecordHistory(state.sets, period, currentDate), [state.sets, period, currentDate]);
  const streaks = useMemo(() => getWorkoutStreaks(state.xpEvents, state.schedule, currentDate), [state.xpEvents, state.schedule, currentDate]);
  const consistency = useMemo(() => getWorkoutConsistency(state.xpEvents, state.schedule, currentDate), [state.xpEvents, state.schedule, currentDate]);
  const quests = useMemo(() => getQuestProgress(state, currentDate), [state, currentDate]);
  const achievements = useMemo(
    () => getAchievementProgress(state, currentDate).filter(a => !a.metric.startsWith('step-')),
    [state, currentDate]
  );

  // Calendar
  const [calYear, calMonth] = displayMonth.split('-').map(Number);
  const calendarWeeks = useMemo(
    () => getWorkoutCalendar(state.xpEvents, state.schedule, calYear, calMonth, currentDate),
    [state.xpEvents, state.schedule, calYear, calMonth, currentDate]
  );
  const calTitle = new Date(`${displayMonth}T12:00:00.000Z`).toLocaleDateString(undefined, {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  });
  const calDateSets = useMemo(() => state.sets.filter(s => s.d === selectedCalDate), [state.sets, selectedCalDate]);
  const calWeekday = new Date(`${selectedCalDate}T00:00:00.000Z`).getUTCDay();
  const calCompleted = state.xpEvents.some(e => e.kind === 'workout' && e.date === selectedCalDate);
  const calScheduled = Object.prototype.hasOwnProperty.call(state.schedule, calWeekday)
    ? state.schedule[calWeekday] || 'Workout'
    : null;

  // Paginated workout history grouped by date (single Load More button BELOW list!)
  const history = useMemo(
    () => getWorkoutHistory(state.sets, period, currentDate, historyFilter || undefined),
    [state.sets, period, currentDate, historyFilter]
  );
  const historyPage = useMemo(() => {
    const groups: Array<{date: string; entries: typeof history}> = [];
    for (const item of history) {
      let group = groups[groups.length - 1];
      if (!group || group.date !== item.d) {
        if (groups.length >= historyDatesShown) return {groups, hasMore: true};
        group = {date: item.d, entries: []};
        groups.push(group);
      }
      group.entries.push(item);
    }
    return {groups, hasMore: false};
  }, [history, historyDatesShown]);

  const completedChallengeIds = useMemo(
    () => new Set(state.xpEvents.filter(e => e.kind === 'challenge').map(e => e.id)),
    [state.xpEvents]
  );

  const report = unified[reportPeriod];
  const deltaText = (cur: number | null, prev: number | null, unit = '') => {
    if (cur === null || prev === null) return null;
    const d = cur - prev;
    return `${d > 0 ? '+' : ''}${Math.round(d).toLocaleString()}${unit} vs prior`;
  };

  return (
    <div className="space-y-6 animate-rf-view">
      {/* Level & Trophy Header */}
      <section className="rf-hero rounded-3xl bg-ink text-white p-6 sm:p-8 flex flex-col md:flex-row md:items-center justify-between gap-6">
        <div className="flex items-center gap-5">
          <ProgressRing
            value={unified.overall.levelProgress}
            max={XP_PER_LEVEL}
            size={104}
            strokeWidth={10}
            color="var(--rf-ring-primary, #C8F135)"
            trackColor="var(--rf-hero-ring-track, rgba(255,255,255,0.18))"
          >
            <span className="text-[10px] text-white/70 font-medium">Level</span>
            <span className="font-display text-3xl font-extrabold text-volt leading-none tabular-nums">
              {unified.overall.level}
            </span>
          </ProgressRing>
          <div>
            <p className="text-xs text-white/70">Your journey</p>
            <h1 className="text-3xl font-extrabold tracking-tight mt-0.5 tabular-nums">
              {unified.overall.totalXp.toLocaleString()} XP
            </h1>
            <p className="text-xs text-white/75 mt-1 tabular-nums">
              {unified.overall.levelProgress} / {XP_PER_LEVEL} XP to level {unified.overall.level + 1}
              <span aria-hidden="true" className="mx-2 text-white/35">·</span>
              {unified.overall.unlocked}/{unified.overall.total} badges unlocked
            </p>
          </div>
        </div>

        <div className="flex items-center gap-6 shrink-0">
          <div>
            <div className="flex items-center gap-1.5 text-volt">
              <Flame className="w-4 h-4" />
              <span className="font-display text-2xl font-extrabold tabular-nums">{streaks.current}</span>
            </div>
            <p className="text-[11px] text-white/65">Current streak</p>
          </div>
          <div className="h-10 w-px bg-white/15" />
          <div>
            <div className="font-display text-2xl font-extrabold text-white tabular-nums">{streaks.longest}</div>
            <p className="text-[11px] text-white/65">Best streak</p>
          </div>
          <div className="h-10 w-px bg-white/15" />
          <div>
            <div className="font-display text-2xl font-extrabold text-white tabular-nums">
              {consistency.monthly.percentage === null ? '—' : `${consistency.monthly.percentage}%`}
            </div>
            <p className="text-[11px] text-white/65">Month plan</p>
          </div>
        </div>
      </section>

      {/* Unified Comparison Report */}
      <section className="rounded-2xl bg-surface border border-line p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-ink">Unified progress</h2>
            <p className="text-xs text-ink-subtle">{report.label} · matching elapsed days</p>
          </div>
          <div className="flex items-center gap-1 bg-canvas p-1 rounded-xl">
            {(['weekly', 'monthly'] as const).map(p => (
              <button
                key={p}
                type="button"
                onClick={() => setReportPeriod(p)}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold capitalize transition-colors ${
                  reportPeriod === p ? 'bg-ink text-volt' : 'text-ink-muted hover:text-ink'
                }`}
              >
                {p}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
          {[
            {
              label: 'Workouts',
              value: String(report.current.completedWorkouts),
              delta: deltaText(report.current.completedWorkouts, report.previous.completedWorkouts),
            },
            {
              label: 'Volume',
              value: report.current.volume === null ? '—' : `${Math.round(report.current.volume).toLocaleString()} kg`,
              delta: deltaText(report.current.volume, report.previous.volume, ' kg'),
            },
            {
              label: 'Avg steps',
              value: report.current.avgSteps === null ? '—' : report.current.avgSteps.toLocaleString(),
              delta: deltaText(report.current.avgSteps, report.previous.avgSteps),
            },
            {
              label: 'Avg calories',
              value: report.current.avgCalories === null ? '—' : `${report.current.avgCalories.toLocaleString()} kcal`,
              delta: deltaText(report.current.avgCalories, report.previous.avgCalories, ' kcal'),
            },
            {
              label: 'XP earned',
              value: report.current.xpEarned.toLocaleString(),
              delta: deltaText(report.current.xpEarned, report.previous.xpEarned, ' XP'),
            },
          ].map(card => (
            <div key={card.label} className="rounded-xl bg-canvas p-3.5">
              <p className="text-[11px] text-ink-subtle">{card.label}</p>
              <p className="font-display text-xl font-extrabold text-ink mt-1 tabular-nums">{card.value}</p>
              {card.delta && <p className="text-[11px] text-ink-muted mt-1 tabular-nums">{card.delta}</p>}
            </div>
          ))}
        </div>
      </section>

      {/* Training Period Filter + Charts */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-xl font-bold text-ink">Training analytics</h2>
            <p className="text-xs text-ink-subtle tabular-nums">
              {Math.round(totalVolume).toLocaleString()} kg·reps across {trainingDays} day{trainingDays === 1 ? '' : 's'}
            </p>
          </div>
          <div className="flex items-center gap-1 bg-surface border border-line p-1 rounded-xl">
            {(['7d', '30d', '90d', 'all'] as const).map(p => (
              <button
                key={p}
                type="button"
                onClick={() => {
                  setPeriod(p);
                  setHistoryDatesShown(HISTORY_DATES_PER_PAGE);
                }}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                  period === p ? 'bg-ink text-volt' : 'text-ink-muted hover:text-ink'
                }`}
              >
                {p === 'all' ? 'All' : p}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <InteractiveBarChart
            title="External-load volume"
            subtitle="Weight × reps per bucket"
            data={series.map(s => ({label: s.label, value: s.externalLoadVolume}))}
            unit="kg"
            color="var(--rf-chart-bar, #141916)"
            accentColor="var(--rf-chart-accent, #C8F135)"
          />
          <InteractiveBarChart
            title="Muscle-group volume"
            subtitle="Primary mapped muscle group"
            data={muscleDist.map(m => ({label: m.muscleGroup, value: m.externalLoadVolume}))}
            unit="kg"
            color="var(--rf-chart-purple, #5F3FD4)"
            accentColor="var(--rf-chart-accent, #C8F135)"
          />
        </div>

        {/* Exercise Progression */}
        {exercises.length > 0 && (
          <div className="space-y-3">
            <div className="flex flex-wrap gap-1.5">
              {exercises.map(name => (
                <button
                  key={normalizeExerciseName(name)}
                  type="button"
                  onClick={() => setSelectedEx(name)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition-colors ${
                    normalizeExerciseName(activeEx) === normalizeExerciseName(name)
                      ? 'bg-ink text-volt'
                      : 'bg-surface border border-line text-ink-muted hover:text-ink'
                  }`}
                >
                  {name}
                </button>
              ))}
            </div>
            {progression && (
              <TrendLineChart
                title={`Estimated 1RM · ${activeEx}`}
                subtitle="Epley formula from sets of 1–12 reps"
                data={progression.estimatedOneRepMaxTrend.map(pt => ({label: pt.label, value: pt.estimate}))}
                unit="kg"
                strokeColor="var(--rf-ring-steps, #1F54C2)"
                accentColor="var(--rf-chart-accent, #C8F135)"
              />
            )}
          </div>
        )}
      </section>

      {/* Interactive Workout Calendar + Weight Challenges */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <section className="lg:col-span-7 rounded-2xl bg-surface border border-line p-5">
          <div className="flex items-center justify-between gap-2 mb-4">
            <h2 className="text-base font-bold text-ink">Workout calendar</h2>
            <div className="flex items-center gap-2">
              <button
                type="button"
                aria-label="Previous month"
                onClick={() => {
                  const prev = shiftMonth(displayMonth, -1);
                  if (prev) setDisplayMonth(prev);
                }}
                className="w-8 h-8 rounded-lg bg-canvas flex items-center justify-center text-ink hover:bg-surface-muted"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <span className="text-sm font-semibold text-ink min-w-[120px] text-center">{calTitle}</span>
              <button
                type="button"
                aria-label="Next month"
                disabled={displayMonth >= currentMonthStart}
                onClick={() => {
                  const next = shiftMonth(displayMonth, 1);
                  if (next && next <= currentMonthStart) setDisplayMonth(next);
                }}
                className="w-8 h-8 rounded-lg bg-canvas flex items-center justify-center text-ink hover:bg-surface-muted disabled:opacity-35"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div className="grid grid-cols-7 gap-1 text-center mb-1">
            {WEEKDAYS.map(d => (
              <span key={d} className="text-[11px] font-semibold text-ink-subtle py-1">{d}</span>
            ))}
          </div>
          <div className="space-y-1">
            {calendarWeeks.map((week, wi) => (
              <div key={wi} className="grid grid-cols-7 gap-1">
                {week.map((day, di) => {
                  if (!day) return <div key={`b-${wi}-${di}`} className="aspect-square" />;
                  const selected = selectedCalDate === day.date;
                  const cls =
                    day.status === 'completed'
                      ? 'bg-emerald text-white font-bold rf-cal-done'
                      : day.status === 'planned'
                        ? 'bg-volt-soft text-ink font-semibold rf-cal-planned'
                        : day.status === 'missed'
                          ? 'bg-[#FFF0EC] text-coral font-medium rf-cal-missed'
                          : 'bg-canvas text-ink-muted rf-cal-rest';
                  return (
                    <button
                      key={day.date}
                      type="button"
                      onClick={() => setSelectedCalDate(day.date)}
                      aria-label={`${day.date}: ${day.status}`}
                      className={`aspect-square rounded-xl text-xs font-mono flex items-center justify-center transition-transform hover:scale-[1.04] tabular-nums ${cls} ${
                        selected ? 'ring-2 ring-ink ring-offset-1' : ''
                      }`}
                    >
                      {day.day}
                    </button>
                  );
                })}
              </div>
            ))}
          </div>

          <div className="mt-4 pt-4 border-t border-line">
            <p className="text-sm font-bold text-ink">{formatFullDate(selectedCalDate)}</p>
            <p className="text-xs text-ink-muted mt-0.5">
              {calCompleted
                ? `Completed${calScheduled ? ` · ${calScheduled}` : ''}`
                : calScheduled
                  ? `Scheduled: ${calScheduled}`
                  : 'Rest day'}
            </p>
            {calDateSets.length > 0 ? (
              <div className="mt-2 space-y-1">
                {calDateSets.map(s => (
                  <p key={s.id} className="text-xs font-medium text-ink tabular-nums">
                    {s.ex} · {formatSetLoad(s.w)} × {s.r}
                  </p>
                ))}
              </div>
            ) : (
              <p className="text-xs text-ink-subtle mt-1">No sets logged on this date.</p>
            )}
          </div>
        </section>

        <section className="lg:col-span-5 rounded-2xl bg-surface border border-line p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base font-bold text-ink">Weight challenges</h2>
            <div className="flex items-center gap-1 bg-canvas p-1 rounded-xl">
              {([7, 14] as const).map(freq => (
                <button
                  key={freq}
                  type="button"
                  onClick={() => onSetChallengeFrequency(freq)}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-colors ${
                    state.challengeFrequency === freq ? 'bg-ink text-volt' : 'text-ink-muted'
                  }`}
                >
                  {freq === 7 ? 'Weekly' : '2 wks'}
                </button>
              ))}
            </div>
          </div>

          {state.challenges.length === 0 ? (
            <p className="text-sm text-ink-subtle py-4">Log a weighted lift to unlock progressive challenges.</p>
          ) : (
            <div className="space-y-2.5">
              {state.challenges.map(ch => {
                const done = completedChallengeIds.has(`challenge:${ch.id}`);
                return (
                  <div
                    key={ch.id}
                    className={`rounded-xl p-3.5 border flex items-center justify-between gap-3 ${
                      done ? 'bg-emerald/10 border-emerald/25' : 'bg-canvas border-line'
                    }`}
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-ink truncate">{ch.ex}</p>
                      <p className="font-mono text-xs text-ink-muted mt-0.5 tabular-nums">
                        {ch.weight} kg × {ch.reps} reps
                      </p>
                    </div>
                    <span className={`font-mono text-xs font-bold shrink-0 tabular-nums ${done ? 'text-emerald' : 'text-ink'}`}>
                      {done ? 'Done ✓' : '+100 XP'}
                    </span>
                  </div>
                );
              })}
            </div>
          )}

          <div className="pt-3 border-t border-line space-y-2">
            <h3 className="text-sm font-bold text-ink">Active quests</h3>
            {[quests.daily, quests.weekly].map(q => (
              <div key={q.id || q.title} className="flex items-center justify-between gap-2 text-xs">
                <span className="text-ink-muted">{q.title}</span>
                <span className="font-mono font-bold text-ink shrink-0 tabular-nums">
                  {q.restDay ? 'Rest' : `${q.progress}/${q.target} (+${q.rewardXp})`}
                </span>
              </div>
            ))}
          </div>
        </section>
      </div>

      {/* Trophy Room Achievements */}
      <section className="rounded-2xl bg-surface border border-line p-5">
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2">
            <Trophy className="w-4 h-4 text-coral" />
            <h2 className="text-base font-bold text-ink">Trophy room</h2>
          </div>
          <span className="text-xs text-ink-subtle tabular-nums">
            {achievements.filter(a => a.unlocked).length}/{achievements.length} unlocked
          </span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {achievements.map(a => (
            <div
              key={a.id}
              className={`rounded-xl p-4 border flex items-start justify-between gap-3 ${
                a.unlocked ? 'bg-ink text-white border-ink' : 'bg-canvas border-line text-ink'
              }`}
            >
              <div className="min-w-0">
                <p className="text-sm font-bold">{a.title}</p>
                <p className={`text-xs mt-0.5 ${a.unlocked ? 'text-white/75' : 'text-ink-subtle'}`}>{a.description}</p>
                <p className={`font-mono text-[11px] font-semibold mt-2 tabular-nums ${a.unlocked ? 'text-volt' : 'text-ink-muted'}`}>
                  {a.unlocked ? `Unlocked ${a.unlockedAt} · +${a.xp} XP` : `${a.progress}/${a.target} · +${a.xp} XP`}
                </p>
              </div>
              {a.unlocked && (
                <span className="w-7 h-7 rounded-full bg-volt text-ink flex items-center justify-center shrink-0">
                  <Check className="w-4 h-4" />
                </span>
              )}
            </div>
          ))}
        </div>
      </section>

      {/* Workout History — FIXED: Load More button renders ONCE below the list */}
      <section className="rounded-2xl bg-surface border border-line p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-base font-bold text-ink">Workout history</h2>
          <span className="text-xs text-ink-subtle tabular-nums">{prHistory.length} PR milestones in period</span>
        </div>

        <div className="flex flex-wrap gap-1.5">
          <button
            type="button"
            onClick={() => {
              setHistoryFilter('');
              setHistoryDatesShown(HISTORY_DATES_PER_PAGE);
            }}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold ${
              !historyFilter ? 'bg-ink text-volt' : 'bg-canvas text-ink-muted'
            }`}
          >
            All exercises
          </button>
          {exercises.map(name => (
            <button
              key={`hf-${normalizeExerciseName(name)}`}
              type="button"
              onClick={() => {
                setHistoryFilter(name);
                setHistoryDatesShown(HISTORY_DATES_PER_PAGE);
              }}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold ${
                normalizeExerciseName(historyFilter) === normalizeExerciseName(name)
                  ? 'bg-ink text-volt'
                  : 'bg-canvas text-ink-muted'
              }`}
            >
              {name}
            </button>
          ))}
        </div>

        {historyPage.groups.length === 0 ? (
          <p className="text-sm text-ink-subtle py-4 text-center">No sets recorded for this filter.</p>
        ) : (
          <div className="space-y-3">
            {historyPage.groups.map(group => (
              <div key={group.date} className="rounded-xl bg-canvas p-4">
                <div className="flex items-center justify-between pb-2 mb-2 border-b border-line">
                  <span className="text-sm font-bold text-ink">{group.date}</span>
                  <span className="text-xs text-ink-subtle tabular-nums">{group.entries.length} sets</span>
                </div>
                <div className="divide-y divide-line/60">
                  {group.entries.map(s => (
                    <div key={s.id} className="py-1.5 flex items-center justify-between text-sm">
                      <span className="text-ink font-medium">{s.ex}</span>
                      <span className="font-display font-bold text-ink tabular-nums">{formatSetLoad(s.w)} × {s.r}</span>
                    </div>
                  ))}
                </div>
              </div>
            ))}

            {historyPage.hasMore && (
              <button
                type="button"
                onClick={() => setHistoryDatesShown(c => c + HISTORY_DATES_PER_PAGE)}
                className="w-full h-11 rounded-xl bg-ink text-volt text-xs font-bold hover:bg-ink/90 transition-colors"
              >
                Show older workout dates
              </button>
            )}
          </div>
        )}
      </section>
    </div>
  );
}
