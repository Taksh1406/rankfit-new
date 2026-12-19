import {useEffect, useRef, useState} from 'react';
import rankfitStorage from '../storage/asyncStorage';
const {DEFAULT_STATE} = require('../storage/rankfitStorage');
const {today} = require('../utils/dates');
const {refreshAchievements} = require('../utils/achievements');
const {awardCompletedChallengeXp, refreshChallenges} = require('../utils/challenges');
const {
  NUTRITION_GOALS,
  NUTRITION_TARGET_FIELDS,
  isValidDate,
  normalizeMealInput,
  removeMealAtIndex,
  replaceMealAtIndex,
  validateNutritionTargets,
} = require('../utils/nutrition');
const {awardNutritionLoggingXp} = require('../utils/nutritionRewards');
const {awardCompletedQuestXp} = require('../utils/quests');
const {awardWorkoutXp} = require('../utils/progression');
const {
  awardStepMilestoneXp,
  mergeStepRecords,
  selectWalkingChallenge,
  validateStepGoal,
} = require('../utils/stepTracking');
const {validateWorkoutSetInput} = require('../utils/workouts');

export default function useRankFitState() {
  const [S, setS] = useState(DEFAULT_STATE);
  const [ready, setReady] = useState(false);
  const [storageFailure, setStorageFailure] = useState(null);
  const [storageWarning, setStorageWarning] = useState(false);
  const saveQueue = useRef(Promise.resolve());
  const storageBlocked = useRef(false);

  useEffect(() => {
    let cancelled = false;
    rankfitStorage.load().then(loaded => {
      if (cancelled) return;
      const saved = loaded.data;
      const hydrated = {
        ...DEFAULT_STATE,
        ...saved,
        p: {...DEFAULT_STATE.p, ...saved.p},
      };
      const date = today();
      const refreshed = refreshChallenges(hydrated, date);
      const withChallengeRewards = awardCompletedChallengeXp(refreshed, date);
      const withQuestRewards = awardCompletedQuestXp(withChallengeRewards, date);
      setS(refreshAchievements(withQuestRewards, date));
      setStorageWarning(loaded.issues.length > 0);
      setReady(true);
    }).catch(error => {
      if (cancelled) return;
      storageBlocked.current = true;
      setStorageFailure({message: error.message || String(error)});
    });

    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!ready || storageBlocked.current) return;
    const snapshot = S;
    saveQueue.current = saveQueue.current
      .catch(() => undefined)
      .then(() => {
        if (storageBlocked.current) return undefined;
        return rankfitStorage.save(snapshot);
      })
      .catch(error => {
        storageBlocked.current = true;
        setStorageFailure({message: error.message || String(error)});
      });
  }, [S, ready]);

  const setProfile = (key, value) => setS(state => ({
    ...state,
    p: {...state.p, [key]: value},
  }));

  const setChallengeFrequency = frequency => setS(state =>
    state.challengeFrequency === frequency ? state : {...state, challengeFrequency: frequency}
  );

  const setStepGoal = goal => {
    const validatedGoal = validateStepGoal(goal);
    if (!validatedGoal) return false;
    setS(state => state.stepGoal === validatedGoal
      ? state
      : {...state, stepGoal: validatedGoal});
    return true;
  };

  const startStepTracking = date => setS(state =>
    state.stepTrackingStartedOn || !date
      ? state
      : {...state, stepTrackingStartedOn: date}
  );

  const syncStepRecords = (records, asOfDate = today()) => setS(state => {
    const stepDays = mergeStepRecords(state.stepDays, records, state.stepGoal);
    const withStepDays = {...state, stepDays};
    const withStepRewards = awardStepMilestoneXp(withStepDays, records, asOfDate);
    const withQuestRewards = awardCompletedQuestXp(withStepRewards, asOfDate);
    return refreshAchievements(withQuestRewards, asOfDate);
  });

  const setWalkingChallenge = challengeId => setS(state => {
    const date = today();
    const challenge = selectWalkingChallenge(
      state.walkingChallenge,
      challengeId,
      date,
      state.stepGoal
    );
    if (challenge === state.walkingChallenge) return state;
    return awardCompletedQuestXp({...state, walkingChallenge: challenge}, date);
  });

  const toggleScheduleDay = day => setS(state => {
    const schedule = {...state.schedule};
    if (Object.prototype.hasOwnProperty.call(schedule, day)) delete schedule[day];
    else schedule[day] = '';
    return {...state, schedule};
  });

  const setScheduleName = (day, name) => setS(state => ({
    ...state,
    schedule: {...state.schedule, [day]: name},
  }));

  const logSet = (exercise, weight, reps) => {
    const validated = validateWorkoutSetInput(exercise, weight, reps);
    if (!validated.valid) return false;
    const date = today();
    const entry = {
      d: date,
      ex: validated.exercise,
      w: validated.weight,
      r: validated.reps,
    };
    setS(state => {
      const withSet = {...state, sets: [...state.sets, entry]};
      const withChallengeRewards = awardCompletedChallengeXp(refreshChallenges(withSet, date), date);
      return refreshAchievements(withChallengeRewards, date);
    });
    return true;
  };

  const addMeal = (nameOrInput, kcal, options = {}) => {
    const input = typeof nameOrInput === 'string'
      ? {...options, name: nameOrInput, calories: kcal}
      : nameOrInput;
    const normalized = normalizeMealInput(input);
    if (!normalized.valid) return false;
    const date = today();
    setS(state => {
      const withMeal = {
        ...state,
        meals: [...state.meals, {...normalized.meal, d: date}],
      };
      return refreshAchievements(awardNutritionLoggingXp(withMeal, date), date);
    });
    return true;
  };

  const editMeal = (index, input) => {
    if (!Number.isInteger(index) || index < 0 || !S.meals[index]) return false;
    const existing = S.meals[index];
    const normalized = normalizeMealInput({
      ...input,
      source: input && input.source || existing.source || 'manual',
      estimated: input && input.estimated !== undefined ? input.estimated : existing.estimated,
    });
    if (!normalized.valid) return false;
    setS(state => {
      const meals = replaceMealAtIndex(state.meals, index, normalized.meal);
      return meals ? {...state, meals} : state;
    });
    return true;
  };

  const deleteMeal = index => {
    if (!Number.isInteger(index) || index < 0 || !S.meals[index]) return false;
    setS(state => {
      const meals = removeMealAtIndex(state.meals, index);
      return meals ? {...state, meals} : state;
    });
    return true;
  };

  const setNutritionTargets = (profile, values) => {
    if (!['default', 'training', 'rest'].includes(profile)) return false;
    const result = validateNutritionTargets(values);
    if (!result.valid) return false;
    setS(state => {
      const current = state.nutritionTargets[profile];
      if (NUTRITION_TARGET_FIELDS.every(field => current[field] === result.targets[field])) return state;
      return {
        ...state,
        nutritionTargets: {
          ...state.nutritionTargets,
          [profile]: result.targets,
        },
      };
    });
    return true;
  };

  const setNutritionGoal = goal => {
    if (!NUTRITION_GOALS.some(item => item.id === goal)) return false;
    setS(state => state.nutritionGoal === goal ? state : {...state, nutritionGoal: goal});
    return true;
  };

  const setNutritionDayType = (date, type) => {
    if (!isValidDate(date) || (type !== null && type !== 'training' && type !== 'rest')) return false;
    setS(state => {
      if (type === null && !Object.prototype.hasOwnProperty.call(state.nutritionDayOverrides, date)) return state;
      if (state.nutritionDayOverrides[date] === type) return state;
      const nutritionDayOverrides = {...state.nutritionDayOverrides};
      if (type === null) delete nutritionDayOverrides[date];
      else nutritionDayOverrides[date] = type;
      return {...state, nutritionDayOverrides};
    });
    return true;
  };

  const awardWorkout = (date, label) => setS(state => {
    const withWorkout = awardWorkoutXp(state, date, label);
    const withQuestRewards = awardCompletedQuestXp(withWorkout, date);
    return refreshAchievements(withQuestRewards, date);
  });

  const prepareBackupExport = async () => {
    await saveQueue.current;
    return rankfitStorage.export(new Date().toISOString(), ready ? S : null);
  };

  const setExportError = message => setStorageFailure(current => ({...current, exportError: message}));

  return {
    S,
    addMeal,
    deleteMeal,
    awardWorkout,
    editMeal,
    logSet,
    prepareBackupExport,
    ready,
    setChallengeFrequency,
    setStepGoal,
    setWalkingChallenge,
    setExportError,
    setNutritionDayType,
    setNutritionGoal,
    setNutritionTargets,
    setProfile,
    setScheduleName,
    storageFailure,
    storageWarning,
    toggleScheduleDay,
    startStepTracking,
    syncStepRecords,
  };
}
