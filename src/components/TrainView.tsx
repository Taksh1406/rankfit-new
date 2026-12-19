import React, {useEffect, useMemo, useState} from 'react';
import {Check, Minus, Pause, Pencil, Play, Plus, RotateCcw, Timer, Trash2, Trophy} from 'lucide-react';
import type {RankFitState, TabKey} from '../types/rankfit';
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
  const [ex, setEx] = useState('Bench Press');
  const [weight, setWeight] = useState(() => {
    const prev = lastForExercise(state.sets, 'Bench Press');
    return prev ? String(prev.w) : '67.5';
  });
  const [reps, setReps] = useState(() => {
    const prev = lastForExercise(state.sets, 'Bench Press');
    return prev ? String(prev.r) : '8';
  });
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState({ex: '', w: '', r: ''});

  // Interactive Rest Timer
  const [restPreset, setRestPreset] = useState(90);
  const [restLeft, setRestLeft] = useState(90);
  const [restRunning, setRestRunning] = useState(false);

  useEffect(() => {
    if (!restRunning) return undefined;
    const id = window.setInterval(() => {
      setRestLeft(prev => {
        if (prev <= 1) {
          setRestRunning(false);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [restRunning]);

  const exerciseLibrary = useMemo(() => {
    const saved = getExerciseNames(state.sets, currentDate);
    const map = new Map<string, string>();
    [...POPULAR_EXERCISES, ...saved].forEach(name => {
      const key = normalizeExerciseName(name);
      if (key && !map.has(key)) map.set(key, name.trim());
    });
    return [...map.values()];
  }, [state.sets, currentDate]);

  const last = useMemo(() => lastForExercise(state.sets, ex), [state.sets, ex]);
  const rankInfo = useMemo(() => rankInfoForExercise(ex, state.sets, state.p.w), [ex, state.sets, state.p.w]);
  const prs = useMemo(() => personalRecords(state.sets), [state.sets]);
  const recentSets = useMemo(() => [...state.sets].reverse().slice(0, 18), [state.sets]);
  const todaySets = state.sets.filter(s => s.d === currentDate).length;

  const weekday = new Date(`${currentDate}T00:00:00.000Z`).getUTCDay();
  const hasTodaySchedule = Object.prototype.hasOwnProperty.call(state.schedule, weekday);
  const todaySchedule = hasTodaySchedule ? state.schedule[weekday] || 'Workout' : null;
  const todayCompleted = state.xpEvents.some(e => e.id === `workout:${currentDate}`);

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
      setRestLeft(restPreset);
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
          onClick={() => onFinishWorkout(todaySchedule || 'Workout completed', currentDate)}
          className={`h-11 px-5 rounded-xl font-bold text-sm inline-flex items-center justify-center gap-2 transition-all whitespace-nowrap shrink-0 ${
            todayCompleted
              ? 'bg-emerald/15 text-emerald border border-emerald/25'
              : 'bg-ink text-white hover:bg-ink/90 active:scale-[0.98]'
          }`}
        >
          <Check className="w-4 h-4" />
          {todayCompleted ? 'Workout complete · +50 XP' : 'Finish workout · +50 XP'}
        </button>
      </div>

      {/* Exercise Picker + Main Logger & Timer */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <div className="lg:col-span-7 space-y-5">
          <form onSubmit={submitSet} className="rounded-2xl bg-surface border border-line p-5 sm:p-6 space-y-5">
            <div>
              <p className="text-xs font-semibold text-ink-subtle mb-2">Pick an exercise</p>
              <div className="flex flex-wrap gap-2">
                {exerciseLibrary.map(name => {
                  const active = normalizeExerciseName(ex) === normalizeExerciseName(name);
                  return (
                    <button
                      key={normalizeExerciseName(name)}
                      type="button"
                      onClick={() => {
                        setEx(name);
                        const prev = lastForExercise(state.sets, name);
                        if (prev) {
                          setWeight(String(prev.w));
                          setReps(String(prev.r));
                        }
                      }}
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
              </div>
            </div>

            <div>
              <label htmlFor="train-ex" className="block text-xs font-semibold text-ink-muted mb-1.5">Exercise name</label>
              <input
                id="train-ex"
                type="text"
                value={ex}
                onChange={e => setEx(e.target.value)}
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

            <button
              type="submit"
              className="w-full h-12 rounded-xl bg-volt text-ink font-extrabold text-sm tracking-wide inline-flex items-center justify-center gap-2 hover:bg-volt-hover active:scale-[0.98] transition-all"
            >
              <Plus className="w-4 h-4" /> Log set
            </button>
          </form>

          {rankInfo && <RankLadder info={rankInfo} exerciseName={ex.trim()} />}
        </div>

        {/* Right column: Rest Timer + PR Board */}
        <div className="lg:col-span-5 space-y-5">
          <div className="rounded-2xl bg-surface border border-line p-5">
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
                <div className={`font-display text-4xl font-extrabold tabular-nums tracking-tight ${restLeft === 0 ? 'text-emerald' : 'text-ink'}`}>
                  {formatTimer(restLeft)}
                </div>
                <p className="text-xs text-ink-subtle mt-0.5">
                  {restLeft === 0 ? 'Rest done — ready for your next set!' : restRunning ? 'Recovering…' : 'Paused'}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    if (restLeft === 0) setRestLeft(restPreset);
                    setRestRunning(r => !r);
                  }}
                  aria-label={restRunning ? 'Pause rest timer' : 'Start rest timer'}
                  className="h-11 w-11 rounded-xl bg-ink text-volt flex items-center justify-center hover:bg-ink/90 transition-colors"
                >
                  {restRunning ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setRestRunning(false);
                    setRestLeft(restPreset);
                  }}
                  aria-label="Reset rest timer"
                  className="h-11 w-11 rounded-xl bg-canvas border border-line text-ink flex items-center justify-center hover:bg-surface-muted transition-colors"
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

      {/* Recent Sets with Edit & Delete (fixes missing set management flaw!) */}
      <section className="rounded-2xl bg-surface border border-line p-5">
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-base font-bold text-ink">Recent sets</h2>
          <span className="text-xs text-ink-subtle tabular-nums">{state.sets.length} total</span>
        </div>

        {recentSets.length === 0 ? (
          <p className="text-sm text-ink-subtle py-6 text-center">No sets logged yet. Start above!</p>
        ) : (
          <div className="divide-y divide-line">
            {recentSets.map(set => (
              <div key={set.id} className="py-3 flex flex-wrap items-center justify-between gap-3">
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
                      <p className="text-xs text-ink-subtle">{set.d}</p>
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
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
