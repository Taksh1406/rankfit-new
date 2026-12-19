const {startOfWeek} = require('./dates');

const MEAL_CATEGORIES = Object.freeze([
  {id: 'breakfast', label: 'Breakfast'},
  {id: 'lunch', label: 'Lunch'},
  {id: 'dinner', label: 'Dinner'},
  {id: 'snack', label: 'Snack'},
]);
const NUTRIENT_FIELDS = Object.freeze(['protein', 'carbohydrates', 'fat', 'fiber']);
const NUTRITION_TARGET_FIELDS = Object.freeze(['calories', ...NUTRIENT_FIELDS]);
const NUTRITION_PERIODS = Object.freeze({'7d': 7, '30d': 30, '90d': 90, all: null});
const NUTRITION_GOALS = Object.freeze([
  {id: 'maintain-weight', label: 'Maintain weight'},
  {id: 'muscle-development', label: 'Muscle development'},
  {id: 'general-fitness', label: 'General fitness'},
]);
const DEFAULT_NUTRITION_TARGETS = Object.freeze({
  calories: 2000,
  protein: 150,
  carbohydrates: 200,
  fat: 65,
  fiber: 25,
});
const DEFAULT_NUTRITION_TARGET_PROFILES = Object.freeze({
  default: DEFAULT_NUTRITION_TARGETS,
  training: DEFAULT_NUTRITION_TARGETS,
  rest: DEFAULT_NUTRITION_TARGETS,
});
const OPTIONAL_MEAL_SOURCES = Object.freeze([
  'manual',
  'photo-estimate',
  'assistant-estimate',
  'previous-log',
]);

const isValidDate = value => {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00.000Z`);
  return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
};

const isRecord = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const toNumber = value => {
  if ((typeof value !== 'number' && typeof value !== 'string') || String(value).trim() === '') return NaN;
  return Number(value);
};

const numberFromProfile = value => (
  typeof value === 'string' && value.trim() === '' ? NaN : Number(value)
);

const isAdultProfile = profile => {
  const age = profile && numberFromProfile(profile.age);
  return Number.isFinite(age) && age >= 18;
};

const isMinorProfile = profile => {
  const age = profile && numberFromProfile(profile.age);
  return Number.isFinite(age) && age >= 0 && age < 18;
};

const estimateMaintenanceCalories = profile => {
  if (!isAdultProfile(profile)) return null;

  const weight = numberFromProfile(profile.w);
  const height = numberFromProfile(profile.h);
  const age = numberFromProfile(profile.age);
  const activity = numberFromProfile(profile.act);
  if (
    !Number.isFinite(weight) ||
    weight <= 0 ||
    !Number.isFinite(height) ||
    height <= 0 ||
    ![1.2, 1.375, 1.55, 1.725].includes(activity) ||
    !['m', 'f'].includes(profile.sex)
  ) return null;

  const estimate = Math.round(
    (10 * weight + 6.25 * height - 5 * age + (profile.sex === 'f' ? -161 : 5)) * activity
  );
  return Number.isFinite(estimate) && estimate > 0 ? estimate : null;
};

const normalizeMealCalories = value => {
  const calories = toNumber(value);
  return Number.isFinite(calories) && calories > 0 ? calories : null;
};

const normalizeOptionalNutritionValue = value => {
  if (value === undefined || value === null || (typeof value === 'string' && value.trim() === '')) {
    return {valid: true, value: null};
  }
  const amount = toNumber(value);
  return Number.isFinite(amount) && amount >= 0
    ? {valid: true, value: amount}
    : {valid: false, value: null};
};

const scaleNutritionValues = (perServing, quantity) => {
  const servings = toNumber(quantity);
  if (!isRecord(perServing) || !Number.isFinite(servings) || servings <= 0) return null;
  const calories = normalizeMealCalories(perServing.calories ?? perServing.kcal);
  if (calories === null) return null;

  const scaled = {calories: calories * servings};
  if (!Number.isFinite(scaled.calories)) return null;
  for (const field of NUTRIENT_FIELDS) {
    const parsed = normalizeOptionalNutritionValue(perServing[field]);
    if (!parsed.valid) return null;
    if (parsed.value !== null) {
      scaled[field] = parsed.value * servings;
      if (!Number.isFinite(scaled[field])) return null;
    }
  }
  return scaled;
};

const normalizeMealInput = input => {
  if (!isRecord(input)) return {valid: false, error: 'Enter meal details.'};
  const name = typeof input.name === 'string' ? input.name.trim() : '';
  if (!name) return {valid: false, error: 'Enter a food name.'};

  const category = input.category || 'snack';
  if (!MEAL_CATEGORIES.some(item => item.id === category)) {
    return {valid: false, error: 'Choose breakfast, lunch, dinner, or snack.'};
  }

  const servings = toNumber(input.servings ?? input.servingQuantity ?? 1);
  if (!Number.isFinite(servings) || servings <= 0) {
    return {valid: false, error: 'Serving quantity must be a finite number greater than zero.'};
  }

  const caloriesPerServing = normalizeMealCalories(input.calories ?? input.kcal);
  if (caloriesPerServing === null) {
    return {valid: false, error: 'Enter finite calories greater than zero.'};
  }

  const perServing = {calories: caloriesPerServing};
  for (const field of NUTRIENT_FIELDS) {
    const parsed = normalizeOptionalNutritionValue(input[field]);
    if (!parsed.valid) {
      const label = field === 'carbohydrates'
        ? 'Carbohydrates'
        : `${field[0].toUpperCase()}${field.slice(1)}`;
      return {valid: false, error: `${label} must be a finite non-negative number or left blank.`};
    }
    if (parsed.value !== null) perServing[field] = parsed.value;
  }
  const scaled = scaleNutritionValues(perServing, servings);
  if (!scaled) return {valid: false, error: 'Serving values are too large to calculate safely.'};

  const servingUnit = typeof input.servingUnit === 'string' && input.servingUnit.trim()
    ? input.servingUnit.trim()
    : 'serving';
  const source = input.source || 'manual';
  if (!OPTIONAL_MEAL_SOURCES.includes(source)) return {valid: false, error: 'Meal source is not supported.'};
  if (input.estimated !== undefined && typeof input.estimated !== 'boolean') {
    return {valid: false, error: 'Estimate status must be true or false.'};
  }

  return {
    valid: true,
    error: null,
    meal: {
      name,
      category,
      servingQuantity: servings,
      servingUnit,
      kcal: scaled.calories,
      ...Object.fromEntries(NUTRIENT_FIELDS
        .filter(field => Object.prototype.hasOwnProperty.call(scaled, field))
        .map(field => [field, scaled[field]])),
      ...(input.estimated ? {estimated: true} : {}),
      ...(source !== 'manual' ? {source} : {}),
    },
  };
};

const mealPerServing = meal => {
  if (!isRecord(meal)) return null;
  const servings = Number.isFinite(meal.servingQuantity) && meal.servingQuantity > 0
    ? meal.servingQuantity
    : 1;
  const calories = normalizeMealCalories(meal.kcal);
  if (calories === null) return null;
  const result = {calories: calories / servings};
  for (const field of NUTRIENT_FIELDS) {
    if (Number.isFinite(meal[field]) && meal[field] >= 0) result[field] = meal[field] / servings;
  }
  return result;
};

const replaceMealAtIndex = (meals, index, replacement) => {
  if (
    !Array.isArray(meals) ||
    !Number.isInteger(index) ||
    index < 0 ||
    index >= meals.length ||
    !isRecord(replacement) ||
    !Number.isFinite(replacement.kcal) ||
    replacement.kcal <= 0
  ) return null;
  const updatedMeals = [...meals];
  updatedMeals[index] = {...replacement, d: meals[index].d};
  return updatedMeals;
};

const removeMealAtIndex = (meals, index) => {
  if (!Array.isArray(meals) || !Number.isInteger(index) || index < 0 || index >= meals.length) return null;
  return meals.filter((meal, mealIndex) => mealIndex !== index);
};

const isValidMealRecord = meal => {
  if (
    !isRecord(meal) ||
    !isValidDate(meal.d) ||
    typeof meal.name !== 'string' ||
    !meal.name.trim() ||
    !Number.isFinite(meal.kcal) ||
    meal.kcal <= 0
  ) return false;
  if (
    meal.category !== undefined &&
    !MEAL_CATEGORIES.some(category => category.id === meal.category)
  ) return false;
  if (
    meal.servingQuantity !== undefined &&
    (!Number.isFinite(meal.servingQuantity) || meal.servingQuantity <= 0)
  ) return false;
  if (meal.servingUnit !== undefined && typeof meal.servingUnit !== 'string') return false;
  if (meal.estimated !== undefined && typeof meal.estimated !== 'boolean') return false;
  if (meal.source !== undefined && !OPTIONAL_MEAL_SOURCES.includes(meal.source)) return false;
  return NUTRIENT_FIELDS.every(field =>
    meal[field] === undefined || (Number.isFinite(meal[field]) && meal[field] >= 0)
  );
};

const normalizeNutritionTargetProfile = (input, fallback = DEFAULT_NUTRITION_TARGETS) => {
  const result = {};
  const issues = [];
  if (input !== undefined && !isRecord(input)) issues.push('profile');
  for (const field of NUTRITION_TARGET_FIELDS) {
    const value = isRecord(input) ? input[field] : undefined;
    if (value === undefined && fallback && Number.isFinite(fallback[field])) {
      result[field] = fallback[field];
    } else if (typeof value === 'number' && Number.isFinite(value) && value > 0) {
      result[field] = value;
    } else {
      result[field] = fallback[field];
      if (value !== undefined) issues.push(field);
    }
  }
  return {targets: result, issues};
};

const validateNutritionTargets = input => {
  if (!isRecord(input)) return {valid: false, error: 'Nutrition targets must be an object.'};
  const targets = {};
  for (const field of NUTRITION_TARGET_FIELDS) {
    const value = toNumber(input[field]);
    if (!Number.isFinite(value) || value <= 0) {
      return {valid: false, error: `${field} target must be a finite number greater than zero.`};
    }
    targets[field] = value;
  }
  return {valid: true, error: null, targets};
};

const normalizeNutritionTargetProfiles = input => {
  const profiles = {};
  const issues = [];
  for (const profile of ['default', 'training', 'rest']) {
    const result = normalizeNutritionTargetProfile(
      input && input[profile],
      DEFAULT_NUTRITION_TARGET_PROFILES[profile]
    );
    profiles[profile] = result.targets;
    issues.push(...result.issues.map(field => `nutritionTargets.${profile}.${field}`));
  }
  if (input !== undefined && !isRecord(input)) issues.push('nutritionTargets');
  return {profiles, issues};
};

const caloriesForDate = (meals, date) => (Array.isArray(meals) ? meals : [])
  .filter(meal => meal && meal.d === date && Number.isFinite(meal.kcal))
  .reduce((sum, meal) => {
    const next = sum + meal.kcal;
    return Number.isFinite(next) ? next : sum;
  }, 0);

const sumFinite = values => values.reduce((sum, value) => {
  const next = sum + value;
  return Number.isFinite(next) ? next : sum;
}, 0);

const aggregateNutritionDay = (meals, date) => {
  const dailyMeals = (Array.isArray(meals) ? meals : []).filter(meal =>
    meal && meal.d === date && Number.isFinite(meal.kcal) && meal.kcal > 0
  );
  const calories = dailyMeals.length
    ? sumFinite(dailyMeals.map(meal => meal.kcal))
    : null;
  const nutrients = {};
  for (const field of NUTRIENT_FIELDS) {
    const known = dailyMeals.filter(meal => Number.isFinite(meal[field]) && meal[field] >= 0);
    nutrients[field] = {
      value: known.length ? sumFinite(known.map(meal => meal[field])) : null,
      knownMeals: known.length,
      totalMeals: dailyMeals.length,
      complete: dailyMeals.length > 0 && known.length === dailyMeals.length,
    };
  }
  const completeMacros = dailyMeals.length > 0 && ['protein', 'carbohydrates', 'fat']
    .every(field => nutrients[field].complete);
  const macroEnergyKcal = completeMacros
    ? calculateMacroCalories(
      nutrients.protein.value,
      nutrients.carbohydrates.value,
      nutrients.fat.value
    )
    : null;

  return {
    date,
    logged: dailyMeals.length > 0,
    mealCount: dailyMeals.length,
    calories,
    nutrients,
    macroEnergyKcal,
    calorieDifferenceFromMacros: macroEnergyKcal === null ? null : calories - macroEnergyKcal,
  };
};

const calculateMacroCalories = (protein, carbohydrates, fat) => {
  if (![protein, carbohydrates, fat].every(value =>
    Number.isFinite(value) && value >= 0
  )) return null;
  const calories = protein * 4 + carbohydrates * 4 + fat * 9;
  return Number.isFinite(calories) ? calories : null;
};

const nutritionProgress = (value, target) => {
  if (!Number.isFinite(value) || !Number.isFinite(target) || target <= 0) {
    return {percentage: null, remaining: null};
  }
  return {
    percentage: Math.min(100, (value / target) * 100),
    remaining: Math.max(0, target - value),
  };
};

const shiftDate = (date, offset) => {
  if (!isValidDate(date) || !Number.isInteger(offset)) return null;
  const parsed = new Date(`${date}T00:00:00.000Z`);
  parsed.setUTCDate(parsed.getUTCDate() + offset);
  return parsed.toISOString().slice(0, 10);
};

const monthAfter = date => {
  const parsed = new Date(`${date}T00:00:00.000Z`);
  parsed.setUTCDate(1);
  parsed.setUTCMonth(parsed.getUTCMonth() + 1);
  return parsed.toISOString().slice(0, 10);
};

const validMeals = meals => (Array.isArray(meals) ? meals : [])
  .filter(meal => isValidMealRecord(meal));

const nutritionBuckets = (period, entries, currentDate) => {
  if (!Object.prototype.hasOwnProperty.call(NUTRITION_PERIODS, period) || !isValidDate(currentDate)) return [];
  const length = NUTRITION_PERIODS[period];
  if (length === 7) {
    return Array.from({length}, (_, index) => {
      const date = shiftDate(currentDate, index - length + 1);
      return {label: date.slice(5), startDate: date, endDate: date};
    });
  }

  if (length !== null) {
    const firstDate = shiftDate(currentDate, -length + 1);
    const buckets = [];
    for (let startDate = firstDate; startDate <= currentDate;) {
      const endDate = shiftDate(startDate, 6);
      buckets.push({
        label: startDate.slice(5),
        startDate,
        endDate: endDate > currentDate ? currentDate : endDate,
      });
      startDate = shiftDate(endDate, 1);
    }
    return buckets;
  }

  if (!entries.length) return [];
  const firstDate = entries.reduce(
    (earliest, meal) => meal.d < earliest ? meal.d : earliest,
    currentDate
  );
  let month = `${firstDate.slice(0, 7)}-01`;
  const lastMonth = `${currentDate.slice(0, 7)}-01`;
  const buckets = [];
  while (month <= lastMonth) {
    const nextMonth = monthAfter(month);
    const monthEnd = shiftDate(nextMonth, -1);
    buckets.push({
      label: month.slice(0, 7),
      startDate: month < firstDate ? firstDate : month,
      endDate: monthEnd > currentDate ? currentDate : monthEnd,
    });
    month = nextMonth;
  }
  return buckets;
};

const nutritionDayType = (date, schedule, overrides) => {
  if (!isValidDate(date)) return null;
  const override = overrides && overrides[date];
  if (override === 'training' || override === 'rest') return override;
  if (!isRecord(schedule) || !Object.keys(schedule).some(day => /^[0-6]$/.test(day))) return null;
  const weekday = new Date(`${date}T12:00:00.000Z`).getUTCDay();
  return Object.prototype.hasOwnProperty.call(schedule, weekday) ? 'training' : 'rest';
};

const nutritionTargetsForDate = (targets, date, schedule, overrides) => {
  const dayType = nutritionDayType(date, schedule, overrides);
  const selectedProfile = dayType || 'default';
  const source = targets && targets[selectedProfile] || DEFAULT_NUTRITION_TARGETS;
  return {dayType, profile: selectedProfile, targets: source};
};

const summarizeNutritionRange = (entries, startDate, endDate, schedule, overrides, targets, xpEvents = []) => {
  const rangeMeals = entries.filter(meal => meal.d >= startDate && meal.d <= endDate);
  const dates = [...new Set(rangeMeals.map(meal => meal.d))].sort();
  const daySummaries = dates.map(date => aggregateNutritionDay(rangeMeals, date));
  const calorieDays = daySummaries.filter(day => day.calories !== null);
  const calorieTotal = sumFinite(calorieDays.map(day => day.calories));
  const averageCaloriesPerLoggedDay = calorieDays.length
    ? calorieTotal / calorieDays.length
    : null;
  const completeMacroDays = daySummaries.filter(day =>
    day.nutrients.protein.complete &&
    day.nutrients.carbohydrates.complete &&
    day.nutrients.fat.complete
  );
  const macroTotals = {};
  for (const field of ['protein', 'carbohydrates', 'fat']) {
    macroTotals[field] = completeMacroDays.length
      ? sumFinite(completeMacroDays.map(day => day.nutrients[field].value))
      : null;
  }
  const derivedMacroCalories = macroTotals.protein === null
    ? null
    : calculateMacroCalories(macroTotals.protein, macroTotals.carbohydrates, macroTotals.fat);
  const macroDistribution = derivedMacroCalories > 0
    ? {
        protein: (macroTotals.protein * 4 / derivedMacroCalories) * 100,
        carbohydrates: (macroTotals.carbohydrates * 4 / derivedMacroCalories) * 100,
        fat: (macroTotals.fat * 9 / derivedMacroCalories) * 100,
        completeDays: completeMacroDays.length,
      }
    : null;
  const trainingRest = {training: [], rest: []};
  const completedWorkoutDates = new Set((Array.isArray(xpEvents) ? xpEvents : [])
    .filter(event => event && event.kind === 'workout' && isValidDate(event.date))
    .map(event => event.date));
  const workoutComparison = {completed: [], other: []};
  daySummaries.forEach(day => {
    const type = nutritionDayType(day.date, schedule, overrides);
    if (type && day.calories !== null) trainingRest[type].push(day.calories);
    if (day.calories !== null) {
      workoutComparison[completedWorkoutDates.has(day.date) ? 'completed' : 'other'].push(day);
    }
  });
  const averageFor = values => values.length ? sumFinite(values) / values.length : null;
  const belowProteinTargetDays = daySummaries.filter(day => {
    if (!day.nutrients.protein.complete) return false;
    const {targets: dayTargets} = nutritionTargetsForDate(targets, day.date, schedule, overrides);
    return day.nutrients.protein.value < dayTargets.protein;
  }).length;
  const dateCount = Math.max(0, (Date.parse(`${endDate}T00:00:00.000Z`) -
    Date.parse(`${startDate}T00:00:00.000Z`)) / 86400000 + 1);

  return {
    startDate,
    endDate,
    dateCount,
    loggedDays: dates.length,
    mealCount: rangeMeals.length,
    calories: calorieTotal,
    averageCaloriesPerLoggedDay,
    protein: macroTotals.protein,
    carbohydrates: macroTotals.carbohydrates,
    fat: macroTotals.fat,
    completeMacroDays: completeMacroDays.length,
    macroDistribution,
    trainingRest: {
      training: {loggedDays: trainingRest.training.length, averageCalories: averageFor(trainingRest.training)},
      rest: {loggedDays: trainingRest.rest.length, averageCalories: averageFor(trainingRest.rest)},
    },
    workoutComparison: {
      completedWorkoutDays: workoutComparison.completed.length,
      otherLoggedDays: workoutComparison.other.length,
      completedWorkoutAverageCalories: averageFor(workoutComparison.completed.map(day => day.calories)),
      otherDayAverageCalories: averageFor(workoutComparison.other.map(day => day.calories)),
      completedWorkoutAverageProtein: averageFor(workoutComparison.completed
        .filter(day => day.nutrients.protein.complete)
        .map(day => day.nutrients.protein.value)),
      otherDayAverageProtein: averageFor(workoutComparison.other
        .filter(day => day.nutrients.protein.complete)
        .map(day => day.nutrients.protein.value)),
    },
    belowProteinTargetDays,
    daySummaries,
  };
};

const averageOrNull = values => values.length ? sumFinite(values) / values.length : null;

const getNutritionAnalytics = (meals, period = '7d', currentDate, schedule = {}, overrides = {}, targets, xpEvents = []) => {
  if (!Object.prototype.hasOwnProperty.call(NUTRITION_PERIODS, period) || !isValidDate(currentDate)) {
    return {period, buckets: [], series: [], summary: null, insights: []};
  }
  const entries = validMeals(meals).filter(meal => meal.d <= currentDate);
  const rangeLength = NUTRITION_PERIODS[period];
  const startDate = rangeLength === null
    ? (entries.length ? entries.reduce((earliest, meal) => meal.d < earliest ? meal.d : earliest, currentDate) : null)
    : shiftDate(currentDate, -rangeLength + 1);
  if (!startDate) return {period, buckets: [], series: [], summary: null, insights: []};

  const scopedEntries = entries.filter(meal => meal.d >= startDate);
  const buckets = nutritionBuckets(period, scopedEntries, currentDate);
  const series = buckets.map(bucket => {
    const bucketMeals = scopedEntries.filter(meal =>
      meal.d >= bucket.startDate && meal.d <= bucket.endDate
    );
    const bucketDates = [...new Set(bucketMeals.map(meal => meal.d))];
    const dailySummaries = bucketDates.map(date => aggregateNutritionDay(bucketMeals, date));
    const dailyValues = {};
    for (const field of ['protein', 'carbohydrates', 'fat', 'fiber']) {
      const values = dailySummaries.map(day => day.nutrients[field])
        .filter(nutrient => nutrient.complete)
        .map(nutrient => nutrient.value);
      dailyValues[field] = {
        value: values.length ? averageOrNull(values) : null,
        completeDays: values.length,
      };
    }
    return {
      ...bucket,
      loggedDays: bucketDates.length,
      calories: bucketMeals.length ? sumFinite(bucketMeals.map(meal => meal.kcal)) : null,
      protein: dailyValues.protein.value,
      proteinCompleteDays: dailyValues.protein.completeDays,
      carbohydrates: dailyValues.carbohydrates.value,
      carbohydratesCompleteDays: dailyValues.carbohydrates.completeDays,
      fat: dailyValues.fat.value,
      fatCompleteDays: dailyValues.fat.completeDays,
      fiber: dailyValues.fiber.value,
      fiberCompleteDays: dailyValues.fiber.completeDays,
    };
  });
  const summary = summarizeNutritionRange(
    scopedEntries,
    startDate,
    currentDate,
    schedule,
    overrides,
    targets,
    xpEvents
  );
  const insights = [];
  insights.push(`Meals were logged on ${summary.loggedDays} of ${summary.dateCount} days in this period.`);
  if (summary.belowProteinTargetDays > 0) {
    insights.push(`Recorded protein was below the configured target on ${summary.belowProteinTargetDays} day${summary.belowProteinTargetDays === 1 ? '' : 's'} with complete protein entries.`);
  }
  const loggedCalories = summary.daySummaries
    .map(day => day.calories)
    .filter(Number.isFinite);
  if (loggedCalories.length >= 4) {
    const lowest = Math.min(...loggedCalories);
    const highest = Math.max(...loggedCalories);
    const average = averageOrNull(loggedCalories);
    if (average > 0 && (highest - lowest) / average <= 0.2) {
      insights.push(`Recorded calories were relatively steady across logged days (${Math.round(lowest)}–${Math.round(highest)} kcal).`);
    }
  }
  if (summary.trainingRest.training.loggedDays && summary.trainingRest.rest.loggedDays) {
    insights.push(`Logged-day calorie averages were ${Math.round(summary.trainingRest.training.averageCalories)} kcal on scheduled training days and ${Math.round(summary.trainingRest.rest.averageCalories)} kcal on rest days.`);
  }
  if (
    summary.workoutComparison.completedWorkoutDays &&
    summary.workoutComparison.otherLoggedDays
  ) {
    insights.push(`Recorded calories averaged ${Math.round(summary.workoutComparison.completedWorkoutAverageCalories)} kcal on completed-workout days and ${Math.round(summary.workoutComparison.otherDayAverageCalories)} kcal on other logged days; this is descriptive, not causal.`);
  }
  return {period, buckets, series, summary, insights};
};

const getNutritionWindowSummary = (meals, window, currentDate, schedule = {}, overrides = {}, targets, xpEvents = []) => {
  if (!isValidDate(currentDate) || !['week', 'month'].includes(window)) return null;
  const startDate = window === 'week'
    ? startOfWeek(new Date(`${currentDate}T12:00:00`))
    : `${currentDate.slice(0, 7)}-01`;
  return summarizeNutritionRange(
    validMeals(meals).filter(meal => meal.d <= currentDate),
    startDate,
    currentDate,
    schedule,
    overrides,
    targets,
    xpEvents
  );
};

const getRecentFoodEntries = (meals, query = '', limit = 5) => {
  const search = typeof query === 'string' ? query.trim().toLowerCase() : '';
  const seen = new Set();
  const results = [];
  const newestFirst = validMeals(meals).map((meal, index) => ({meal, index}))
    .sort((a, b) => b.meal.d.localeCompare(a.meal.d) || b.index - a.index);
  newestFirst.forEach(({meal}) => {
    const key = meal.name.trim().toLowerCase();
    if (seen.has(key) || (search && !key.includes(search))) return;
    seen.add(key);
    results.push({...meal, perServing: mealPerServing(meal)});
  });
  return results.slice(0, Math.max(0, limit));
};

module.exports = {
  DEFAULT_NUTRITION_TARGETS,
  DEFAULT_NUTRITION_TARGET_PROFILES,
  MEAL_CATEGORIES,
  NUTRITION_GOALS,
  NUTRITION_PERIODS,
  NUTRIENT_FIELDS,
  NUTRITION_TARGET_FIELDS,
  aggregateNutritionDay,
  calculateMacroCalories,
  caloriesForDate,
  estimateMaintenanceCalories,
  getNutritionAnalytics,
  getNutritionWindowSummary,
  getRecentFoodEntries,
  isAdultProfile,
  isMinorProfile,
  isValidDate,
  isValidMealRecord,
  mealPerServing,
  normalizeMealInput,
  normalizeMealCalories,
  normalizeNutritionTargetProfile,
  normalizeNutritionTargetProfiles,
  nutritionDayType,
  nutritionProgress,
  nutritionTargetsForDate,
  removeMealAtIndex,
  replaceMealAtIndex,
  scaleNutritionValues,
  validateNutritionTargets,
};
