const CURRENT_SCHEMA_VERSION = 2;
const STORAGE_KEY = 'rankfit';
const LEGACY_BACKUP_KEY = 'rankfit:backup:legacy';
const PREVIOUS_BACKUP_KEY = 'rankfit:backup:previous';
const RECOVERY_BACKUP_KEY = 'rankfit:backup:recovery';
const SCHEMA_V1_BACKUP_KEY = 'rankfit:backup:schema-v1';
const {
  DEFAULT_STEP_GOAL,
  isValidStepRecord,
  normalizeStepRecords,
  validateStepGoal,
  WALKING_CHALLENGES,
} = require('../utils/stepTracking');
const {
  DEFAULT_NUTRITION_TARGET_PROFILES,
  MEAL_CATEGORIES,
  NUTRITION_GOALS,
  NUTRIENT_FIELDS,
  normalizeNutritionTargetProfiles,
} = require('../utils/nutrition');

const DEFAULT_STATE = {
  p: {sex: 'm', act: 1.55, goal: 0, maintenanceEstimateEnabled: false},
  sets: [],
  meals: [],
  nutritionGoal: 'general-fitness',
  nutritionTargets: DEFAULT_NUTRITION_TARGET_PROFILES,
  nutritionDayOverrides: {},
  stepGoal: DEFAULT_STEP_GOAL,
  stepDays: [],
  stepTrackingStartedOn: null,
  walkingChallenge: null,
  schedule: {},
  xpEvents: [],
  challengeFrequency: 14,
  challengeStartDate: null,
  challengeCycle: 0,
  challenges: [],
};

class StorageError extends Error {
  constructor(message, rawValue) {
    super(message);
    this.name = 'StorageError';
    this.rawValue = rawValue;
  }
}

const isRecord = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const isFiniteNumber = value => typeof value === 'number' && Number.isFinite(value);
const isNonEmptyString = value => typeof value === 'string' && value.trim().length > 0;
const isDateString = value => {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
};

function createDefaultState() {
  return {
    ...DEFAULT_STATE,
    p: {...DEFAULT_STATE.p},
    sets: [],
    meals: [],
    nutritionTargets: Object.fromEntries(Object.entries(DEFAULT_NUTRITION_TARGET_PROFILES)
      .map(([profile, targets]) => [profile, {...targets}])),
    nutritionDayOverrides: {},
    stepDays: [],
    schedule: {},
    xpEvents: [],
    challenges: [],
  };
}

function normalizeState(candidate) {
  const issues = [];
  const source = isRecord(candidate) ? candidate : {};
  const data = isRecord(candidate)
    ? {...createDefaultState(), ...source}
    : createDefaultState();

  if (!isRecord(candidate)) issues.push('$');

  const profile = isRecord(source.p) ? source.p : {};
  if (source.p !== undefined && !isRecord(source.p)) issues.push('p');
  data.p = {...DEFAULT_STATE.p, ...profile};

  if (typeof data.p.sex !== 'string') {
    issues.push('p.sex');
    data.p.sex = DEFAULT_STATE.p.sex;
  }
  for (const field of ['age', 'h', 'w']) {
    const value = data.p[field];
    if (value !== undefined && typeof value !== 'string' && !isFiniteNumber(value)) {
      issues.push(`p.${field}`);
      delete data.p[field];
    }
  }
  if (!isFiniteNumber(data.p.act) || data.p.act <= 0) {
    if (profile.act !== undefined) issues.push('p.act');
    data.p.act = DEFAULT_STATE.p.act;
  }
  if (!isFiniteNumber(data.p.goal)) {
    if (profile.goal !== undefined) issues.push('p.goal');
    data.p.goal = DEFAULT_STATE.p.goal;
  }
  if (typeof data.p.maintenanceEstimateEnabled !== 'boolean') {
    if (profile.maintenanceEstimateEnabled !== undefined) issues.push('p.maintenanceEstimateEnabled');
    data.p.maintenanceEstimateEnabled = DEFAULT_STATE.p.maintenanceEstimateEnabled;
  }

  const normalizeArray = (field, isValid) => {
    if (source[field] === undefined) {
      data[field] = [];
      return;
    }
    if (!Array.isArray(source[field])) {
      issues.push(field);
      data[field] = [];
      return;
    }
    data[field] = source[field].filter((item, index) => {
      if (isValid(item)) return true;
      issues.push(`${field}[${index}]`);
      return false;
    }).map(item => ({...item}));
  };

  normalizeArray('sets', item =>
    isRecord(item) &&
    isDateString(item.d) &&
    isNonEmptyString(item.ex) &&
    isFiniteNumber(item.w) &&
    item.w >= 0 &&
    isFiniteNumber(item.r) &&
    item.r > 0
  );
  if (source.meals === undefined) {
    data.meals = [];
  } else if (!Array.isArray(source.meals)) {
    issues.push('meals');
    data.meals = [];
  } else {
    data.meals = source.meals.flatMap((item, index) => {
      if (
        !isRecord(item) ||
        !isDateString(item.d) ||
        !isNonEmptyString(item.name) ||
        !isFiniteNumber(item.kcal) ||
        item.kcal <= 0
      ) {
        issues.push(`meals[${index}]`);
        return [];
      }
      const meal = {...item};
      for (const field of NUTRIENT_FIELDS) {
        if (meal[field] !== undefined && (!isFiniteNumber(meal[field]) || meal[field] < 0)) {
          issues.push(`meals[${index}].${field}`);
          delete meal[field];
        }
      }
      if (
        meal.category !== undefined &&
        !MEAL_CATEGORIES.some(category => category.id === meal.category)
      ) {
        issues.push(`meals[${index}].category`);
        delete meal.category;
      }
      if (
        meal.servingQuantity !== undefined &&
        (!isFiniteNumber(meal.servingQuantity) || meal.servingQuantity <= 0)
      ) {
        issues.push(`meals[${index}].servingQuantity`);
        delete meal.servingQuantity;
      }
      if (meal.servingUnit !== undefined && typeof meal.servingUnit !== 'string') {
        issues.push(`meals[${index}].servingUnit`);
        delete meal.servingUnit;
      }
      if (meal.estimated !== undefined && typeof meal.estimated !== 'boolean') {
        issues.push(`meals[${index}].estimated`);
        delete meal.estimated;
      }
      if (
        meal.source !== undefined &&
        !['manual', 'photo-estimate', 'assistant-estimate', 'previous-log'].includes(meal.source)
      ) {
        issues.push(`meals[${index}].source`);
        delete meal.source;
      }
      return [meal];
    });
  }
  const nutritionGoal = NUTRITION_GOALS.some(goal => goal.id === source.nutritionGoal)
    ? source.nutritionGoal
    : DEFAULT_STATE.nutritionGoal;
  if (source.nutritionGoal !== undefined && nutritionGoal !== source.nutritionGoal) {
    issues.push('nutritionGoal');
  }
  data.nutritionGoal = nutritionGoal;
  const nutritionTargets = normalizeNutritionTargetProfiles(source.nutritionTargets);
  data.nutritionTargets = nutritionTargets.profiles;
  issues.push(...nutritionTargets.issues);
  if (source.nutritionDayOverrides === undefined) {
    data.nutritionDayOverrides = {};
  } else if (!isRecord(source.nutritionDayOverrides)) {
    issues.push('nutritionDayOverrides');
    data.nutritionDayOverrides = {};
  } else {
    data.nutritionDayOverrides = {};
    for (const [date, type] of Object.entries(source.nutritionDayOverrides)) {
      if (isDateString(date) && (type === 'training' || type === 'rest')) {
        data.nutritionDayOverrides[date] = type;
      } else {
        issues.push(`nutritionDayOverrides.${date}`);
      }
    }
  }
  normalizeArray('xpEvents', item =>
    isRecord(item) &&
    isNonEmptyString(item.id) &&
    isNonEmptyString(item.kind) &&
    isDateString(item.date) &&
    isFiniteNumber(item.points) &&
    typeof item.label === 'string'
  );
  normalizeArray('challenges', item =>
    isRecord(item) &&
    isNonEmptyString(item.id) &&
    isNonEmptyString(item.ex) &&
    isFiniteNumber(item.weight) &&
    item.weight >= 0 &&
    isFiniteNumber(item.reps) &&
    item.reps > 0 &&
    isDateString(item.startDate)
  );

  const stepGoal = validateStepGoal(source.stepGoal);
  if (source.stepGoal !== undefined && stepGoal === null) issues.push('stepGoal');
  data.stepGoal = stepGoal || DEFAULT_STEP_GOAL;

  if (source.stepDays === undefined) {
    data.stepDays = [];
  } else if (!Array.isArray(source.stepDays)) {
    issues.push('stepDays');
    data.stepDays = [];
  } else {
    const validStepDays = source.stepDays.filter((item, index) => {
      if (isValidStepRecord(item)) return true;
      issues.push(`stepDays[${index}]`);
      return false;
    });
    data.stepDays = normalizeStepRecords(validStepDays);
    if (data.stepDays.length !== validStepDays.length) issues.push('stepDays.duplicates');
  }

  if (source.stepTrackingStartedOn === undefined || source.stepTrackingStartedOn === null) {
    data.stepTrackingStartedOn = null;
  } else if (isDateString(source.stepTrackingStartedOn)) {
    data.stepTrackingStartedOn = source.stepTrackingStartedOn;
  } else {
    issues.push('stepTrackingStartedOn');
    data.stepTrackingStartedOn = null;
  }

  const walkingChallenge = source.walkingChallenge;
  const knownWalkingChallenge = WALKING_CHALLENGES.find(item =>
    walkingChallenge && item.id === walkingChallenge.id
  );
  const validWalkingChallenge = isRecord(walkingChallenge) &&
    isDateString(walkingChallenge.weekStart) &&
    knownWalkingChallenge &&
    (knownWalkingChallenge.metric === 'goal-days'
      ? validateStepGoal(walkingChallenge.goal) !== null
      : walkingChallenge.goal === null);
  if (walkingChallenge !== undefined && walkingChallenge !== null && !validWalkingChallenge) {
    issues.push('walkingChallenge');
  }
  data.walkingChallenge = validWalkingChallenge
    ? {
        weekStart: walkingChallenge.weekStart,
        id: walkingChallenge.id,
        goal: walkingChallenge.goal,
      }
    : null;

  if (source.schedule === undefined) {
    data.schedule = {};
  } else if (!isRecord(source.schedule)) {
    issues.push('schedule');
    data.schedule = {};
  } else {
    data.schedule = {};
    for (const [day, name] of Object.entries(source.schedule)) {
      if (/^[0-6]$/.test(day) && typeof name === 'string') {
        data.schedule[day] = name;
      } else {
        issues.push(`schedule.${day}`);
      }
    }
  }

  if (!Number.isInteger(data.challengeFrequency) || data.challengeFrequency <= 0) {
    if (source.challengeFrequency !== undefined) issues.push('challengeFrequency');
    data.challengeFrequency = DEFAULT_STATE.challengeFrequency;
  }
  if (data.challengeStartDate !== null && !isDateString(data.challengeStartDate)) {
    issues.push('challengeStartDate');
    data.challengeStartDate = DEFAULT_STATE.challengeStartDate;
  }
  if (!Number.isInteger(data.challengeCycle) || data.challengeCycle < 0) {
    if (source.challengeCycle !== undefined) issues.push('challengeCycle');
    data.challengeCycle = DEFAULT_STATE.challengeCycle;
  }

  return {data, issues};
}

async function preserveRaw(storage, key, rawValue) {
  const existing = await storage.getItem(key);
  if (existing === rawValue) return;
  if (existing !== null) {
    throw new StorageError(`Cannot safely replace the existing backup at "${key}".`, rawValue);
  }

  await storage.setItem(key, rawValue);
  if (await storage.getItem(key) !== rawValue) {
    throw new StorageError(`Could not verify the backup at "${key}".`, rawValue);
  }
}

function serializeEnvelope(data) {
  return JSON.stringify({schemaVersion: CURRENT_SCHEMA_VERSION, data});
}

async function replaceCanonical(storage, serialized, rawValue) {
  try {
    await storage.setItem(STORAGE_KEY, serialized);
    if (await storage.getItem(STORAGE_KEY) !== serialized) {
      throw new Error('Stored data did not match the migrated value.');
    }
  } catch (error) {
    throw new StorageError(
      `Could not safely finish saving RankFit data. A copy of the original value is retained; ${error.message}`,
      rawValue
    );
  }
}

async function loadRankfit(storage) {
  const rawValue = await storage.getItem(STORAGE_KEY);
  if (rawValue === null) {
    const backups = await Promise.all([
      storage.getItem(LEGACY_BACKUP_KEY),
      storage.getItem(PREVIOUS_BACKUP_KEY),
      storage.getItem(RECOVERY_BACKUP_KEY),
      storage.getItem(SCHEMA_V1_BACKUP_KEY),
    ]);
    if (backups.some(value => value !== null)) {
      throw new StorageError(
        'The main RankFit key is missing but a backup exists. Defaults were not initialized; export the backup for recovery.'
      );
    }
    return {data: createDefaultState(), issues: [], isNew: true};
  }

  let parsed;
  try {
    parsed = JSON.parse(rawValue);
  } catch (error) {
    await preserveRaw(storage, RECOVERY_BACKUP_KEY, rawValue);
    throw new StorageError(
      `Saved RankFit data is not valid JSON. The original value has been preserved; export it before attempting recovery. ${error.message}`,
      rawValue
    );
  }

  if (!isRecord(parsed)) {
    await preserveRaw(storage, RECOVERY_BACKUP_KEY, rawValue);
    throw new StorageError(
      'Saved RankFit data has an unsupported structure. The original value has been preserved.',
      rawValue
    );
  }

  if (Object.prototype.hasOwnProperty.call(parsed, 'schemaVersion')) {
    if (!isRecord(parsed.data)) {
      await preserveRaw(storage, RECOVERY_BACKUP_KEY, rawValue);
      throw new StorageError(
        `RankFit storage version "${parsed.schemaVersion}" cannot be safely opened by this app. The original value has been preserved.`,
        rawValue
      );
    }

    if (parsed.schemaVersion === 1) {
      const normalized = normalizeState(parsed.data);
      await preserveRaw(storage, SCHEMA_V1_BACKUP_KEY, rawValue);
      if (normalized.issues.length) {
        await preserveRaw(storage, RECOVERY_BACKUP_KEY, rawValue);
      }
      await replaceCanonical(storage, serializeEnvelope(normalized.data), rawValue);
      return {...normalized, isNew: false};
    }

    if (parsed.schemaVersion !== CURRENT_SCHEMA_VERSION) {
      await preserveRaw(storage, RECOVERY_BACKUP_KEY, rawValue);
      throw new StorageError(
        `RankFit storage version "${parsed.schemaVersion}" cannot be safely opened by this app. The original value has been preserved.`,
        rawValue
      );
    }

    const normalized = normalizeState(parsed.data);
    if (normalized.issues.length) {
      await preserveRaw(storage, RECOVERY_BACKUP_KEY, rawValue);
      await replaceCanonical(storage, serializeEnvelope(normalized.data), rawValue);
    }
    return {...normalized, isNew: false};
  }

  const normalized = normalizeState(parsed);
  await preserveRaw(storage, LEGACY_BACKUP_KEY, rawValue);
  await replaceCanonical(storage, serializeEnvelope(normalized.data), rawValue);
  return {...normalized, isNew: false};
}

async function saveRankfit(storage, state) {
  const normalized = normalizeState(state);
  if (normalized.issues.length) {
    throw new StorageError(`Refusing to save invalid RankFit state: ${normalized.issues.join(', ')}`);
  }
  const serialized = serializeEnvelope(normalized.data);
  const existing = await storage.getItem(STORAGE_KEY);

  if (existing !== null) {
    let current;
    try {
      current = JSON.parse(existing);
    } catch (error) {
      await preserveRaw(storage, RECOVERY_BACKUP_KEY, existing);
      throw new StorageError(
        `The saved RankFit value changed or became unreadable; it was not overwritten. ${error.message}`,
        existing
      );
    }
    if (current.schemaVersion !== CURRENT_SCHEMA_VERSION || !isRecord(current.data)) {
      await preserveRaw(storage, RECOVERY_BACKUP_KEY, existing);
      throw new StorageError('The saved RankFit version changed; it was not overwritten.', existing);
    }
    const currentData = normalizeState(current.data);
    if (currentData.issues.length) {
      await preserveRaw(storage, RECOVERY_BACKUP_KEY, existing);
      throw new StorageError('The saved RankFit data became damaged; it was not overwritten.', existing);
    }
    await storage.setItem(PREVIOUS_BACKUP_KEY, existing);
    if (await storage.getItem(PREVIOUS_BACKUP_KEY) !== existing) {
      throw new StorageError('Could not verify the previous-data backup; RankFit data was not overwritten.', existing);
    }
  }

  await storage.setItem(STORAGE_KEY, serialized);
  if (await storage.getItem(STORAGE_KEY) !== serialized) {
    throw new StorageError('Could not verify the saved RankFit data.', existing);
  }
}

async function createBackupExport(storage, exportedAt = new Date().toISOString(), liveState = null) {
  const [current, legacy, previous, recovery, schemaV1] = await Promise.all([
    storage.getItem(STORAGE_KEY),
    storage.getItem(LEGACY_BACKUP_KEY),
    storage.getItem(PREVIOUS_BACKUP_KEY),
    storage.getItem(RECOVERY_BACKUP_KEY),
    storage.getItem(SCHEMA_V1_BACKUP_KEY),
  ]);
  const normalizedLiveState = liveState === null ? null : normalizeState(liveState);
  if (normalizedLiveState && normalizedLiveState.issues.length) {
    throw new StorageError(`Refusing to export invalid live state: ${normalizedLiveState.issues.join(', ')}`);
  }
  return JSON.stringify({
    format: 'rankfit-backup',
    formatVersion: 1,
    exportedAt,
    storage: {
      rankfit: current,
      legacySnapshot: legacy,
      previousSnapshot: previous,
      recoverySnapshot: recovery,
      schemaV1Snapshot: schemaV1,
      liveState: normalizedLiveState === null
        ? null
        : JSON.parse(serializeEnvelope(normalizedLiveState.data)),
    },
  }, null, 2);
}

module.exports = {
  CURRENT_SCHEMA_VERSION,
  DEFAULT_STATE,
  LEGACY_BACKUP_KEY,
  PREVIOUS_BACKUP_KEY,
  RECOVERY_BACKUP_KEY,
  SCHEMA_V1_BACKUP_KEY,
  STORAGE_KEY,
  StorageError,
  createBackupExport,
  createDefaultState,
  loadRankfit,
  normalizeState,
  saveRankfit,
};
