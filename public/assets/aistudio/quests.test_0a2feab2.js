const assert = require('node:assert/strict');
const test = require('node:test');
const {awardCompletedQuestXp, getQuestProgress} = require('./quests');

const date = '2026-12-18';

test('daily workout quests appear only on scheduled days and rest days have no reward', () => {
  const state = {
    schedule: {'5': 'Full body'},
    xpEvents: [],
  };
  const planned = getQuestProgress(state, date).daily;
  const rest = getQuestProgress(state, '2026-12-19').daily;

  assert.equal(planned.status, 'in-progress');
  assert.equal(planned.progress, 0);
  assert.equal(planned.target, 1);
  assert.equal(planned.rewardXp, 10);
  assert.equal(rest.status, 'rest-day');
  assert.equal(rest.restDay, true);
  assert.equal(rest.rewardXp, 0);
});

test('weekly quest progress uses distinct completed-workout days and stays capped', () => {
  const state = {
    schedule: {'1': 'Push', '3': 'Pull', '5': 'Legs', '6': 'Optional'},
    xpEvents: [
      {id: 'workout:2026-12-14', kind: 'workout', date: '2026-12-14'},
      {id: 'workout:duplicate:2026-12-14', kind: 'workout', date: '2026-12-14'},
      {id: 'workout:2026-12-16', kind: 'workout', date: '2026-12-16'},
      {id: 'workout:2026-12-18', kind: 'workout', date: '2026-12-18'},
      {id: 'challenge:1', kind: 'challenge', date: '2026-12-18'},
    ],
  };
  const weekly = getQuestProgress(state, date).weekly;

  assert.equal(weekly.target, 2);
  assert.equal(weekly.progress, 2);
  assert.equal(weekly.status, 'complete');
  assert.equal(weekly.rewardXp, 20);
});

test('a one-day plan gets a one-day weekly goal and no-plan defaults remain modest', () => {
  assert.equal(getQuestProgress({schedule: {'1': 'Workout'}, xpEvents: []}, date).weekly.target, 1);
  assert.equal(getQuestProgress({schedule: {}, xpEvents: []}, date).weekly.target, 2);
});

test('quest rewards are one-time XP events and are based on completed workouts', () => {
  const state = {
    schedule: {'5': 'Workout'},
    xpEvents: [
      {id: 'workout:2026-12-14', kind: 'workout', date: '2026-12-14', points: 50, label: 'Workout'},
      {id: 'workout:2026-12-16', kind: 'workout', date: '2026-12-16', points: 50, label: 'Workout'},
      {id: 'workout:2026-12-18', kind: 'workout', date, points: 50, label: 'Workout'},
    ],
    sets: [{d: date, ex: 'Bench Press', w: 60, r: 8}],
  };
  const rewarded = awardCompletedQuestXp(state, date);
  const rewardEvents = rewarded.xpEvents.filter(event => event.kind === 'quest');

  assert.deepEqual(rewardEvents.map(event => [event.id, event.points]), [
    ['quest:daily:2026-12-18', 10],
    ['quest:weekly:2026-12-14', 20],
  ]);
  assert.equal(awardCompletedQuestXp(rewarded, date), rewarded);
  assert.equal(awardCompletedQuestXp({...state, xpEvents: []}, date).xpEvents.length, 0);
});

test('invalid quest dates safely return unavailable quests', () => {
  assert.equal(getQuestProgress({schedule: {}, xpEvents: []}, 'invalid').daily.status, 'unavailable');
  assert.equal(awardCompletedQuestXp({xpEvents: []}, 'invalid').xpEvents.length, 0);
});

test('a completed weekly walking challenge uses the quest ledger exactly once', () => {
  const state = {
    xpEvents: [],
    stepDays: [
      {
        date: '2026-12-14',
        steps: 25000,
        goalAtSync: 10000,
        source: 'health-connect',
        syncedAt: '2026-12-14T20:00:00.000Z',
        rewardEligible: true,
      },
      {
        date: '2026-12-16',
        steps: 25000,
        goalAtSync: 10000,
        source: 'health-connect',
        syncedAt: '2026-12-16T20:00:00.000Z',
        rewardEligible: true,
      },
    ],
    walkingChallenge: {
      weekStart: '2026-12-14',
      id: 'walk-50k-week',
      goal: null,
    },
  };

  const walking = getQuestProgress(state, '2026-12-18').walking;
  assert.equal(walking.status, 'complete');
  assert.equal(walking.progress, 50000);
  assert.equal(walking.rewardXp, 20);
  const rewarded = awardCompletedQuestXp(state, '2026-12-18');
  assert.deepEqual(rewarded.xpEvents.map(event => [event.id, event.points]), [
    ['quest:walking:2026-12-14:walk-50k-week', 20],
  ]);
  assert.equal(awardCompletedQuestXp(rewarded, '2026-12-18'), rewarded);
});
