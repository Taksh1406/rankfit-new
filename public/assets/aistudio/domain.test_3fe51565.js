const assert = require('node:assert/strict');
const test = require('node:test');
const {
  getCompletedScheduledWorkoutCount,
  getScheduledDays,
  getWeeklyWorkoutCount,
  hasXpEvent,
} = require('./analytics');
const {awardCompletedChallengeXp, refreshChallenges} = require('./challenges');
const {dateForWeekday, daysBetween, shiftMonth, startOfWeek} = require('./dates');
const {
  caloriesForDate,
  estimateMaintenanceCalories,
  isAdultProfile,
  isMinorProfile,
  normalizeMealCalories,
} = require('./nutrition');
const {XP_PER_LEVEL, awardWorkoutXp, getXpProgress} = require('./progression');
const {
  lastForExercise,
  personalRecords,
  rankForExercise,
  validateWorkoutSetInput,
} = require('./workouts');

test('date helpers retain ISO weekday and day-difference behavior', () => {
  assert.equal(daysBetween('2026-12-10', '2026-12-18'), 8);
  assert.equal(dateForWeekday('2026-12-14', 0), '2026-12-20');
  assert.equal(dateForWeekday('2026-12-14', 4), '2026-12-17');
  assert.equal(startOfWeek(new Date('2026-12-17T12:00:00')), '2026-12-14');
  assert.equal(shiftMonth('2026-12-01', 1), '2027-01-01');
  assert.equal(shiftMonth('2027-01-01', -1), '2026-12-01');
  assert.equal(shiftMonth('2024-02-01', 1), '2024-03-01');
  assert.equal(shiftMonth('invalid', 1), null);
});

test('workout helpers keep the strongest PR, latest match, and existing rank formula', () => {
  const sets = [
    {d: '2026-12-10', ex: ' Bench Press ', w: 60, r: 8},
    {d: '2026-12-11', ex: 'bench press', w: 60, r: 10},
    {d: '2026-12-12', ex: 'Squat', w: 80, r: 5},
  ];

  assert.equal(personalRecords(sets).length, 2);
  assert.equal(personalRecords(sets)[0].r, 10);
  assert.equal(lastForExercise(sets, 'BENCH PRESS').d, '2026-12-11');
  assert.equal(rankForExercise('Bench Press', sets, 60), 'Platinum · Est. 1RM 80 kg');
  assert.equal(rankForExercise('Overhead Press', sets, 60), null);
  assert.equal(lastForExercise(null, 'Bench Press'), undefined);
  assert.equal(rankForExercise('Bench Press', sets, 'Infinity'), null);
});

test('workout inputs reject non-finite, empty, negative and invalid repetition values', () => {
  for (const invalid of [NaN, Infinity, -Infinity, 'NaN', 'Infinity', '-Infinity', '']) {
    assert.equal(validateWorkoutSetInput('Bench Press', invalid, 8).valid, false);
    assert.equal(validateWorkoutSetInput('Bench Press', 60, invalid).valid, false);
  }
  assert.equal(validateWorkoutSetInput('Bench Press', -1, 8).valid, false);
  assert.equal(validateWorkoutSetInput('Bench Press', 60, 0).valid, false);
  assert.equal(validateWorkoutSetInput('Bench Press', 60, 2.5).valid, false);
  assert.equal(validateWorkoutSetInput('  ', 60, 8).valid, false);
});

test('workout input validation preserves zero weight and accepts finite decimals', () => {
  assert.deepEqual(validateWorkoutSetInput(' Bench Press ', '0', '8'), {
    valid: true,
    error: null,
    exercise: 'Bench Press',
    weight: 0,
    reps: 8,
  });
  assert.equal(validateWorkoutSetInput('Bench Press', '60.5', '8').weight, 60.5);
  assert.equal(validateWorkoutSetInput('Bench Press', 1e308, 1).valid, true);
  assert.equal(validateWorkoutSetInput('Bench Press', 1e308, 2).valid, false);
});

test('maintenance estimates are adult-only and ignore stored goal adjustments', () => {
  const profile = {sex: 'f', age: '28', h: '168', w: '63', act: 1.375, goal: -500};
  const meals = [
    {d: '2026-12-18', name: 'Breakfast', kcal: 400},
    {d: '2026-12-17', name: 'Dinner', kcal: 700},
  ];

  assert.equal(estimateMaintenanceCalories(profile), 1896);
  assert.equal(estimateMaintenanceCalories({...profile, age: '18'}), 1965);
  assert.equal(estimateMaintenanceCalories({...profile, age: '17'}), null);
  assert.equal(estimateMaintenanceCalories({...profile, age: ''}), null);
  assert.equal(estimateMaintenanceCalories({...profile, w: 'Infinity'}), null);
  assert.equal(estimateMaintenanceCalories({...profile, sex: 'x'}), null);
  assert.equal(estimateMaintenanceCalories({...profile, act: 5}), null);
  assert.equal(isAdultProfile(profile), true);
  assert.equal(isMinorProfile({...profile, age: '17'}), true);
  assert.equal(caloriesForDate(meals, '2026-12-18'), 400);
  assert.equal(estimateMaintenanceCalories({}), null);
});

test('meal calorie inputs must be finite and positive without an arbitrary cap', () => {
  assert.equal(normalizeMealCalories(NaN), null);
  assert.equal(normalizeMealCalories(Infinity), null);
  assert.equal(normalizeMealCalories('NaN'), null);
  assert.equal(normalizeMealCalories('Infinity'), null);
  assert.equal(normalizeMealCalories(true), null);
  assert.equal(normalizeMealCalories(0), null);
  assert.equal(normalizeMealCalories(-1), null);
  assert.equal(normalizeMealCalories(0.2), 0.2);
  assert.equal(normalizeMealCalories(520.4), 520.4);
  assert.equal(normalizeMealCalories(1000000), 1000000);
});

test('workout XP remains idempotent and historical calorie XP remains counted', () => {
  const date = '2026-12-18';
  const historicalCalorieEvent = {id: `calories:${date}`, kind: 'calories', points: 25};
  const withWorkout = awardWorkoutXp({xpEvents: [historicalCalorieEvent]}, date, 'Push');

  assert.equal(awardWorkoutXp(withWorkout, date, 'Push'), withWorkout);
  assert.deepEqual(getXpProgress([historicalCalorieEvent, {points: 50}]), {
    totalXp: 75,
    level: 1,
    levelProgress: 75,
  });
  assert.equal(XP_PER_LEVEL, 250);
});

test('challenge refresh and completion preserve cycle and reward behavior', () => {
  const date = '2026-12-18';
  const state = {
    sets: [{d: date, ex: 'Bench Press', w: 60, r: 8}],
    challengeFrequency: 14,
    challengeStartDate: null,
    challengeCycle: 0,
    challenges: [],
    xpEvents: [],
  };
  const refreshed = refreshChallenges(state, date);
  const completed = awardCompletedChallengeXp({
    ...refreshed,
    sets: [...refreshed.sets, {
      d: date,
      ex: 'bench press',
      w: refreshed.challenges[0].weight,
      r: refreshed.challenges[0].reps,
    }],
  }, date);
  const repeated = awardCompletedChallengeXp(completed, date);

  assert.equal(refreshed.challengeCycle, 1);
  assert.equal(refreshed.challenges[0].weight, 61.5);
  assert.equal(completed.xpEvents[0].points, 100);
  assert.equal(repeated, completed);
});

test('analytics helpers count only matching current-week and scheduled events', () => {
  const schedule = {'1': 'Push', '4': 'Pull'};
  const events = [
    {id: 'workout:2026-12-14', kind: 'workout', date: '2026-12-14'},
    {id: 'workout:2026-12-17', kind: 'workout', date: '2026-12-17'},
    {id: 'workout:2026-12-20', kind: 'workout', date: '2026-12-20'},
    {id: 'calories:2026-12-17', kind: 'calories', date: '2026-12-17'},
  ];
  const days = getScheduledDays(schedule);

  assert.deepEqual(days, [1, 4]);
  assert.equal(getWeeklyWorkoutCount(events, '2026-12-14', '2026-12-18'), 2);
  assert.equal(getCompletedScheduledWorkoutCount(days, events, '2026-12-14'), 2);
  assert.equal(hasXpEvent(events, 'calories:2026-12-17'), true);
});
