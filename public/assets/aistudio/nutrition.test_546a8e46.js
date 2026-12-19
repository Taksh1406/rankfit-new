const assert = require('node:assert/strict');
const test = require('node:test');
const {
  DEFAULT_NUTRITION_TARGETS,
  aggregateNutritionDay,
  calculateMacroCalories,
  getNutritionAnalytics,
  getNutritionWindowSummary,
  getRecentFoodEntries,
  mealPerServing,
  normalizeMealInput,
  normalizeNutritionTargetProfiles,
  nutritionDayType,
  nutritionProgress,
  nutritionTargetsForDate,
  removeMealAtIndex,
  replaceMealAtIndex,
  scaleNutritionValues,
  validateNutritionTargets,
} = require('./nutrition');

const meal = (date, overrides = {}) => ({
  d: date,
  name: 'Meal',
  category: 'lunch',
  servingQuantity: 1,
  servingUnit: 'serving',
  kcal: 400,
  protein: 30,
  carbohydrates: 40,
  fat: 10,
  fiber: 5,
  ...overrides,
});

test('meal input calculates serving-scaled calories and macros without inventing missing values', () => {
  const result = normalizeMealInput({
    name: '  Oats  ',
    category: 'breakfast',
    servings: '1.5',
    servingUnit: 'cup',
    calories: '200',
    protein: '8',
    carbohydrates: '30',
    fat: '4',
    fiber: '',
  });

  assert.equal(result.valid, true);
  assert.deepEqual(result.meal, {
    name: 'Oats',
    category: 'breakfast',
    servingQuantity: 1.5,
    servingUnit: 'cup',
    kcal: 300,
    protein: 12,
    carbohydrates: 45,
    fat: 6,
  });
  assert.equal(Object.hasOwn(result.meal, 'fiber'), false);
  assert.deepEqual(scaleNutritionValues({calories: 100, protein: 0}, 2), {
    calories: 200,
    protein: 0,
  });
});

test('nutrition input rejects non-finite, negative and overflowing values while allowing zero macros', () => {
  for (const value of ['NaN', 'Infinity', '-Infinity', -1]) {
    assert.equal(normalizeMealInput({name: 'Food', calories: 100, protein: value}).valid, false);
    assert.equal(normalizeMealInput({name: 'Food', calories: 100, servings: value}).valid, false);
  }
  assert.equal(normalizeMealInput({name: 'Food', calories: 'Infinity'}).valid, false);
  assert.equal(normalizeMealInput({name: 'Food', calories: 1e308, servings: 10}).valid, false);
  assert.equal(normalizeMealInput({name: 'Food', calories: 100, protein: '0'}).meal.protein, 0);
  assert.equal(normalizeMealInput({name: 'Food', calories: 100, category: 'brunch'}).valid, false);
  assert.equal(scaleNutritionValues({calories: 100, fat: -1}, 1), null);
});

test('macro calories are explicitly estimated from the 4/4/9 factors', () => {
  assert.equal(calculateMacroCalories(25, 50, 10), 390);
  assert.equal(calculateMacroCalories(0, 0, 0), 0);
  assert.equal(calculateMacroCalories(25, null, 10), null);
  assert.equal(calculateMacroCalories(Infinity, 1, 1), null);
});

test('daily aggregation keeps missing macros unknown and reports per-meal coverage', () => {
  const meals = [
    meal('2026-12-18', {protein: 20}),
    meal('2026-12-18', {name: 'Legacy snack', kcal: 100, protein: undefined}),
  ];
  const summary = aggregateNutritionDay(meals, '2026-12-18');

  assert.equal(summary.logged, true);
  assert.equal(summary.mealCount, 2);
  assert.equal(summary.calories, 500);
  assert.deepEqual(summary.nutrients.protein, {
    value: 20,
    knownMeals: 1,
    totalMeals: 2,
    complete: false,
  });
  assert.equal(summary.nutrients.fiber.value, 10);
  assert.equal(summary.macroEnergyKcal, null);
  assert.equal(aggregateNutritionDay([], '2026-12-18').calories, null);
});

test('target progress is capped and uses no progress value for missing nutrition', () => {
  assert.deepEqual(nutritionProgress(50, 100), {percentage: 50, remaining: 50});
  assert.deepEqual(nutritionProgress(150, 100), {percentage: 100, remaining: 0});
  assert.deepEqual(nutritionProgress(null, 100), {percentage: null, remaining: null});
});

test('target profiles support editable defaults and reject invalid targets', () => {
  const validation = validateNutritionTargets({
    calories: '2100',
    protein: '140',
    carbohydrates: '260',
    fat: '75',
    fiber: '28',
  });
  assert.deepEqual(validation, {
    valid: true,
    error: null,
    targets: {calories: 2100, protein: 140, carbohydrates: 260, fat: 75, fiber: 28},
  });
  assert.equal(validateNutritionTargets({...DEFAULT_NUTRITION_TARGETS, fat: 'Infinity'}).valid, false);
  assert.equal(validateNutritionTargets({...DEFAULT_NUTRITION_TARGETS, calories: 0}).valid, false);
  const normalized = normalizeNutritionTargetProfiles({default: {calories: -1}});
  assert.equal(normalized.profiles.default.calories, DEFAULT_NUTRITION_TARGETS.calories);
  assert.ok(normalized.issues.includes('nutritionTargets.default.calories'));
});

test('training and rest targets follow the schedule unless a date override is set', () => {
  const schedule = {'1': 'Push', '4': 'Pull'};
  const overrides = {'2026-12-17': 'training'};
  assert.equal(nutritionDayType('2026-12-14', schedule, {}), 'training');
  assert.equal(nutritionDayType('2026-12-15', schedule, {}), 'rest');
  assert.equal(nutritionDayType('2026-12-17', schedule, overrides), 'training');
  assert.equal(nutritionDayType('2026-12-14', {}, {}), null);
  const profiles = {
    default: {...DEFAULT_NUTRITION_TARGETS},
    training: {...DEFAULT_NUTRITION_TARGETS, calories: 2300},
    rest: {...DEFAULT_NUTRITION_TARGETS, calories: 1900},
  };
  assert.deepEqual(
    nutritionTargetsForDate(profiles, '2026-12-14', schedule, {}),
    {dayType: 'training', profile: 'training', targets: profiles.training}
  );
  assert.equal(nutritionTargetsForDate(profiles, '2026-12-15', {}, {}).profile, 'default');
});

test('nutrition analytics respect 7, 30, 90-day and all-time ranges without filling missing dates with zero', () => {
  const meals = [
    meal('2026-10-02'),
    meal('2026-12-17'),
    meal('2026-12-18', {name: 'Incomplete', protein: undefined}),
  ];
  const sevenDays = getNutritionAnalytics(meals, '7d', '2026-12-18');
  const thirtyDays = getNutritionAnalytics(meals, '30d', '2026-12-18');
  const ninetyDays = getNutritionAnalytics(meals, '90d', '2026-12-18');
  const allTime = getNutritionAnalytics(meals, 'all', '2026-12-18');

  assert.equal(sevenDays.series.length, 7);
  assert.equal(sevenDays.series[0].calories, null);
  assert.equal(sevenDays.series[5].protein, 30);
  assert.equal(sevenDays.series[6].protein, null);
  assert.equal(thirtyDays.summary.dateCount, 30);
  assert.equal(thirtyDays.series.length, 5);
  assert.equal(ninetyDays.summary.dateCount, 90);
  assert.equal(ninetyDays.series.length, 13);
  assert.equal(allTime.series.length, 3);
  assert.equal(allTime.summary.loggedDays, 3);
  assert.equal(allTime.series[0].label, '2026-10');
});

test('weekly and monthly summaries average only days with recorded meals', () => {
  const meals = [
    meal('2026-12-14', {kcal: 500}),
    meal('2026-12-17', {kcal: 700}),
    meal('2026-11-30', {kcal: 300}),
  ];
  const week = getNutritionWindowSummary(meals, 'week', '2026-12-18');
  const month = getNutritionWindowSummary(meals, 'month', '2026-12-18');
  const empty = getNutritionWindowSummary([], 'week', '2026-12-18');

  assert.equal(week.loggedDays, 2);
  assert.equal(week.calories, 1200);
  assert.equal(week.averageCaloriesPerLoggedDay, 600);
  assert.equal(week.dateCount, 5);
  assert.equal(month.loggedDays, 2);
  assert.equal(month.averageCaloriesPerLoggedDay, 600);
  assert.equal(empty.loggedDays, 0);
  assert.equal(empty.averageCaloriesPerLoggedDay, null);
});

test('macro trend averages only days with complete values instead of treating gaps as zero', () => {
  const meals = [
    meal('2026-12-17', {protein: 30}),
    meal('2026-12-17', {name: 'Second meal', protein: 20}),
    meal('2026-12-18', {name: 'Unknown protein', protein: undefined}),
  ];
  const result = getNutritionAnalytics(meals, '30d', '2026-12-18');
  const finalBucket = result.series[result.series.length - 1];

  assert.equal(finalBucket.protein, 50);
  assert.equal(finalBucket.proteinCompleteDays, 1);
  assert.equal(finalBucket.loggedDays, 2);
});

test('insights compare only recorded values and distinguish schedule-based day types', () => {
  const meals = [
    meal('2026-12-14', {kcal: 400, protein: 20}),
    meal('2026-12-15', {kcal: 405, protein: 20}),
    meal('2026-12-16', {kcal: 395, protein: 20}),
    meal('2026-12-17', {kcal: 402, protein: 20}),
    meal('2026-12-18', {kcal: 398, protein: 20}),
    meal('2026-12-18', {name: 'Unknown macro meal', kcal: 1, protein: undefined}),
  ];
  const targets = {
    default: {...DEFAULT_NUTRITION_TARGETS, protein: 100},
    training: {...DEFAULT_NUTRITION_TARGETS, protein: 100},
    rest: {...DEFAULT_NUTRITION_TARGETS, protein: 100},
  };
  const result = getNutritionAnalytics(
    meals,
    '7d',
    '2026-12-18',
    {'1': 'Push'},
    {},
    targets
  );

  assert.equal(result.summary.belowProteinTargetDays, 4);
  assert.ok(result.insights.some(text => text.includes('below the configured target')));
  assert.ok(result.insights.some(text => text.includes('relatively steady')));
  assert.ok(result.insights.some(text => text.includes('scheduled training days')));
});

test('workout comparison uses completed workout events and only logged nutrition dates', () => {
  const meals = [
    meal('2026-12-17', {kcal: 600, protein: 40}),
    meal('2026-12-18', {kcal: 400, protein: 25}),
  ];
  const result = getNutritionAnalytics(
    meals,
    '7d',
    '2026-12-18',
    {},
    {},
    undefined,
    [{id: 'workout:2026-12-17', kind: 'workout', date: '2026-12-17'}]
  );

  assert.deepEqual(result.summary.workoutComparison, {
    completedWorkoutDays: 1,
    otherLoggedDays: 1,
    completedWorkoutAverageCalories: 600,
    otherDayAverageCalories: 400,
    completedWorkoutAverageProtein: 40,
    otherDayAverageProtein: 25,
  });
  assert.ok(result.insights.some(text => text.includes('descriptive, not causal')));
});

test('saved meal search uses the user’s recorded food values and serving size', () => {
  const meals = [
    meal('2026-12-17', {name: 'Oats', servingQuantity: 2, kcal: 400, protein: 16}),
    meal('2026-12-18', {name: 'Toast', kcal: 180}),
    meal('2026-12-18', {name: 'Oats', servingQuantity: 1, kcal: 210, protein: 9}),
  ];
  const [food] = getRecentFoodEntries(meals, 'oa', 5);

  assert.equal(food.name, 'Oats');
  assert.deepEqual(food.perServing, {calories: 210, protein: 9, carbohydrates: 40, fat: 10, fiber: 5});
  assert.equal(mealPerServing(meals[0]).calories, 200);
  assert.equal(getRecentFoodEntries(meals, 'not found').length, 0);
});

test('meal edits preserve their historical date and deletion removes only the selected entry', () => {
  const meals = [
    meal('2026-12-17', {name: 'Old meal'}),
    meal('2026-12-18', {name: 'Current meal'}),
  ];
  const replacement = {name: 'Updated meal', kcal: 250, protein: 15};
  const edited = replaceMealAtIndex(meals, 0, replacement);
  const deleted = removeMealAtIndex(edited, 1);

  assert.equal(edited[0].name, 'Updated meal');
  assert.equal(edited[0].d, '2026-12-17');
  assert.equal(meals[0].name, 'Old meal');
  assert.deepEqual(deleted.map(item => item.name), ['Updated meal']);
  assert.equal(replaceMealAtIndex(meals, 4, replacement), null);
  assert.equal(removeMealAtIndex(meals, 4), null);
});
