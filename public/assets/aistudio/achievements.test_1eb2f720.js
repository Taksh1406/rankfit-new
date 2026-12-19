const assert = require('node:assert/strict');
const test = require('node:test');
const {ACHIEVEMENTS, getAchievementProgress, refreshAchievements} = require('./achievements');
const {getXpProgress} = require('./progression');

const makeDate = offset => new Date(Date.UTC(2026, 0, 1 + offset)).toISOString().slice(0, 10);

test('a first personal record unlocks once without changing historical XP events', () => {
  const historicalEvent = {
    id: 'calories:2026-12-17',
    kind: 'calories',
    date: '2026-12-17',
    points: 25,
    label: 'Historical calorie event',
  };
  const state = {
    xpEvents: [historicalEvent],
    sets: [{d: '2026-12-18', ex: 'Bench Press', w: 60, r: 8}],
  };
  const refreshed = refreshAchievements(state, '2026-12-18');

  assert.equal(state.xpEvents.length, 1);
  assert.equal(refreshed.xpEvents[0], historicalEvent);
  assert.deepEqual(refreshed.xpEvents.slice(1).map(event => ({
    id: event.id,
    kind: event.kind,
    points: event.points,
  })), [{id: 'achievement:first-pr', kind: 'achievement', points: 10}]);
  assert.equal(refreshed.xpEvents.some(event => event.id === 'achievement:first-workout'), false);
  assert.equal(refreshAchievements(refreshed, '2026-12-18'), refreshed);
  assert.equal(getAchievementProgress(refreshed, '2026-12-18').find(item => item.id === 'first-pr').unlocked, true);
});

test('workout, strength, level and consistency achievements unlock once with transparent rewards', () => {
  const historicalCalorieEvent = {
    id: 'calories:2025-12-31',
    kind: 'calories',
    date: '2025-12-31',
    points: 25,
    label: 'Historical calorie event',
  };
  const xpEvents = [historicalCalorieEvent, ...Array.from({length: 100}, (_, index) => {
    const date = makeDate(index);
    return {
      id: `workout:${date}`,
      kind: 'workout',
      date,
      points: 50,
      label: 'Completed workout',
    };
  })];
  const sets = [
    {d: makeDate(0), ex: 'Bench Press', w: 60, r: 8},
    {d: makeDate(1), ex: 'Squat', w: 80, r: 5},
    {d: makeDate(2), ex: 'Deadlift', w: 100, r: 3},
  ];
  const state = {xpEvents, sets};
  const refreshed = refreshAchievements(state, makeDate(99));
  const achievementEvents = refreshed.xpEvents.filter(event => event.kind === 'achievement');

  const nonWalkingAchievements = ACHIEVEMENTS.filter(achievement =>
    !achievement.metric.startsWith('step-')
  );
  assert.equal(achievementEvents.length, nonWalkingAchievements.length);
  assert.deepEqual(new Set(achievementEvents.map(event => event.id)), new Set(
    nonWalkingAchievements.map(achievement => `achievement:${achievement.id}`)
  ));
  assert.equal(achievementEvents.every(event => event.points > 0), true);
  assert.equal(refreshed.xpEvents.filter(event => event.kind === 'calories').length, 1);
  assert.equal(refreshed.xpEvents[0], historicalCalorieEvent);
  assert.equal(
    getAchievementProgress(refreshed, makeDate(99))
      .filter(item => !item.metric.startsWith('step-'))
      .every(item => item.unlocked),
    true
  );
  assert.equal(
    getXpProgress(refreshed.xpEvents).totalXp,
    5025 + ACHIEVEMENTS.reduce((total, achievement) => total + achievement.xp, 0)
  );
  assert.equal(refreshAchievements(refreshed, makeDate(99)), refreshed);
});

test('invalid achievement dates do not create malformed XP events', () => {
  const state = {xpEvents: [], sets: [{d: '2026-12-18', ex: 'Bench Press', w: 60, r: 8}]};
  assert.equal(refreshAchievements(state, 'not-a-date'), state);
  assert.equal(getAchievementProgress(state, 'not-a-date').every(item => item.progress === 0), true);
});

test('verified walking achievements unlock once without separate XP rewards', () => {
  const stepDays = Array.from({length: 7}, (_, index) => {
    const date = `2026-12-${String(14 + index).padStart(2, '0')}`;
    return {
      date,
      steps: 15000,
      goalAtSync: 10000,
      source: 'health-connect',
      syncedAt: `${date}T22:00:00.000Z`,
      rewardEligible: true,
    };
  });
  const state = {xpEvents: [], sets: [], stepDays};
  const refreshed = refreshAchievements(state, '2026-12-20');
  const walkingEvents = refreshed.xpEvents.filter(event => event.id.startsWith('achievement:first-5k') ||
    event.id.startsWith('achievement:daily-walker') ||
    event.id.startsWith('achievement:walking-machine') ||
    event.id.startsWith('achievement:consistent-walker') ||
    event.id.startsWith('achievement:weekly-walking-champion'));

  assert.equal(walkingEvents.length, 5);
  assert.ok(walkingEvents.every(event => event.points === 0));
  assert.equal(refreshAchievements(refreshed, '2026-12-20'), refreshed);
  assert.equal(
    getAchievementProgress(refreshed, '2026-12-20')
      .filter(item => item.metric.startsWith('step-'))
      .every(item => item.unlocked),
    true
  );
});

test('unverified step days do not unlock walking achievements', () => {
  const state = {
    xpEvents: [],
    sets: [],
    stepDays: [{
      date: '2026-12-18',
      steps: 20000,
      goalAtSync: 10000,
      source: 'health-connect',
      syncedAt: '2026-12-18T22:00:00.000Z',
      rewardEligible: false,
    }],
  };
  const refreshed = refreshAchievements(state, '2026-12-18');

  assert.equal(refreshed.xpEvents.some(event => event.id.startsWith('achievement:first-5k')), false);
  assert.equal(getAchievementProgress(state, '2026-12-18')
    .filter(item => item.metric.startsWith('step-'))
    .every(item => !item.unlocked && item.progress === 0), true);
});
