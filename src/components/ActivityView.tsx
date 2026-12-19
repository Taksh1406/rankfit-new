import React, {useEffect, useMemo, useState} from 'react';
import {Check, Footprints, Plus, RefreshCw, Trophy} from 'lucide-react';
import type {RankFitState, WalkingChallengeSelection} from '../types/rankfit';
import {
  getAchievementProgress,
  getStepAnalytics,
  getWalkingChallengeProgress,
  WALKING_CHALLENGES,
} from '../utils/rankfitLogic';
import {InteractiveBarChart, ProgressRing} from './SvgCharts';

export function ActivityView({
  state,
  currentDate,
  onSaveGoal,
  onLogSteps,
  onSetWalkingChallenge,
  onRequestHealthConnectSync,
}: {
  state: RankFitState;
  currentDate: string;
  onSaveGoal: (goal: string | number) => boolean;
  onLogSteps: (steps: string | number, date?: string) => boolean;
  onSetWalkingChallenge: (id: WalkingChallengeSelection['id']) => void;
  onRequestHealthConnectSync?: () => boolean;
}) {
  const isAndroidBridge =
    typeof window !== 'undefined' &&
    Boolean((window as unknown as {ReactNativeWebView?: unknown}).ReactNativeWebView);
  const [goalDraft, setGoalDraft] = useState(String(state.stepGoal));
  const [stepsInput, setStepsInput] = useState('');

  // FIX: Keep goalDraft synced whenever saved stepGoal changes externally
  useEffect(() => {
    setGoalDraft(String(state.stepGoal));
  }, [state.stepGoal]);

  const stats = useMemo(
    () => getStepAnalytics(state.stepDays, state.stepGoal, currentDate),
    [state.stepDays, state.stepGoal, currentDate]
  );
  const challenge = useMemo(
    () => getWalkingChallengeProgress(state.stepDays, state.walkingChallenge, currentDate),
    [state.stepDays, state.walkingChallenge, currentDate]
  );
  const walkingAchievements = useMemo(
    () =>
      getAchievementProgress(state, currentDate).filter(
        a => a.metric === 'step-threshold' || a.metric === 'step-goal-days'
      ),
    [state, currentDate]
  );

  const handleSaveGoal = (e: React.FormEvent) => {
    e.preventDefault();
    onSaveGoal(goalDraft);
  };

  const handleLogSteps = (e: React.FormEvent) => {
    e.preventDefault();
    if (onLogSteps(stepsInput, currentDate)) {
      setStepsInput('');
    }
  };

  const addQuickWalk = (delta: number) => {
    const base = stats.todayKnown ? (stats.today as number) : 0;
    onLogSteps(base + delta, currentDate);
  };

  const challengePct = challenge.target
    ? Math.min(100, (challenge.progress / challenge.target) * 100)
    : 0;

  return (
    <div className="space-y-6 animate-rf-view">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <p className="text-xs font-medium text-ink-subtle">Daily movement</p>
          <h1 className="text-3xl font-extrabold text-ink tracking-tight mt-1">Activity</h1>
          <p className="text-xs text-ink-muted mt-1">
            {isAndroidBridge
              ? 'Connected to Android Health Connect — sync anytime or log extra walks below.'
              : 'Health Connect syncs automatically inside the RankFit Android app. You can also log walks here.'}
          </p>
        </div>
        {isAndroidBridge && onRequestHealthConnectSync && (
          <button
            type="button"
            onClick={() => onRequestHealthConnectSync()}
            className="h-10 px-4 rounded-xl bg-ink text-volt text-xs font-bold inline-flex items-center justify-center gap-2 hover:bg-ink/90 whitespace-nowrap shrink-0"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Sync Health Connect
          </button>
        )}
      </div>

      {/* Main Step Gauge + Quick Add */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        <div className="lg:col-span-7 rounded-2xl bg-ink text-white p-6 flex flex-col sm:flex-row sm:items-center gap-6">
          <ProgressRing
            value={stats.today ?? 0}
            max={state.stepGoal}
            size={146}
            strokeWidth={12}
            color="#C8F135"
            trackColor="rgba(255,255,255,0.14)"
          >
            <Footprints className="w-5 h-5 text-volt mb-2" />
            <span className="font-display text-2xl font-extrabold text-white tabular-nums leading-none">
              {stats.todayKnown ? (stats.today as number).toLocaleString() : '—'}
            </span>
            <span className="text-[11px] text-white/65 mt-1.5 tabular-nums">
              {stats.todayKnown ? `${stats.todayPercentage}%` : 'No data'}
            </span>
          </ProgressRing>

          <div className="flex-1 space-y-3">
            <div>
              <p className="text-xs text-white/65">Today’s goal · {state.stepGoal.toLocaleString()} steps</p>
              <h2 className="font-display text-2xl font-extrabold text-white mt-0.5">
                {stats.todayGoalReached
                  ? 'Goal smashed!'
                  : stats.todayKnown
                    ? `${(stats.todayRemaining as number).toLocaleString()} steps to go`
                    : 'Start your step count'}
              </h2>
              <p className="text-xs text-white/75 mt-1 tabular-nums">
                {stats.todayKnown
                  ? `~${stats.estimatedDistanceKm?.toFixed(2)} km estimated distance (0.75 m/step)`
                  : 'Log steps on the right to calculate distance & XP.'}
              </p>
            </div>
            <div className="flex flex-wrap gap-2 pt-1">
              {[1000, 2500, 5000].map(inc => (
                <button
                  key={inc}
                  type="button"
                  onClick={() => addQuickWalk(inc)}
                  className="px-3 py-1.5 rounded-xl bg-white/12 hover:bg-white/20 text-xs font-mono font-semibold text-volt transition-colors tabular-nums"
                >
                  +{inc.toLocaleString()}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="lg:col-span-5 rounded-2xl bg-surface border border-line p-5 flex flex-col justify-between gap-4">
          <form onSubmit={handleLogSteps} className="space-y-2.5">
            <label htmlFor="today-steps" className="block text-sm font-bold text-ink">
              Update today’s steps
            </label>
            <div className="flex items-center gap-2">
              <input
                id="today-steps"
                type="number"
                min="0"
                step="1"
                value={stepsInput}
                onChange={e => setStepsInput(e.target.value)}
                placeholder={stats.todayKnown ? String(stats.today) : '8500'}
                className="flex-1 min-w-0 h-11 rounded-xl bg-canvas border border-line px-3 font-mono text-sm tabular-nums"
              />
              <button
                type="submit"
                className="h-11 px-4 rounded-xl bg-volt text-ink text-xs font-bold inline-flex items-center gap-1.5 hover:bg-volt-hover whitespace-nowrap shrink-0"
              >
                <Plus className="w-4 h-4" /> Save
              </button>
            </div>
          </form>

          <form onSubmit={handleSaveGoal} className="space-y-2.5 pt-4 border-t border-line">
            <label htmlFor="step-goal" className="block text-sm font-bold text-ink">
              Daily step goal
            </label>
            <div className="flex items-center gap-2">
              <input
                id="step-goal"
                type="number"
                min="1"
                step="1"
                value={goalDraft}
                onChange={e => setGoalDraft(e.target.value)}
                className="flex-1 min-w-0 h-11 rounded-xl bg-canvas border border-line px-3 font-mono text-sm tabular-nums"
              />
              <button
                type="submit"
                className="h-11 px-4 rounded-xl bg-ink text-white text-xs font-bold hover:bg-ink/90 whitespace-nowrap shrink-0"
              >
                Update goal
              </button>
            </div>
          </form>
        </div>
      </div>

      {/* Summary KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-2xl bg-surface border border-line p-4">
          <p className="text-xs text-ink-subtle">Daily average</p>
          <p className="font-display text-2xl font-extrabold text-ink mt-1 tabular-nums">
            {stats.averageDailySteps === null ? '—' : stats.averageDailySteps.toLocaleString()}
          </p>
          <p className="text-[11px] text-ink-subtle mt-0.5 tabular-nums">{stats.trackedDays} tracked days</p>
        </div>
        <div className="rounded-2xl bg-surface border border-line p-4">
          <p className="text-xs text-ink-subtle">Highest day</p>
          <p className="font-display text-2xl font-extrabold text-ink mt-1 tabular-nums">
            {stats.highestDay ? stats.highestDay.steps.toLocaleString() : '—'}
          </p>
          <p className="text-[11px] text-ink-subtle mt-0.5">{stats.highestDay ? stats.highestDay.date : 'No data'}</p>
        </div>
        <div className="rounded-2xl bg-surface border border-line p-4">
          <p className="text-xs text-ink-subtle">This week</p>
          <p className="font-display text-2xl font-extrabold text-cobalt mt-1 tabular-nums">
            {stats.weekly.totalSteps === null ? '—' : stats.weekly.totalSteps.toLocaleString()}
          </p>
          <p className="text-[11px] text-ink-subtle mt-0.5 tabular-nums">{stats.weekly.goalDays}/{stats.weekly.trackedDays} goal days</p>
        </div>
        <div className="rounded-2xl bg-surface border border-line p-4">
          <p className="text-xs text-ink-subtle">This month</p>
          <p className="font-display text-2xl font-extrabold text-emerald mt-1 tabular-nums">
            {stats.monthly.totalSteps === null ? '—' : stats.monthly.totalSteps.toLocaleString()}
          </p>
          <p className="text-[11px] text-ink-subtle mt-0.5 tabular-nums">{stats.monthly.goalDays}/{stats.monthly.trackedDays} goal days</p>
        </div>
      </div>

      {/* Step Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <InteractiveBarChart
          title="Daily steps"
          subtitle="Last 7 calendar days"
          data={stats.dailySeries.map(d => ({label: d.date.slice(5), value: d.value}))}
          color="#2764DF"
          accentColor="#C8F135"
        />
        <InteractiveBarChart
          title="Weekly steps"
          subtitle="Last 6 weeks · recorded days only"
          data={stats.weeklySeries.map(w => ({label: w.label, value: w.value}))}
          color="#128F5B"
          accentColor="#C8F135"
        />
      </div>

      {/* Weekly Challenge + Achievements */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <div className="lg:col-span-6 rounded-2xl bg-surface border border-line p-5">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base font-bold text-ink">Weekly walking challenge</h2>
            {challenge.rewardXp > 0 && (
              <span className="font-mono text-xs font-bold text-cobalt tabular-nums">+{challenge.rewardXp} XP</span>
            )}
          </div>
          {challenge.status === 'in-progress' || challenge.status === 'complete' ? (
            <div className="mt-4 space-y-2.5">
              <p className="text-sm font-semibold text-ink">{challenge.title}</p>
              <div className="h-3 rounded-full bg-canvas overflow-hidden">
                <div
                  className="h-full rounded-full transition-all duration-300"
                  style={{width: `${challengePct}%`, backgroundColor: challenge.status === 'complete' ? '#128F5B' : '#2764DF'}}
                />
              </div>
              <p className="text-xs font-mono text-ink-muted tabular-nums">
                {challenge.rawProgress.toLocaleString()} / {challenge.target.toLocaleString()} · {challenge.status === 'complete' ? 'Complete' : 'In progress'}
              </p>
            </div>
          ) : (
            <div className="mt-3 space-y-2">
              <p className="text-xs text-ink-subtle">Pick one challenge for the week. Your selection locks until Monday.</p>
              {WALKING_CHALLENGES.map(opt => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => onSetWalkingChallenge(opt.id)}
                  className="w-full p-3 rounded-xl bg-canvas hover:bg-surface-muted border border-line flex items-center justify-between gap-3 text-left transition-colors"
                >
                  <span className="text-sm font-medium text-ink">{opt.title}</span>
                  <span className="font-mono text-xs font-bold text-cobalt tabular-nums shrink-0">+{opt.rewardXp} XP</span>
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="lg:col-span-6 rounded-2xl bg-surface border border-line p-5">
          <div className="flex items-center gap-2 mb-3">
            <Trophy className="w-4 h-4 text-coral" />
            <h2 className="text-base font-bold text-ink">Walking badges</h2>
          </div>
          <div className="divide-y divide-line">
            {walkingAchievements.map(a => (
              <div key={a.id} className="py-3 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className={`text-sm font-semibold ${a.unlocked ? 'text-ink' : 'text-ink-muted'}`}>{a.title}</p>
                  <p className="text-xs text-ink-subtle mt-0.5">{a.description}</p>
                </div>
                {a.unlocked ? (
                  <span className="w-7 h-7 rounded-full bg-volt text-ink flex items-center justify-center shrink-0" aria-label="Unlocked">
                    <Check className="w-4 h-4" />
                  </span>
                ) : (
                  <span className="font-mono text-xs font-bold text-ink-subtle tabular-nums shrink-0">
                    {a.progress}/{a.target}
                  </span>
                )}
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
