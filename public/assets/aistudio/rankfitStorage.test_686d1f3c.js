const assert = require('node:assert/strict');
const test = require('node:test');
const {
  DEFAULT_STATE,
  CURRENT_SCHEMA_VERSION,
  LEGACY_BACKUP_KEY,
  PREVIOUS_BACKUP_KEY,
  RECOVERY_BACKUP_KEY,
  SCHEMA_V1_BACKUP_KEY,
  STORAGE_KEY,
  createBackupExport,
  createDefaultState,
  loadRankfit,
  saveRankfit,
} = require('./rankfitStorage');
const {refreshAchievements} = require('../utils/achievements');
const {awardCompletedQuestXp} = require('../utils/quests');
const {awardNutritionLoggingXp} = require('../utils/nutritionRewards');
const {
  awardStepMilestoneXp,
  WALKING_XP_MILESTONES,
} = require('../utils/stepTracking');

class MemoryStorage {
  constructor(entries = {}) {
    this.values = new Map(Object.entries(entries));
    this.writes = [];
    this.failSetKey = null;
    this.failVerifyKey = null;
  }

  async getItem(key) {
    if (this.failVerifyKey === key && this.values.has(key)) return null;
    return this.values.has(key) ? this.values.get(key) : null;
  }

  async setItem(key, value) {
    this.writes.push({key, value});
    if (this.failSetKey === key) throw new Error(`Write failed for ${key}`);
    this.values.set(key, value);
  }
}

const legacyState = () => ({
  p: {sex: 'f', age: '28', h: '168', w: '63', act: 1.375, goal: 300, note: 'keep'},
  sets: [
    {d: '2026-12-17', ex: 'Bench Press', w: 40, r: 8},
    {d: '2026-12-17', ex: 'Bench Press', w: 40, r: 8},
  ],
  meals: [{d: '2026-12-17', name: 'Lunch', kcal: 520}],
  schedule: {'1': 'Push', '4': ''},
  xpEvents: [{id: 'workout:2026-12-17', kind: 'workout', date: '2026-12-17', points: 50, label: 'Push'}],
  challengeFrequency: 7,
  challengeStartDate: '2026-12-17',
  challengeCycle: 3,
  challenges: [{id: '3:2026-12-17:bench press', ex: 'Bench Press', weight: 42, reps: 8, startDate: '2026-12-17'}],
  futureField: {kept: true},
});

test('migrates the unversioned record only after preserving it and keeps all valid data', async () => {
  const legacy = legacyState();
  const raw = JSON.stringify(legacy);
  const storage = new MemoryStorage({[STORAGE_KEY]: raw});

  const result = await loadRankfit(storage);
  const current = JSON.parse(await storage.getItem(STORAGE_KEY));
  const expected = {
    ...legacy,
    p: {...legacy.p, maintenanceEstimateEnabled: false},
    nutritionGoal: DEFAULT_STATE.nutritionGoal,
    nutritionTargets: DEFAULT_STATE.nutritionTargets,
    nutritionDayOverrides: {},
    stepGoal: 10000,
    stepDays: [],
    stepTrackingStartedOn: null,
    walkingChallenge: null,
  };

  assert.equal(await storage.getItem(LEGACY_BACKUP_KEY), raw);
  assert.equal(storage.writes[0].key, LEGACY_BACKUP_KEY);
  assert.equal(storage.writes[1].key, STORAGE_KEY);
  assert.equal(current.schemaVersion, 2);
  assert.deepEqual(current.data, expected);
  assert.deepEqual(result.data, expected);
});

test('schema v1 migration verifies a raw snapshot before writing v2 and is idempotent', async () => {
  const oldData = legacyState();
  oldData.p.goal = -400;
  const raw = JSON.stringify({schemaVersion: 1, data: oldData});
  const storage = new MemoryStorage({[STORAGE_KEY]: raw});
  const expected = {
    ...oldData,
    p: {...oldData.p, maintenanceEstimateEnabled: false},
    nutritionGoal: DEFAULT_STATE.nutritionGoal,
    nutritionTargets: DEFAULT_STATE.nutritionTargets,
    nutritionDayOverrides: {},
    stepGoal: 10000,
    stepDays: [],
    stepTrackingStartedOn: null,
    walkingChallenge: null,
  };

  const result = await loadRankfit(storage);
  const current = JSON.parse(await storage.getItem(STORAGE_KEY));
  const writeCount = storage.writes.length;

  assert.deepEqual(storage.writes.map(write => write.key), [SCHEMA_V1_BACKUP_KEY, STORAGE_KEY]);
  assert.equal(await storage.getItem(SCHEMA_V1_BACKUP_KEY), raw);
  assert.equal(current.schemaVersion, 2);
  assert.deepEqual(current.data, expected);
  assert.deepEqual(result.data, expected);
  assert.equal(result.data.p.goal, -400);

  const reloaded = await loadRankfit(storage);
  assert.equal(storage.writes.length, writeCount);
  assert.deepEqual(reloaded.data.sets, oldData.sets);
  assert.deepEqual(reloaded.data.meals, oldData.meals);
  assert.deepEqual(reloaded.data.xpEvents, oldData.xpEvents);
  assert.equal(await storage.getItem(SCHEMA_V1_BACKUP_KEY), raw);
});

test('a schema v1 backup that cannot be verified prevents the canonical upgrade', async () => {
  const raw = JSON.stringify({schemaVersion: 1, data: legacyState()});
  const storage = new MemoryStorage({[STORAGE_KEY]: raw});
  storage.failVerifyKey = SCHEMA_V1_BACKUP_KEY;

  await assert.rejects(loadRankfit(storage), /Could not verify the backup/);

  assert.equal(storage.values.get(STORAGE_KEY), raw);
  assert.equal(storage.values.get(SCHEMA_V1_BACKUP_KEY), raw);
  assert.equal(storage.writes.some(write => write.key === STORAGE_KEY), false);
});

test('a failed v2 write retains the verified schema v1 backup and original canonical value', async () => {
  const raw = JSON.stringify({schemaVersion: 1, data: legacyState()});
  const storage = new MemoryStorage({[STORAGE_KEY]: raw});
  storage.failSetKey = STORAGE_KEY;

  await assert.rejects(loadRankfit(storage), /Could not safely finish saving/);

  assert.equal(storage.values.get(STORAGE_KEY), raw);
  assert.equal(storage.values.get(SCHEMA_V1_BACKUP_KEY), raw);
  assert.deepEqual(storage.writes.map(write => write.key), [SCHEMA_V1_BACKUP_KEY, STORAGE_KEY]);
});

test('reloading a migrated record does not duplicate or rewrite history', async () => {
  const storage = new MemoryStorage({[STORAGE_KEY]: JSON.stringify(legacyState())});
  const first = await loadRankfit(storage);
  const writeCount = storage.writes.length;
  const second = await loadRankfit(storage);

  assert.equal(storage.writes.length, writeCount);
  assert.deepEqual(second.data.sets, first.data.sets);
  assert.deepEqual(second.data.meals, first.data.meals);
  assert.deepEqual(second.data.xpEvents, first.data.xpEvents);
});

test('achievement and quest XP events survive reload without duplicate rewards', async () => {
  const date = '2026-12-18';
  const state = {
    ...createDefaultState(),
    schedule: {'5': 'Full body'},
    sets: [{d: date, ex: 'Bench Press', w: 60, r: 8}],
    xpEvents: [
      {id: 'workout:2026-12-14', kind: 'workout', date: '2026-12-14', points: 50, label: 'Push'},
      {id: 'workout:2026-12-18', kind: 'workout', date, points: 50, label: 'Full body'},
    ],
  };
  const rewarded = refreshAchievements(awardCompletedQuestXp(state, date), date);
  const storage = new MemoryStorage();

  await saveRankfit(storage, rewarded);
  const reloaded = await loadRankfit(storage);
  const refreshedAgain = refreshAchievements(
    awardCompletedQuestXp(reloaded.data, date),
    date
  );

  assert.deepEqual(reloaded.data.xpEvents, rewarded.xpEvents);
  assert.equal(refreshedAgain, reloaded.data);
  assert.equal(
    refreshedAgain.xpEvents.filter(event => event.kind === 'quest' || event.kind === 'achievement').length,
    rewarded.xpEvents.filter(event => event.kind === 'quest' || event.kind === 'achievement').length
  );
});

test('workouts, meals, profile, schedules, challenges and XP survive a v2 restart', async () => {
  const date = '2026-12-18';
  const data = {
    p: {
      sex: 'f',
      age: '28',
      h: '168',
      w: '63',
      act: 1.375,
      goal: 0,
      maintenanceEstimateEnabled: true,
    },
    sets: [
      {d: date, ex: 'Bench Press', w: 60.5, r: 8},
      {d: date, ex: 'Bench Press', w: 0, r: 5},
    ],
    meals: [{d: date, name: 'Lunch', kcal: 520.5}],
    schedule: {'1': 'Push'},
    xpEvents: [
      {id: 'workout:2026-12-18', kind: 'workout', date, points: 50, label: 'Push'},
      {id: 'quest:daily:2026-12-18', kind: 'quest', date, points: 10, label: 'Daily workout'},
      {id: 'achievement:first-pr', kind: 'achievement', date, points: 10, label: 'First PR'},
      {id: 'calories:2025-01-01', kind: 'calories', date: '2025-01-01', points: 25, label: 'Historical reward'},
    ],
    challengeFrequency: 7,
    challengeStartDate: date,
    challengeCycle: 2,
    challenges: [{id: 'challenge-1', ex: 'Bench Press', weight: 62, reps: 8, startDate: date}],
  };
  const expected = {
    ...DEFAULT_STATE,
    ...data,
    p: {...DEFAULT_STATE.p, ...data.p},
  };
  const storage = new MemoryStorage();

  await saveRankfit(storage, data);
  const reloaded = await loadRankfit(storage);

  assert.deepEqual(reloaded.data, expected);
});

test('older schema v2 data receives step defaults without losing existing records', async () => {
  const priorData = {
    ...legacyState(),
    p: {...legacyState().p, maintenanceEstimateEnabled: true},
  };
  const storage = new MemoryStorage({
    [STORAGE_KEY]: JSON.stringify({schemaVersion: 2, data: priorData}),
  });

  const loaded = await loadRankfit(storage);

  assert.equal(loaded.data.stepGoal, 10000);
  assert.deepEqual(loaded.data.stepDays, []);
  assert.equal(loaded.data.stepTrackingStartedOn, null);
  assert.equal(loaded.data.walkingChallenge, null);
  assert.equal(loaded.data.nutritionGoal, 'general-fitness');
  assert.deepEqual(loaded.data.nutritionTargets, DEFAULT_STATE.nutritionTargets);
  assert.deepEqual(loaded.data.nutritionDayOverrides, {});
  assert.deepEqual(loaded.data.sets, priorData.sets);
  assert.deepEqual(loaded.data.meals, priorData.meals);
  assert.deepEqual(loaded.data.xpEvents, priorData.xpEvents);
  assert.deepEqual(loaded.data.p, priorData.p);
  assert.equal(loaded.issues.length, 0);
  assert.equal(JSON.parse(await storage.getItem(STORAGE_KEY)).schemaVersion, 2);
});

test('nutrition targets, day overrides and macro meal values persist without a schema bump', async () => {
  const date = '2026-12-18';
  const state = {
    ...createDefaultState(),
    nutritionGoal: 'muscle-development',
    nutritionTargets: {
      default: {calories: 2050, protein: 130, carbohydrates: 260, fat: 68, fiber: 27},
      training: {calories: 2250, protein: 145, carbohydrates: 290, fat: 72, fiber: 30},
      rest: {calories: 1950, protein: 125, carbohydrates: 230, fat: 65, fiber: 27},
    },
    nutritionDayOverrides: {[date]: 'rest'},
    meals: [{
      d: date,
      name: 'Lentils',
      category: 'lunch',
      servingQuantity: 1.5,
      servingUnit: 'cup',
      kcal: 345,
      protein: 27,
      carbohydrates: 60,
      fat: 1.5,
      fiber: 22,
    }],
  };
  const storage = new MemoryStorage();

  await saveRankfit(storage, state);
  const loaded = await loadRankfit(storage);

  assert.equal(CURRENT_SCHEMA_VERSION, 2);
  assert.equal(JSON.parse(await storage.getItem(STORAGE_KEY)).schemaVersion, 2);
  assert.equal(loaded.data.nutritionGoal, 'muscle-development');
  assert.deepEqual(loaded.data.nutritionTargets, state.nutritionTargets);
  assert.deepEqual(loaded.data.nutritionDayOverrides, state.nutritionDayOverrides);
  assert.deepEqual(loaded.data.meals, state.meals);
});

test('nutrition XP ledger survives reload and prevents rewards after meal deletion and re-addition', async () => {
  const date = '2026-12-18';
  const state = {
    ...createDefaultState(),
    meals: ['breakfast', 'lunch', 'dinner'].map(category => ({
      d: date,
      name: category,
      category,
      kcal: 250,
    })),
  };
  const rewarded = awardNutritionLoggingXp(state, date);
  const storage = new MemoryStorage();

  await saveRankfit(storage, rewarded);
  const loaded = await loadRankfit(storage);
  const reloadedRewardState = awardNutritionLoggingXp(loaded.data, date);
  const deletedAndReadded = awardNutritionLoggingXp({
    ...reloadedRewardState,
    meals: [
      ...reloadedRewardState.meals.filter(meal => meal.category !== 'dinner'),
      {d: date, name: 'dinner', category: 'dinner', kcal: 250},
    ],
  }, date);

  assert.deepEqual(reloadedRewardState.xpEvents, rewarded.xpEvents);
  assert.equal(deletedAndReadded.xpEvents.length, rewarded.xpEvents.length);
  assert.equal(rewarded.xpEvents.reduce((total, event) => total + event.points, 0), 15);
});

test('corrupt optional meal nutrition fields are isolated without discarding valid calories', async () => {
  const source = {
    ...createDefaultState(),
    meals: [{
      d: '2026-12-18',
      name: 'Saved meal',
      kcal: 350,
      protein: -5,
      carbohydrates: 42,
      fat: null,
      fiber: 8,
      category: 'brunch',
      servingQuantity: 0,
    }],
  };
  const raw = JSON.stringify({schemaVersion: 2, data: source});
  const storage = new MemoryStorage({[STORAGE_KEY]: raw});
  const loaded = await loadRankfit(storage);

  assert.deepEqual(loaded.data.meals, [{
    d: '2026-12-18',
    name: 'Saved meal',
    kcal: 350,
    carbohydrates: 42,
    fiber: 8,
  }]);
  assert.ok(loaded.issues.includes('meals[0].protein'));
  assert.ok(loaded.issues.includes('meals[0].fat'));
  assert.ok(loaded.issues.includes('meals[0].category'));
  assert.ok(loaded.issues.includes('meals[0].servingQuantity'));
  assert.equal(await storage.getItem(RECOVERY_BACKUP_KEY), raw);
});

test('step records, goal, challenge and reward ledger persist across a restart', async () => {
  const date = '2026-12-18';
  const state = {
    ...createDefaultState(),
    stepGoal: 12000,
    stepTrackingStartedOn: date,
    stepDays: [{
      date,
      steps: 15000,
      goalAtSync: 10000,
      source: 'health-connect',
      syncedAt: `${date}T22:00:00.000Z`,
      rewardEligible: true,
    }],
    walkingChallenge: {
      weekStart: '2026-12-14',
      id: 'walk-50k-week',
      goal: null,
    },
    xpEvents: WALKING_XP_MILESTONES.map(milestone => ({
      id: `steps:${date}:${milestone.steps}`,
      kind: 'steps',
      date,
      points: milestone.xp,
      label: `${milestone.steps.toLocaleString()} steps`,
    })),
  };
  const storage = new MemoryStorage();

  await saveRankfit(storage, state);
  const reloaded = await loadRankfit(storage);

  assert.deepEqual(reloaded.data.stepDays, state.stepDays);
  assert.equal(reloaded.data.stepGoal, 12000);
  assert.equal(reloaded.data.stepTrackingStartedOn, date);
  assert.deepEqual(reloaded.data.walkingChallenge, state.walkingChallenge);
  assert.deepEqual(reloaded.data.xpEvents, state.xpEvents);
  assert.equal(awardStepMilestoneXp(reloaded.data, reloaded.data.stepDays, date), reloaded.data);
  assert.equal(reloaded.issues.length, 0);
});

test('invalid optional step entries are quarantined while valid application data remains', async () => {
  const date = '2026-12-18';
  const source = {
    ...createDefaultState(),
    p: {sex: 'm', act: 1.55, goal: 0, maintenanceEstimateEnabled: false},
    sets: [{d: date, ex: 'Squat', w: 80, r: 5}],
    meals: [{d: date, name: 'Lunch', kcal: 500}],
    stepDays: [
      {
        date,
        steps: 10000,
        goalAtSync: 10000,
        source: 'health-connect',
        syncedAt: `${date}T20:00:00.000Z`,
        rewardEligible: true,
      },
      {date, steps: Infinity},
    ],
  };
  const raw = JSON.stringify({schemaVersion: 2, data: source});
  const storage = new MemoryStorage({[STORAGE_KEY]: raw});

  const loaded = await loadRankfit(storage);

  assert.deepEqual(loaded.data.stepDays, [source.stepDays[0]]);
  assert.deepEqual(loaded.data.sets, source.sets);
  assert.deepEqual(loaded.data.meals, source.meals);
  assert.ok(loaded.issues.includes('stepDays[1]'));
  assert.equal(await storage.getItem(RECOVERY_BACKUP_KEY), raw);
});

test('partially corrupt entries are isolated while the exact source remains recoverable', async () => {
  const legacy = legacyState();
  legacy.sets.push({d: 'not-a-set'});
  legacy.sets.push({d: '2026-02-31', ex: 'Squat', w: 60, r: 5});
  legacy.meals = 'corrupt';
  const raw = JSON.stringify(legacy);
  const storage = new MemoryStorage({[STORAGE_KEY]: raw});

  const result = await loadRankfit(storage);
  const migrated = JSON.parse(await storage.getItem(STORAGE_KEY));

  assert.ok(result.issues.includes('sets[2]'));
  assert.ok(result.issues.includes('sets[3]'));
  assert.ok(result.issues.includes('meals'));
  assert.deepEqual(result.data.sets, legacy.sets.slice(0, 2));
  assert.deepEqual(result.data.meals, []);
  assert.equal(await storage.getItem(LEGACY_BACKUP_KEY), raw);
  assert.equal(migrated.data.sets.length, 2);
});

test('malformed JSON is preserved without replacing the rankfit value', async () => {
  const raw = '{"p":';
  const storage = new MemoryStorage({[STORAGE_KEY]: raw});

  await assert.rejects(loadRankfit(storage), /not valid JSON/);

  assert.equal(await storage.getItem(STORAGE_KEY), raw);
  assert.equal(await storage.getItem(RECOVERY_BACKUP_KEY), raw);
});

test('a failed legacy backup prevents migration from overwriting the source', async () => {
  const raw = JSON.stringify(legacyState());
  const storage = new MemoryStorage({[STORAGE_KEY]: raw});
  storage.failSetKey = LEGACY_BACKUP_KEY;

  await assert.rejects(loadRankfit(storage), /Write failed/);

  assert.equal(await storage.getItem(STORAGE_KEY), raw);
  assert.equal(await storage.getItem(LEGACY_BACKUP_KEY), null);
});

test('unsupported future versions remain untouched and are preserved for export', async () => {
  const raw = JSON.stringify({schemaVersion: 3, data: legacyState()});
  const storage = new MemoryStorage({[STORAGE_KEY]: raw});

  await assert.rejects(loadRankfit(storage), /cannot be safely opened/);

  assert.equal(await storage.getItem(STORAGE_KEY), raw);
  assert.equal(await storage.getItem(RECOVERY_BACKUP_KEY), raw);
});

test('saving keeps the prior canonical value as a backup before writing new state', async () => {
  const original = JSON.stringify({schemaVersion: 2, data: legacyState()});
  const storage = new MemoryStorage({[STORAGE_KEY]: original});
  const next = {...legacyState(), challengeCycle: 4};

  await saveRankfit(storage, next);

  assert.equal(await storage.getItem(PREVIOUS_BACKUP_KEY), original);
  assert.equal(storage.writes[0].key, PREVIOUS_BACKUP_KEY);
  assert.equal(JSON.parse(await storage.getItem(STORAGE_KEY)).data.challengeCycle, 4);
});

test('a failed previous-data backup prevents a new state from overwriting the canonical value', async () => {
  const original = JSON.stringify({schemaVersion: 2, data: legacyState()});
  const storage = new MemoryStorage({[STORAGE_KEY]: original});
  storage.failSetKey = PREVIOUS_BACKUP_KEY;

  await assert.rejects(saveRankfit(storage, {...legacyState(), challengeCycle: 5}), /Write failed/);

  assert.equal(await storage.getItem(STORAGE_KEY), original);
});

test('the legacy profile goal is preserved by storage normalization', async () => {
  const legacy = legacyState();
  legacy.p.goal = -400;
  const storage = new MemoryStorage({[STORAGE_KEY]: JSON.stringify(legacy)});

  const result = await loadRankfit(storage);

  assert.equal(result.data.p.goal, -400);
});

test('new installs receive an independent default state without touching storage', async () => {
  const storage = new MemoryStorage();

  const result = await loadRankfit(storage);

  assert.equal(result.isNew, true);
  assert.deepEqual(result.data, createDefaultState());
  assert.deepEqual(result.data, DEFAULT_STATE);
  assert.equal(storage.writes.length, 0);
});

test('a missing main key with an existing backup does not initialize defaults', async () => {
  const rawBackup = JSON.stringify({schemaVersion: 1, data: legacyState()});
  const storage = new MemoryStorage({[PREVIOUS_BACKUP_KEY]: rawBackup});

  await assert.rejects(loadRankfit(storage), /a backup exists/);

  assert.equal(await storage.getItem(STORAGE_KEY), null);
  assert.equal(await storage.getItem(PREVIOUS_BACKUP_KEY), rawBackup);
  assert.equal(storage.writes.length, 0);
});

test('a missing main key with only a schema v1 snapshot does not initialize defaults', async () => {
  const rawBackup = JSON.stringify({schemaVersion: 1, data: legacyState()});
  const storage = new MemoryStorage({[SCHEMA_V1_BACKUP_KEY]: rawBackup});

  await assert.rejects(loadRankfit(storage), /a backup exists/);

  assert.equal(await storage.getItem(STORAGE_KEY), null);
  assert.equal(await storage.getItem(SCHEMA_V1_BACKUP_KEY), rawBackup);
  assert.equal(storage.writes.length, 0);
});

test('backup export includes canonical and recovery snapshots as JSON', async () => {
  const storage = new MemoryStorage({
    [STORAGE_KEY]: '{"schemaVersion":2,"data":{}}',
    [LEGACY_BACKUP_KEY]: '{"sets":[]}',
    [PREVIOUS_BACKUP_KEY]: '{"previous":true}',
    [RECOVERY_BACKUP_KEY]: '{"damaged":true}',
    [SCHEMA_V1_BACKUP_KEY]: '{"schemaVersion":1,"data":{"p":{}}}',
  });

  const liveState = legacyState();
  const backup = JSON.parse(await createBackupExport(storage, '2026-12-18T00:00:00.000Z', liveState));

  assert.equal(backup.format, 'rankfit-backup');
  assert.equal(backup.exportedAt, '2026-12-18T00:00:00.000Z');
  assert.equal(backup.storage.rankfit, '{"schemaVersion":2,"data":{}}');
  assert.equal(backup.storage.legacySnapshot, '{"sets":[]}');
  assert.equal(backup.storage.previousSnapshot, '{"previous":true}');
  assert.equal(backup.storage.recoverySnapshot, '{"damaged":true}');
  assert.equal(backup.storage.schemaV1Snapshot, '{"schemaVersion":1,"data":{"p":{}}}');
  assert.deepEqual(backup.storage.liveState.data, {
    ...liveState,
    p: {...liveState.p, maintenanceEstimateEnabled: false},
    nutritionGoal: DEFAULT_STATE.nutritionGoal,
    nutritionTargets: DEFAULT_STATE.nutritionTargets,
    nutritionDayOverrides: {},
    stepGoal: 10000,
    stepDays: [],
    stepTrackingStartedOn: null,
    walkingChallenge: null,
  });
});
