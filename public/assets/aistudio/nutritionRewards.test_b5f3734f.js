const assert = require('node:assert/strict');
const test = require('node:test');
const {createDefaultState} = require('../storage/rankfitStorage');
const {awardNutritionLoggingXp, getNutritionLoggingProgress} = require('./nutritionRewards');

const meal = (date, category = 'snack', name = category) => ({
  d: date,
  name,
  category,
  kcal: 200,
});

test('first food log reward is one-time and a meal edit does not create rewards by itself', () => {
  const date = '2026-12-18';
  const state = {...createDefaultState(), meals: [meal(date)]};
  const rewarded = awardNutritionLoggingXp(state, date);
  const repeated = awardNutritionLoggingXp(rewarded, date);

  assert.deepEqual(rewarded.xpEvents.map(event => [event.id, event.points]), [
    ['nutrition:first-log', 5],
  ]);
  assert.equal(repeated, rewarded);
  const emptyState = {...state, meals: []};
  assert.equal(awardNutritionLoggingXp(emptyState, date), emptyState);
});

test('all-main-meals reward is date-specific and cannot be farmed by deleting and re-adding', () => {
  const date = '2026-12-18';
  let state = {
    ...createDefaultState(),
    meals: [
      meal(date, 'breakfast'),
      meal(date, 'lunch'),
    ],
  };
  state = awardNutritionLoggingXp(state, date);
  assert.equal(state.xpEvents.some(event => event.id === `nutrition:main-meals:${date}`), false);

  state = {...state, meals: [...state.meals, meal(date, 'dinner')]};
  state = awardNutritionLoggingXp(state, date);
  assert.equal(state.xpEvents.find(event => event.id === `nutrition:main-meals:${date}`).points, 10);
  const eventCount = state.xpEvents.length;
  state = {...state, meals: state.meals.filter(item => item.category !== 'dinner')};
  state = awardNutritionLoggingXp({...state, meals: [...state.meals, meal(date, 'dinner')]}, date);
  assert.equal(state.xpEvents.length, eventCount);
});

test('five- and seven-day logging rewards use distinct dates and do not require nutrition targets', () => {
  const dates = [
    '2026-12-14',
    '2026-12-15',
    '2026-12-16',
    '2026-12-17',
    '2026-12-18',
    '2026-12-19',
    '2026-12-20',
  ];
  let state = {
    ...createDefaultState(),
    meals: dates.map(date => meal(date)),
  };
  state = awardNutritionLoggingXp(state, dates[4]);
  assert.equal(getNutritionLoggingProgress(state.meals, dates[4]).loggedDays, 5);
  assert.equal(state.xpEvents.some(event => event.id.startsWith('nutrition:consistency:5-days:')), true);
  assert.equal(state.xpEvents.some(event => event.id.startsWith('quest:nutrition:7-days:')), false);

  state = awardNutritionLoggingXp(state, dates[6]);
  assert.equal(getNutritionLoggingProgress(state.meals, dates[6]).sevenDayComplete, true);
  const weeklyEvent = state.xpEvents.find(event => event.id.startsWith('quest:nutrition:7-days:'));
  assert.equal(weeklyEvent.points, 30);
  assert.equal(awardNutritionLoggingXp(state, dates[6]), state);
});

test('future-dated meals do not count toward current-week nutrition consistency', () => {
  const meals = [
    meal('2026-12-14'),
    meal('2026-12-15'),
    meal('2026-12-16'),
    meal('2026-12-17'),
    meal('2026-12-18'),
    meal('2026-12-19'),
    meal('2026-12-20'),
  ];
  assert.equal(getNutritionLoggingProgress(meals, '2026-12-18').loggedDays, 5);
  assert.equal(getNutritionLoggingProgress(meals, '2026-12-18').sevenDayComplete, false);
});
