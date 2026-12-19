const assert = require('node:assert/strict');
const test = require('node:test');
const {
  ESTIMATED_ONE_RM_MAX_REPS,
  classifyMuscleGroup,
  getCompletedWorkoutCount,
  getExerciseNames,
  getExerciseProgression,
  getExternalLoadVolume,
  getMuscleGroupDistribution,
  getPersonalRecordHistory,
  getTrainingDayCount,
  getTrainingDays,
  getTrainingSeries,
  getWorkoutHistory,
  isValidWorkoutSet,
} = require('./trainingAnalytics');

const asOfDate = '2026-12-18';

test('external-load volume sums only valid sets within the selected period', () => {
  const sets = [
    {d: '2026-12-18', ex: 'Bench Press', w: 60, r: 8},
    {d: '2026-12-12', ex: 'Squat', w: 80, r: 5},
    {d: '2026-12-11', ex: 'Deadlift', w: 100, r: 3},
    {d: '2026-09-20', ex: 'Row', w: 10, r: 2},
    {d: '2026-09-19', ex: 'Row', w: 200, r: 1},
    {d: '2026-12-19', ex: 'Bench Press', w: 100, r: 1},
    {d: '2026-02-30', ex: 'Bench Press', w: 100, r: 1},
    {d: '2026-12-18', ex: 'Bench Press', w: Infinity, r: 2},
    {d: '2026-12-18', ex: 'Bench Press', w: 50, r: NaN},
    {d: '2026-12-18', ex: 'Bench Press', w: -1, r: 5},
    {d: '2026-12-18', ex: 'Bench Press', w: 50, r: 0},
    {d: '2026-12-18', ex: 'Bench Press', w: '50', r: 5},
    {d: '2026-12-18', ex: '', w: 50, r: 5},
  ];

  assert.equal(getExternalLoadVolume(sets, '7d', asOfDate), 880);
  assert.equal(getExternalLoadVolume(sets, '30d', asOfDate), 1180);
  assert.equal(getExternalLoadVolume(sets, '90d', asOfDate), 1200);
  assert.equal(getExternalLoadVolume(sets, 'all', asOfDate), 1400);
  assert.equal(getExternalLoadVolume([], 'all', asOfDate), 0);
  assert.equal(getExternalLoadVolume(null, 'all', asOfDate), 0);
  assert.equal(getExternalLoadVolume(sets, 'unknown', asOfDate), 0);
  assert.equal(isValidWorkoutSet({d: '2026-12-18', ex: 'Squat', w: 1e308, r: 2}), false);
});

test('training frequency counts distinct set-record days, separately from completed-workout events', () => {
  const sets = [
    {d: '2026-12-18', ex: 'Bench Press', w: 60, r: 8},
    {d: '2026-12-18', ex: 'Squat', w: 80, r: 5},
    {d: '2026-12-12', ex: 'Deadlift', w: 100, r: 3},
    {d: '2026-12-11', ex: 'Bench Press', w: 50, r: 8},
    {d: '2026-09-20', ex: 'Row', w: 10, r: 2},
    {d: '2026-09-19', ex: 'Row', w: 10, r: 2},
    {d: '2026-12-19', ex: 'Bench Press', w: 70, r: 8},
    {d: '2026-12-18', ex: 'Bench Press', w: Infinity, r: 8},
  ];
  const xpEvents = [
    {kind: 'workout', date: '2026-12-18'},
    {kind: 'workout', date: '2026-12-18'},
    {kind: 'workout', date: '2026-12-12'},
    {kind: 'workout', date: '2026-09-20'},
    {kind: 'workout', date: '2026-09-19'},
    {kind: 'challenge', date: '2026-12-18'},
    {kind: 'workout', date: '2026-12-19'},
  ];

  assert.deepEqual(getTrainingDays(sets, '7d', asOfDate), ['2026-12-12', '2026-12-18']);
  assert.equal(getTrainingDayCount(sets, '7d', asOfDate), 2);
  assert.equal(getTrainingDayCount(sets, '30d', asOfDate), 3);
  assert.equal(getTrainingDayCount(sets, '90d', asOfDate), 4);
  assert.equal(getTrainingDayCount(sets, 'all', asOfDate), 5);
  assert.equal(getCompletedWorkoutCount(xpEvents, '7d', asOfDate), 2);
  assert.equal(getCompletedWorkoutCount(xpEvents, '30d', asOfDate), 2);
  assert.equal(getCompletedWorkoutCount(xpEvents, '90d', asOfDate), 3);
  assert.equal(getCompletedWorkoutCount(xpEvents, 'all', asOfDate), 4);
  assert.equal(getCompletedWorkoutCount(null, 'all', asOfDate), 0);
  assert.equal(getCompletedWorkoutCount(xpEvents, '7d', 'not-a-date'), 0);
});

test('training chart series aggregate dates into complete rolling buckets', () => {
  const sets = [
    {d: '2026-12-18', ex: 'Bench Press', w: 60, r: 8},
    {d: '2026-12-12', ex: 'Squat', w: 80, r: 5},
    {d: '2026-12-11', ex: 'Deadlift', w: 100, r: 3},
    {d: '2026-09-20', ex: 'Row', w: 10, r: 2},
    {d: '2026-09-19', ex: 'Row', w: 200, r: 1},
  ];

  assert.equal(getTrainingSeries(sets, '7d', asOfDate).length, 7);
  const monthSeries = getTrainingSeries(sets, '30d', asOfDate);
  assert.equal(monthSeries.length, 5);
  assert.equal(monthSeries.reduce((sum, bucket) => sum + bucket.externalLoadVolume, 0), 1180);
  assert.equal(monthSeries.reduce((sum, bucket) => sum + bucket.trainingDayCount, 0), 3);
  const quarterSeries = getTrainingSeries(sets, '90d', asOfDate);
  assert.equal(quarterSeries.length, 13);
  assert.equal(quarterSeries.reduce((sum, bucket) => sum + bucket.externalLoadVolume, 0), 1200);
  assert.deepEqual(getTrainingSeries(sets, '7d', 'not-a-date'), []);
  const allTimeSeries = getTrainingSeries(sets, 'all', asOfDate);
  assert.deepEqual(allTimeSeries.map(bucket => bucket.label), [
    '2026-09',
    '2026-10',
    '2026-11',
    '2026-12',
  ]);
  assert.equal(allTimeSeries.reduce((sum, bucket) => sum + bucket.externalLoadVolume, 0), 1400);
  assert.deepEqual(getTrainingSeries([], 'all', asOfDate), []);
});

test('exercise progression tracks performance, best weight/reps, and labeled Epley estimates', () => {
  const sets = [
    {d: '2026-12-11', ex: 'Bench Press', w: 60, r: 8},
    {d: '2026-12-18', ex: 'bench-press', w: 70, r: 5},
    {d: '2026-12-12', ex: 'Bench Press', w: 62, r: 12},
    {d: '2026-12-18', ex: 'Bench Press', w: 62, r: 15},
    {d: '2026-12-19', ex: 'Bench Press', w: 90, r: 5},
    {d: '2026-12-18', ex: 'Squat', w: 100, r: 5},
  ];
  const progression = getExerciseProgression(sets, ' BENCH PRESS ', 'all', asOfDate);

  assert.equal(ESTIMATED_ONE_RM_MAX_REPS, 12);
  assert.deepEqual(progression.performances.map(({date, weight, reps}) => [date, weight, reps]), [
    ['2026-12-11', 60, 8],
    ['2026-12-12', 62, 12],
    ['2026-12-18', 70, 5],
    ['2026-12-18', 62, 15],
  ]);
  assert.deepEqual(progression.bestWeight, {date: '2026-12-18', weight: 70, reps: 5});
  assert.deepEqual(progression.bestReps, {date: '2026-12-18', weight: 62, reps: 15});
  assert.deepEqual(progression.estimatedOneRepMaxTrend.map(point => ({
    date: point.date,
    estimatedOneRepMax: point.estimatedOneRepMax,
    method: point.method,
  })), [
    {date: '2026-12-11', estimatedOneRepMax: 76, method: 'Epley'},
    {date: '2026-12-12', estimatedOneRepMax: 86.8, method: 'Epley'},
    {date: '2026-12-18', estimatedOneRepMax: 81.66666666666667, method: 'Epley'},
  ]);

  const recent = getExerciseProgression(sets, 'Bench Press', '7d', asOfDate);
  assert.deepEqual(recent.performances.map(({date}) => date), ['2026-12-12', '2026-12-18', '2026-12-18']);
  assert.equal(recent.estimatedOneRepMaxTrend.length, 2);
  assert.equal(getExerciseProgression([], 'Bench Press', 'all', asOfDate).bestWeight, null);
});

test('personal-record history preserves true prior records and orders same-day milestones by log order', () => {
  const sets = [
    {d: '2026-12-18', ex: 'Bench Press', w: 80, r: 2},
    {d: '2026-12-01', ex: 'bench press', w: 80, r: 5},
    {d: '2026-12-18', ex: 'bench-press', w: 80, r: 6},
    {d: '2026-12-18', ex: 'Bench Press', w: 80, r: 6},
    {d: '2026-12-18', ex: 'Bench Press', w: 85, r: 2},
    {d: '2026-12-17', ex: 'Squat', w: 100, r: 5},
    {d: '2026-12-18', ex: 'Squat', w: 100, r: 6},
  ];
  const history = getPersonalRecordHistory(sets, 'all', asOfDate);

  assert.deepEqual(history, [
    {exercise: 'bench press', date: '2026-12-01', weight: 80, reps: 5},
    {exercise: 'Squat', date: '2026-12-17', weight: 100, reps: 5},
    {exercise: 'bench-press', date: '2026-12-18', weight: 80, reps: 6},
    {exercise: 'Bench Press', date: '2026-12-18', weight: 85, reps: 2},
    {exercise: 'Squat', date: '2026-12-18', weight: 100, reps: 6},
  ]);
  assert.deepEqual(
    getPersonalRecordHistory(sets, '7d', asOfDate).map(({date, exercise}) => [date, exercise]),
    [
      ['2026-12-17', 'Squat'],
      ['2026-12-18', 'bench-press'],
      ['2026-12-18', 'Bench Press'],
      ['2026-12-18', 'Squat'],
    ]
  );
  assert.deepEqual(getPersonalRecordHistory(null, 'all', asOfDate), []);
});

test('workout history is newest-first and supports exercise-specific records', () => {
  const sets = [
    {d: '2026-12-17', ex: 'Bench Press', w: 60, r: 8},
    {d: '2026-12-18', ex: 'Squat', w: 80, r: 5},
    {d: '2026-12-18', ex: 'Bench Press', w: 62, r: 8},
    {d: '2026-12-19', ex: 'Deadlift', w: 100, r: 3},
    {d: '2026-12-18', ex: 'Bench Press', w: Infinity, r: 8},
  ];

  assert.deepEqual(getWorkoutHistory(sets, 'all', asOfDate), [
    {date: '2026-12-18', exercise: 'Bench Press', weight: 62, reps: 8},
    {date: '2026-12-18', exercise: 'Squat', weight: 80, reps: 5},
    {date: '2026-12-17', exercise: 'Bench Press', weight: 60, reps: 8},
  ]);
  assert.deepEqual(getWorkoutHistory(sets, 'all', asOfDate, 'bench-press').map(({weight}) => weight), [62, 60]);
  assert.deepEqual(getExerciseNames(sets, asOfDate), ['Bench Press', 'Squat']);
  assert.deepEqual(getWorkoutHistory(null, 'all', asOfDate), []);
});

test('exercise classification maps known aliases and leaves unknown names unclassified', () => {
  assert.equal(classifyMuscleGroup('  Barbell Bench-Press '), 'Chest');
  assert.equal(classifyMuscleGroup('pull-up'), 'Back');
  assert.equal(classifyMuscleGroup('RDL'), 'Hamstrings');
  assert.equal(classifyMuscleGroup('single-arm cable fly'), null);
  assert.equal(classifyMuscleGroup(null), null);
});

test('muscle-group distribution reports external-load volume and keeps unknown work separate', () => {
  const sets = [
    {d: '2026-12-18', ex: 'Bench Press', w: 60, r: 8},
    {d: '2026-12-18', ex: 'Barbell Bench Press', w: 50, r: 10},
    {d: '2026-12-12', ex: 'Pull Up', w: 0, r: 5},
    {d: '2026-12-12', ex: 'Custom machine movement', w: 20, r: 5},
    {d: '2026-12-12', ex: 'Squat', w: 80, r: 5},
  ];

  assert.deepEqual(getMuscleGroupDistribution(sets, '7d', asOfDate), [
    {muscleGroup: 'Chest', externalLoadVolume: 980, setCount: 2, trainingDayCount: 1},
    {muscleGroup: 'Quadriceps', externalLoadVolume: 400, setCount: 1, trainingDayCount: 1},
    {muscleGroup: 'Back', externalLoadVolume: 0, setCount: 1, trainingDayCount: 1},
    {muscleGroup: 'Unclassified', externalLoadVolume: 100, setCount: 1, trainingDayCount: 1},
  ]);
  assert.deepEqual(getMuscleGroupDistribution([], 'all', asOfDate), []);
});
