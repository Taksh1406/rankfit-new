import test from 'node:test';
import assert from 'node:assert/strict';
import {
  addDays,
  createEmptyState,
  formatExerciseName,
  formatSetLoad,
  getNutritionAnalytics,
  getWeeklyWorkoutCount,
  getWorkoutStreaks,
  getXpProgress,
  lastForExercise,
  normalizeExerciseName,
  normalizeMealInput,
  normalizeState,
  parseQuickCommand,
  personalRecords,
  rankInfoForExercise,
  refreshChallenges,
  validateWorkoutSetInput,
  weekStartForDate,
} from './rankfitLogic';

test('normalizes exercise names consistently across PRs, last set, and strength rank', () => {
  const sets = [
    {id: '1', d: '2026-12-10', ex: '  Bench Press ', w: 60, r: 8},
    {id: '2', d: '2026-12-14', ex: 'bench-press', w: 70, r: 8},
  ];
  assert.equal(normalizeExerciseName(' Bench-Press '), 'benchpress');
  assert.equal(personalRecords(sets).length, 1);
  assert.equal(lastForExercise(sets, 'BENCH PRESS')?.w, 70);
  const rank = rankInfoForExercise('Bench Press', sets, 70);
  assert.ok(rank);
  assert.equal(rank.tier, 'Platinum');
  assert.equal(rank.nextTier, 'Diamond');
});

test('validates workout set inputs and rejects overflow or fractional reps', () => {
  assert.equal(validateWorkoutSetInput('Pull Up', '0', '10').valid, true);
  assert.equal(validateWorkoutSetInput('Bench Press', '-5', '8').valid, false);
  assert.equal(validateWorkoutSetInput('Bench Press', '60', '2.5').valid, false);
  assert.equal(validateWorkoutSetInput('Bench Press', 1e308, 2).valid, false);
  assert.equal(validateWorkoutSetInput('  ', 60, 8).valid, false);
});

test('normalizes meal input and keeps missing macros independent from protein stats', () => {
  const valid = normalizeMealInput({name: ' Oats ', calories: 200, servings: 1.5, protein: 10});
  assert.equal(valid.valid, true);
  if (valid.valid) {
    assert.equal(valid.meal.kcal, 300);
    assert.equal(valid.meal.protein, 15);
    assert.equal(valid.meal.fat, undefined);
  }
  const analytics = getNutritionAnalytics(
    [{id: 'm1', d: '2026-12-18', name: 'Chicken', kcal: 400, protein: 42}],
    '7d',
    '2026-12-18',
    {},
    {},
    createEmptyState().nutritionTargets,
    []
  );
  // Missing fat/carbs must NOT hide complete protein days!
  assert.equal(analytics.summary.avgProtein, 42);
  assert.equal(analytics.summary.proteinCompleteDays, 1);
  assert.equal(analytics.summary.allMacroCompleteDays, 0);
});

test('refreshes and clears expired challenges even when only bodyweight sets exist', () => {
  const base = createEmptyState();
  const state = {
    ...base,
    challengeFrequency: 7 as const,
    challengeStartDate: '2026-12-01',
    challengeCycle: 1,
    challenges: [{id: '1:2026-12-01:benchpress', ex: 'Bench Press', weight: 65, reps: 8, startDate: '2026-12-01'}],
    sets: [{id: 's1', d: '2026-12-10', ex: 'Pull Up', w: 0, r: 10}],
  };
  const refreshed = refreshChallenges(state, '2026-12-18');
  assert.equal(refreshed.challenges.length, 0);
  assert.equal(refreshed.challengeCycle, 2);
});

test('deduplicates weekly workout counts and filters invalid/future XP events', () => {
  const events = [
    {id: 'workout:2026-12-14', kind: 'workout', date: '2026-12-14', points: 50, label: 'Push'},
    {id: 'workout:dup:2026-12-14', kind: 'workout', date: '2026-12-14', points: 50, label: 'Dup'},
    {id: 'bad', kind: 'other', date: '2026-12-14', points: -100, label: 'Bad'},
    {id: 'future', kind: 'workout', date: '2026-12-25', points: 50, label: 'Future'},
  ];
  assert.equal(getWeeklyWorkoutCount(events, weekStartForDate('2026-12-18'), '2026-12-18'), 1);
  assert.equal(getXpProgress(events, '2026-12-18').totalXp, 100);
});

test('parses instant-log quick commands and validates meal calories', () => {
  assert.deepEqual(parseQuickCommand('log bench press 65 kg 8 reps'), {
    action: 'log_set',
    exercise: 'Bench Press',
    weight: 65,
    reps: 8,
  });
  assert.deepEqual(parseQuickCommand('squat 100x5'), {
    action: 'log_set',
    exercise: 'Squat',
    weight: 100,
    reps: 5,
  });
  assert.deepEqual(parseQuickCommand('last deadlift'), {
    action: 'last_set',
    exercise: 'deadlift',
  });
  assert.deepEqual(parseQuickCommand('ate greek yogurt 180 kcal'), {
    action: 'log_meal',
    meal: 'greek yogurt',
    kcal: 180,
  });
  assert.equal(parseQuickCommand('ate apple').action, 'error');
  assert.equal(parseQuickCommand('log meal salad 0 kcal').action, 'error');
  assert.equal(formatExerciseName('romanian deadlift'), 'Romanian Deadlift');
  assert.equal(formatExerciseName('RDL'), 'RDL');
  assert.equal(formatSetLoad(0), 'BW');
  assert.equal(formatSetLoad(70), '70 kg');
});

test('storage normalization drops overflowing sets and assigns legacy IDs', () => {
  const normalized = normalizeState({
    sets: [
      {d: '2026-12-18', ex: 'Squat', w: 80, r: 5},
      {d: '2026-12-18', ex: 'Bad', w: 1e308, r: 2},
      {d: '2026-12-18', ex: 'Frac', w: 50, r: 2.5},
    ],
  });
  assert.equal(normalized.sets.length, 1);
  assert.ok(normalized.sets[0].id.startsWith('legacy-set-'));
  assert.equal(addDays('2026-12-31', 1), '2027-01-01');
});

test('normalizeState automatically strips legacy demo data while keeping real entries', () => {
  const onlyDemo = normalizeState({
    p: {name: 'Alex', sex: 'm', age: '26', h: '178', w: '74', act: 1.55, goal: 0, maintenanceEstimateEnabled: true},
    sets: [{id: 'seed-s1', d: '2026-12-10', ex: 'Bench Press', w: 62.5, r: 8}],
    meals: [{id: 'seed-m1', d: '2026-12-10', name: 'Protein Oats', kcal: 420}],
    stepDays: [{date: '2026-12-10', steps: 8420, goalAtSync: 10000, source: 'sample', syncedAt: '2026-12-10T20:00:00.000Z', rewardEligible: true}],
    xpEvents: [{id: 'workout:2026-12-10', kind: 'workout', date: '2026-12-10', points: 50, label: 'Push'}],
    challenges: [{id: '1:2026-12-10:benchpress', ex: 'Bench Press', weight: 65, reps: 8, startDate: '2026-12-10'}],
    challengeCycle: 1,
    challengeStartDate: '2026-12-10',
  });
  assert.equal(onlyDemo.sets.length, 0);
  assert.equal(onlyDemo.meals.length, 0);
  assert.equal(onlyDemo.stepDays.length, 0);
  assert.equal(onlyDemo.xpEvents.length, 0);
  assert.equal(onlyDemo.challenges.length, 0);
  assert.equal(onlyDemo.p.name, '');
  assert.equal(onlyDemo.p.age, '');

  const mixed = normalizeState({
    p: {name: 'Taksh', sex: 'm', age: '22', h: '175', w: '70', act: 1.55, goal: 0, maintenanceEstimateEnabled: false},
    sets: [
      {id: 'seed-s1', d: '2026-12-10', ex: 'Bench Press', w: 62.5, r: 8},
      {id: 'set-real-1', d: '2026-12-18', ex: 'Squat', w: 100, r: 5},
    ],
    meals: [
      {id: 'seed-m1', d: '2026-12-10', name: 'Protein Oats', kcal: 420},
      {id: 'meal-real-1', d: '2026-12-18', name: 'Eggs', kcal: 300},
    ],
    stepDays: [
      {date: '2026-12-10', steps: 8420, goalAtSync: 10000, source: 'sample', syncedAt: '2026-12-10T20:00:00.000Z', rewardEligible: true},
      {date: '2026-12-18', steps: 5000, goalAtSync: 10000, source: 'health-connect', syncedAt: '2026-12-18T12:00:00.000Z', rewardEligible: true},
    ],
  });
  assert.equal(mixed.sets.length, 1);
  assert.equal(mixed.sets[0].id, 'set-real-1');
  assert.equal(mixed.meals.length, 1);
  assert.equal(mixed.meals[0].id, 'meal-real-1');
  assert.equal(mixed.stepDays.length, 1);
  assert.equal(mixed.stepDays[0].source, 'health-connect');
  assert.equal(mixed.p.name, 'Taksh');
});

test('rankInfoForExercise excludes sets over 12 reps and excludes lift variants', () => {
  const highRepOnly = [{id: 's1', d: '2026-12-18', ex: 'Bench Press', w: 60, r: 30}];
  assert.equal(rankInfoForExercise('Bench Press', highRepOnly, 70), null);
  const at12Set = {id: 's2', d: '2026-12-18', ex: 'Bench Press', w: 60, r: 12};
  const at12 = rankInfoForExercise('Bench Press', [at12Set], 70);
  const combined = rankInfoForExercise('Bench Press', [...highRepOnly, at12Set], 70);
  assert.ok(at12 && combined);
  assert.equal(combined.estimated1Rm, at12.estimated1Rm);
  assert.equal(
    rankInfoForExercise('Romanian Deadlift', [{id: 's3', d: '2026-12-18', ex: 'Romanian Deadlift', w: 100, r: 8}], 70),
    null
  );
  assert.equal(
    rankInfoForExercise('Incline Bench Press', [{id: 's4', d: '2026-12-18', ex: 'Incline Bench Press', w: 80, r: 6}], 70),
    null
  );
});

test('getWorkoutStreaks skips unfinished scheduled today and normalizeState deduplicates xpEvents', () => {
  // 2026-12-18 is Friday (weekday 5); assume Mon/Wed/Fri schedule
  const streaks = getWorkoutStreaks(
    [
      {id: 'workout:2026-12-16', kind: 'workout', date: '2026-12-16', points: 50, label: 'Wed'},
      {id: 'workout:2026-12-14', kind: 'workout', date: '2026-12-14', points: 50, label: 'Mon'},
    ],
    {'1': 'Push', '3': 'Pull', '5': 'Legs'},
    '2026-12-18'
  );
  assert.equal(streaks.current, 2);

  const normalized = normalizeState({
    xpEvents: [
      {id: 'dup-1', kind: 'workout', date: '2026-12-16', points: 50, label: 'First'},
      {id: 'dup-1', kind: 'workout', date: '2026-12-16', points: 50, label: 'Duplicate'},
    ],
  });
  assert.equal(normalized.xpEvents.length, 1);
});
