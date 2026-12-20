import React, {useEffect, useMemo, useRef, useState} from 'react';
import {Check, Minus, Pause, Pencil, Play, Plus, Repeat, RotateCcw, Search, Timer, Trash2, Trophy} from 'lucide-react';
import type {RankFitState, TabKey, WorkoutSet} from '../types/rankfit';
import {
  formatSetLoad,
  getExerciseNames,
  lastForExercise,
  normalizeExerciseName,
  personalRecords,
  POPULAR_EXERCISES,
  rankInfoForExercise,
} from '../utils/rankfitLogic';
import {RankLadder} from './SvgCharts';

export function TrainView({
  state,
  currentDate,
  onLogSet,
  onEditSet,
  onDeleteSet,
  onFinishWorkout,
  onNavigate,
}: {
  state: RankFitState;
  currentDate: string;
  onLogSet: (ex: string, w: string | number, r: string | number, date?: string) => boolean;
  onEditSet: (id: string, ex: string, w: string | number, r: string | number) => boolean;
  onDeleteSet: (id: string) => void;
  onFinishWorkout: (label: string, date?: string) => void;
  onNavigate: (tab: TabKey) => void;
}) {
  const [ex, setEx] = useState('');
  const [weight, setWeight] = useState('');
  const [reps, setReps] = useState('');
  const [exSearch, setExSearch] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState({ex: '', w: '', r: ''});

  // Drift-free Rest Timer powered by an end timestamp
  const [restPreset, setRestPreset] = useState(90);
  const [restLeft, setRestLeft] = useState(90);
  const [restRunning, setRestRunning] = useState(false);
  const restEndRef = useRef<number | null>(null);

  const startRestTimer = (seconds: number) => {
    const clean = Math.max(1, Math.round(seconds));
    restEndRef.current = Date.now() + clean * 1000;
    setRestLeft(clean);
    setRestRunning(true);
  };

  useEffect(() => {
    if (!restRunning) return undefined;
    const tick = () => {
      const end = restEndRef.current;
      if (!end) return;
      const remaining = Math.max(0, Math.ceil((end - Date.now()) / 1000));
      setRestLeft(remaining);
      if (remaining === 0) {
        restEndRef.current = null;
        setRestRunning(false);
        try {
          if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
            navigator.vibrate([180, 90, 180]);
          }
        } catch {
          // ignore vibration errors
        }
      }
    };
    tick();
    const id = window.setInterval(tick, 250);
    return () => window.clearInterval(id);
  }, [restRunning]);

  const exerciseLibrary = useMemo(() => {
    const saved = getExerciseNames(state.sets, currentDate);
    const map = new Map<string, string>();
    [...saved, ...POPULAR_EXERCISES].forEach(name => {
      const key = normalizeExerciseName(name);
      if (key && !map.has(key)) map.set(key, name.trim());
    });
    return [...map.values()];
  }, [state.sets, currentDate]);

  // Show up to 6 recent exercises (from user history first, falling back to popular lifts)
  const recentChoices = useMemo(() => {
    const seen = new Set<string>();
    const out: string[] = [];
    for (let i = state.sets.length - 1; i >= 0 && out.length < 6; i--) {
      const name = state.sets[i].ex.trim();
      const key = normalizeExerciseName(name);
      if (key && !seen.has(key)) {
        seen.add(key);
        out.push(name);
      }
    }
    for (const pop of POPULAR_EXERCISES) {
      if (out.length >= 6) break;
      const key = normalizeExerciseName(pop);
      if (!seen.has(key)) {
        seen.add(key);
        out.push(pop);
      }
    }
    return out;
  }, [state.sets]);

  const filteredExercises = useMemo(() => {
    const q = exSearch.trim().toLowerCase();
    if (!q) return recentChoices;
    return exerciseLibrary.filter(name => name.toLowerCase().includes(q)).slice(0, 8);
  }, [exSearch, exerciseLibrary, recentChoices]);

  const last = useMemo(() => lastForExercise(state.sets, ex), [state.sets, ex]);
  const mostRecentSet = useMemo(
    () => (state.sets.length > 0 ? state.sets[state.sets.length - 1] : undefined),
    [state.sets]
  );
  const rankInfo = useMemo(() => rankInfoForExercise(ex, state.sets, state.p.w), [ex, state.sets, state.p.w]);
  const prs = useMemo(() => personalRecords(state.sets), [state.sets]);
  const todaySetList = useMemo(() => state.sets.filter(s => s.d === currentDate), [state.sets, currentDate]);
  const todaySets = todaySetList.length;

  const groupedTodaySets = useMemo(() => {
    const groups = new Map<string, {name: string; sets: WorkoutSet[]}>();
    for (const s of todaySetList) {
      const key = normalizeExerciseName(s.ex);
      const existing = groups.get(key);
      if (existing) existing.sets.push(s);
      else groups.set(key, {name: s.ex, sets: [s]});
    }
    return [...groups.values()];
  }, [todaySetList]);

  const olderRecentSets = useMemo(
    () => [...state.sets].filter(s => s.d !== currentDate).reverse().slice(0, 12),
    [state.sets, currentDate]
  );

  const weekday = new Date(`${currentDate}T00:00:00.000Z`).getUTCDay();
  const hasTodaySchedule = Object.prototype.hasOwnProperty.call(state.schedule, weekday);
  const todaySchedule = hasTodaySchedule ? state.schedule[weekday] || 'Workout' : null;
  const todayCompleted = state.xpEvents.some(e => e.id === `workout:${currentDate}`);
  const canFinish = todayCompleted || todaySets > 0;

  const selectExercise = (name: string) => {
    setEx(name);
    const prev = lastForExercise(state.sets, name);
    if (prev) {
      setWeight(String(prev.w));
      setReps(String(prev.r));
    } else {
      setWeight('');
      setReps('');
    }
  };

  const handleExerciseChange = (value: string) => {
    setEx(value);
    const prev = lastForExercise(state.sets, value);
    if (prev) {
      setWeight(String(prev.w));
      setReps(String(prev.r));
    }
  };

  const adjustWeight = (delta: number) => {
    const cur = Number(weight);
    const next = Math.max(0, (Number.isFinite(cur) ? cur : 0) + delta);
    setWeight(String(Math.round(next * 10) / 10));
  };

  const adjustReps = (delta: number) => {
    const cur = Number(reps);
    const next = Math.max(1, (Number.isFinite(cur) ? Math.round(cur) : 1) + delta);
    setReps(String(next));
  };

  const submitSet = (e: React.FormEvent) => {
    e.preventDefault();
    if (onLogSet(ex, weight, reps, currentDate)) {
      startRestTimer(restPreset);
    }
  };

  const handleRepeatLastSet = () => {
    const target = last || mostRecentSet;
    if (!target) return;
    if (onLogSet(target.ex, target.w, target.r, currentDate)) {
      setEx(target.ex);
      setWeight(String(target.w));
      setReps(String(target.r));
      startRestTimer(restPreset);
    }
  };

  const startEdit = (id: string, curEx: string, curW: number, curR: number) => {
    setEditingId(id);
    setEditDraft({ex: curEx, w: String(curW), r: String(curR)});
  };

  const saveEdit = (id: string) => {
    if (onEditSet(id, editDraft.ex, editDraft.w, editDraft.r)) {
      setEditingId(null);
    }
  };

  const formatTimer = (secs: number) => {
    const m = Math.floor(secs / 60);
    const s = secs % 60;
    return `${m}:${String(s).padStart(2, '0')}`;
  };

  const renderSetRow = (set: WorkoutSet, showDate: boolean) => (
    <div key={set.id} className="py-2.5 flex flex-wrap items-center justify-between gap-3">
      {editingId === set.id ? (
        <div className="w-full flex flex-wrap items-center gap-2">
          <input
            aria-label="Edit exercise name"
            value={editDraft.ex}
            onChange={e => setEditDraft(d => ({...d, ex: e.target.value}))}
            className="flex-1 min-w-[140px] h-9 rounded-lg bg-canvas border border-line px-3 text-sm"
          />
          <input
            aria-label="Edit weight in kg"
            type="number"
            step="0.5"
            min="0"
            value={editDraft.w}
            onChange={e => setEditDraft(d => ({...d, w: e.target.value}))}
            className="w-24 h-9 rounded-lg bg-canvas border border-line px-2 font-mono text-sm tabular-nums"
          />
          <input
            aria-label="Edit reps"
            type="number"
            step="1"
            min="1"
            value={editDraft.r}
            onChange={e => setEditDraft(d => ({...d, r: e.target.value}))}
            className="w-20 h-9 rounded-lg bg-canvas border border-line px-2 font-mono text-sm tabular-nums"
          />
          <button
            type="button"
            onClick={() => saveEdit(set.id)}
            className="h-9 px-3 rounded-lg bg-ink text-volt text-xs font-bold"
          >
            Save
          </button>
          <button
            type="button"
            onClick={() => setEditingId(null)}
            className="h-9 px-3 rounded-lg bg-canvas text-ink text-xs font-semibold"
          >
            Cancel
          </button>
        </div>
      ) : (
        <>
          <div className="min-w-0">
            <p className="text-sm font-semibold text-ink">{set.ex}</p>
            {showDate && <p className="text-xs text-ink-subtle">{set.d}</p>}
          </div>
          <div className="flex items-center gap-3">
            <span className="font-display text-sm font-bold text-ink tabular-nums">
              {formatSetLoad(set.w)} <span className="text-ink-subtle">× {set.r}</span>
            </span>
            <button
              type="button"
              onClick={() => startEdit(set.id, set.ex, set.w, set.r)}
              aria-label={`Edit ${set.ex} set`}
              className="p-2 rounded-lg text-ink-subtle hover:text-ink hover:bg-canvas transition-colors"
            >
              <Pencil className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => onDeleteSet(set.id)}
              aria-label={`Delete ${set.ex} set`}
              className="p-2 rounded-lg text-ink-subtle hover:text-coral hover:bg-[#FFF3F0] transition-colors"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          </div>
        </>
      )}
    </div>
  );

  const repeatTarget = last || mostRecentSet;

  return (
    <div className="space-y-6 animate-rf-view">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-ink-subtle">Today’s session</p>
          <h1 className="text-3xl font-extrabold text-ink tracking-tight mt-1">
            {todaySchedule || (Object.keys(state.schedule).length ? 'Rest day' : 'Log a workout')}
          </h1>
          <p className="text-sm text-ink-muted mt-1">
            {todaySchedule
              ? `${todaySets} set${todaySets === 1 ? '' : 's'} logged today`
              : Object.keys(state.schedule).length
                ? 'Optional session · planned rest day'
                : (
                  <>
                    Want a weekly plan?{' '}
                    <button type="button" onClick={() => onNavigate('profile')} className="underline font-semibold text-ink">
                      Set your weekly plan in Profile
                    </button>
                  </>
                )}
          </p>
        </div>

        <button
          type="button"
          disabled={!canFinish}
          onClick={() => onFinishWorkout(todaySchedule || 'Workout completed', currentDate)}
          title={!canFinish ? 'Log at least one set to finish your workout' : undefined}
          className={`h-11 px-5 rounded-xl font-bold text-sm inline-flex items-center justify-center gap-2 transition-all whitespace-nowrap shrink-0 ${
            todayCompleted
              ? 'bg-emerald/15 text-emerald border border-emerald/25'
              : canFinish
                ? 'bg-ink text-white hover:bg-ink/90 active:scale-[0.98]'
                : 'bg-surface-muted text-ink-subtle border border-line cursor-not-allowed'
          }`}
        >
          <Check className="w-4 h-4" />
          {todayCompleted
            ? 'Workout complete · +50 XP'
            : canFinish
              ? 'Finish workout · +50 XP'
              : 'Log a set to finish'}
        </button>
      </div>

      {/* Exercise Picker + Main Logger & Timer */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <div className="lg:col-span-7 space-y-5">
          <form onSubmit={submitSet} className="rounded-2xl bg-surface border border-line p-5 sm:p-6 space-y-5">
            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-semibold text-ink-subtle">
                  {exSearch.trim() ? 'Matching exercises' : 'Recent & popular'}
                </p>
                {exSearch.trim() && (
                  <button
                    type="button"
                    onClick={() => setExSearch('')}
                    className="text-[11px] font-semibold text-ink-muted hover:text-ink"
                  >
                    Clear search
                  </button>
                )}
              </div>
              <div className="relative">
                <Search className="w-4 h-4 text-ink-subtle absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="search"
                  value={exSearch}
                  onChange={e => setExSearch(e.target.value)}
                  placeholder="Search exercises…"
                  aria-label="Search exercises"
                  className="w-full h-10 rounded-xl bg-canvas border border-line pl-9 pr-3 text-sm text-ink"
                />
              </div>
              <div className="flex flex-wrap gap-2">
                {filteredExercises.map(name => {
                  const active = normalizeExerciseName(ex) === normalizeExerciseName(name);
                  return (
                    <button
                      key={normalizeExerciseName(name)}
                      type="button"
                      onClick={() => selectExercise(name)}
                      className={`px-3.5 py-2 rounded-xl text-xs font-semibold transition-all whitespace-nowrap ${
                        active
                          ? 'bg-ink text-volt shadow-sm'
                          : 'bg-canvas text-ink-muted hover:text-ink hover:bg-surface-muted'
                      }`}
                    >
                      {name}
                    </button>
                  );
                })}
                {exSearch.trim() && filteredExercises.length === 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      selectExercise(exSearch.trim());
                      setExSearch('');
                    }}
                    className="px-3.5 py-2 rounded-xl text-xs font-semibold bg-canvas text-ink hover:bg-surface-muted"
                  >
                    Use “{exSearch.trim()}”
                  </button>
                )}
              </div>
            </div>

            <div>
              <label htmlFor="train-ex" className="block text-xs font-semibold text-ink-muted mb-1.5">Exercise name</label>
              <input
                id="train-ex"
                type="text"
                value={ex}
                onChange={e => handleExerciseChange(e.target.value)}
                placeholder="e.g. Bench Press"
                className="w-full h-12 rounded-xl bg-canvas border border-line px-4 text-base font-medium text-ink"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="train-weight" className="block text-xs font-semibold text-ink-muted mb-1.5">Weight (kg)</label>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => adjustWeight(-2.5)}
                    aria-label="Decrease weight by 2.5 kg"
                    className="h-12 w-12 rounded-xl bg-canvas border border-line flex items-center justify-center text-ink hover:bg-surface-muted shrink-0"
                  >
                    <Minus className="w-4 h-4" />
                  </button>
                  <input
                    id="train-weight"
                    type="number"
                    min="0"
                    step="0.5"
                    value={weight}
                    onChange={e => setWeight(e.target.value)}
                    placeholder="0"
                    className="flex-1 min-w-0 h-12 rounded-xl bg-canvas border border-line text-center font-display text-2xl font-bold text-ink tabular-nums"
                  />
                  <button
                    type="button"
                    onClick={() => adjustWeight(2.5)}
                    aria-label="Increase weight by 2.5 kg"
                    className="h-12 w-12 rounded-xl bg-canvas border border-line flex items-center justify-center text-ink hover:bg-surface-muted shrink-0"
                  >
                    <Plus className="w-4 h-4" />
                  </button>
                </div>
                <div className="flex items-center justify-center gap-2 mt-2">
                  {[-5, -1, 1, 5].map(delta => (
                    <button
                      key={delta}
                      type="button"
                      onClick={() => adjustWeight(delta)}
                      className="px-2.5 py-1 rounded-lg bg-canvas text-[11px] font-mono font-semibold text-ink-muted hover:text-ink tabular-nums"
                    >
                      {delta > 0 ? `+${delta}` : delta}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label htmlFor="train-reps" className="block text-xs font-semibold text-ink-muted mb-1.5">Reps</label>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => adjustReps(-1)}
                    aria-label="Decrease reps by 1"
                    className="h-12 w-12 rounded-xl bg-canvas border border-line flex items-center justify-center text-ink hover:bg-surface-muted shrink-0"
                  >
                    <Minus className="w-4 h-4" />
                  </button>
                  <input
                    id="train-reps"
                    type="number"
                    min="1"
                    step="1"
                    value={reps}
                    onChange={e => setReps(e.target.value)}
                    placeholder="8"
                    className="flex-1 min-w-0 h-12 rounded-xl bg-canvas border border-line text-center font-display text-2xl font-bold text-ink tabular-nums"
                  />
                  <button
                    type="button"
                    onClick={() => adjustReps(1)}
                    aria-label="Increase reps by 1"
                    className="h-12 w-12 rounded-xl bg-canvas border border-line flex items-center justify-center text-ink hover:bg-surface-muted shrink-0"
                  >
                    <Plus className="w-4 h-4" />
                  </button>
                </div>
                <p className="text-[11px] text-center text-ink-subtle mt-2.5 tabular-nums">
                  {last ? `Last: ${formatSetLoad(last.w)} × ${last.r} (${last.d})` : 'No prior record yet'}
                </p>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row gap-2.5">
              <button
                type="submit"
                className="flex-1 h-12 rounded-xl bg-volt text-ink font-extrabold text-sm tracking-wide inline-flex items-center justify-center gap-2 hover:bg-volt-hover active:scale-[0.98] transition-all"
              >
                <Plus className="w-4 h-4" /> Log set
              </button>
              {repeatTarget && (
                <button
                  type="button"
                  onClick={handleRepeatLastSet}
                  className="h-12 px-4 rounded-xl bg-canvas border border-line text-ink font-bold text-xs inline-flex items-center justify-center gap-1.5 hover:bg-surface-muted active:scale-[0.98] transition-all whitespace-nowrap shrink-0 tabular-nums"
                >
                  <Repeat className="w-3.5 h-3.5" />
                  Repeat {formatSetLoad(repeatTarget.w)} × {repeatTarget.r}
                </button>
              )}
            </div>
          </form>

          {rankInfo && <RankLadder info={rankInfo} exerciseName={ex.trim()} />}
        </div>

        {/* Right column: Rest Timer + PR Board */}
        <div className="lg:col-span-5 space-y-5">
          <div className="rf-timer-card rounded-2xl bg-surface border border-line p-5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Timer className="w-4 h-4 text-ink" />
                <h2 className="text-base font-bold text-ink">Rest timer</h2>
              </div>
              <div className="flex items-center gap-1 bg-canvas p-1 rounded-xl">
                {[60, 90, 120, 180].map(sec => (
                  <button
                    key={sec}
                    type="button"
                    onClick={() => {
                      restEndRef.current = null;
                      setRestPreset(sec);
                      setRestLeft(sec);
                      setRestRunning(false);
                    }}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-mono font-semibold transition-colors tabular-nums ${
                      restPreset === sec ? 'bg-surface text-ink shadow-xs' : 'text-ink-subtle hover:text-ink'
                    }`}
                  >
                    {sec}s
                  </button>
                ))}
              </div>
            </div>
            <div className="flex items-center justify-between mt-4">
              <div>
                <div className={`rf-timer-readout font-display text-4xl font-extrabold tabular-nums tracking-tight ${restLeft === 0 ? 'text-emerald' : 'text-ink'}`}>
                  {formatTimer(restLeft)}
                </div>
                <p className="text-xs text-ink-subtle mt-0.5">
                  {restLeft === 0 ? 'Rest done — ready for your next set!' : restRunning ? 'Recovering… (auto-starts on log)' : 'Paused'}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    if (restRunning) {
                      const end = restEndRef.current;
                      if (end) {
                        setRestLeft(Math.max(0, Math.ceil((end - Date.now()) / 1000)));
                      }
                      restEndRef.current = null;
                      setRestRunning(false);
                    } else {
                      const secs = restLeft === 0 ? restPreset : restLeft;
                      startRestTimer(secs);
                    }
                  }}
                  aria-label={restRunning ? 'Pause rest timer' : 'Start rest timer'}
                  className="rf-timer-btn h-11 w-11 rounded-xl bg-ink text-volt flex items-center justify-center hover:bg-ink/90 transition-colors"
                >
                  {restRunning ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    restEndRef.current = null;
                    setRestRunning(false);
                    setRestLeft(restPreset);
                  }}
                  aria-label="Reset rest timer"
                  className="rf-timer-reset h-11 w-11 rounded-xl bg-canvas border border-line text-ink flex items-center justify-center hover:bg-surface-muted transition-colors"
                >
                  <RotateCcw className="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>

          <div className="rounded-2xl bg-surface border border-line p-5">
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2">
                <Trophy className="w-4 h-4 text-coral" />
                <h2 className="text-base font-bold text-ink">Personal records</h2>
              </div>
              <span className="text-xs text-ink-subtle tabular-nums">{prs.length} lifts</span>
            </div>
            {prs.length === 0 ? (
              <p className="text-sm text-ink-subtle py-4 text-center">Log your first set to start your PR board.</p>
            ) : (
              <div className="divide-y divide-line">
                {prs.map(rec => (
                  <button
                    key={normalizeExerciseName(rec.ex)}
                    type="button"
                    onClick={() => {
                      setEx(rec.ex);
                      setWeight(String(rec.w));
                      setReps(String(rec.r));
                    }}
                    className="w-full py-2.5 flex items-center justify-between gap-3 text-left hover:bg-canvas/60 -mx-2 px-2 rounded-lg transition-colors"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-ink truncate">{rec.ex}</p>
                      <p className="text-[11px] text-ink-subtle">{rec.d}</p>
                    </div>
                    <span className="font-display text-sm font-bold text-ink tabular-nums shrink-0">
                      {formatSetLoad(rec.w)} <span className="text-coral">× {rec.r}</span>
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Today's sets grouped by exercise */}
      <section className="rounded-2xl bg-surface border border-line p-5 space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-bold text-ink">Today’s sets</h2>
          <span className="text-xs text-ink-subtle tabular-nums">{todaySets} logged today</span>
        </div>

        {groupedTodaySets.length === 0 ? (
          <p className="text-sm text-ink-subtle py-5 text-center">No sets logged today yet. Start above!</p>
        ) : (
          <div className="space-y-4">
            {groupedTodaySets.map(group => (
              <div key={normalizeExerciseName(group.name)} className="rounded-xl border border-line bg-canvas/50 px-4 py-2">
                <div className="flex items-center justify-between py-1.5 border-b border-line">
                  <button
                    type="button"
                    onClick={() => selectExercise(group.name)}
                    className="text-xs font-extrabold text-ink hover:underline"
                  >
                    {group.name}
                  </button>
                  <span className="text-[11px] font-mono text-ink-subtle tabular-nums">
                    {group.sets.length} set{group.sets.length === 1 ? '' : 's'}
                  </span>
                </div>
                <div className="divide-y divide-line">
                  {group.sets.map(set => renderSetRow(set, false))}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Previous history */}
      {olderRecentSets.length > 0 && (
        <section className="rounded-2xl bg-surface border border-line p-5">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-base font-bold text-ink">Earlier sets</h2>
            <span className="text-xs text-ink-subtle tabular-nums">{state.sets.length} total</span>
          </div>
          <div className="divide-y divide-line">
            {olderRecentSets.map(set => renderSetRow(set, true))}
          </div>
        </section>
      )}
    </div>
  );
}
