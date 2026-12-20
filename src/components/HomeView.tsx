import React, {useMemo, useState} from 'react';
import {ArrowRight, Flame, Footprints, Plus, ScanLine, Send, Sparkles, Utensils, Dumbbell} from 'lucide-react';
import type {RankFitState, TabKey} from '../types/rankfit';
import {
  aggregateNutritionDay,
  formatFullDate,
  formatSetLoad,
  getQuestProgress,
  getStepAnalytics,
  getWorkoutStreaks,
  getXpProgress,
  lastForExercise,
  nutritionTargetsForDate,
  parseQuickCommand,
  XP_PER_LEVEL,
} from '../utils/rankfitLogic';
import {ProgressRing} from './SvgCharts';
import {LiveMealScanner} from './LiveMealScanner';
import {aiFetch} from '../lib/aiFetch';

const HERO_GYM_IMAGE = '/src/assets/images/rankfit_hero_gym_1797623419481.jpg';

export function HomeView({
  state,
  currentDate,
  onNavigate,
  onLogSet,
  onAddMeal,
  onLogSteps,
  onShowToast,
}: {
  state: RankFitState;
  currentDate: string;
  onNavigate: (tab: TabKey) => void;
  onLogSet: (ex: string, w: string | number, r: string | number) => boolean;
  onAddMeal: (input: Record<string, unknown>) => boolean;
  onLogSteps: (steps: string | number) => boolean;
  onShowToast: (msg: string, tone?: 'neutral' | 'success' | 'celebration' | 'error') => void;
}) {
  const [command, setCommand] = useState('');
  const [commandBusy, setCommandBusy] = useState(false);
  const [commandStatus, setCommandStatus] = useState('');

  const [ex, setEx] = useState('Bench Press');
  const [weight, setWeight] = useState('70');
  const [reps, setReps] = useState('8');
  const [foodName, setFoodName] = useState('');
  const [foodKcal, setFoodKcal] = useState('');
  const [heroImgFailed, setHeroImgFailed] = useState(false);
  const [scannerOpen, setScannerOpen] = useState(false);

  const xp = useMemo(() => getXpProgress(state.xpEvents, currentDate), [state.xpEvents, currentDate]);
  const dailyXp = useMemo(
    () => state.xpEvents.filter(e => e.date === currentDate && e.points >= 0).reduce((s, e) => s + e.points, 0),
    [state.xpEvents, currentDate]
  );
  const nutrition = useMemo(() => aggregateNutritionDay(state.meals, currentDate), [state.meals, currentDate]);
  const targets = useMemo(
    () => nutritionTargetsForDate(state.nutritionTargets, currentDate, state.schedule, state.nutritionDayOverrides).targets,
    [state.nutritionTargets, currentDate, state.schedule, state.nutritionDayOverrides]
  );
  const steps = useMemo(
    () => getStepAnalytics(state.stepDays, state.stepGoal, currentDate),
    [state.stepDays, state.stepGoal, currentDate]
  );
  const streaks = useMemo(
    () => getWorkoutStreaks(state.xpEvents, state.schedule, currentDate),
    [state.xpEvents, state.schedule, currentDate]
  );
  const quests = useMemo(() => getQuestProgress(state, currentDate), [state, currentDate]);

  const weekday = new Date(`${currentDate}T00:00:00.000Z`).getUTCDay();
  const hasTodaySchedule = Object.prototype.hasOwnProperty.call(state.schedule, weekday);
  const todayWorkout = hasTodaySchedule ? state.schedule[weekday] || 'Workout' : null;
  const todaySets = useMemo(() => state.sets.filter(s => s.d === currentDate).length, [state.sets, currentDate]);
  const todayCompleted = state.xpEvents.some(e => e.id === `workout:${currentDate}`);

  const greetingName = state.p.name?.trim() || 'Athlete';
  const moodLine = todayCompleted
    ? 'Session locked in. Enjoy your recovery.'
    : todaySets > 0
      ? `${todaySets} set${todaySets === 1 ? '' : 's'} logged today. Finish strong.`
      : todayWorkout
        ? `${todayWorkout} is on deck. Let's move some iron.`
        : 'Rest day on your plan. Hit a walk or log your meals.';

  const [commandIsError, setCommandIsError] = useState(false);

  const runCommand = async (e: React.FormEvent) => {
    e.preventDefault();
    const raw = command.trim();
    if (!raw) return;

    // Try fast offline local parser first before spending an AI request
    const local = parseQuickCommand(raw);
    if (local.action === 'log_set') {
      if (onLogSet(local.exercise, local.weight, local.reps)) {
        setCommand('');
        setCommandIsError(false);
        setCommandStatus(`Logged ${local.exercise} ${formatSetLoad(local.weight)} × ${local.reps} (instant).`);
      }
      return;
    }
    if (local.action === 'log_meal') {
      if (onAddMeal({name: local.meal, category: 'snack', calories: local.kcal, source: 'manual'})) {
        setCommand('');
        setCommandIsError(false);
        setCommandStatus(`Logged ${local.meal} (${Math.round(local.kcal)} kcal).`);
      }
      return;
    }
    if (local.action === 'last_set') {
      const prev = lastForExercise(state.sets, local.exercise);
      const reply = prev
        ? `Last ${prev.ex}: ${formatSetLoad(prev.w)} × ${prev.r} (${prev.d})`
        : `No sets recorded for "${local.exercise}" yet.`;
      setCommand('');
      setCommandIsError(false);
      setCommandStatus(reply);
      onShowToast(reply, 'neutral');
      return;
    }

    setCommandBusy(true);
    setCommandIsError(false);
    setCommandStatus('Parsing with AI…');

    try {
      const recentExercises = Array.from(new Set(state.sets.slice(-40).map(s => s.ex))).slice(0, 20);
      const res = await aiFetch('/api/ai/parse-command', {command: raw, recentExercises});
      const data = (await res.json().catch(() => ({}))) as {
        sets?: Array<{exercise: string; weightKg: number; reps: number}>;
        meals?: Array<{
          name: string;
          category?: string;
          calories: number;
          protein?: number;
          carbohydrates?: number;
          fat?: number;
          fiber?: number;
          estimated?: boolean;
        }>;
        lastSetQuery?: string | null;
        steps?: number | null;
        summary?: string;
        errorMessage?: string | null;
        error?: string;
      };

      if (!res.ok) {
        const msg = data.error || 'Could not parse command right now. Try again shortly.';
        setCommandIsError(true);
        setCommandStatus(msg);
        onShowToast(msg, 'error');
        return;
      }

      const actionsTaken: string[] = [];

      if (Array.isArray(data.sets) && data.sets.length > 0) {
        let loggedCount = 0;
        for (const s of data.sets) {
          if (onLogSet(s.exercise, s.weightKg, s.reps)) loggedCount += 1;
        }
        if (loggedCount > 0) {
          actionsTaken.push(`${loggedCount} set${loggedCount === 1 ? '' : 's'} logged`);
        }
      }

      if (Array.isArray(data.meals) && data.meals.length > 0) {
        let mealCount = 0;
        for (const m of data.meals) {
          const ok = onAddMeal({
            name: m.name,
            category: m.category || 'snack',
            calories: m.calories,
            protein: m.protein,
            carbohydrates: m.carbohydrates,
            fat: m.fat,
            fiber: m.fiber,
            estimated: Boolean(m.estimated),
            source: 'assistant-estimate',
          });
          if (ok) mealCount += 1;
        }
        if (mealCount > 0) {
          actionsTaken.push(`${mealCount} meal${mealCount === 1 ? '' : 's'} logged`);
        }
      }

      if (typeof data.steps === 'number' && Number.isSafeInteger(data.steps)) {
        if (onLogSteps(data.steps)) {
          actionsTaken.push(`${data.steps.toLocaleString()} steps saved`);
        }
      }

      if (data.lastSetQuery) {
        const prev = lastForExercise(state.sets, data.lastSetQuery);
        const reply = prev
          ? `Last ${prev.ex}: ${formatSetLoad(prev.w)} × ${prev.r} (${prev.d})`
          : `No sets recorded for "${data.lastSetQuery}" yet.`;
        actionsTaken.push(reply);
        if (data.sets?.length === 0 && data.meals?.length === 0 && data.steps === null) {
          onShowToast(reply, 'neutral');
        }
      }

      if (actionsTaken.length > 0) {
        setCommand('');
        setCommandStatus(data.summary || actionsTaken.join(' · '));
      } else {
        const msg = data.errorMessage || 'Try something like “bench 70x8, 72.5x6 and ate a banana” or “last squat”.';
        setCommandIsError(true);
        setCommandStatus(msg);
        onShowToast(msg, 'error');
      }
    } catch {
      const msg = 'Could not reach the AI parser. Check your connection and try again.';
      setCommandIsError(true);
      setCommandStatus(msg);
      onShowToast(msg, 'error');
    } finally {
      setCommandBusy(false);
    }
  };

  const handleQuickSet = (e: React.FormEvent) => {
    e.preventDefault();
    if (onLogSet(ex, weight, reps)) {
      setWeight('');
      setReps('');
    }
  };

  const handleQuickMeal = (e: React.FormEvent) => {
    e.preventDefault();
    if (onAddMeal({name: foodName, calories: foodKcal, category: 'snack'})) {
      setFoodName('');
      setFoodKcal('');
    }
  };

  return (
    <div className="space-y-6 animate-rf-view">
      {/* Hero Momentum Banner */}
      <section className="rf-hero relative rounded-3xl overflow-hidden bg-ink text-white min-h-[228px] flex flex-col justify-between p-6 sm:p-8">
        {!heroImgFailed && (
          <img
            src={HERO_GYM_IMAGE}
            alt="Sunlit athletic training studio with matte black barbell"
            referrerPolicy="no-referrer"
            onError={() => setHeroImgFailed(true)}
            className="absolute inset-0 w-full h-full object-cover object-center opacity-55"
          />
        )}
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-r from-[#101512]/95 via-[#101512]/78 to-[#101512]/35"
        />

        <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="max-w-xl">
            <p className="text-xs font-medium text-white/75 tracking-wide">
              {formatFullDate(currentDate)}
              <span aria-hidden="true" className="mx-2 text-white/40">·</span>
              +{dailyXp} XP today
            </p>
            <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight mt-2 text-white leading-[1.08]">
              Ready to climb, {greetingName}?
            </h1>
            <p className="text-sm sm:text-base text-white/80 mt-2.5 max-w-md leading-relaxed">
              {moodLine}
            </p>
            <div className="flex flex-wrap items-center gap-3 mt-5">
              <button
                type="button"
                onClick={() => onNavigate('train')}
                className="inline-flex items-center gap-2 rounded-xl bg-volt text-ink font-bold text-sm px-5 py-2.5 hover:bg-volt-hover active:scale-[0.98] transition-all whitespace-nowrap shrink-0"
              >
                <Dumbbell className="w-4 h-4" />
                {todaySets > 0 ? 'Continue training' : 'Start workout'}
              </button>
              <div className="inline-flex items-center gap-1.5 text-sm text-white/85 font-medium px-2">
                <Flame className="w-4 h-4 text-volt" />
                <span className="font-display tabular-nums font-bold">{streaks.current}</span>
                <span className="text-white/70">session streak</span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-4 shrink-0 self-start md:self-center">
            <ProgressRing
              value={xp.levelProgress}
              max={XP_PER_LEVEL}
              size={112}
              strokeWidth={10}
              color="var(--rf-ring-primary, #C8F135)"
              trackColor="var(--rf-hero-ring-track, rgba(255,255,255,0.18))"
            >
              <span className="text-[11px] text-white/70 font-medium">Level</span>
              <span className="font-display text-3xl font-extrabold text-volt leading-none tabular-nums">
                {xp.level}
              </span>
            </ProgressRing>
            <div className="text-left">
              <p className="font-mono text-sm font-bold text-white tabular-nums">
                {xp.totalXp.toLocaleString()} XP
              </p>
              <p className="text-xs text-white/70 mt-0.5 tabular-nums">
                {XP_PER_LEVEL - xp.levelProgress} to level {xp.level + 1}
              </p>
              <button
                type="button"
                onClick={() => onNavigate('progress')}
                className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-volt hover:underline whitespace-nowrap"
              >
                View trophies <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Instant Log Command Bar */}
      <section className="rounded-2xl bg-surface border border-line p-4 sm:p-5">
        <form onSubmit={runCommand} className="flex flex-col sm:flex-row sm:items-center gap-3">
          <div className="flex-1 min-w-0">
            <label htmlFor="instant-log" className="flex items-start gap-1.5 text-xs font-semibold text-ink-subtle mb-1.5">
              <Sparkles className="w-3.5 h-3.5 text-coral shrink-0 mt-0.5" />
              <span>AI Instant log — try “bench 70x8, 72.5x6 and ate a banana” or “last squat”</span>
            </label>
            <input
              id="instant-log"
              type="text"
              value={command}
              onChange={e => {
                setCommand(e.target.value);
                if (commandStatus) {
                  setCommandStatus('');
                  setCommandIsError(false);
                }
              }}
              placeholder="bench 70x8, 72.5x6, pullups 10 reps"
              disabled={commandBusy}
              className="w-full h-11 rounded-xl bg-canvas border border-line px-4 text-sm text-ink placeholder:text-ink-subtle/70 focus:border-ink transition-colors"
            />
          </div>
          <button
            type="submit"
            disabled={commandBusy}
            className="sm:self-end h-11 px-5 rounded-xl bg-ink text-white text-sm font-semibold inline-flex items-center justify-center gap-2 hover:bg-ink/90 active:scale-[0.98] transition-all whitespace-nowrap shrink-0 disabled:opacity-60"
          >
            <Send className="w-4 h-4" />
            {commandBusy ? 'Parsing…' : 'Log it'}
          </button>
        </form>
        {commandStatus && (
          <p
            role="status"
            aria-live="polite"
            className={`text-xs font-medium mt-2.5 ${commandIsError ? 'text-coral' : 'text-ink-muted'}`}
          >
            {commandStatus}
          </p>
        )}
      </section>

      {/* Three Focus Rings Row */}
      <section className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <button
          type="button"
          onClick={() => onNavigate('train')}
          className="rf-focus-card rf-focus-workout text-left rounded-2xl bg-surface border border-line p-5 hover:border-ink/35 transition-colors flex items-center gap-4 group"
        >
          <ProgressRing
            value={todayCompleted ? 100 : Math.min(todaySets * 25, 95)}
            max={100}
            size={78}
            strokeWidth={8}
            color="var(--rf-ring-workout, #E8542F)"
          >
            <Dumbbell className="w-5 h-5 text-coral" />
          </ProgressRing>
          <div className="min-w-0 flex-1">
            <p className="text-xs text-ink-subtle">Today’s workout</p>
            <p className="font-display text-lg font-bold text-ink truncate mt-0.5">
              {todayWorkout || (Object.keys(state.schedule).length ? 'Rest day' : 'Unplanned')}
            </p>
            <p className="text-xs text-ink-muted mt-0.5 tabular-nums">
              {todayCompleted ? 'Complete · +50 XP' : `${todaySets} set${todaySets === 1 ? '' : 's'} logged`}
            </p>
          </div>
          <ArrowRight className="w-4 h-4 text-ink-subtle group-hover:translate-x-0.5 transition-transform shrink-0" />
        </button>

        <button
          type="button"
          onClick={() => onNavigate('activity')}
          className="rf-focus-card rf-focus-steps text-left rounded-2xl bg-surface border border-line p-5 hover:border-ink/35 transition-colors flex items-center gap-4 group"
        >
          <ProgressRing
            value={steps.today ?? 0}
            max={state.stepGoal}
            size={78}
            strokeWidth={8}
            color="var(--rf-ring-steps, #2764DF)"
          >
            <Footprints className="w-5 h-5 text-cobalt" />
          </ProgressRing>
          <div className="min-w-0 flex-1">
            <p className="text-xs text-ink-subtle">Steps</p>
            <p className="font-display text-xl font-extrabold text-ink tabular-nums mt-0.5">
              {steps.todayKnown ? (steps.today as number).toLocaleString() : '—'}
            </p>
            <p className="text-xs text-ink-muted mt-0.5 tabular-nums">
              {steps.todayKnown
                ? `${steps.todayPercentage}% of ${state.stepGoal.toLocaleString()}`
                : 'Log steps in Activity'}
            </p>
          </div>
          <ArrowRight className="w-4 h-4 text-ink-subtle group-hover:translate-x-0.5 transition-transform shrink-0" />
        </button>

        <button
          type="button"
          onClick={() => onNavigate('fuel')}
          className="rf-focus-card rf-focus-fuel text-left rounded-2xl bg-surface border border-line p-5 hover:border-ink/35 transition-colors flex items-center gap-4 group"
        >
          <ProgressRing
            value={nutrition.calories ?? 0}
            max={targets.calories}
            size={78}
            strokeWidth={8}
            color="var(--rf-ring-fuel, #128F5B)"
          >
            <Utensils className="w-5 h-5 text-emerald" />
          </ProgressRing>
          <div className="min-w-0 flex-1">
            <p className="text-xs text-ink-subtle">Fuel</p>
            <p className="font-display text-xl font-extrabold text-ink tabular-nums mt-0.5">
              {nutrition.calories === null ? '—' : `${Math.round(nutrition.calories).toLocaleString()} kcal`}
            </p>
            <p className="text-xs text-ink-muted mt-0.5 tabular-nums">
              {nutrition.logged
                ? `of ${Math.round(targets.calories).toLocaleString()} · P ${nutrition.nutrients.protein.value === null ? '—' : `${Math.round(nutrition.nutrients.protein.value)}g`}`
                : 'No meals logged yet'}
            </p>
          </div>
          <ArrowRight className="w-4 h-4 text-ink-subtle group-hover:translate-x-0.5 transition-transform shrink-0" />
        </button>
      </section>

      {/* Quick Log Duo + Active Quests */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        <form onSubmit={handleQuickSet} className="lg:col-span-4 rounded-2xl bg-surface border border-line p-5 flex flex-col justify-between">
          <div>
            <h2 className="text-base font-bold text-ink">Quick set log</h2>
            <p className="text-xs text-ink-subtle mt-0.5">Drop a set right from home.</p>
            <div className="space-y-3 mt-4">
              <div>
                <label htmlFor="quick-ex" className="block text-xs font-medium text-ink-muted mb-1">Exercise</label>
                <input
                  id="quick-ex"
                  type="text"
                  value={ex}
                  onChange={e => setEx(e.target.value)}
                  placeholder="Bench Press"
                  className="w-full h-10 rounded-xl bg-canvas border border-line px-3 text-sm text-ink"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="quick-w" className="block text-xs font-medium text-ink-muted mb-1">Weight (kg)</label>
                  <input
                    id="quick-w"
                    type="number"
                    step="0.5"
                    min="0"
                    value={weight}
                    onChange={e => setWeight(e.target.value)}
                    placeholder="70"
                    className="w-full h-10 rounded-xl bg-canvas border border-line px-3 font-mono text-sm text-ink tabular-nums"
                  />
                </div>
                <div>
                  <label htmlFor="quick-r" className="block text-xs font-medium text-ink-muted mb-1">Reps</label>
                  <input
                    id="quick-r"
                    type="number"
                    step="1"
                    min="1"
                    value={reps}
                    onChange={e => setReps(e.target.value)}
                    placeholder="8"
                    className="w-full h-10 rounded-xl bg-canvas border border-line px-3 font-mono text-sm text-ink tabular-nums"
                  />
                </div>
              </div>
            </div>
          </div>
          <button
            type="submit"
            className="mt-4 w-full h-11 rounded-xl bg-volt text-ink text-sm font-bold inline-flex items-center justify-center gap-2 hover:bg-volt-hover active:scale-[0.98] transition-all"
          >
            <Plus className="w-4 h-4" /> Log set
          </button>
        </form>

        <form onSubmit={handleQuickMeal} className="lg:col-span-4 rounded-2xl bg-surface border border-line p-5 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-base font-bold text-ink">Quick meal log</h2>
              <button
                type="button"
                onClick={() => setScannerOpen(true)}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-volt hover:bg-volt-hover text-ink text-[11px] font-extrabold transition-colors shrink-0"
              >
                <ScanLine className="w-3.5 h-3.5" /> Scan
              </button>
            </div>
            <p className="text-xs text-ink-subtle mt-0.5">Saved as a snack — or scan your plate live with AI.</p>
            <div className="space-y-3 mt-4">
              <div>
                <label htmlFor="quick-food" className="block text-xs font-medium text-ink-muted mb-1">Food name</label>
                <input
                  id="quick-food"
                  type="text"
                  value={foodName}
                  onChange={e => setFoodName(e.target.value)}
                  placeholder="Greek yogurt & berries"
                  className="w-full h-10 rounded-xl bg-canvas border border-line px-3 text-sm text-ink"
                />
              </div>
              <div>
                <label htmlFor="quick-kcal" className="block text-xs font-medium text-ink-muted mb-1">Calories (kcal)</label>
                <input
                  id="quick-kcal"
                  type="number"
                  min="1"
                  step="any"
                  value={foodKcal}
                  onChange={e => setFoodKcal(e.target.value)}
                  placeholder="240"
                  className="w-full h-10 rounded-xl bg-canvas border border-line px-3 font-mono text-sm text-ink tabular-nums"
                />
              </div>
            </div>
          </div>
          <button
            type="submit"
            className="mt-4 w-full h-11 rounded-xl bg-ink text-white text-sm font-bold inline-flex items-center justify-center gap-2 hover:bg-ink/90 active:scale-[0.98] transition-all"
          >
            <Plus className="w-4 h-4" /> Log meal
          </button>
        </form>

        <div className="lg:col-span-4 rounded-2xl bg-surface border border-line p-5 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-base font-bold text-ink">Active quests</h2>
              <button
                type="button"
                onClick={() => onNavigate('progress')}
                className="text-xs font-semibold text-ink-muted hover:text-ink"
              >
                See all
              </button>
            </div>
            <div className="space-y-4 mt-4">
              {[quests.daily, quests.weekly].map(q => {
                const pct = q.target > 0 ? Math.min(100, (q.progress / q.target) * 100) : 0;
                return (
                  <div key={q.id || q.title} className="space-y-1.5">
                    <div className="flex items-start justify-between gap-2">
                      <p className="text-sm font-medium text-ink leading-snug">{q.title}</p>
                      <span className="font-mono text-xs font-bold text-ink-muted shrink-0 tabular-nums">
                        {q.restDay ? 'Rest' : `+${q.rewardXp} XP`}
                      </span>
                    </div>
                    {!q.restDay && (
                      <>
                        <div className="h-2 rounded-full bg-canvas overflow-hidden">
                          <div
                            className="h-full rounded-full transition-all duration-300"
                            style={{
                              width: `${pct}%`,
                              backgroundColor: q.status === 'complete'
                                ? 'var(--rf-ring-fuel, #128F5B)'
                                : 'var(--rf-chart-bar, #141916)',
                            }}
                          />
                        </div>
                        <p className="text-xs text-ink-subtle tabular-nums">
                          {q.progress} / {q.target} · {q.status === 'complete' ? 'Complete' : 'In progress'}
                        </p>
                      </>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
          {quests.walking.status !== 'not-started' && quests.walking.status !== 'expired' && (
            <div className="mt-4 pt-4 border-t border-line">
              <div className="flex items-start justify-between gap-2">
                <p className="text-sm font-medium text-ink">{quests.walking.title}</p>
                <span className="font-mono text-xs font-bold text-cobalt tabular-nums shrink-0">+{quests.walking.rewardXp} XP</span>
              </div>
              <div className="h-2 rounded-full bg-canvas overflow-hidden mt-2">
                <div
                  className="h-full rounded-full bg-cobalt transition-all duration-300"
                  style={{width: `${quests.walking.target ? Math.min(100, (quests.walking.progress / quests.walking.target) * 100) : 0}%`}}
                />
              </div>
              <p className="text-xs text-ink-subtle mt-1 tabular-nums">
                {quests.walking.rawProgress.toLocaleString()} / {quests.walking.target.toLocaleString()}
              </p>
            </div>
          )}
        </div>
      </section>
      <LiveMealScanner
        open={scannerOpen}
        targetDateLabel="Today"
        onClose={() => setScannerOpen(false)}
        onLogMeal={payload => onAddMeal(payload)}
      />
    </div>
  );
}
