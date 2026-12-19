const {daysBetween} = require('./dates');
const {personalRecords} = require('./workouts');

const TRAINING_PERIODS = Object.freeze({
  '7d': 7,
  '30d': 30,
  '90d': 90,
  all: null,
});

const ESTIMATED_ONE_RM_MAX_REPS = 12;

const EXERCISE_MUSCLE_GROUPS = Object.freeze({
  benchpress: 'Chest',
  barbellbenchpress: 'Chest',
  dumbbellbenchpress: 'Chest',
  inclinebenchpress: 'Chest',
  squat: 'Quadriceps',
  backsquat: 'Quadriceps',
  frontsquat: 'Quadriceps',
  legpress: 'Quadriceps',
  lunge: 'Quadriceps',
  lunges: 'Quadriceps',
  deadlift: 'Posterior chain',
  conventionaldeadlift: 'Posterior chain',
  romaniandeadlift: 'Hamstrings',
  rdl: 'Hamstrings',
  pullup: 'Back',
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
});

const isValidDate = value => {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00.000Z`);
  return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
};

const normalizeExerciseName = value => typeof value === 'string'
  ? value.trim().toLowerCase().replace(/[^a-z0-9]/g, '')
  : '';

const isValidWorkoutSet = set => (
  set !== null &&
  typeof set === 'object' &&
  isValidDate(set.d) &&
  typeof set.ex === 'string' &&
  set.ex.trim().length > 0 &&
  typeof set.w === 'number' &&
  Number.isFinite(set.w) &&
  set.w >= 0 &&
  typeof set.r === 'number' &&
  Number.isFinite(set.r) &&
  set.r > 0 &&
  Number.isFinite(set.w * set.r)
);

const isDateInPeriod = (date, period, currentDate) => {
  if (
    !isValidDate(date) ||
    !isValidDate(currentDate) ||
    !Object.prototype.hasOwnProperty.call(TRAINING_PERIODS, period)
  ) return false;

  const ageInDays = daysBetween(date, currentDate);
  if (!Number.isInteger(ageInDays) || ageInDays < 0) return false;
  const periodLength = TRAINING_PERIODS[period];
  return periodLength === null || ageInDays < periodLength;
};

const validEntries = sets => (Array.isArray(sets) ? sets : [])
  .map((set, index) => ({set, index}))
  .filter(entry => isValidWorkoutSet(entry.set));

const entriesInPeriod = (sets, period, currentDate) => validEntries(sets)
  .filter(({set}) => isDateInPeriod(set.d, period, currentDate));

const chronologicalEntries = entries => [...entries].sort((a, b) =>
  a.set.d.localeCompare(b.set.d) || a.index - b.index
);

const addDays = (dateString, count) => {
  const date = new Date(`${dateString}T00:00:00.000Z`);
  date.setUTCDate(date.getUTCDate() + count);
  return date.toISOString().slice(0, 10);
};

const getPeriodBuckets = (period, entries, currentDate) => {
  if (!isValidDate(currentDate) || !Object.prototype.hasOwnProperty.call(TRAINING_PERIODS, period)) return [];
  const periodLength = TRAINING_PERIODS[period];

  if (periodLength === null) {
    if (!entries.length) return [];
    const firstDate = entries.reduce((earliest, {set}) => set.d < earliest ? set.d : earliest, currentDate);
    const firstMonth = firstDate.slice(0, 7);
    const lastMonth = currentDate.slice(0, 7);
    const buckets = [];
    let month = firstMonth;
    while (month <= lastMonth) {
      const monthStart = `${month}-01`;
      const nextMonth = new Date(`${monthStart}T00:00:00.000Z`);
      nextMonth.setUTCMonth(nextMonth.getUTCMonth() + 1);
      const monthEnd = addDays(nextMonth.toISOString().slice(0, 10), -1);
      buckets.push({
        label: month,
        startDate: monthStart < firstDate ? firstDate : monthStart,
        endDate: monthEnd > currentDate ? currentDate : monthEnd,
      });
      month = nextMonth.toISOString().slice(0, 7);
    }
    return buckets;
  }

  if (period === '7d') {
    return Array.from({length: periodLength}, (_, index) => {
      const date = addDays(currentDate, index - periodLength + 1);
      return {label: date.slice(5), startDate: date, endDate: date};
    });
  }

  const firstDate = addDays(currentDate, -periodLength + 1);
  const firstBucketLength = periodLength % 7 || 7;
  const buckets = [];
  let startDate = firstDate;
  let length = firstBucketLength;
  while (startDate <= currentDate) {
    const endDate = addDays(startDate, length - 1);
    buckets.push({
      label: startDate.slice(5),
      startDate,
      endDate: endDate > currentDate ? currentDate : endDate,
    });
    startDate = addDays(endDate, 1);
    length = 7;
  }
  return buckets;
};

const addFiniteVolume = (total, set) => {
  const volume = set.w * set.r;
  const nextTotal = total + volume;
  return Number.isFinite(nextTotal) ? nextTotal : total;
};

const getExternalLoadVolume = (sets, period = 'all', currentDate) =>
  entriesInPeriod(sets, period, currentDate)
    .reduce((total, {set}) => addFiniteVolume(total, set), 0);

const getTrainingDays = (sets, period = 'all', currentDate) => [...new Set(
  entriesInPeriod(sets, period, currentDate).map(({set}) => set.d)
)].sort();

const getTrainingDayCount = (sets, period = 'all', currentDate) =>
  getTrainingDays(sets, period, currentDate).length;

const getTrainingSeries = (sets, period = 'all', currentDate) => {
  const entries = entriesInPeriod(sets, period, currentDate);
  return getPeriodBuckets(period, entries, currentDate).map(bucket => {
    const bucketEntries = entries.filter(({set}) =>
      set.d >= bucket.startDate && set.d <= bucket.endDate
    );
    return {
      ...bucket,
      externalLoadVolume: bucketEntries.reduce((total, {set}) => addFiniteVolume(total, set), 0),
      trainingDayCount: new Set(bucketEntries.map(({set}) => set.d)).size,
    };
  });
};

const getWorkoutHistory = (sets, period = 'all', currentDate, exercise) => {
  const targetName = exercise === undefined || exercise === null
    ? null
    : normalizeExerciseName(exercise);
  return chronologicalEntries(entriesInPeriod(sets, period, currentDate)
    .filter(({set}) => targetName === null || normalizeExerciseName(set.ex) === targetName))
    .reverse()
    .map(({set}) => ({
      date: set.d,
      exercise: set.ex.trim(),
      weight: set.w,
      reps: set.r,
    }));
};

const getExerciseNames = (sets, currentDate) => {
  const namesByKey = new Map();
  chronologicalEntries(validEntries(sets))
    .filter(({set}) => isDateInPeriod(set.d, 'all', currentDate))
    .forEach(({set}) => {
      const key = normalizeExerciseName(set.ex);
      if (!namesByKey.has(key)) namesByKey.set(key, set.ex.trim());
    });
  return [...namesByKey.values()].sort((a, b) => a.localeCompare(b));
};

const getCompletedWorkoutDays = (xpEvents, period = 'all', currentDate) => {
  if (!Array.isArray(xpEvents)) return [];
  return [...new Set(xpEvents
    .filter(event =>
      event &&
      event.kind === 'workout' &&
      isDateInPeriod(event.date, period, currentDate)
    )
    .map(event => event.date)
  )].sort();
};

const getCompletedWorkoutCount = (xpEvents, period = 'all', currentDate) =>
  getCompletedWorkoutDays(xpEvents, period, currentDate).length;

const estimateOneRepMax = set => {
  if (
    set.w <= 0 ||
    set.r < 1 ||
    set.r > ESTIMATED_ONE_RM_MAX_REPS
  ) return null;
  const estimate = set.w * (1 + set.r / 30);
  return Number.isFinite(estimate) ? estimate : null;
};

const getExerciseProgression = (sets, exercise, period = 'all', currentDate) => {
  const targetName = normalizeExerciseName(exercise);
  const matchingEntries = chronologicalEntries(entriesInPeriod(sets, period, currentDate)
    .filter(({set}) => normalizeExerciseName(set.ex) === targetName));
  const performances = matchingEntries.map(({set}) => {
    const estimatedOneRepMax = estimateOneRepMax(set);
    return {
      date: set.d,
      weight: set.w,
      reps: set.r,
      estimatedOneRepMax,
      estimateMethod: estimatedOneRepMax === null ? null : 'Epley',
    };
  });
  const bestRecord = personalRecords(matchingEntries.map(({set}) => ({...set, ex: targetName})))[0] || null;
  const bestReps = performances.reduce((best, performance) => {
    if (
      !best ||
      performance.reps > best.reps ||
      (performance.reps === best.reps && performance.weight > best.weight)
    ) return performance;
    return best;
  }, null);
  const dailyEstimates = new Map();

  performances.forEach(performance => {
    if (performance.estimatedOneRepMax === null) return;
    const existing = dailyEstimates.get(performance.date);
    if (!existing || performance.estimatedOneRepMax > existing.estimatedOneRepMax) {
      dailyEstimates.set(performance.date, performance);
    }
  });

  return {
    exercise: matchingEntries.length ? matchingEntries[0].set.ex.trim() : (typeof exercise === 'string' ? exercise.trim() : ''),
    performances,
    bestWeight: bestRecord
      ? {date: bestRecord.d, weight: bestRecord.w, reps: bestRecord.r}
      : null,
    bestReps: bestReps
      ? {date: bestReps.date, weight: bestReps.weight, reps: bestReps.reps}
      : null,
    estimatedOneRepMaxTrend: [...dailyEstimates.values()].map(performance => ({
      date: performance.date,
      weight: performance.weight,
      reps: performance.reps,
      estimatedOneRepMax: performance.estimatedOneRepMax,
      method: 'Epley',
    })),
  };
};

const getPersonalRecordHistory = (sets, period = 'all', currentDate) => {
  const entries = chronologicalEntries(validEntries(sets));
  const bestByExercise = new Map();
  const milestones = [];

  entries.forEach(({set}) => {
    if (!isDateInPeriod(set.d, 'all', currentDate)) return;
    const key = normalizeExerciseName(set.ex);
    const previous = bestByExercise.get(key);
    if (!previous || set.w > previous.w || (set.w === previous.w && set.r > previous.r)) {
      bestByExercise.set(key, set);
      if (isDateInPeriod(set.d, period, currentDate)) {
        milestones.push({
          exercise: set.ex.trim(),
          date: set.d,
          weight: set.w,
          reps: set.r,
        });
      }
    }
  });

  return milestones;
};

const classifyMuscleGroup = exercise =>
  EXERCISE_MUSCLE_GROUPS[normalizeExerciseName(exercise)] || null;

const getMuscleGroupDistribution = (sets, period = 'all', currentDate) => {
  const groups = new Map();

  entriesInPeriod(sets, period, currentDate).forEach(({set}) => {
    const muscleGroup = classifyMuscleGroup(set.ex) || 'Unclassified';
    const group = groups.get(muscleGroup) || {muscleGroup, externalLoadVolume: 0, setCount: 0, trainingDays: new Set()};
    group.externalLoadVolume = addFiniteVolume(group.externalLoadVolume, set);
    group.setCount += 1;
    group.trainingDays.add(set.d);
    groups.set(muscleGroup, group);
  });

  return [...groups.values()]
    .map(group => ({
      muscleGroup: group.muscleGroup,
      externalLoadVolume: group.externalLoadVolume,
      setCount: group.setCount,
      trainingDayCount: group.trainingDays.size,
    }))
    .sort((a, b) =>
      (a.muscleGroup === 'Unclassified') - (b.muscleGroup === 'Unclassified') ||
      b.externalLoadVolume - a.externalLoadVolume ||
      a.muscleGroup.localeCompare(b.muscleGroup)
    );
};

module.exports = {
  ESTIMATED_ONE_RM_MAX_REPS,
  EXERCISE_MUSCLE_GROUPS,
  TRAINING_PERIODS,
  classifyMuscleGroup,
  getCompletedWorkoutCount,
  getCompletedWorkoutDays,
  getExerciseProgression,
  getExternalLoadVolume,
  getExerciseNames,
  getMuscleGroupDistribution,
  getPersonalRecordHistory,
  getTrainingDayCount,
  getTrainingDays,
  getTrainingSeries,
  getWorkoutHistory,
  isValidDate,
  isValidWorkoutSet,
  normalizeExerciseName,
};
