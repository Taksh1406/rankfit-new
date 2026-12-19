const assert = require('node:assert/strict');
const test = require('node:test');
const {
  DEFAULT_STEP_GOAL,
  WALKING_XP_MILESTONES,
  awardStepMilestoneXp,
  getLocalMidnightIso,
  getRecentStepStartDate,
  getStepActivityStatus,
  getStepAnalytics,
  getWalkingChallengeProgress,
  mergeStepRecords,
  selectWalkingChallenge,
  toHealthConnectLocalDate,
  validateStepGoal,
} = require('./stepTracking');

const currentDate = '2026-12-18';
const state = {
  xpEvents: [],
  stepTrackingStartedOn: '2026-12-17',
};
const dayRecord = (date, steps, overrides = {}) => ({
  date,
  steps,
  goalAtSync: DEFAULT_STEP_GOAL,
  source: 'health-connect',
  syncedAt: `${date}T20:00:00.000Z`,
  rewardEligible: true,
  ...overrides,
});

test('daily step goal validation rejects invalid values without imposing a practical cap', () => {
  for (const invalid of ['', 0, -1, NaN, Infinity, 'Infinity', 1.5, 'not a number']) {
    assert.equal(validateStepGoal(invalid), null);
  }
  assert.equal(validateStepGoal('12000'), 12000);
  assert.equal(validateStepGoal(Number.MAX_SAFE_INTEGER), Number.MAX_SAFE_INTEGER);
});

test('step summaries distinguish missing data from recorded zero activity', () => {
  const missing = getStepAnalytics([], 10000, currentDate);
  assert.equal(missing.today, null);
  assert.equal(missing.todayPercentage, null);
  assert.equal(missing.estimatedDistanceKm, null);
  assert.equal(missing.weekly.totalSteps, null);
  assert.equal(missing.weekly.goalPercentage, null);
  assert.ok(missing.dailySeries.every(item => item.value === null));

  const zero = getStepAnalytics([dayRecord(currentDate, 0)], 10000, currentDate);
  assert.equal(zero.today, 0);
  assert.equal(zero.activityStatus, 'no-activity');
  assert.equal(zero.todayPercentage, 0);
  assert.equal(zero.estimatedDistanceKm, 0);
  assert.equal(zero.weekly.totalSteps, 0);
  assert.equal(zero.weekly.trackedDays, 1);
});

test('step analytics calculate goal progress, distance, and known-day weekly/monthly aggregates', () => {
  const records = [
    dayRecord('2026-12-14', 5000),
    dayRecord('2026-12-15', 10000),
    dayRecord('2026-12-17', 15000),
    dayRecord(currentDate, 12500),
    dayRecord('2026-12-19', 50000),
  ];
  const result = getStepAnalytics(records, 10000, currentDate);

  assert.equal(result.today, 12500);
  assert.equal(result.todayPercentage, 125);
  assert.equal(result.todayRemaining, 0);
  assert.equal(result.todayGoalReached, true);
  assert.equal(result.estimatedDistanceKm, 9.375);
  assert.equal(result.averageDailySteps, 10625);
  assert.equal(result.trackedDays, 4);
  assert.deepEqual(result.highestDay, {date: '2026-12-17', steps: 15000});
  assert.deepEqual(result.weekly, {
    totalSteps: 42500,
    trackedDays: 4,
    goalDays: 3,
    goalPercentage: 75,
  });
  assert.deepEqual(result.monthly, result.weekly);
  assert.deepEqual(result.dailySeries.map(item => item.value), [null, null, 5000, 10000, null, 15000, 12500]);
  assert.equal(result.weeklySeries.at(-1).value, 42500);
  assert.equal(result.weeklySeries.at(-1).trackedDays, 4);
  assert.equal(result.monthlySeries.at(-1).value, 42500);
  assert.equal(getStepActivityStatus(10000, 5000), 'goal-reached');
});

test('monthly and weekly totals retain calendar boundaries and ignore future dates', () => {
  const records = [
    dayRecord('2026-11-30', 1000),
    dayRecord('2026-12-01', 2000),
    dayRecord('2026-12-18', 3000),
    dayRecord('2026-12-19', 90000),
  ];
  const result = getStepAnalytics(records, 10000, currentDate);

  assert.equal(result.monthly.totalSteps, 5000);
  assert.equal(result.monthly.trackedDays, 2);
  assert.equal(result.weekly.totalSteps, 3000);
  assert.equal(result.trackedDays, 3);
  assert.equal(result.monthlySeries.at(-2).value, 1000);
});

test('step summaries and reward lookups deduplicate daily records by latest sync', () => {
  const records = [
    dayRecord(currentDate, 5000, {syncedAt: '2026-12-18T10:00:00.000Z'}),
    dayRecord(currentDate, 10000, {syncedAt: '2026-12-18T22:00:00.000Z'}),
  ];
  const merged = mergeStepRecords([], records, 8000);
  assert.equal(merged.length, 1);
  assert.equal(merged[0].steps, 10000);
  assert.equal(merged[0].goalAtSync, 10000);
});

test('step XP awards the specified incremental milestone differences and caps at 50 daily XP', () => {
  assert.deepEqual(WALKING_XP_MILESTONES.map(item => item.xp), [10, 5, 10, 10, 15]);
  let current = state;
  for (const milestone of WALKING_XP_MILESTONES) {
    current = awardStepMilestoneXp(
      current,
      [dayRecord(currentDate, milestone.steps)],
      currentDate
    );
    assert.equal(current.xpEvents.reduce((sum, event) => sum + event.points, 0), milestone.totalXp);
  }
  assert.equal(current.xpEvents.length, 5);
  assert.equal(awardStepMilestoneXp(current, [dayRecord(currentDate, 30000)], currentDate), current);
});

test('step rewards are idempotent across retries, delayed sync, corrections, and app reload state', () => {
  const yesterday = '2026-12-17';
  let current = awardStepMilestoneXp(state, [dayRecord(yesterday, 10000)], currentDate);
  assert.equal(current.xpEvents.reduce((sum, event) => sum + event.points, 0), 25);
  current = awardStepMilestoneXp(current, [dayRecord(yesterday, 15000)], currentDate);
  assert.equal(current.xpEvents.reduce((sum, event) => sum + event.points, 0), 50);
  current = awardStepMilestoneXp(current, [dayRecord(yesterday, 15000)], currentDate);
  assert.equal(current.xpEvents.length, 5);

  const correctedDown = awardStepMilestoneXp(current, [dayRecord(yesterday, 7000)], currentDate);
  const correctedUp = awardStepMilestoneXp(correctedDown, [dayRecord(yesterday, 15000)], currentDate);
  assert.equal(correctedUp.xpEvents.length, 5);
  assert.equal(correctedUp.xpEvents.reduce((sum, event) => sum + event.points, 0), 50);
});

test('only verified, post-connection, non-future step records can earn milestone XP', () => {
  const beforeTracking = {
    ...state,
    stepTrackingStartedOn: currentDate,
  };
  assert.equal(
    awardStepMilestoneXp(beforeTracking, [dayRecord('2026-12-17', 15000)], currentDate),
    beforeTracking
  );
  assert.equal(
    awardStepMilestoneXp(state, [dayRecord('2026-12-19', 15000)], currentDate),
    state
  );
  assert.equal(
    awardStepMilestoneXp(state, [dayRecord(currentDate, 15000, {rewardEligible: false})], currentDate),
    state
  );
});

test('weekly walking challenge locks for the week and counts only known synced records', () => {
  const selected = selectWalkingChallenge(null, 'walk-50k-week', currentDate, 10000);
  assert.equal(selected.weekStart, '2026-12-14');
  assert.equal(selectWalkingChallenge(selected, 'walk-10k-five-days', currentDate, 10000), selected);

  const progress = getWalkingChallengeProgress([
    dayRecord('2026-12-14', 20000),
    dayRecord('2026-12-16', 30000),
  ], selected, currentDate);
  assert.equal(progress.status, 'complete');
  assert.equal(progress.progress, 50000);
  assert.equal(progress.rewardXp, 20);
});

test('walking challenges never reward manual or unverified step records', () => {
  const selected = selectWalkingChallenge(null, 'walk-50k-week', currentDate, 10000);
  const progress = getWalkingChallengeProgress([
    dayRecord('2026-12-14', 50000, {rewardEligible: false}),
  ], selected, currentDate);

  assert.equal(progress.status, 'in-progress');
  assert.equal(progress.progress, 0);
});

test('weekly goal challenge snapshots its goal and returns to selection the next week', () => {
  const selected = selectWalkingChallenge(null, 'walk-goal-seven-days', currentDate, 12000);
  assert.equal(selected.goal, 12000);
  const progress = getWalkingChallengeProgress([
    dayRecord('2026-12-14', 11000),
    dayRecord('2026-12-15', 12000),
  ], selected, currentDate);
  assert.equal(progress.progress, 1);
  assert.equal(progress.status, 'in-progress');

  const nextWeek = selectWalkingChallenge(selected, 'walk-10k-five-days', '2026-12-21', 10000);
  assert.equal(nextWeek.weekStart, '2026-12-21');
  assert.equal(nextWeek.id, 'walk-10k-five-days');
});

test('Health Connect date conversion respects timezone offsets and midnight buckets', () => {
  assert.equal(
    toHealthConnectLocalDate('2026-12-18T18:30:00.000Z', '+05:30'),
    '2026-12-19'
  );
  assert.equal(
    toHealthConnectLocalDate('2026-12-18T23:59:59.000Z', '-05:00'),
    '2026-12-18'
  );
  assert.equal(toHealthConnectLocalDate('2026-12-18T00:00:00', '+05:30'), '2026-12-18');
  assert.equal(
    toHealthConnectLocalDate('2026-12-18T18:30:00.000Z', {id: '+05:30', totalSeconds: 19800}),
    '2026-12-19'
  );
  assert.equal(
    toHealthConnectLocalDate('2026-12-18T00:00-05:00[America/New_York]', null),
    '2026-12-18'
  );
  assert.equal(getRecentStepStartDate('2026-12-18'), '2026-11-19');

  const midnight = new Date(getLocalMidnightIso('2026-12-18'));
  assert.equal(midnight.getFullYear(), 2026);
  assert.equal(midnight.getMonth(), 11);
  assert.equal(midnight.getDate(), 18);
  assert.equal(midnight.getHours(), 0);
});
