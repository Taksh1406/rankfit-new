import type {
  MealCategory,
  MealEntry,
  NutritionDayType,
  NutritionGoalId,
  NutritionPeriod,
  NutritionTargetProfiles,
  NutritionTargets,
  Profile,
  RankFitState,
  RankInfo,
  StepRecord,
  TargetProfileKey,
  TrainingPeriod,
  WalkingChallengeSelection,
  WeightChallenge,
  WorkoutSet,
  XpEvent,
} from '../types/rankfit';

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

export const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;
export const XP_PER_LEVEL = 250;
export const DAILY_QUEST_XP = 10;
export const WEEKLY_QUEST_XP = 20;
export const DEFAULT_STEP_GOAL = 10000;
export const STEP_LENGTH_METERS = 0.75;
export const ESTIMATED_ONE_RM_MAX_REPS = 12;

export const TIERS = ['Beginner', 'Bronze', 'Silver', 'Gold', 'Platinum', 'Diamond'] as const;
const TIER_THRESHOLDS = [0, 0.5, 0.75, 1, 1.25, 1.5] as const;

export const MEAL_CATEGORIES: ReadonlyArray<{id: MealCategory; label: string}> = [
  {id: 'breakfast', label: 'Breakfast'},
  {id: 'lunch', label: 'Lunch'},
  {id: 'dinner', label: 'Dinner'},
  {id: 'snack', label: 'Snack'},
];

export const MAIN_MEAL_CATEGORIES: ReadonlyArray<MealCategory> = ['breakfast', 'lunch', 'dinner'];

export const NUTRIENT_FIELDS = ['protein', 'carbohydrates', 'fat', 'fiber'] as const;
export const NUTRITION_TARGET_FIELDS = ['calories', ...NUTRIENT_FIELDS] as const;
export const NUTRITION_PERIODS: Record<NutritionPeriod, number | null> = {
  '7d': 7,
  '30d': 30,
  '90d': 90,
  all: null,
};
export const TRAINING_PERIODS: Record<TrainingPeriod, number | null> = {
  '7d': 7,
  '30d': 30,
  '90d': 90,
  all: null,
};

export const NUTRITION_GOALS: ReadonlyArray<{id: NutritionGoalId; label: string}> = [
  {id: 'maintain-weight', label: 'Maintain weight'},
  {id: 'muscle-development', label: 'Muscle development'},
  {id: 'general-fitness', label: 'General fitness'},
];

export const DEFAULT_NUTRITION_TARGETS: NutritionTargets = {
  calories: 2200,
  protein: 150,
  carbohydrates: 240,
  fat: 70,
  fiber: 28,
};

export const DEFAULT_NUTRITION_TARGET_PROFILES: NutritionTargetProfiles = {
  default: {...DEFAULT_NUTRITION_TARGETS},
  training: {calories: 2400, protein: 160, carbohydrates: 280, fat: 72, fiber: 30},
  rest: {calories: 2050, protein: 145, carbohydrates: 200, fat: 68, fiber: 28},
};

export const WALKING_XP_MILESTONES = [
  {steps: 5000, totalXp: 10, xp: 10},
  {steps: 7500, totalXp: 15, xp: 5},
  {steps: 10000, totalXp: 25, xp: 10},
  {steps: 12500, totalXp: 35, xp: 10},
  {steps: 15000, totalXp: 50, xp: 15},
] as const;

export const WALKING_CHALLENGES = [
  {
    id: 'walk-10k-five-days' as const,
    title: '10,000 steps on five days',
    metric: 'threshold-days' as const,
    threshold: 10000,
    target: 5,
    rewardXp: 20,
  },
  {
    id: 'walk-50k-week' as const,
    title: 'Accumulate 50,000 steps this week',
    metric: 'total-steps' as const,
    threshold: 0,
    target: 50000,
    rewardXp: 20,
  },
  {
    id: 'walk-goal-seven-days' as const,
    title: 'Reach your daily goal on seven days',
    metric: 'goal-days' as const,
    threshold: 0,
    target: 7,
    rewardXp: 20,
  },
] as const;

export const EXERCISE_MUSCLE_GROUPS: Record<string, string> = {
  benchpress: 'Chest',
  barbellbenchpress: 'Chest',
  dumbbellbenchpress: 'Chest',
  inclinebenchpress: 'Chest',
  pushup: 'Chest',
  pushups: 'Chest',
  squat: 'Quads',
  backsquat: 'Quads',
  frontsquat: 'Quads',
  legpress: 'Quads',
  lunge: 'Quads',
  lunges: 'Quads',
  deadlift: 'Posterior',
  conventionaldeadlift: 'Posterior',
  romaniandeadlift: 'Hamstrings',
  rdl: 'Hamstrings',
  pullup: 'Back',
  pullups: 'Back',
  chinup: 'Back',
  barbellrow: 'Back',
  bentoverrow: 'Back',
  overheadpress: 'Shoulders',
  shoulderpress: 'Shoulders',
  lateralraise: 'Shoulders',
  bicepcurl: 'Biceps',
  hammercurl: 'Biceps',
  tricepsextension: 'Triceps',
  tricepspushdown: 'Triceps',
  hipthrust: 'Glutes',
  calfraise: 'Calves',
  plank: 'Core',
};

export const POPULAR_EXERCISES = [
  'Bench Press',
  'Squat',
  'Deadlift',
  'Pull Up',
  'Overhead Press',
  'Barbell Row',
  'Romanian Deadlift',
] as const;

export const ACHIEVEMENTS = [
  {id: 'first-workout', title: 'First Workout', description: 'Complete your first workout.', target: 1, xp: 10, metric: 'workouts'},
  {id: 'workouts-10', title: '10 Workouts', description: 'Complete 10 workouts.', target: 10, xp: 25, metric: 'workouts'},
  {id: 'workouts-50', title: '50 Workouts', description: 'Complete 50 workouts.', target: 50, xp: 75, metric: 'workouts'},
  {id: 'workouts-100', title: '100 Workouts', description: 'Complete 100 workouts.', target: 100, xp: 150, metric: 'workouts'},
  {id: 'first-pr', title: 'First Personal Record', description: 'Set your first personal record.', target: 1, xp: 10, metric: 'first-pr'},
  {id: 'prs-three-exercises', title: 'Triple Threat', description: 'Set personal records in three exercises.', target: 3, xp: 30, metric: 'pr-exercises'},
  {id: 'level-5', title: 'Level 5', description: 'Reach level 5.', target: 5, xp: 25, metric: 'level'},
  {id: 'level-10', title: 'Level 10', description: 'Reach level 10.', target: 10, xp: 50, metric: 'level'},
  {id: 'steady-week', title: 'Steady Week', description: 'Complete workouts on two days in one week.', target: 2, xp: 20, metric: 'two-day-week'},
  {id: 'steady-month', title: 'Steady Month', description: 'Hit two workouts per week for four straight weeks.', target: 4, xp: 50, metric: 'consistent-weeks'},
  {id: 'first-5k', title: 'First 5K', description: 'Reach 5,000 steps in one day.', target: 1, xp: 0, metric: 'step-threshold', steps: 5000},
  {id: 'daily-walker', title: 'Daily Walker', description: 'Reach 10,000 steps in one day.', target: 1, xp: 0, metric: 'step-threshold', steps: 10000},
  {id: 'walking-machine', title: 'Walking Machine', description: 'Reach 15,000 steps in one day.', target: 1, xp: 0, metric: 'step-threshold', steps: 15000},
  {id: 'consistent-walker', title: 'Consistent Walker', description: 'Hit your daily step goal five days in one week.', target: 5, xp: 0, metric: 'step-goal-days'},
  {id: 'weekly-walking-champion', title: 'Walking Champion', description: 'Hit your daily step goal all seven days in one week.', target: 7, xp: 0, metric: 'step-goal-days'},
] as const;

// ---------------------------------------------------------------------------
// Helpers & Dates (100% consistent calendar math)
// ---------------------------------------------------------------------------

export const makeId = (prefix: string): string =>
  `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;

export const localDateString = (date: Date = new Date()): string => {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

export const today = (): string => localDateString(new Date());

export const isValidDate = (value: unknown): value is string => {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00.000Z`);
  return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
};

export const addDays = (dateStr: string, amount: number): string => {
  const parsed = new Date(`${dateStr}T00:00:00.000Z`);
  parsed.setUTCDate(parsed.getUTCDate() + amount);
  return parsed.toISOString().slice(0, 10);
};

export const daysBetween = (from: string, to: string): number =>
  Math.round((Date.parse(`${to}T00:00:00.000Z`) - Date.parse(`${from}T00:00:00.000Z`)) / 86400000);

export const getWeekdayFromDate = (dateStr: string): number =>
  new Date(`${dateStr}T00:00:00.000Z`).getUTCDay();

/** Monday-start ISO week, purely in calendar-date UTC math (DST-safe). */
export const weekStartForDate = (dateStr: string): string => {
  if (!isValidDate(dateStr)) return dateStr;
  const weekday = getWeekdayFromDate(dateStr);
  return addDays(dateStr, -((weekday + 6) % 7));
};

export const shiftMonth = (dateStr: string, offset: number): string | null => {
  if (!isValidDate(dateStr) || !Number.isInteger(offset)) return null;
  const parsed = new Date(`${dateStr}T00:00:00.000Z`);
  parsed.setUTCDate(1);
  parsed.setUTCMonth(parsed.getUTCMonth() + offset);
  return parsed.toISOString().slice(0, 10);
};

export const dateForWeekday = (mondayStr: string, weekday: number): string =>
  addDays(mondayStr, (weekday + 6) % 7);

export const formatShortDate = (dateStr: string): string => {
  if (!isValidDate(dateStr)) return dateStr;
  return new Date(`${dateStr}T12:00:00.000Z`).toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  });
};

export const formatFullDate = (dateStr: string): string => {
  if (!isValidDate(dateStr)) return dateStr;
  return new Date(`${dateStr}T12:00:00.000Z`).toLocaleDateString(undefined, {
    weekday: 'long',
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  });
};

const toNumber = (value: unknown): number => {
  if (typeof value === 'number') return value;
  if (typeof value !== 'string' || value.trim() === '') return NaN;
  return Number(value.trim());
};

const sumFinite = (values: number[]): number =>
  values.reduce((sum, val) => {
    const next = sum + val;
    return Number.isFinite(next) ? next : sum;
  }, 0);

// ---------------------------------------------------------------------------
// Exercise & Workout Logic (normalized consistently everywhere)
// ---------------------------------------------------------------------------

export const normalizeExerciseName = (value: unknown): string =>
  typeof value === 'string' ? value.trim().toLowerCase().replace(/[^a-z0-9]/g, '') : '';

export const formatExerciseName = (value: string): string => {
  const cleaned = value.trim().replace(/\s+/g, ' ');
  if (!cleaned) return '';
  // Preserve explicit user casing if they already typed uppercase letters (e.g. "RDL", "Bench Press")
  if (/[A-Z]/.test(cleaned)) return cleaned;
  return cleaned
    .split(' ')
    .map(word => word.charAt(0).toUpperCase() + word.slice(1))
    .join(' ');
};

export const formatSetLoad = (weight: number): string =>
  weight === 0 ? 'BW' : `${weight} kg`;

export const isValidWorkoutSet = (set: unknown): set is WorkoutSet => {
  if (!set || typeof set !== 'object') return false;
  const s = set as Partial<WorkoutSet>;
  return (
    isValidDate(s.d) &&
    typeof s.ex === 'string' &&
    s.ex.trim().length > 0 &&
    typeof s.w === 'number' &&
    Number.isFinite(s.w) &&
    s.w >= 0 &&
    typeof s.r === 'number' &&
    Number.isSafeInteger(s.r) &&
    s.r > 0 &&
    Number.isFinite(s.w * s.r)
  );
};

export const validateWorkoutSetInput = (
  exercise: unknown,
  weightInput: unknown,
  repsInput: unknown
): {valid: true; exercise: string; weight: number; reps: number; error: null} | {valid: false; error: string} => {
  if (typeof exercise !== 'string' || exercise.trim() === '') {
    return {valid: false, error: 'Enter an exercise name.'};
  }
  const weight = toNumber(weightInput);
  if (!Number.isFinite(weight)) return {valid: false, error: 'Enter a valid weight in kg.'};
  if (weight < 0) return {valid: false, error: 'Weight cannot be negative. Use 0 for bodyweight.'};

  const reps = toNumber(repsInput);
  if (!Number.isSafeInteger(reps) || reps <= 0) {
    return {valid: false, error: 'Reps must be a positive whole number.'};
  }
  if (!Number.isFinite(weight * reps)) {
    return {valid: false, error: 'That weight and rep combination is too large.'};
  }
  return {valid: true, error: null, exercise: formatExerciseName(exercise), weight, reps};
};

export const personalRecords = (sets: WorkoutSet[]): WorkoutSet[] => {
  const records = new Map<string, WorkoutSet>();
  sets.forEach(set => {
    if (!isValidWorkoutSet(set)) return;
    const key = normalizeExerciseName(set.ex);
    if (!key) return;
    const previous = records.get(key);
    if (!previous || set.w > previous.w || (set.w === previous.w && set.r > previous.r)) {
      records.set(key, {...set, ex: formatExerciseName(set.ex)});
    }
  });
  return [...records.values()].sort((a, b) => a.ex.localeCompare(b.ex));
};

export const lastForExercise = (sets: WorkoutSet[], exercise: string): WorkoutSet | undefined => {
  const target = normalizeExerciseName(exercise);
  if (!target || !Array.isArray(sets)) return undefined;
  for (let i = sets.length - 1; i >= 0; i--) {
    const s = sets[i];
    if (s && normalizeExerciseName(s.ex) === target) return s;
  }
  return undefined;
};

const RANK_STANDARDS: Record<string, number> = {
  benchpress: 1,
  barbellbenchpress: 1,
  squat: 1.4,
  backsquat: 1.4,
  deadlift: 1.7,
  conventionaldeadlift: 1.7,
};

const getRankMultiplier = (exercise: string): number => {
  const name = normalizeExerciseName(exercise);
  return RANK_STANDARDS[name] ?? 0;
};

export const rankInfoForExercise = (
  exercise: string,
  sets: WorkoutSet[],
  bodyWeight: unknown
): RankInfo | null => {
  const target = normalizeExerciseName(exercise);
  const multiplier = getRankMultiplier(exercise);
  const bw = toNumber(bodyWeight);
  if (!target || !multiplier || !Number.isFinite(bw) || bw <= 0) return null;

  let best = 0;
  sets.forEach(set => {
    if (
      isValidWorkoutSet(set) &&
      normalizeExerciseName(set.ex) === target &&
      set.w > 0 &&
      set.r >= 1 &&
      set.r <= ESTIMATED_ONE_RM_MAX_REPS
    ) {
      const est = set.w * (1 + set.r / 30);
      if (Number.isFinite(est)) best = Math.max(best, est);
    }
  });
  if (!best) return null;

  const ratio = best / bw;
  let tierIndex = 0;
  for (let i = 1; i < TIER_THRESHOLDS.length; i++) {
    if (ratio >= TIER_THRESHOLDS[i] * multiplier) tierIndex = i;
  }

  const nextTierIndex = tierIndex < TIERS.length - 1 ? tierIndex + 1 : null;
  const currentFloor = TIER_THRESHOLDS[tierIndex] * multiplier;
  const nextCeil = nextTierIndex !== null ? TIER_THRESHOLDS[nextTierIndex] * multiplier : currentFloor;
  const progressToNext = nextTierIndex === null
    ? 100
    : Math.max(0, Math.min(100, Math.round(((ratio - currentFloor) / (nextCeil - currentFloor)) * 100)));
  const kgToNext = nextTierIndex === null ? null : Math.max(0.5, Math.ceil((nextCeil * bw - best) * 2) / 2);

  return {
    tier: TIERS[tierIndex],
    tierIndex,
    nextTier: nextTierIndex !== null ? TIERS[nextTierIndex] : null,
    estimated1Rm: Math.round(best * 10) / 10,
    progressToNext,
    kgToNext,
  };
};

// ---------------------------------------------------------------------------
// Nutrition Logic (independent protein/carb/fat completeness fixed!)
// ---------------------------------------------------------------------------

export const isAdultProfile = (profile: Partial<Profile>): boolean => {
  const age = toNumber(profile?.age);
  return Number.isFinite(age) && age >= 18;
};

export const isMinorProfile = (profile: Partial<Profile>): boolean => {
  const age = toNumber(profile?.age);
  return Number.isFinite(age) && age >= 0 && age < 18;
};

export const estimateMaintenanceCalories = (profile: Partial<Profile>): number | null => {
  if (!isAdultProfile(profile)) return null;
  const weight = toNumber(profile.w);
  const height = toNumber(profile.h);
  const age = toNumber(profile.age);
  const activity = toNumber(profile.act);
  if (
    !Number.isFinite(weight) || weight <= 0 ||
    !Number.isFinite(height) || height <= 0 ||
    ![1.2, 1.375, 1.55, 1.725].includes(activity) ||
    !['m', 'f'].includes(profile.sex || '')
  ) return null;

  const estimate = Math.round(
    (10 * weight + 6.25 * height - 5 * age + (profile.sex === 'f' ? -161 : 5)) * activity
  );
  return Number.isFinite(estimate) && estimate > 0 ? estimate : null;
};

export const calculateMacroCalories = (p: number, c: number, f: number): number | null => {
  if (![p, c, f].every(v => Number.isFinite(v) && v >= 0)) return null;
  const kcal = p * 4 + c * 4 + f * 9;
  return Number.isFinite(kcal) ? kcal : null;
};

export const normalizeMealInput = (input: {
  name?: unknown;
  category?: unknown;
  servings?: unknown;
  servingQuantity?: unknown;
  servingUnit?: unknown;
  calories?: unknown;
  kcal?: unknown;
  protein?: unknown;
  carbohydrates?: unknown;
  fat?: unknown;
  fiber?: unknown;
  estimated?: unknown;
  source?: unknown;
}): {valid: true; meal: Omit<MealEntry, 'id' | 'd'>; error: null} | {valid: false; error: string} => {
  const name = typeof input?.name === 'string' ? input.name.trim() : '';
  if (!name) return {valid: false, error: 'Enter a food name.'};

  const category = (input.category || 'snack') as MealCategory;
  if (!MEAL_CATEGORIES.some(c => c.id === category)) {
    return {valid: false, error: 'Choose breakfast, lunch, dinner, or snack.'};
  }

  const servings = toNumber(input.servings ?? input.servingQuantity ?? 1);
  if (!Number.isFinite(servings) || servings <= 0) {
    return {valid: false, error: 'Serving quantity must be greater than zero.'};
  }

  const calPerServing = toNumber(input.calories ?? input.kcal);
  if (!Number.isFinite(calPerServing) || calPerServing <= 0) {
    return {valid: false, error: 'Enter calories greater than zero.'};
  }

  const scaledCalories = calPerServing * servings;
  if (!Number.isFinite(scaledCalories)) return {valid: false, error: 'Calories are too large.'};

  const meal: Omit<MealEntry, 'id' | 'd'> = {
    name,
    category,
    servingQuantity: servings,
    servingUnit: typeof input.servingUnit === 'string' && input.servingUnit.trim()
      ? input.servingUnit.trim()
      : 'serving',
    kcal: scaledCalories,
  };

  for (const field of NUTRIENT_FIELDS) {
    const raw = input[field];
    if (raw === undefined || raw === null || (typeof raw === 'string' && raw.trim() === '')) continue;
    const val = toNumber(raw);
    if (!Number.isFinite(val) || val < 0) {
      const label = field === 'carbohydrates' ? 'Carbs' : `${field[0].toUpperCase()}${field.slice(1)}`;
      return {valid: false, error: `${label} must be 0 or greater, or left blank.`};
    }
    const scaled = val * servings;
    if (!Number.isFinite(scaled)) return {valid: false, error: `${field} value is too large.`};
    meal[field] = scaled;
  }

  if (input.estimated) meal.estimated = true;
  if (input.source && input.source !== 'manual') {
    meal.source = input.source as MealEntry['source'];
  }

  return {valid: true, error: null, meal};
};

export const mealPerServing = (meal: MealEntry) => {
  const qty = Number.isFinite(meal.servingQuantity) && (meal.servingQuantity || 0) > 0
    ? (meal.servingQuantity as number)
    : 1;
  return {
    calories: meal.kcal / qty,
    protein: Number.isFinite(meal.protein) ? (meal.protein as number) / qty : undefined,
    carbohydrates: Number.isFinite(meal.carbohydrates) ? (meal.carbohydrates as number) / qty : undefined,
    fat: Number.isFinite(meal.fat) ? (meal.fat as number) / qty : undefined,
    fiber: Number.isFinite(meal.fiber) ? (meal.fiber as number) / qty : undefined,
  };
};

export const validateNutritionTargets = (input: Record<string, unknown>):
  {valid: true; targets: NutritionTargets; error: null} | {valid: false; error: string} => {
  const targets = {} as NutritionTargets;
  for (const field of NUTRITION_TARGET_FIELDS) {
    const val = toNumber(input?.[field]);
    if (!Number.isFinite(val) || val <= 0) {
      return {valid: false, error: `Enter a positive number for ${field}.`};
    }
    targets[field] = val;
  }
  return {valid: true, error: null, targets};
};

export const nutritionDayType = (
  date: string,
  schedule: Record<string, string>,
  overrides: Record<string, NutritionDayType>
): NutritionDayType | null => {
  if (!isValidDate(date)) return null;
  if (overrides?.[date] === 'training' || overrides?.[date] === 'rest') return overrides[date];
  if (!schedule || !Object.keys(schedule).some(d => /^[0-6]$/.test(d))) return null;
  return Object.prototype.hasOwnProperty.call(schedule, getWeekdayFromDate(date)) ? 'training' : 'rest';
};

export const nutritionTargetsForDate = (
  targets: NutritionTargetProfiles,
  date: string,
  schedule: Record<string, string>,
  overrides: Record<string, NutritionDayType>
) => {
  const dayType = nutritionDayType(date, schedule, overrides);
  const profile: TargetProfileKey = dayType || 'default';
  return {dayType, profile, targets: targets?.[profile] || DEFAULT_NUTRITION_TARGETS};
};

export const aggregateNutritionDay = (meals: MealEntry[], date: string) => {
  const daily = meals.filter(m => m.d === date && Number.isFinite(m.kcal) && m.kcal > 0);
  const calories = daily.length ? sumFinite(daily.map(m => m.kcal)) : null;

  const nutrients = {} as Record<(typeof NUTRIENT_FIELDS)[number], {
    value: number | null;
    knownMeals: number;
    totalMeals: number;
    complete: boolean;
  }>;

  for (const field of NUTRIENT_FIELDS) {
    const known = daily.filter(m => typeof m[field] === 'number' && Number.isFinite(m[field]) && (m[field] as number) >= 0);
    nutrients[field] = {
      value: known.length ? sumFinite(known.map(m => m[field] as number)) : null,
      knownMeals: known.length,
      totalMeals: daily.length,
      complete: daily.length > 0 && known.length === daily.length,
    };
  }

  const allMacrosComplete = daily.length > 0 && ['protein', 'carbohydrates', 'fat'].every(
    f => nutrients[f as (typeof NUTRIENT_FIELDS)[number]].complete
  );
  const macroEnergyKcal = allMacrosComplete
    ? calculateMacroCalories(
        nutrients.protein.value as number,
        nutrients.carbohydrates.value as number,
        nutrients.fat.value as number
      )
    : null;

  return {
    date,
    logged: daily.length > 0,
    mealCount: daily.length,
    calories,
    nutrients,
    macroEnergyKcal,
  };
};

export const getRecentFoodEntries = (meals: MealEntry[], query = '', limit = 5) => {
  const q = query.trim().toLowerCase();
  const seen = new Set<string>();
  const results: Array<MealEntry & {perServing: ReturnType<typeof mealPerServing>}> = [];
  const newestFirst = [...meals].sort((a, b) => b.d.localeCompare(a.d));
  for (const meal of newestFirst) {
    const key = meal.name.trim().toLowerCase();
    if (seen.has(key) || (q && !key.includes(q))) continue;
    seen.add(key);
    results.push({...meal, perServing: mealPerServing(meal)});
    if (results.length >= limit) break;
  }
  return results;
};

export const getNutritionAnalytics = (
  meals: MealEntry[],
  period: NutritionPeriod,
  currentDate: string,
  schedule: Record<string, string>,
  overrides: Record<string, NutritionDayType>,
  targets: NutritionTargetProfiles,
  xpEvents: XpEvent[]
) => {
  const entries = meals.filter(m => isValidDate(m.d) && m.d <= currentDate && Number.isFinite(m.kcal) && m.kcal > 0);
  const len = NUTRITION_PERIODS[period];
  const startDate = len === null
    ? (entries.length ? entries.reduce((min, m) => (m.d < min ? m.d : min), currentDate) : addDays(currentDate, -6))
    : addDays(currentDate, -len + 1);

  const scoped = entries.filter(m => m.d >= startDate);
  const buckets: Array<{label: string; startDate: string; endDate: string}> = [];

  if (period === '7d') {
    for (let i = 0; i < 7; i++) {
      const d = addDays(currentDate, i - 6);
      buckets.push({label: d.slice(5), startDate: d, endDate: d});
    }
  } else if (len !== null) {
    for (let d = startDate; d <= currentDate;) {
      const end = addDays(d, 6);
      buckets.push({label: d.slice(5), startDate: d, endDate: end > currentDate ? currentDate : end});
      d = addDays(end, 1);
    }
  } else {
    let m = `${startDate.slice(0, 7)}-01`;
    const last = `${currentDate.slice(0, 7)}-01`;
    while (m <= last) {
      const next = shiftMonth(m, 1) as string;
      const end = addDays(next, -1);
      buckets.push({label: m.slice(0, 7), startDate: m < startDate ? startDate : m, endDate: end > currentDate ? currentDate : end});
      m = next;
    }
  }

  const series = buckets.map(bucket => {
    const bMeals = scoped.filter(m => m.d >= bucket.startDate && m.d <= bucket.endDate);
    const bDates = [...new Set(bMeals.map(m => m.d))];
    const daily = bDates.map(d => aggregateNutritionDay(bMeals, d));
    const avg = (vals: number[]) => (vals.length ? sumFinite(vals) / vals.length : null);
    return {
      ...bucket,
      loggedDays: bDates.length,
      calories: bDates.length ? sumFinite(bMeals.map(m => m.kcal)) / bDates.length : null,
      protein: avg(daily.filter(d => d.nutrients.protein.complete).map(d => d.nutrients.protein.value as number)),
      carbohydrates: avg(daily.filter(d => d.nutrients.carbohydrates.complete).map(d => d.nutrients.carbohydrates.value as number)),
      fat: avg(daily.filter(d => d.nutrients.fat.complete).map(d => d.nutrients.fat.value as number)),
    };
  });

  const dates = [...new Set(scoped.map(m => m.d))].sort();
  const daySummaries = dates.map(d => aggregateNutritionDay(scoped, d));
  const totalCalories = daySummaries.length ? sumFinite(daySummaries.map(d => d.calories as number)) : null;

  // FIX: Track protein independently so missing fat/carbs doesn't hide complete protein days!
  const proteinCompleteDays = daySummaries.filter(d => d.nutrients.protein.complete);
  const carbsCompleteDays = daySummaries.filter(d => d.nutrients.carbohydrates.complete);
  const fatCompleteDays = daySummaries.filter(d => d.nutrients.fat.complete);
  const allMacroCompleteDays = daySummaries.filter(
    d => d.nutrients.protein.complete && d.nutrients.carbohydrates.complete && d.nutrients.fat.complete
  );

  const avgProtein = proteinCompleteDays.length
    ? sumFinite(proteinCompleteDays.map(d => d.nutrients.protein.value as number)) / proteinCompleteDays.length
    : null;
  const totalMacroP = allMacroCompleteDays.length ? sumFinite(allMacroCompleteDays.map(d => d.nutrients.protein.value as number)) : 0;
  const totalMacroC = allMacroCompleteDays.length ? sumFinite(allMacroCompleteDays.map(d => d.nutrients.carbohydrates.value as number)) : 0;
  const totalMacroF = allMacroCompleteDays.length ? sumFinite(allMacroCompleteDays.map(d => d.nutrients.fat.value as number)) : 0;
  const macroEnergy = allMacroCompleteDays.length ? calculateMacroCalories(totalMacroP, totalMacroC, totalMacroF) : null;

  const macroDistribution = macroEnergy && macroEnergy > 0
    ? {
        protein: Math.round((totalMacroP * 4 / macroEnergy) * 100),
        carbohydrates: Math.round((totalMacroC * 4 / macroEnergy) * 100),
        fat: Math.round((totalMacroF * 9 / macroEnergy) * 100),
        completeDays: allMacroCompleteDays.length,
      }
    : null;

  const trainingCalories: number[] = [];
  const restCalories: number[] = [];
  const workoutDates = new Set(xpEvents.filter(e => e.kind === 'workout').map(e => e.date));
  const completedDayCal: number[] = [];
  const otherDayCal: number[] = [];

  daySummaries.forEach(d => {
    const type = nutritionDayType(d.date, schedule, overrides);
    if (type === 'training' && d.calories !== null) trainingCalories.push(d.calories);
    if (type === 'rest' && d.calories !== null) restCalories.push(d.calories);
    if (d.calories !== null) {
      if (workoutDates.has(d.date)) completedDayCal.push(d.calories);
      else otherDayCal.push(d.calories);
    }
  });

  const dateCount = daysBetween(startDate, currentDate) + 1;
  const avgOrNull = (arr: number[]) => (arr.length ? sumFinite(arr) / arr.length : null);
  const insights: string[] = [
    `Meals logged on ${dates.length} of ${dateCount} days in this period.`,
  ];

  const belowProtein = proteinCompleteDays.filter(d => {
    const target = nutritionTargetsForDate(targets, d.date, schedule, overrides).targets.protein;
    return (d.nutrients.protein.value as number) < target;
  }).length;
  if (belowProtein > 0) {
    insights.push(`Protein was below target on ${belowProtein} complete logged day${belowProtein === 1 ? '' : 's'}.`);
  }
  if (trainingCalories.length && restCalories.length) {
    insights.push(`Average calories: ${Math.round(avgOrNull(trainingCalories) as number)} kcal on training days vs ${Math.round(avgOrNull(restCalories) as number)} kcal on rest days.`);
  }
  if (completedDayCal.length && otherDayCal.length) {
    insights.push(`Completed-workout days averaged ${Math.round(avgOrNull(completedDayCal) as number)} kcal vs ${Math.round(avgOrNull(otherDayCal) as number)} kcal on other logged days.`);
  }

  return {
    series,
    summary: {
      dateCount,
      loggedDays: dates.length,
      totalCalories,
      averageCalories: daySummaries.length ? (totalCalories as number) / daySummaries.length : null,
      avgProtein,
      proteinCompleteDays: proteinCompleteDays.length,
      carbsCompleteDays: carbsCompleteDays.length,
      fatCompleteDays: fatCompleteDays.length,
      allMacroCompleteDays: allMacroCompleteDays.length,
      macroDistribution,
      trainingAvg: avgOrNull(trainingCalories),
      trainingDays: trainingCalories.length,
      restAvg: avgOrNull(restCalories),
      restDays: restCalories.length,
    },
    insights,
  };
};

// ---------------------------------------------------------------------------
// Progression, XP, Challenges (ALL bugs fixed!)
// ---------------------------------------------------------------------------

/** FIX: Filters valid, finite, non-negative XP events up to asOfDate consistently everywhere. */
export const getXpProgress = (xpEvents: XpEvent[], asOfDate?: string) => {
  const valid = (Array.isArray(xpEvents) ? xpEvents : []).filter(
    e => e && isValidDate(e.date) && Number.isFinite(e.points) && e.points >= 0 && (!asOfDate || e.date <= asOfDate)
  );
  const totalXp = sumFinite(valid.map(e => e.points));
  return {
    totalXp,
    level: Math.floor(totalXp / XP_PER_LEVEL) + 1,
    levelProgress: totalXp % XP_PER_LEVEL,
  };
};

export const awardWorkoutXp = (state: RankFitState, date: string, label: string): RankFitState => {
  const eventId = `workout:${date}`;
  if (state.xpEvents.some(e => e.id === eventId)) return state;
  return {
    ...state,
    xpEvents: [...state.xpEvents, {id: eventId, kind: 'workout', date, points: 50, label}],
  };
};

/** FIX: Clears expired challenges even without weighted sets; uses normalized exercise names. */
export const refreshChallenges = (state: RankFitState, date: string): RankFitState => {
  const records = personalRecords(state.sets);
  const expired = Boolean(
    state.challengeStartDate && daysBetween(state.challengeStartDate, date) >= state.challengeFrequency
  );
  const startsCycle = !state.challengeStartDate || expired;
  const currentChallenges = startsCycle ? [] : state.challenges;

  const missingRecords = records.filter(
    rec => rec.w > 0 && !currentChallenges.some(ch => normalizeExerciseName(ch.ex) === normalizeExerciseName(rec.ex))
  );

  if (!missingRecords.length) {
    if (expired && state.challenges.length > 0) {
      return {
        ...state,
        challengeStartDate: date,
        challengeCycle: (state.challengeCycle || 0) + 1,
        challenges: [],
      };
    }
    return state;
  }

  const cycleStart = startsCycle ? date : (state.challengeStartDate as string);
  const cycle = startsCycle ? (state.challengeCycle || 0) + 1 : (state.challengeCycle || 1);
  const newChallenges: WeightChallenge[] = missingRecords.map(rec => {
    const inc = Math.max(1, Math.round(rec.w * 0.025 * 2) / 2);
    return {
      id: `${cycle}:${cycleStart}:${normalizeExerciseName(rec.ex)}`,
      ex: rec.ex,
      weight: Math.round((rec.w + inc) * 2) / 2,
      reps: rec.r,
      startDate: date,
    };
  });

  return {
    ...state,
    challengeStartDate: cycleStart,
    challengeCycle: cycle,
    challenges: [...currentChallenges, ...newChallenges],
  };
};

export const awardCompletedChallengeXp = (state: RankFitState, date: string): RankFitState => {
  const earnedIds = new Set(state.xpEvents.map(e => e.id));
  const completed = state.challenges.filter(ch => {
    const key = normalizeExerciseName(ch.ex);
    return (
      !earnedIds.has(`challenge:${ch.id}`) &&
      state.sets.some(
        set =>
          set.d >= ch.startDate &&
          normalizeExerciseName(set.ex) === key &&
          set.w >= ch.weight &&
          set.r >= ch.reps
      )
    );
  });
  if (!completed.length) return state;
  return {
    ...state,
    xpEvents: [
      ...state.xpEvents,
      ...completed.map(ch => ({
        id: `challenge:${ch.id}`,
        kind: 'challenge',
        date,
        points: 100,
        label: `${ch.ex} weight challenge`,
      })),
    ],
  };
};

export const getNutritionLoggingProgress = (meals: MealEntry[], date: string) => {
  if (!isValidDate(date)) return {loggedDays: 0, targetDays: 5, mainMeals: [], sevenDayComplete: false};
  const weekStart = weekStartForDate(date);
  const weekEnd = addDays(weekStart, 6);
  const scoped = meals.filter(m => m.d >= weekStart && m.d <= weekEnd && m.d <= date && m.kcal > 0);
  const loggedDays = new Set(scoped.map(m => m.d));
  const todayCats = new Set(scoped.filter(m => m.d === date).map(m => m.category));
  return {
    loggedDays: loggedDays.size,
    targetDays: 5,
    mainMeals: MAIN_MEAL_CATEGORIES.map(category => ({category, complete: todayCats.has(category)})),
    sevenDayComplete: loggedDays.size === 7,
  };
};

export const awardNutritionLoggingXp = (state: RankFitState, date: string): RankFitState => {
  const dateMeals = state.meals.filter(m => m.d === date && m.kcal > 0);
  if (!dateMeals.length) return state;

  const eventIds = new Set(state.xpEvents.map(e => e.id));
  const weekStart = weekStartForDate(date);
  const progress = getNutritionLoggingProgress(state.meals, date);
  const added: XpEvent[] = [];

  if (!eventIds.has('nutrition:first-log')) {
    added.push({id: 'nutrition:first-log', kind: 'nutrition', date, points: 5, label: 'First food log'});
  }
  if (MAIN_MEAL_CATEGORIES.every(cat => dateMeals.some(m => m.category === cat)) && !eventIds.has(`nutrition:main-meals:${date}`)) {
    added.push({id: `nutrition:main-meals:${date}`, kind: 'nutrition', date, points: 10, label: 'Logged all main meals'});
  }
  if (progress.loggedDays >= 5 && !eventIds.has(`nutrition:consistency:5-days:${weekStart}`)) {
    added.push({id: `nutrition:consistency:5-days:${weekStart}`, kind: 'nutrition', date, points: 20, label: '5-day nutrition consistency'});
  }
  if (progress.sevenDayComplete && !eventIds.has(`quest:nutrition:7-days:${weekStart}`)) {
    added.push({id: `quest:nutrition:7-days:${weekStart}`, kind: 'quest', date, points: 30, label: '7-day nutrition challenge'});
  }

  return added.length ? {...state, xpEvents: [...state.xpEvents, ...added]} : state;
};

// ---------------------------------------------------------------------------
// Steps & Walking Challenges
// ---------------------------------------------------------------------------

export const validateStepGoal = (value: unknown): number | null => {
  const n = toNumber(value);
  return Number.isSafeInteger(n) && n > 0 ? n : null;
};

export const normalizeStepRecords = (records: StepRecord[]): StepRecord[] => {
  const byDate = new Map<string, StepRecord>();
  records.forEach(r => {
    if (!r || !isValidDate(r.date) || !Number.isSafeInteger(r.steps) || r.steps < 0) return;
    const prev = byDate.get(r.date);
    if (!prev || Date.parse(r.syncedAt) >= Date.parse(prev.syncedAt)) {
      byDate.set(r.date, {...r});
    }
  });
  return [...byDate.values()].sort((a, b) => a.date.localeCompare(b.date));
};

export const mergeStepRecords = (existing: StepRecord[], incoming: StepRecord[], currentGoal: number): StepRecord[] => {
  const goal = validateStepGoal(currentGoal) || DEFAULT_STEP_GOAL;
  const byDate = new Map(normalizeStepRecords(existing).map(r => [r.date, r]));
  normalizeStepRecords(incoming).forEach(r => {
    const prev = byDate.get(r.date);
    byDate.set(r.date, {...r, goalAtSync: r.goalAtSync || prev?.goalAtSync || goal});
  });
  return [...byDate.values()].sort((a, b) => a.date.localeCompare(b.date));
};

export const getStepAnalytics = (records: StepRecord[], goal: number, currentDate: string) => {
  const dailyGoal = validateStepGoal(goal) || DEFAULT_STEP_GOAL;
  const stepDays = normalizeStepRecords(records).filter(r => r.date <= currentDate);
  const map = new Map(stepDays.map(r => [r.date, r]));
  const todayRec = map.get(currentDate) || null;
  const weekStart = weekStartForDate(currentDate);
  const monthStart = `${currentDate.slice(0, 7)}-01`;
  const weekDays = stepDays.filter(r => r.date >= weekStart);
  const monthDays = stepDays.filter(r => r.date >= monthStart);

  const sumSteps = (arr: StepRecord[]) => arr.reduce((s, r) => s + r.steps, 0);
  const goalDays = (arr: StepRecord[]) => arr.filter(r => r.steps >= r.goalAtSync).length;
  const maxDay = stepDays.reduce<StepRecord | null>((best, r) => (!best || r.steps > best.steps ? r : best), null);

  const dailySeries = Array.from({length: 7}, (_, i) => {
    const date = addDays(currentDate, i - 6);
    return {label: date.slice(5), date, value: map.has(date) ? (map.get(date) as StepRecord).steps : null};
  });

  const weeklySeries = Array.from({length: 6}, (_, idx) => {
    const i = 5 - idx;
    const start = addDays(weekStart, -7 * i);
    const end = addDays(start, 6);
    const recs = stepDays.filter(r => r.date >= start && r.date <= end);
    return {label: start.slice(5), value: recs.length ? sumSteps(recs) : null, trackedDays: recs.length};
  });

  const monthlySeries = Array.from({length: 6}, (_, idx) => {
    const i = 5 - idx;
    const start = shiftMonth(monthStart, -i) as string;
    const next = shiftMonth(start, 1) as string;
    const end = addDays(next, -1);
    const recs = stepDays.filter(r => r.date >= start && r.date <= end);
    return {label: start.slice(0, 7), value: recs.length ? sumSteps(recs) : null, trackedDays: recs.length};
  });

  return {
    today: todayRec ? todayRec.steps : null,
    todayKnown: Boolean(todayRec),
    todayGoal: dailyGoal,
    todayGoalReached: todayRec ? todayRec.steps >= dailyGoal : false,
    todayRemaining: todayRec ? Math.max(0, dailyGoal - todayRec.steps) : null,
    todayPercentage: todayRec ? Math.round((todayRec.steps / dailyGoal) * 100) : null,
    estimatedDistanceKm: todayRec ? (todayRec.steps * STEP_LENGTH_METERS) / 1000 : null,
    averageDailySteps: stepDays.length ? Math.round(sumSteps(stepDays) / stepDays.length) : null,
    trackedDays: stepDays.length,
    highestDay: maxDay ? {date: maxDay.date, steps: maxDay.steps} : null,
    weekly: {
      totalSteps: weekDays.length ? sumSteps(weekDays) : null,
      trackedDays: weekDays.length,
      goalDays: goalDays(weekDays),
      goalPercentage: weekDays.length ? Math.round((goalDays(weekDays) / weekDays.length) * 100) : null,
    },
    monthly: {
      totalSteps: monthDays.length ? sumSteps(monthDays) : null,
      trackedDays: monthDays.length,
      goalDays: goalDays(monthDays),
      goalPercentage: monthDays.length ? Math.round((goalDays(monthDays) / monthDays.length) * 100) : null,
    },
    dailySeries,
    weeklySeries,
    monthlySeries,
  };
};

export const awardStepMilestoneXp = (state: RankFitState, records: StepRecord[], asOfDate: string): RankFitState => {
  const existingIds = new Set(state.xpEvents.map(e => e.id));
  const added: XpEvent[] = [];
  normalizeStepRecords(records).forEach(r => {
    if (!r.rewardEligible || r.date > asOfDate) return;
    WALKING_XP_MILESTONES.forEach(m => {
      const id = `steps:${r.date}:${m.steps}`;
      if (r.steps >= m.steps && !existingIds.has(id)) {
        added.push({id, kind: 'steps', date: r.date, points: m.xp, label: `${m.steps.toLocaleString()} steps`});
        existingIds.add(id);
      }
    });
  });
  return added.length ? {...state, xpEvents: [...state.xpEvents, ...added]} : state;
};

export const selectWalkingChallenge = (
  current: WalkingChallengeSelection | null,
  challengeId: WalkingChallengeSelection['id'],
  currentDate: string,
  goal: number
): WalkingChallengeSelection | null => {
  const def = WALKING_CHALLENGES.find(c => c.id === challengeId);
  if (!def) return current;
  const weekStart = weekStartForDate(currentDate);
  if (current && current.weekStart === weekStart) return current;
  return {
    weekStart,
    id: def.id,
    goal: def.metric === 'goal-days' ? validateStepGoal(goal) || DEFAULT_STEP_GOAL : null,
  };
};

export const getWalkingChallengeProgress = (
  records: StepRecord[],
  selected: WalkingChallengeSelection | null,
  currentDate: string
) => {
  const currentWeek = weekStartForDate(currentDate);
  const def = selected ? WALKING_CHALLENGES.find(c => c.id === selected.id) : null;
  if (!def || !selected || selected.weekStart !== currentWeek) {
    return {
      id: null,
      challengeId: null,
      title: 'Weekly walking challenge',
      progress: 0,
      rawProgress: 0,
      target: 0,
      rewardXp: 0,
      status: selected && def ? 'expired' : 'not-started',
    };
  }
  const weekEnd = addDays(currentWeek, 6);
  const recs = normalizeStepRecords(records).filter(
    r => r.rewardEligible && r.date >= currentWeek && r.date <= weekEnd && r.date <= currentDate
  );
  const rawProgress =
    def.metric === 'total-steps'
      ? recs.reduce((s, r) => s + r.steps, 0)
      : recs.filter(r => r.steps >= (def.metric === 'goal-days' ? (selected.goal || DEFAULT_STEP_GOAL) : def.threshold)).length;
  return {
    id: `quest:walking:${currentWeek}:${def.id}`,
    challengeId: def.id,
    title: def.title,
    progress: Math.min(rawProgress, def.target),
    rawProgress,
    target: def.target,
    rewardXp: def.rewardXp,
    status: rawProgress >= def.target ? 'complete' : 'in-progress',
  };
};

// ---------------------------------------------------------------------------
// Training Analytics, Streaks, Calendar, Quests & Achievements
// ---------------------------------------------------------------------------

export const getCompletedWorkoutDays = (xpEvents: XpEvent[], period: TrainingPeriod, asOfDate: string): string[] => {
  const len = TRAINING_PERIODS[period];
  return [
    ...new Set(
      xpEvents
        .filter(e => {
          if (!e || e.kind !== 'workout' || !isValidDate(e.date)) return false;
          const age = daysBetween(e.date, asOfDate);
          return age >= 0 && (len === null || age < len);
        })
        .map(e => e.date)
    ),
  ].sort();
};

/** FIX: Deduplicates multiple workout events on the same day. */
export const getWeeklyWorkoutCount = (xpEvents: XpEvent[], weekStart: string, currentDate: string): number =>
  new Set(
    xpEvents
      .filter(e => e.kind === 'workout' && e.date >= weekStart && e.date <= currentDate)
      .map(e => e.date)
  ).size;

export const getScheduledDays = (schedule: Record<string, string>): number[] =>
  Object.keys(schedule || {})
    .filter(k => /^[0-6]$/.test(k))
    .map(Number)
    .sort((a, b) => a - b);

export const getCompletedScheduledWorkoutCount = (
  scheduledDays: number[],
  xpEvents: XpEvent[],
  weekStart: string
): number => {
  const done = new Set(xpEvents.filter(e => e.kind === 'workout').map(e => e.date));
  return scheduledDays.filter(day => done.has(dateForWeekday(weekStart, day))).length;
};

const setsInPeriod = (sets: WorkoutSet[], period: TrainingPeriod, asOfDate: string) => {
  const len = TRAINING_PERIODS[period];
  return sets.filter(s => {
    if (!isValidWorkoutSet(s)) return false;
    const age = daysBetween(s.d, asOfDate);
    return age >= 0 && (len === null || age < len);
  });
};

export const getExternalLoadVolume = (sets: WorkoutSet[], period: TrainingPeriod, asOfDate: string): number =>
  setsInPeriod(sets, period, asOfDate).reduce((sum, s) => {
    const next = sum + s.w * s.r;
    return Number.isFinite(next) ? next : sum;
  }, 0);

export const getTrainingDayCount = (sets: WorkoutSet[], period: TrainingPeriod, asOfDate: string): number =>
  new Set(setsInPeriod(sets, period, asOfDate).map(s => s.d)).size;

export const getExerciseNames = (sets: WorkoutSet[], asOfDate: string): string[] => {
  const map = new Map<string, string>();
  sets.forEach(s => {
    if (!isValidWorkoutSet(s) || s.d > asOfDate) return;
    const key = normalizeExerciseName(s.ex);
    if (!map.has(key)) map.set(key, s.ex.trim());
  });
  return [...map.values()].sort((a, b) => a.localeCompare(b));
};

export const getTrainingSeries = (sets: WorkoutSet[], period: TrainingPeriod, asOfDate: string) => {
  const scoped = setsInPeriod(sets, period, asOfDate);
  const len = TRAINING_PERIODS[period];
  const buckets: Array<{label: string; startDate: string; endDate: string}> = [];

  if (period === '7d') {
    for (let i = 0; i < 7; i++) {
      const d = addDays(asOfDate, i - 6);
      buckets.push({label: d.slice(5), startDate: d, endDate: d});
    }
  } else if (len !== null) {
    const first = addDays(asOfDate, -len + 1);
    const firstLen = len % 7 || 7;
    let d = first;
    let step = firstLen;
    while (d <= asOfDate) {
      const end = addDays(d, step - 1);
      buckets.push({label: d.slice(5), startDate: d, endDate: end > asOfDate ? asOfDate : end});
      d = addDays(end, 1);
      step = 7;
    }
  } else if (scoped.length) {
    const earliest = scoped.reduce((m, s) => (s.d < m ? s.d : m), asOfDate);
    let m = `${earliest.slice(0, 7)}-01`;
    const last = `${asOfDate.slice(0, 7)}-01`;
    while (m <= last) {
      const next = shiftMonth(m, 1) as string;
      const end = addDays(next, -1);
      buckets.push({label: m.slice(0, 7), startDate: m < earliest ? earliest : m, endDate: end > asOfDate ? asOfDate : end});
      m = next;
    }
  }

  return buckets.map(b => {
    const bSets = scoped.filter(s => s.d >= b.startDate && s.d <= b.endDate);
    return {
      ...b,
      externalLoadVolume: bSets.reduce((sum, s) => sum + s.w * s.r, 0),
      trainingDayCount: new Set(bSets.map(s => s.d)).size,
    };
  });
};

export const getMuscleGroupDistribution = (sets: WorkoutSet[], period: TrainingPeriod, asOfDate: string) => {
  const groups = new Map<string, {muscleGroup: string; externalLoadVolume: number; setCount: number}>();
  setsInPeriod(sets, period, asOfDate).forEach(s => {
    const muscleGroup = EXERCISE_MUSCLE_GROUPS[normalizeExerciseName(s.ex)] || 'Other';
    const g = groups.get(muscleGroup) || {muscleGroup, externalLoadVolume: 0, setCount: 0};
    g.externalLoadVolume += s.w * s.r;
    g.setCount += 1;
    groups.set(muscleGroup, g);
  });
  return [...groups.values()].sort(
    (a, b) => (a.muscleGroup === 'Other' ? 1 : 0) - (b.muscleGroup === 'Other' ? 1 : 0) || b.externalLoadVolume - a.externalLoadVolume
  );
};

export const getExerciseProgression = (sets: WorkoutSet[], exercise: string, period: TrainingPeriod, asOfDate: string) => {
  const key = normalizeExerciseName(exercise);
  const matching = setsInPeriod(sets, period, asOfDate)
    .filter(s => normalizeExerciseName(s.ex) === key)
    .sort((a, b) => a.d.localeCompare(b.d));

  const bestWeight = matching.reduce<WorkoutSet | null>(
    (best, s) => (!best || s.w > best.w || (s.w === best.w && s.r > best.r) ? s : best),
    null
  );
  const bestReps = matching.reduce<WorkoutSet | null>(
    (best, s) => (!best || s.r > best.r || (s.r === best.r && s.w > best.w) ? s : best),
    null
  );

  const byDate = new Map<string, number>();
  matching.forEach(s => {
    if (s.w > 0 && s.r >= 1 && s.r <= ESTIMATED_ONE_RM_MAX_REPS) {
      const est = s.w * (1 + s.r / 30);
      byDate.set(s.d, Math.max(byDate.get(s.d) || 0, est));
    }
  });

  return {
    bestWeight,
    bestReps,
    estimatedOneRepMaxTrend: [...byDate.entries()].map(([date, estimate]) => ({
      label: date.slice(5),
      date,
      estimate: Math.round(estimate * 10) / 10,
    })),
  };
};

export const getPersonalRecordHistory = (sets: WorkoutSet[], period: TrainingPeriod, asOfDate: string) => {
  const chronological = [...sets].filter(s => isValidWorkoutSet(s) && s.d <= asOfDate).sort((a, b) => a.d.localeCompare(b.d));
  const best = new Map<string, WorkoutSet>();
  const milestones: Array<{exercise: string; date: string; weight: number; reps: number}> = [];
  const len = TRAINING_PERIODS[period];

  chronological.forEach(s => {
    const key = normalizeExerciseName(s.ex);
    const prev = best.get(key);
    if (!prev || s.w > prev.w || (s.w === prev.w && s.r > prev.r)) {
      best.set(key, s);
      const age = daysBetween(s.d, asOfDate);
      if (len === null || age < len) {
        milestones.push({exercise: s.ex.trim(), date: s.d, weight: s.w, reps: s.r});
      }
    }
  });
  return milestones;
};

export const getWorkoutHistory = (sets: WorkoutSet[], period: TrainingPeriod, asOfDate: string, exercise?: string) => {
  const target = exercise ? normalizeExerciseName(exercise) : null;
  return setsInPeriod(sets, period, asOfDate)
    .filter(s => !target || normalizeExerciseName(s.ex) === target)
    .sort((a, b) => b.d.localeCompare(a.d) || b.id.localeCompare(a.id));
};

export const getWorkoutDayStatus = (
  date: string,
  scheduledWeekdays: Set<number>,
  completedDates: Set<string>,
  asOfDate: string
): 'completed' | 'planned' | 'missed' | 'rest' | 'future' => {
  if (completedDates.has(date)) return 'completed';
  const isScheduled = scheduledWeekdays.has(getWeekdayFromDate(date));
  if (isScheduled && date >= asOfDate) return 'planned';
  if (date > asOfDate) return 'future';
  return isScheduled ? 'missed' : 'rest';
};

export const getWorkoutStreaks = (xpEvents: XpEvent[], schedule: Record<string, string>, asOfDate: string) => {
  const scheduled = new Set(getScheduledDays(schedule));
  const completed = new Set(getCompletedWorkoutDays(xpEvents, 'all', asOfDate));
  if (!scheduled.size || !completed.size) return {current: 0, longest: 0, hasSchedule: scheduled.size > 0};

  const first = [...completed].sort()[0];
  let active = 0;
  let longest = 0;
  for (let d = first; d <= asOfDate; d = addDays(d, 1)) {
    if (scheduled.has(getWeekdayFromDate(d))) {
      if (completed.has(d)) {
        active += 1;
        longest = Math.max(longest, active);
      } else if (d < asOfDate) {
        // Skip today if it hasn't been finished yet so the streak stays alive until end of day
        active = 0;
      }
    }
  }
  return {current: active, longest, hasSchedule: true};
};

export const getWorkoutConsistency = (xpEvents: XpEvent[], schedule: Record<string, string>, asOfDate: string) => {
  const scheduled = new Set(getScheduledDays(schedule));
  const completed = new Set(getCompletedWorkoutDays(xpEvents, 'all', asOfDate));
  const countRange = (start: string) => {
    let done = 0;
    let planned = 0;
    for (let d = start; d <= asOfDate; d = addDays(d, 1)) {
      if (!scheduled.has(getWeekdayFromDate(d))) continue;
      planned += 1;
      if (completed.has(d)) done += 1;
    }
    return {completed: done, planned, percentage: planned ? Math.round((done / planned) * 100) : null};
  };
  return {
    weekly: countRange(weekStartForDate(asOfDate)),
    monthly: countRange(`${asOfDate.slice(0, 7)}-01`),
  };
};

export const getWorkoutCalendar = (
  xpEvents: XpEvent[],
  schedule: Record<string, string>,
  year: number,
  month: number,
  asOfDate: string
) => {
  const scheduled = new Set(getScheduledDays(schedule));
  const completed = new Set(getCompletedWorkoutDays(xpEvents, 'all', asOfDate));
  const first = `${year}-${String(month).padStart(2, '0')}-01`;
  const days = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const lead = getWeekdayFromDate(first);
  const cells: Array<{date: string; day: number; status: ReturnType<typeof getWorkoutDayStatus>} | null> =
    Array.from({length: lead}, () => null);
  for (let day = 1; day <= days; day++) {
    const date = `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    cells.push({date, day, status: getWorkoutDayStatus(date, scheduled, completed, asOfDate)});
  }
  while (cells.length % 7) cells.push(null);
  const weeks = [];
  for (let i = 0; i < cells.length; i += 7) weeks.push(cells.slice(i, i + 7));
  return weeks;
};

export const getQuestProgress = (state: RankFitState, date: string) => {
  const scheduled = new Set(getScheduledDays(state.schedule));
  const completedDays = getCompletedWorkoutDays(state.xpEvents, 'all', date);
  const completedSet = new Set(completedDays);
  const weekStart = weekStartForDate(date);
  const weeklyDays = completedDays.filter(d => d >= weekStart);
  const weeklyTarget = scheduled.size ? Math.min(2, scheduled.size) : 2;
  const dailyScheduled = scheduled.has(getWeekdayFromDate(date));

  const daily = dailyScheduled
    ? {
        id: `quest:daily:${date}`,
        title: "Complete today's planned workout",
        progress: completedSet.has(date) ? 1 : 0,
        target: 1,
        rewardXp: DAILY_QUEST_XP,
        status: completedSet.has(date) ? 'complete' : 'in-progress',
        restDay: false,
      }
    : {
        id: `quest:daily:${date}`,
        title: 'Rest and recover',
        progress: 0,
        target: 0,
        rewardXp: 0,
        status: 'rest-day',
        restDay: true,
      };

  const weeklyProgress = Math.min(weeklyDays.length, weeklyTarget);
  const weekly = {
    id: `quest:weekly:${weekStart}`,
    title: `Train on ${weeklyTarget} day${weeklyTarget === 1 ? '' : 's'} this week`,
    progress: weeklyProgress,
    target: weeklyTarget,
    rewardXp: WEEKLY_QUEST_XP,
    status: weeklyProgress >= weeklyTarget ? 'complete' : 'in-progress',
    restDay: false,
  };

  return {
    daily,
    weekly,
    walking: getWalkingChallengeProgress(state.stepDays, state.walkingChallenge, date),
  };
};

export const awardCompletedQuestXp = (state: RankFitState, date: string): RankFitState => {
  const quests = getQuestProgress(state, date);
  const existing = new Set(state.xpEvents.map(e => e.id));
  const eligible = [quests.daily, quests.weekly, quests.walking].filter(
    q => q.id && q.rewardXp > 0 && q.status === 'complete' && !existing.has(q.id)
  );
  if (!eligible.length) return state;
  return {
    ...state,
    xpEvents: [
      ...state.xpEvents,
      ...eligible.map(q => ({id: q.id as string, kind: 'quest', date, points: q.rewardXp, label: q.title})),
    ],
  };
};

export const getAchievementProgress = (state: Pick<RankFitState, 'sets' | 'xpEvents' | 'stepDays'>, asOfDate: string) => {
  const workouts = getCompletedWorkoutCount(state.xpEvents, 'all', asOfDate);
  const prs = getPersonalRecordHistory(state.sets, 'all', asOfDate);
  const prExercises = new Set(prs.map(p => normalizeExerciseName(p.exercise))).size;
  const weeks = new Map<string, Set<string>>();
  getCompletedWorkoutDays(state.xpEvents, 'all', asOfDate).forEach(d => {
    const ws = weekStartForDate(d);
    const set = weeks.get(ws) || new Set();
    set.add(d);
    weeks.set(ws, set);
  });
  const qualifyingWeeks = [...weeks.entries()].filter(([, d]) => d.size >= 2).map(([w]) => w).sort();
  let longestWeeks = 0;
  let cur = 0;
  let prev = '';
  qualifyingWeeks.forEach(w => {
    cur = prev && daysBetween(prev, w) === 7 ? cur + 1 : 1;
    longestWeeks = Math.max(longestWeeks, cur);
    prev = w;
  });

  const eligibleSteps = state.stepDays.filter(r => r.rewardEligible && r.date <= asOfDate);
  const stepGoalWeeks = new Map<string, Set<string>>();
  eligibleSteps.forEach(r => {
    if (r.steps < r.goalAtSync) return;
    const ws = weekStartForDate(r.date);
    const set = stepGoalWeeks.get(ws) || new Set();
    set.add(r.date);
    stepGoalWeeks.set(ws, set);
  });
  const bestStepGoalDays = Math.max(0, ...[...stepGoalWeeks.values()].map(s => s.size));
  const bestWeekWorkouts = Math.max(0, ...[...weeks.values()].map(s => s.size));
  const {level} = getXpProgress(state.xpEvents, asOfDate);
  const unlockedMap = new Map(state.xpEvents.filter(e => e.date <= asOfDate).map(e => [e.id, e]));

  return ACHIEVEMENTS.map(a => {
    let progress = 0;
    if (a.metric === 'workouts') progress = Math.min(workouts, a.target);
    if (a.metric === 'first-pr') progress = prs.length > 0 ? 1 : 0;
    if (a.metric === 'pr-exercises') progress = Math.min(prExercises, a.target);
    if (a.metric === 'level') progress = Math.min(level, a.target);
    if (a.metric === 'two-day-week') progress = Math.min(bestWeekWorkouts, a.target);
    if (a.metric === 'consistent-weeks') progress = Math.min(longestWeeks, a.target);
    if (a.metric === 'step-threshold') progress = eligibleSteps.some(r => r.steps >= ('steps' in a ? a.steps : 0)) ? 1 : 0;
    if (a.metric === 'step-goal-days') progress = Math.min(bestStepGoalDays, a.target);

    const unlockedEv = unlockedMap.get(`achievement:${a.id}`);
    return {...a, progress, unlocked: Boolean(unlockedEv), unlockedAt: unlockedEv?.date || null};
  });
};

const getCompletedWorkoutCount = (xpEvents: XpEvent[], period: TrainingPeriod, asOfDate: string) =>
  getCompletedWorkoutDays(xpEvents, period, asOfDate).length;

export const refreshAchievements = (state: RankFitState, date: string): RankFitState => {
  let current = state;
  for (let i = 0; i <= ACHIEVEMENTS.length; i++) {
    const existing = new Set(current.xpEvents.map(e => e.id));
    const earned = getAchievementProgress(current, date).filter(
      a => !existing.has(`achievement:${a.id}`) && a.progress >= a.target
    );
    if (!earned.length) break;
    current = {
      ...current,
      xpEvents: [
        ...current.xpEvents,
        ...earned.map(a => ({id: `achievement:${a.id}`, kind: 'achievement', date, points: a.xp, label: a.title})),
      ],
    };
  }
  return current;
};

export const getUnifiedProgressReports = (state: RankFitState, currentDate: string) => {
  const scheduled = new Set(getScheduledDays(state.schedule));
  const build = (start: string, end: string) => {
    const days = daysBetween(start, end) + 1;
    const wEvents = state.xpEvents.filter(e => e.kind === 'workout' && e.date >= start && e.date <= end);
    const wDates = new Set(wEvents.map(e => e.date));
    const sets = state.sets.filter(s => isValidWorkoutSet(s) && s.d >= start && s.d <= end);
    let plannedDays = 0;
    for (let d = start; d <= end; d = addDays(d, 1)) {
      if (scheduled.has(getWeekdayFromDate(d))) plannedDays += 1;
    }
    const completedScheduledDays = [...wDates].filter(d => scheduled.has(getWeekdayFromDate(d))).length;
    const steps = state.stepDays.filter(r => r.date >= start && r.date <= end);
    const stepTotal = steps.length ? sumFinite(steps.map(r => r.steps)) : null;
    const stepGoalDays = steps.filter(r => r.steps >= r.goalAtSync).length;

    const mealDates = [...new Set(state.meals.filter(m => m.d >= start && m.d <= end && m.kcal > 0).map(m => m.d))];
    const nDays = mealDates.map(d => aggregateNutritionDay(state.meals, d));
    const totalCal = nDays.length ? sumFinite(nDays.map(d => d.calories as number)) : null;
    const pDays = nDays.filter(d => d.nutrients.protein.complete);

    const periodXp = state.xpEvents.filter(e => e.date >= start && e.date <= end && Number.isFinite(e.points) && e.points >= 0);
    return {
      startDate: start,
      endDate: end,
      days,
      completedWorkouts: wDates.size,
      trainingDays: new Set(sets.map(s => s.d)).size,
      volume: sets.length ? sumFinite(sets.map(s => s.w * s.r)) : null,
      plannedDays,
      completedScheduledDays,
      consistency: plannedDays ? Math.round((completedScheduledDays / plannedDays) * 100) : null,
      stepTotal,
      stepTrackedDays: steps.length,
      avgSteps: steps.length ? Math.round((stepTotal as number) / steps.length) : null,
      stepGoalDays,
      nutritionLoggedDays: mealDates.length,
      avgCalories: nDays.length ? Math.round((totalCal as number) / nDays.length) : null,
      avgProtein: pDays.length ? Math.round(sumFinite(pDays.map(d => d.nutrients.protein.value as number)) / pDays.length) : null,
      xpEarned: sumFinite(periodXp.map(e => e.points)),
      achievementsUnlocked: new Set(periodXp.filter(e => e.kind === 'achievement').map(e => e.id)).size,
    };
  };

  const wStart = weekStartForDate(currentDate);
  const wDays = daysBetween(wStart, currentDate) + 1;
  const wPrevStart = addDays(wStart, -7);
  const weekly = build(wStart, currentDate);
  const weeklyPrev = build(wPrevStart, addDays(wPrevStart, wDays - 1));

  const mStart = `${currentDate.slice(0, 7)}-01`;
  const mDays = Number(currentDate.slice(8, 10));
  const mPrevStart = shiftMonth(mStart, -1) as string;
  const mPrevLen = new Date(Date.UTC(Number(mPrevStart.slice(0, 4)), Number(mPrevStart.slice(5, 7)), 0)).getUTCDate();
  const monthly = build(mStart, currentDate);
  const monthlyPrev = build(mPrevStart, addDays(mPrevStart, Math.min(mDays, mPrevLen) - 1));

  const achievements = getAchievementProgress(state, currentDate);
  const unlocked = achievements.filter(a => a.unlocked);
  const next = achievements
    .filter(a => !a.unlocked)
    .sort((a, b) => (b.progress / (b.target || 1)) - (a.progress / (a.target || 1)))[0] || null;
  const xp = getXpProgress(state.xpEvents, currentDate);

  return {
    overall: {
      totalXp: xp.totalXp,
      level: xp.level,
      levelProgress: xp.levelProgress,
      unlocked: unlocked.length,
      total: achievements.length,
      nextAchievement: next,
    },
    weekly: {current: weekly, previous: weeklyPrev, label: 'This week vs last week'},
    monthly: {current: monthly, previous: monthlyPrev, label: 'This month vs last month'},
  };
};

// ---------------------------------------------------------------------------
// Local Instant-Log Command Parser (fast, offline, strictly validated!)
// ---------------------------------------------------------------------------

export type ParsedCommand =
  | {action: 'log_set'; exercise: string; weight: number; reps: number}
  | {action: 'last_set'; exercise: string}
  | {action: 'log_meal'; meal: string; kcal: number}
  | {action: 'error'; message: string};

export const parseQuickCommand = (raw: string): ParsedCommand => {
  const text = raw.trim();
  if (!text) return {action: 'error', message: 'Try: "log bench press 65 kg 8 reps" or "ate oats 320 kcal".'};

  // Pattern: "last bench" / "last squat"
  const lastMatch = text.match(/^(?:last|prev|previous)\s+(.+)$/i);
  if (lastMatch) {
    return {action: 'last_set', exercise: lastMatch[1].trim()};
  }

  // Pattern: "log meal chicken bowl 540 kcal" / "ate banana 105 cal" / "meal oats 320"
  const mealMatch = text.match(/^(?:log\s+meal|add\s+meal|ate|eat|meal)\s+(.+?)\s+(-?\d+(?:\.\d+)?)\s*(?:kcal|cal|calories?)?$/i);
  if (mealMatch) {
    const mealName = mealMatch[1].trim();
    const kcal = Number(mealMatch[2]);
    if (!mealName) return {action: 'error', message: 'Please include a food name.'};
    if (!Number.isFinite(kcal) || kcal <= 0) return {action: 'error', message: 'Calories must be greater than zero.'};
    return {action: 'log_meal', meal: mealName, kcal};
  }
  if (/^(?:log\s+meal|add\s+meal|ate|meal)\b/i.test(text)) {
    return {action: 'error', message: 'Include calories, e.g. "ate greek yogurt 180 kcal".'};
  }

  // Pattern: "log bench press 65 kg 8 reps" or "bench 65x8" or "squat 100 kg x 5"
  const setMatch = text.match(/^(?:log\s+(?:set\s+)?)?([a-zA-Z][a-zA-Z\s-]*?)\s+(-?\d+(?:\.\d+)?)\s*(?:kg)?\s*(?:x|×|for|\s)\s*(\d+)\s*(?:reps?|r)?$/i);
  if (setMatch) {
    const validation = validateWorkoutSetInput(setMatch[1], setMatch[2], setMatch[3]);
    if (!validation.valid) return {action: 'error', message: validation.error};
    return {
      action: 'log_set',
      exercise: validation.exercise,
      weight: validation.weight,
      reps: validation.reps,
    };
  }

  return {
    action: 'error',
    message: 'Try "log bench press 65 kg 8 reps", "last squat", or "ate oatmeal 320 kcal".',
  };
};

// ---------------------------------------------------------------------------
// Storage Normalization & Empty State
// ---------------------------------------------------------------------------

const isLegacySeedSet = (s: unknown): boolean =>
  Boolean(s && typeof s === 'object' && typeof (s as {id?: unknown}).id === 'string' && /^seed-s\d+$/.test((s as {id: string}).id));

const isLegacySeedMeal = (m: unknown): boolean =>
  Boolean(m && typeof m === 'object' && typeof (m as {id?: unknown}).id === 'string' && /^seed-m\d+$/.test((m as {id: string}).id));

const isLegacySeedStep = (r: unknown): boolean =>
  Boolean(
    r &&
      typeof r === 'object' &&
      ((r as {source?: unknown}).source === 'sample' || (r as {source?: unknown}).source === 'manual-demo')
  );

export const stripLegacyDemoData = (
  raw: unknown
): {cleaned: unknown; hadLegacyDemo: boolean; onlyDemoData: boolean} => {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return {cleaned: raw, hadLegacyDemo: false, onlyDemoData: false};
  }
  const src = raw as Partial<RankFitState> & Record<string, unknown>;
  const rawSets = Array.isArray(src.sets) ? src.sets : [];
  const rawMeals = Array.isArray(src.meals) ? src.meals : [];
  const rawSteps = Array.isArray(src.stepDays) ? src.stepDays : [];

  const filteredSets = rawSets.filter(s => !isLegacySeedSet(s));
  const filteredMeals = rawMeals.filter(m => !isLegacySeedMeal(m));
  const filteredSteps = rawSteps.filter(r => !isLegacySeedStep(r));

  const hadLegacyDemo =
    filteredSets.length !== rawSets.length ||
    filteredMeals.length !== rawMeals.length ||
    filteredSteps.length !== rawSteps.length;

  if (!hadLegacyDemo) {
    return {cleaned: raw, hadLegacyDemo: false, onlyDemoData: false};
  }

  const onlyDemoData = filteredSets.length === 0 && filteredMeals.length === 0 && filteredSteps.length === 0;
  if (onlyDemoData) {
    const rawProfile = (src.p && typeof src.p === 'object' ? src.p : {}) as Partial<Profile>;
    const isSeedProfile =
      rawProfile.name === 'Alex' &&
      String(rawProfile.age ?? '') === '26' &&
      String(rawProfile.h ?? '') === '178' &&
      String(rawProfile.w ?? '') === '74' &&
      Boolean(rawProfile.maintenanceEstimateEnabled) === true;

    const cleanedProfile: Partial<Profile> = isSeedProfile
      ? {...rawProfile, name: '', age: '', h: '', w: '', maintenanceEstimateEnabled: false}
      : rawProfile;

    return {
      cleaned: {
        ...src,
        p: cleanedProfile,
        sets: [],
        meals: [],
        stepDays: [],
        stepTrackingStartedOn: null,
        walkingChallenge: null,
        xpEvents: [],
        challengeStartDate: null,
        challengeCycle: 0,
        challenges: [],
      },
      hadLegacyDemo: true,
      onlyDemoData: true,
    };
  }

  return {
    cleaned: {
      ...src,
      sets: filteredSets,
      meals: filteredMeals,
      stepDays: filteredSteps,
    },
    hadLegacyDemo: true,
    onlyDemoData: false,
  };
};

export const createEmptyState = (): RankFitState => ({
  p: {name: '', sex: 'm', age: '', h: '', w: '', act: 1.55, goal: 0, maintenanceEstimateEnabled: false},
  sets: [],
  meals: [],
  nutritionGoal: 'general-fitness',
  nutritionTargets: {
    default: {...DEFAULT_NUTRITION_TARGET_PROFILES.default},
    training: {...DEFAULT_NUTRITION_TARGET_PROFILES.training},
    rest: {...DEFAULT_NUTRITION_TARGET_PROFILES.rest},
  },
  nutritionDayOverrides: {},
  stepGoal: DEFAULT_STEP_GOAL,
  stepDays: [],
  stepTrackingStartedOn: null,
  walkingChallenge: null,
  schedule: {'1': 'Push', '3': 'Pull', '5': 'Legs'},
  xpEvents: [],
  challengeFrequency: 14,
  challengeStartDate: null,
  challengeCycle: 0,
  challenges: [],
});

export const normalizeState = (raw: unknown): RankFitState => {
  const empty = createEmptyState();
  const {cleaned} = stripLegacyDemoData(raw);
  if (!cleaned || typeof cleaned !== 'object' || Array.isArray(cleaned)) return empty;
  const src = cleaned as Partial<RankFitState>;

  const p: Profile = {
    ...empty.p,
    ...(src.p && typeof src.p === 'object' ? src.p : {}),
  };
  if (p.sex !== 'm' && p.sex !== 'f') p.sex = 'm';
  if (!Number.isFinite(p.act) || p.act <= 0) p.act = 1.55;
  p.maintenanceEstimateEnabled = Boolean(p.maintenanceEstimateEnabled);

  const sets: WorkoutSet[] = Array.isArray(src.sets)
    ? src.sets
        .map((s, idx) => ({...(s as WorkoutSet), id: (s as WorkoutSet)?.id || `legacy-set-${idx}`}))
        .filter(isValidWorkoutSet)
    : [];

  const meals: MealEntry[] = Array.isArray(src.meals)
    ? src.meals
        .map((m, idx) => ({...(m as MealEntry), id: (m as MealEntry)?.id || `legacy-meal-${idx}`}))
        .filter(m => m && isValidDate(m.d) && typeof m.name === 'string' && m.name.trim() && Number.isFinite(m.kcal) && m.kcal > 0)
    : [];

  const schedule: Record<string, string> = {};
  if (src.schedule && typeof src.schedule === 'object' && !Array.isArray(src.schedule)) {
    for (const [k, v] of Object.entries(src.schedule)) {
      if (/^[0-6]$/.test(k) && typeof v === 'string') schedule[k] = v;
    }
  }

  const seenXpIds = new Set<string>();
  const xpEvents: XpEvent[] = [];
  if (Array.isArray(src.xpEvents)) {
    for (const e of src.xpEvents) {
      if (
        e &&
        typeof e.id === 'string' &&
        e.id.length > 0 &&
        !seenXpIds.has(e.id) &&
        isValidDate(e.date) &&
        Number.isFinite(e.points) &&
        e.points >= 0
      ) {
        seenXpIds.add(e.id);
        xpEvents.push(e);
      }
    }
  }

  const stepDays = Array.isArray(src.stepDays) ? normalizeStepRecords(src.stepDays) : [];
  const stepGoal = validateStepGoal(src.stepGoal) || DEFAULT_STEP_GOAL;

  const nutritionTargets: NutritionTargetProfiles = {
    default: {...DEFAULT_NUTRITION_TARGET_PROFILES.default},
    training: {...DEFAULT_NUTRITION_TARGET_PROFILES.training},
    rest: {...DEFAULT_NUTRITION_TARGET_PROFILES.rest},
  };
  if (src.nutritionTargets && typeof src.nutritionTargets === 'object') {
    for (const key of ['default', 'training', 'rest'] as const) {
      const candidate = src.nutritionTargets[key];
      if (candidate && typeof candidate === 'object') {
        const res = validateNutritionTargets(candidate as unknown as Record<string, unknown>);
        if (res.valid) nutritionTargets[key] = res.targets;
      }
    }
  }

  const nutritionGoal = NUTRITION_GOALS.some(g => g.id === src.nutritionGoal)
    ? (src.nutritionGoal as NutritionGoalId)
    : 'general-fitness';

  const nutritionDayOverrides: Record<string, NutritionDayType> = {};
  if (src.nutritionDayOverrides && typeof src.nutritionDayOverrides === 'object') {
    for (const [d, t] of Object.entries(src.nutritionDayOverrides)) {
      if (isValidDate(d) && (t === 'training' || t === 'rest')) nutritionDayOverrides[d] = t;
    }
  }

  const challenges: WeightChallenge[] = Array.isArray(src.challenges)
    ? src.challenges.filter(
        c => c && typeof c.id === 'string' && typeof c.ex === 'string' && Number.isFinite(c.weight) && c.weight >= 0 && Number.isFinite(c.reps) && c.reps > 0 && isValidDate(c.startDate)
      )
    : [];

  return {
    p,
    sets,
    meals,
    nutritionGoal,
    nutritionTargets,
    nutritionDayOverrides,
    stepGoal,
    stepDays,
    stepTrackingStartedOn: isValidDate(src.stepTrackingStartedOn) ? src.stepTrackingStartedOn : null,
    walkingChallenge: src.walkingChallenge && isValidDate(src.walkingChallenge.weekStart) ? src.walkingChallenge : null,
    schedule,
    xpEvents,
    challengeFrequency: src.challengeFrequency === 7 ? 7 : 14,
    challengeStartDate: isValidDate(src.challengeStartDate) ? src.challengeStartDate : null,
    challengeCycle: Number.isInteger(src.challengeCycle) && (src.challengeCycle as number) >= 0 ? (src.challengeCycle as number) : 0,
    challenges,
  };
};
