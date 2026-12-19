import React, {useState} from 'react';
import {ArrowLeft, ArrowRight, Footprints, Sparkles, User, Utensils} from 'lucide-react';
import type {NutritionGoalId, NutritionTargets, Profile, SexOption} from '../types/rankfit';
import {
  DEFAULT_NUTRITION_TARGETS,
  estimateMaintenanceCalories,
  NUTRITION_GOALS,
  WEEKDAYS,
} from '../utils/rankfitLogic';

export interface OnboardingPayload {
  profile: Partial<Profile>;
  nutritionGoal: NutritionGoalId;
  targets: NutritionTargets;
  stepGoal: number;
  schedule: Record<string, string>;
}

const STEP_PRESETS = [6000, 8000, 10000, 12000, 15000];
const DEFAULT_SPLIT_NAMES: Record<number, string> = {
  0: 'Active recovery',
  1: 'Push',
  2: 'Upper',
  3: 'Pull',
  4: 'Lower',
  5: 'Legs',
  6: 'Full body',
};

function computeSuggestedTargets(
  profile: Profile,
  goal: NutritionGoalId
): NutritionTargets | null {
  const maint = estimateMaintenanceCalories(profile);
  if (!maint) return null;
  const kcal =
    goal === 'muscle-development' ? maint + 200 : maint;
  const bw = Number(profile.w) || 70;
  const protein = Math.max(60, Math.min(300, Math.round(bw * (goal === 'muscle-development' ? 2.0 : 1.7))));
  const fat = Math.max(40, Math.min(180, Math.round((kcal * 0.27) / 9)));
  const carbs = Math.max(80, Math.min(700, Math.round((kcal - protein * 4 - fat * 9) / 4)));
  const fiber = Math.max(20, Math.min(60, Math.round((kcal / 1000) * 14)));
  return {
    calories: Math.round(kcal / 10) * 10,
    protein,
    carbohydrates: carbs,
    fat,
    fiber,
  };
}

export function OnboardingWizard({
  initialName,
  initialProfile,
  initialStepGoal,
  onComplete,
  onSkip,
}: {
  initialName?: string;
  initialProfile: Profile;
  initialStepGoal: number;
  onComplete: (payload: OnboardingPayload) => void;
  onSkip: () => void;
}) {
  const [step, setStep] = useState<0 | 1 | 2>(0);
  const [name, setName] = useState(initialProfile.name || initialName || '');
  const [sex, setSex] = useState<SexOption>(initialProfile.sex || 'm');
  const [age, setAge] = useState(String(initialProfile.age ?? ''));
  const [height, setHeight] = useState(String(initialProfile.h ?? ''));
  const [weight, setWeight] = useState(String(initialProfile.w ?? ''));
  const [act, setAct] = useState<number>(initialProfile.act || 1.55);

  const [goal, setGoal] = useState<NutritionGoalId>('general-fitness');
  const [calories, setCalories] = useState(String(DEFAULT_NUTRITION_TARGETS.calories));
  const [protein, setProtein] = useState(String(DEFAULT_NUTRITION_TARGETS.protein));
  const [carbs, setCarbs] = useState(String(DEFAULT_NUTRITION_TARGETS.carbohydrates));
  const [fat, setFat] = useState(String(DEFAULT_NUTRITION_TARGETS.fat));
  const [fiber, setFiber] = useState(String(DEFAULT_NUTRITION_TARGETS.fiber));
  const [calcHint, setCalcHint] = useState('');

  const [stepGoal, setStepGoal] = useState(String(initialStepGoal || 10000));
  const [selectedDays, setSelectedDays] = useState<number[]>([1, 3, 5]);
  const [error, setError] = useState('');

  const ageNum = Number(age);
  const isAdult = Number.isFinite(ageNum) && ageNum >= 18;

  const draftProfile: Profile = {
    name: name.trim(),
    sex,
    age,
    h: height,
    w: weight,
    act,
    goal: 0,
    maintenanceEstimateEnabled: isAdult,
  };

  const applyAutoTargets = (targetGoal: NutritionGoalId = goal) => {
    setCalcHint('');
    if (!isAdult) {
      setCalcHint('Auto calorie estimates are only calculated for adults (18+). You can enter your own targets below.');
      return;
    }
    const suggested = computeSuggestedTargets(draftProfile, targetGoal);
    if (!suggested) {
      setCalcHint('Go back and enter your age, height, and weight to auto-calculate.');
      return;
    }
    setCalories(String(suggested.calories));
    setProtein(String(suggested.protein));
    setCarbs(String(suggested.carbohydrates));
    setFat(String(suggested.fat));
    setFiber(String(suggested.fiber));
    setCalcHint(`Calculated from your stats (~${suggested.calories.toLocaleString()} kcal/day). Edit anytime.`);
  };

  const handleNext = () => {
    setError('');
    if (step === 0) {
      if (isAdult) {
        const suggested = computeSuggestedTargets(draftProfile, goal);
        if (suggested) {
          setCalories(String(suggested.calories));
          setProtein(String(suggested.protein));
          setCarbs(String(suggested.carbohydrates));
          setFat(String(suggested.fat));
          setFiber(String(suggested.fiber));
          setCalcHint(`Auto-filled from your body stats (~${suggested.calories.toLocaleString()} kcal/day).`);
        }
      }
      setStep(1);
      return;
    }
    if (step === 1) {
      const kcal = Number(calories);
      if (!Number.isFinite(kcal) || kcal < 500 || kcal > 12000) {
        setError('Enter a daily calorie target between 500 and 12,000.');
        return;
      }
      setStep(2);
    }
  };

  const handleFinish = () => {
    setError('');
    const parsedStepGoal = Math.round(Number(stepGoal));
    if (!Number.isFinite(parsedStepGoal) || parsedStepGoal < 500 || parsedStepGoal > 200000) {
      setError('Enter a daily step goal between 500 and 200,000.');
      return;
    }

    const kcal = Math.max(500, Math.min(12000, Math.round(Number(calories) || DEFAULT_NUTRITION_TARGETS.calories)));
    const prot = Math.max(20, Math.min(600, Math.round(Number(protein) || DEFAULT_NUTRITION_TARGETS.protein)));
    const carb = Math.max(20, Math.min(1200, Math.round(Number(carbs) || DEFAULT_NUTRITION_TARGETS.carbohydrates)));
    const f = Math.max(15, Math.min(400, Math.round(Number(fat) || DEFAULT_NUTRITION_TARGETS.fat)));
    const fib = Math.max(5, Math.min(150, Math.round(Number(fiber) || DEFAULT_NUTRITION_TARGETS.fiber)));

    const schedule: Record<string, string> = {};
    [...selectedDays].sort((a, b) => a - b).forEach(day => {
      schedule[String(day)] = DEFAULT_SPLIT_NAMES[day] || 'Workout';
    });

    onComplete({
      profile: {
        name: name.trim().slice(0, 80),
        sex,
        age: age.trim(),
        h: height.trim(),
        w: weight.trim(),
        act,
        maintenanceEstimateEnabled: isAdult,
      },
      nutritionGoal: goal,
      targets: {calories: kcal, protein: prot, carbohydrates: carb, fat: f, fiber: fib},
      stepGoal: parsedStepGoal,
      schedule,
    });
  };

  const toggleDay = (day: number) => {
    setSelectedDays(prev => (prev.includes(day) ? prev.filter(d => d !== day) : [...prev, day]));
  };

  const stepMeta = [
    {label: 'Body & profile', icon: User},
    {label: 'Nutrition target', icon: Utensils},
    {label: 'Daily steps', icon: Footprints},
  ];

  return (
    <div className="min-h-screen bg-canvas text-ink flex items-center justify-center p-4 pt-safe pb-safe">
      <div className="w-full max-w-[480px] rounded-3xl bg-surface border border-line shadow-xl overflow-hidden animate-rf-view">
        {/* Top Brand + Progress Header */}
        <div className="bg-ink text-white px-6 py-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <span className="font-display text-2xl font-extrabold tracking-tight text-volt">RankFit</span>
            <span className="text-xs font-mono text-white/70">Step {step + 1} of 3</span>
          </div>

          <div className="grid grid-cols-3 gap-2">
            {stepMeta.map((item, idx) => (
              <div key={item.label} className="space-y-1.5">
                <div
                  className={`h-1.5 rounded-full transition-colors ${
                    idx <= step ? 'bg-volt' : 'bg-white/20'
                  }`}
                />
                <p className={`text-[10px] font-semibold truncate ${idx === step ? 'text-volt' : 'text-white/60'}`}>
                  {item.label}
                </p>
              </div>
            ))}
          </div>
        </div>

        <div className="p-6 space-y-5">
          {/* Step 1: Body & Profile */}
          {step === 0 && (
            <div className="space-y-4">
              <div>
                <h1 className="font-display text-xl font-extrabold text-ink">Tell us about yourself</h1>
                <p className="text-xs text-ink-muted mt-1">
                  We save this to your account for strength ranks and targets. You can edit it anytime.
                </p>
              </div>

              <div>
                <label htmlFor="onb-name" className="block text-xs font-semibold text-ink-muted mb-1">
                  Display name
                </label>
                <input
                  id="onb-name"
                  type="text"
                  value={name}
                  onChange={e => setName(e.target.value)}
                  placeholder="Your name"
                  className="w-full h-11 rounded-xl bg-canvas border border-line px-3.5 text-sm"
                />
              </div>

              <div>
                <p className="text-xs font-semibold text-ink-muted mb-1.5">Gender</p>
                <div className="grid grid-cols-2 gap-2">
                  {([
                    ['m', 'Male'],
                    ['f', 'Female'],
                  ] as const).map(([val, label]) => (
                    <button
                      key={val}
                      type="button"
                      onClick={() => setSex(val)}
                      className={`h-10 rounded-xl text-xs font-bold transition-colors ${
                        sex === val ? 'bg-ink text-volt' : 'bg-canvas border border-line text-ink-muted'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2.5">
                <div>
                  <label htmlFor="onb-age" className="block text-[11px] font-semibold text-ink-muted mb-1">
                    Age
                  </label>
                  <input
                    id="onb-age"
                    type="number"
                    min={10}
                    max={110}
                    value={age}
                    onChange={e => setAge(e.target.value)}
                    placeholder="22"
                    className="w-full h-11 rounded-xl bg-canvas border border-line px-3 font-mono text-sm tabular-nums"
                  />
                </div>
                <div>
                  <label htmlFor="onb-h" className="block text-[11px] font-semibold text-ink-muted mb-1">
                    Height (cm)
                  </label>
                  <input
                    id="onb-h"
                    type="number"
                    min={100}
                    max={250}
                    value={height}
                    onChange={e => setHeight(e.target.value)}
                    placeholder="175"
                    className="w-full h-11 rounded-xl bg-canvas border border-line px-3 font-mono text-sm tabular-nums"
                  />
                </div>
                <div>
                  <label htmlFor="onb-w" className="block text-[11px] font-semibold text-ink-muted mb-1">
                    Weight (kg)
                  </label>
                  <input
                    id="onb-w"
                    type="number"
                    step="0.5"
                    min={20}
                    max={350}
                    value={weight}
                    onChange={e => setWeight(e.target.value)}
                    placeholder="72"
                    className="w-full h-11 rounded-xl bg-canvas border border-line px-3 font-mono text-sm tabular-nums"
                  />
                </div>
              </div>

              <div>
                <p className="text-xs font-semibold text-ink-muted mb-1.5">Activity level</p>
                <div className="grid grid-cols-2 gap-2">
                  {[
                    [1.2, 'Sedentary'],
                    [1.375, 'Light'],
                    [1.55, 'Moderate'],
                    [1.725, 'Very active'],
                  ].map(([val, label]) => (
                    <button
                      key={label}
                      type="button"
                      onClick={() => setAct(val as number)}
                      className={`h-10 rounded-xl text-xs font-semibold transition-colors ${
                        act === val ? 'bg-ink text-volt' : 'bg-canvas border border-line text-ink-muted'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* Step 2: Nutrition Target */}
          {step === 1 && (
            <div className="space-y-4">
              <div>
                <h1 className="font-display text-xl font-extrabold text-ink">Set your nutrition target</h1>
                <p className="text-xs text-ink-muted mt-1">
                  Pick your focus and adjust your daily targets. Change them anytime in Fuel.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                {NUTRITION_GOALS.map(g => (
                  <button
                    key={g.id}
                    type="button"
                    onClick={() => {
                      setGoal(g.id);
                      if (isAdult) applyAutoTargets(g.id);
                    }}
                    className={`p-3 rounded-xl text-left border transition-colors ${
                      goal === g.id
                        ? 'bg-ink text-volt border-ink'
                        : 'bg-canvas border-line text-ink hover:border-ink/30'
                    }`}
                  >
                    <p className="text-xs font-bold leading-snug">{g.label}</p>
                  </button>
                ))}
              </div>

              <button
                type="button"
                onClick={() => applyAutoTargets(goal)}
                className="w-full h-10 rounded-xl bg-volt-soft border border-volt text-ink text-xs font-bold inline-flex items-center justify-center gap-2 hover:bg-volt/60 transition-colors"
              >
                <Sparkles className="w-3.5 h-3.5" /> Auto-calculate from my body stats
              </button>
              {calcHint && <p className="text-[11px] text-ink-muted">{calcHint}</p>}

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                <div className="col-span-2 sm:col-span-1">
                  <label htmlFor="onb-kcal" className="block text-[11px] font-semibold text-ink-muted mb-1">
                    Calories
                  </label>
                  <input
                    id="onb-kcal"
                    type="number"
                    value={calories}
                    onChange={e => setCalories(e.target.value)}
                    className="w-full h-10 rounded-xl bg-canvas border border-line px-3 font-mono text-sm tabular-nums"
                  />
                </div>
                <div>
                  <label htmlFor="onb-protein" className="block text-[11px] font-semibold text-ink-muted mb-1">
                    Protein (g)
                  </label>
                  <input
                    id="onb-protein"
                    type="number"
                    value={protein}
                    onChange={e => setProtein(e.target.value)}
                    className="w-full h-10 rounded-xl bg-canvas border border-line px-3 font-mono text-sm tabular-nums"
                  />
                </div>
                <div>
                  <label htmlFor="onb-carbs" className="block text-[11px] font-semibold text-ink-muted mb-1">
                    Carbs (g)
                  </label>
                  <input
                    id="onb-carbs"
                    type="number"
                    value={carbs}
                    onChange={e => setCarbs(e.target.value)}
                    className="w-full h-10 rounded-xl bg-canvas border border-line px-3 font-mono text-sm tabular-nums"
                  />
                </div>
                <div>
                  <label htmlFor="onb-fat" className="block text-[11px] font-semibold text-ink-muted mb-1">
                    Fat (g)
                  </label>
                  <input
                    id="onb-fat"
                    type="number"
                    value={fat}
                    onChange={e => setFat(e.target.value)}
                    className="w-full h-10 rounded-xl bg-canvas border border-line px-3 font-mono text-sm tabular-nums"
                  />
                </div>
                <div>
                  <label htmlFor="onb-fiber" className="block text-[11px] font-semibold text-ink-muted mb-1">
                    Fiber (g)
                  </label>
                  <input
                    id="onb-fiber"
                    type="number"
                    value={fiber}
                    onChange={e => setFiber(e.target.value)}
                    className="w-full h-10 rounded-xl bg-canvas border border-line px-3 font-mono text-sm tabular-nums"
                  />
                </div>
              </div>
              <p className="text-[11px] text-ink-subtle">
                Training days automatically add +200 kcal and rest days trim 150 kcal (fully editable in Fuel).
              </p>
            </div>
          )}

          {/* Step 3: Daily Step Goal & Training Days */}
          {step === 2 && (
            <div className="space-y-4">
              <div>
                <h1 className="font-display text-xl font-extrabold text-ink">Set your daily step target</h1>
                <p className="text-xs text-ink-muted mt-1">
                  We’ll track your rings, streaks, and XP against this daily goal.
                </p>
              </div>

              <div className="flex flex-wrap gap-2">
                {STEP_PRESETS.map(preset => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setStepGoal(String(preset))}
                    className={`h-9 px-3 rounded-xl text-xs font-mono font-bold tabular-nums transition-colors ${
                      Number(stepGoal) === preset
                        ? 'bg-ink text-volt'
                        : 'bg-canvas border border-line text-ink-muted hover:text-ink'
                    }`}
                  >
                    {preset.toLocaleString()}
                  </button>
                ))}
              </div>

              <div>
                <label htmlFor="onb-steps" className="block text-xs font-semibold text-ink-muted mb-1">
                  Custom daily step goal
                </label>
                <input
                  id="onb-steps"
                  type="number"
                  min={500}
                  max={200000}
                  step={500}
                  value={stepGoal}
                  onChange={e => setStepGoal(e.target.value)}
                  className="w-full h-11 rounded-xl bg-canvas border border-line px-3.5 font-mono text-base font-bold tabular-nums"
                />
              </div>

              <div className="pt-1 space-y-2">
                <p className="text-xs font-semibold text-ink-muted">Which days do you usually train?</p>
                <div className="flex flex-wrap gap-2">
                  {WEEKDAYS.map((day, idx) => {
                    const active = selectedDays.includes(idx);
                    return (
                      <button
                        key={day}
                        type="button"
                        onClick={() => toggleDay(idx)}
                        className={`h-9 px-3 rounded-xl text-xs font-bold transition-colors ${
                          active ? 'bg-ink text-volt' : 'bg-canvas border border-line text-ink-muted'
                        }`}
                      >
                        {day}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {error && (
            <p className="text-xs font-medium text-coral bg-[#FFF3F0] border border-coral/25 rounded-xl px-3 py-2">
              {error}
            </p>
          )}

          {/* Footer Navigation */}
          <div className="flex items-center justify-between gap-3 pt-2">
            {step === 0 ? (
              <button
                type="button"
                onClick={onSkip}
                className="text-xs font-semibold text-ink-muted hover:text-ink underline underline-offset-2"
              >
                Skip for now
              </button>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setError('');
                  setStep(prev => (prev === 2 ? 1 : 0));
                }}
                className="h-11 px-4 rounded-xl bg-canvas border border-line text-xs font-bold text-ink inline-flex items-center gap-1.5"
              >
                <ArrowLeft className="w-4 h-4" /> Back
              </button>
            )}

            {step < 2 ? (
              <button
                type="button"
                onClick={handleNext}
                className="h-11 px-6 rounded-xl bg-volt hover:bg-volt-hover text-ink text-sm font-extrabold inline-flex items-center gap-2 transition-colors"
              >
                Next <ArrowRight className="w-4 h-4" />
              </button>
            ) : (
              <button
                type="button"
                onClick={handleFinish}
                className="h-11 px-6 rounded-xl bg-volt hover:bg-volt-hover text-ink text-sm font-extrabold inline-flex items-center gap-2 transition-colors"
              >
                Save &amp; start <ArrowRight className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
