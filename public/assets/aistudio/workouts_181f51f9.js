const TIERS = ['Beginner', 'Bronze', 'Silver', 'Gold', 'Platinum', 'Diamond'];

const finiteInputNumber = value => {
  if (typeof value === 'number') return Number.isFinite(value) ? value : null;
  if (typeof value !== 'string' || value.trim() === '') return null;
  const parsed = Number(value.trim());
  return Number.isFinite(parsed) ? parsed : null;
};

const validateWorkoutSetInput = (exercise, weightInput, repsInput) => {
  if (typeof exercise !== 'string' || exercise.trim() === '') {
    return {valid: false, error: 'Enter an exercise name.'};
  }

  const weight = finiteInputNumber(weightInput);
  if (weight === null) return {valid: false, error: 'Enter a finite weight in kg.'};
  if (weight < 0) return {valid: false, error: 'Weight cannot be negative. Use 0 for body-weight sets.'};

  const reps = finiteInputNumber(repsInput);
  if (reps === null || !Number.isSafeInteger(reps) || reps <= 0) {
    return {valid: false, error: 'Reps must be a positive whole number.'};
  }
  if (!Number.isFinite(weight * reps)) {
    return {valid: false, error: 'That weight and rep combination is too large to record.'};
  }

  return {
    valid: true,
    error: null,
    exercise: exercise.trim(),
    weight,
    reps,
  };
};

const personalRecords = sets => {
  const records = new Map();
  sets.forEach(set => {
    const key = set.ex.trim().toLowerCase();
    const previous = records.get(key);
    if (!previous || set.w > previous.w || (set.w === previous.w && set.r > previous.r)) records.set(key, set);
  });
  return [...records.values()].sort((a, b) => a.ex.localeCompare(b.ex));
};

const lastForExercise = (sets, exercise) => {
  if (!Array.isArray(sets) || typeof exercise !== 'string') return undefined;
  const target = exercise.trim().toLowerCase();
  for (let index = sets.length - 1; index >= 0; index--) {
    const set = sets[index];
    if (set && typeof set.ex === 'string' && set.ex.toLowerCase() === target) return set;
  }
  return undefined;
};

const rankForExercise = (exercise, sets, bodyWeight) => {
  if (typeof exercise !== 'string' || !Array.isArray(sets)) return null;
  const name = exercise.trim().toLowerCase();
  const multiplier = name.includes('bench') ? 1 : name.includes('squat') ? 1.4 : name.includes('deadlift') ? 1.7 : 0;
  const weight = typeof bodyWeight === 'string' && bodyWeight.trim() === ''
    ? NaN
    : Number(bodyWeight);
  if (!multiplier || !Number.isFinite(weight) || weight <= 0) return null;
  let best = 0;
  sets.forEach(set => {
    if (
      set &&
      typeof set.ex === 'string' &&
      set.ex.toLowerCase() === name &&
      Number.isFinite(set.w) &&
      Number.isFinite(set.r) &&
      set.w >= 0 &&
      set.r > 0
    ) {
      const estimate = set.w * (1 + set.r / 30);
      if (Number.isFinite(estimate)) best = Math.max(best, estimate);
    }
  });
  if (!best) return null;
  let tierIndex = 0;
  [.5, .75, 1, 1.25, 1.5].forEach(threshold => {
    if (best / weight >= threshold * multiplier) tierIndex++;
  });
  return `${TIERS[tierIndex]} · Est. 1RM ${Math.round(best)} kg`;
};

module.exports = {
  lastForExercise,
  personalRecords,
  rankForExercise,
  validateWorkoutSetInput,
};
