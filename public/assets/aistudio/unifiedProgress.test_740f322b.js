const assert = require('node:assert/strict');
const test = require('node:test');
const {getUnifiedProgressReports} = require('./unifiedProgress');

const set = (date, exercise, weight, reps) => ({d: date, ex: exercise, w: weight, r: reps});
const step = (date, steps, goalAtSync = 10000) => ({
  date,
  steps,
  goalAtSync,
  source: 'health-connect',
  syncedAt: `${date}T12:00:00.000Z`,
  rewardEligible: true,
});
const meal = (date, overrides = {}) => ({
  d: date,
  name: 'Logged meal',
  kcal: 500,
  protein: 25,
  carbohydrates: 50,
  fat: 10,
  ...overrides,
});
const workoutEvent = date => ({
  id: `workout:${date}`,
  kind: 'workout',
  date,
  points: 50,
  label: 'Workout',
});

test('unified reports compare matching elapsed weekly and monthly periods using recorded data', () => {
  const state = {
    sets: [
      set('2026-12-07', 'Bench press', 40, 10),
      set('2026-12-14', 'Bench press', 50, 10),
      set('2026-12-16', 'Squat', 80, 5),
      set('2026-12-20', 'Deadlift', 100, 5),
    ],
    stepDays: [
      step('2026-12-07', 6000),
      step('2026-12-14', 8000),
      step('2026-12-17', 10000),
      step('2026-12-20', 20000),
    ],
    meals: [
      meal('2026-12-07', {kcal: 400}),
      meal('2026-12-14', {kcal: 500}),
      meal('2026-12-17', {kcal: 700}),
      meal('2026-12-20', {kcal: 1000}),
    ],
    schedule: {'1': 'Push', '3': 'Pull', '5': 'Legs'},
    xpEvents: [
      workoutEvent('2026-12-07'),
      workoutEvent('2026-12-14'),
      workoutEvent('2026-12-16'),
      workoutEvent('2026-12-20'),
      {id: 'achievement:first-pr', kind: 'achievement', date: '2026-12-17', points: 10, label: 'First PR'},
    ],
  };
  const reports = getUnifiedProgressReports(state, '2026-12-18');

  assert.equal(reports.weekly.current.range.startDate, '2026-12-14');
  assert.equal(reports.weekly.current.range.endDate, '2026-12-18');
  assert.equal(reports.weekly.previous.range.startDate, '2026-12-07');
  assert.equal(reports.weekly.previous.range.endDate, '2026-12-11');
  assert.equal(reports.weekly.current.completedWorkouts, 2);
  assert.equal(reports.weekly.current.trainingDays, 2);
  assert.equal(reports.weekly.current.workoutVolume, 900);
  assert.equal(reports.weekly.current.plannedDays, 3);
  assert.equal(reports.weekly.current.completedScheduledDays, 2);
  assert.equal(reports.weekly.current.workoutConsistency, 67);
  assert.equal(reports.weekly.current.stepTrackedDays, 2);
  assert.equal(reports.weekly.current.averageSteps, 9000);
  assert.equal(reports.weekly.current.stepGoalRate, 50);
  assert.equal(reports.weekly.current.nutritionLoggedDays, 2);
  assert.equal(reports.weekly.current.nutritionLoggingRate, 40);
  assert.equal(reports.weekly.current.averageCaloriesPerLoggedDay, 600);
  assert.equal(reports.weekly.current.averageMacros.protein, 25);
  assert.equal(reports.weekly.current.xpEarned, 110);
  assert.equal(reports.weekly.current.achievementsUnlocked, 1);
  assert.equal(reports.weekly.comparisons.workouts.delta, 1);
  assert.equal(reports.weekly.comparisons.averageSteps.delta, 3000);
  assert.equal(reports.weekly.comparisons.stepGoalRate.delta, 50);
  assert.equal(reports.weekly.comparisons.nutritionLoggingRate.delta, 20);
  assert.equal(reports.weekly.comparisons.averageCarbohydrates.delta, 0);
  assert.equal(reports.weekly.comparisons.averageFat.delta, 0);
  assert.equal(reports.weekly.current.personalRecords.some(record =>
    record.exercise === 'Bench press' && record.date === '2026-12-14'
  ), true);
  assert.equal(reports.weekly.current.stepTotal, 18000);
  assert.equal(reports.monthly.current.range.startDate, '2026-12-01');
  assert.equal(reports.monthly.previous.range.startDate, '2026-11-01');
  assert.equal(reports.monthly.previous.range.endDate, '2026-11-18');
  assert.equal(reports.overall.totalXp, 160);
  assert.equal(reports.overall.achievementsUnlocked, 1);
  assert.ok(reports.weekly.insights.some(insight => insight.includes('personal record')));
});

test('monthly comparison clamps to the previous month length and excludes future activity', () => {
  const state = {
    sets: [set('2026-02-28', 'Squat', 80, 5), set('2026-03-31', 'Squat', 90, 5)],
    stepDays: [step('2026-02-28', 5000), step('2026-03-31', 9000)],
    meals: [meal('2026-02-28'), meal('2026-03-31')],
    schedule: {},
    xpEvents: [workoutEvent('2026-02-28'), workoutEvent('2026-03-31')],
  };
  const reports = getUnifiedProgressReports(state, '2026-03-31');

  assert.equal(reports.monthly.current.range.days, 31);
  assert.equal(reports.monthly.previous.range.startDate, '2026-02-01');
  assert.equal(reports.monthly.previous.range.endDate, '2026-02-28');
  assert.equal(reports.monthly.previous.range.days, 28);
  assert.equal(reports.monthly.current.trainingDays, 1);
  assert.equal(reports.monthly.previous.trainingDays, 1);
  assert.equal(reports.monthly.current.workoutVolume, 450);
  assert.equal(reports.monthly.comparisons.workoutVolume.delta, 50);
  assert.equal(reports.monthly.comparisons.averageSteps.delta, 4000);
});

test('a synced zero-step day remains a known zero in the combined report', () => {
  const reports = getUnifiedProgressReports({
    stepDays: [step('2026-12-18', 0)],
  }, '2026-12-18');

  assert.equal(reports.weekly.current.stepTrackedDays, 1);
  assert.equal(reports.weekly.current.stepTotal, 0);
  assert.equal(reports.weekly.current.averageSteps, 0);
  assert.equal(reports.weekly.current.stepGoalRate, 0);
});

test('missing and incomplete data stays unavailable instead of becoming zero', () => {
  const reports = getUnifiedProgressReports({
    sets: [],
    stepDays: [],
    meals: [meal('2026-12-18', {protein: undefined, carbohydrates: undefined, fat: undefined})],
    schedule: {},
    xpEvents: [],
  }, '2026-12-18');

  assert.equal(reports.weekly.current.workoutVolume, null);
  assert.equal(reports.weekly.current.averageSteps, null);
  assert.equal(reports.weekly.current.stepTotal, null);
  assert.equal(reports.weekly.current.averageCaloriesPerLoggedDay, 500);
  assert.equal(reports.weekly.current.averageMacros.protein, null);
  assert.equal(reports.weekly.current.completeMacroDays.protein, 0);
  assert.equal(reports.weekly.comparisons.averageSteps, null);
  assert.equal(reports.weekly.comparisons.averageProtein, null);
  assert.equal(reports.weekly.current.nutritionLoggedDays, 1);
});

test('empty data produces explicit zero counts and no fabricated comparisons or insights', () => {
  const reports = getUnifiedProgressReports({}, '2026-12-18');

  assert.equal(reports.weekly.current.completedWorkouts, 0);
  assert.equal(reports.weekly.current.trainingDays, 0);
  assert.equal(reports.weekly.current.workoutVolume, null);
  assert.equal(reports.weekly.current.stepTotal, null);
  assert.equal(reports.weekly.current.nutritionLoggedDays, 0);
  assert.equal(reports.weekly.current.totalCalories, null);
  assert.equal(reports.weekly.current.xpEarned, 0);
  assert.equal(reports.weekly.current.achievementsUnlocked, 0);
  assert.equal(Object.values(reports.weekly.comparisons).every(value => value === null), true);
  assert.match(reports.weekly.insights[0], /Log workouts, sync steps, or add meals/);
});

test('invalid report dates return unavailable data', () => {
  assert.equal(getUnifiedProgressReports({}, '2026-02-30'), null);
});
