const assert = require('node:assert/strict');
const test = require('node:test');
const {
  getWorkoutCalendar,
  getWorkoutConsistency,
  getWorkoutDateDetails,
  getWorkoutStreaks,
} = require('./streaks');

const schedule = {'1': 'Strength', '3': 'Conditioning', '5': 'Full body'};
const asOfDate = '2026-12-18';

test('workout streaks count consecutive scheduled sessions and skip planned rest days', () => {
  const xpEvents = [
    {kind: 'workout', date: '2026-12-14'},
    {kind: 'workout', date: '2026-12-16'},
    {kind: 'workout', date: '2026-12-18'},
    {kind: 'workout', date: '2026-12-18'},
    {kind: 'challenge', date: '2026-12-17'},
  ];

  assert.deepEqual(getWorkoutStreaks(xpEvents, schedule, asOfDate), {
    current: 3,
    longest: 3,
    unit: 'scheduled workouts',
    hasSchedule: true,
  });
  assert.equal(getWorkoutStreaks(xpEvents, schedule, '2026-12-19').current, 3);
  assert.equal(getWorkoutStreaks(xpEvents, {}, asOfDate).hasSchedule, false);
  assert.deepEqual(getWorkoutStreaks([], schedule, asOfDate), {
    current: 0,
    longest: 0,
    unit: 'scheduled workouts',
    hasSchedule: true,
  });
});

test('a missed scheduled workout breaks the current streak but not the historical longest', () => {
  const xpEvents = [
    {kind: 'workout', date: '2026-12-07'},
    {kind: 'workout', date: '2026-12-09'},
    {kind: 'workout', date: '2026-12-14'},
    {kind: 'workout', date: '2026-12-18'},
  ];

  assert.deepEqual(getWorkoutStreaks(xpEvents, schedule, asOfDate), {
    current: 1,
    longest: 2,
    unit: 'scheduled workouts',
    hasSchedule: true,
  });
});

test('weekly and month-to-date consistency count only scheduled days', () => {
  const xpEvents = [
    {kind: 'workout', date: '2026-12-14'},
    {kind: 'workout', date: '2026-12-16'},
    {kind: 'workout', date: '2026-12-18'},
    {kind: 'workout', date: '2026-12-18'},
    {kind: 'workout', date: '2026-12-17'},
  ];

  assert.deepEqual(getWorkoutConsistency(xpEvents, schedule, asOfDate), {
    weekly: {completed: 3, planned: 3, percentage: 100},
    monthly: {completed: 3, planned: 8, percentage: 38},
  });
  assert.deepEqual(getWorkoutConsistency([], {}, asOfDate), {
    weekly: {completed: 0, planned: 0, percentage: null},
    monthly: {completed: 0, planned: 0, percentage: null},
  });
});

test('workout calendar distinguishes completed, missed, rest and future days', () => {
  const xpEvents = [
    {kind: 'workout', date: '2026-12-18'},
    {kind: 'workout', date: '2026-12-18'},
  ];
  const calendar = getWorkoutCalendar(xpEvents, schedule, 2026, 12, asOfDate);
  const days = calendar.flat().filter(Boolean);

  assert.equal(calendar[0][0], null);
  assert.equal(calendar[0][2].status, 'rest');
  assert.equal(days.find(day => day.date === '2026-12-16').status, 'missed');
  assert.equal(days.find(day => day.date === '2026-12-17').status, 'rest');
  assert.equal(days.find(day => day.date === '2026-12-18').status, 'completed');
  assert.equal(days.find(day => day.date === '2026-12-19').status, 'future');
  assert.equal(days.find(day => day.date === '2026-12-21').status, 'planned');
  const pendingToday = getWorkoutCalendar([], schedule, 2026, 12, asOfDate)
    .flat()
    .filter(Boolean)
    .find(day => day.date === asOfDate);
  assert.equal(pendingToday.status, 'planned');
  assert.deepEqual(getWorkoutCalendar([], {}, 2026, 13, asOfDate), []);
});

test('workout calendar aligns weekdays and handles 28, 29, 30 and 31-day months', () => {
  const months = [
    {year: 2026, month: 2, days: 28},
    {year: 2024, month: 2, days: 29},
    {year: 2026, month: 4, days: 30},
    {year: 2026, month: 8, days: 31},
  ];

  months.forEach(({year, month, days}) => {
    const weeks = getWorkoutCalendar([], {}, year, month, asOfDate);
    const entries = weeks.flat().filter(Boolean);
    const firstDate = `${year}-${String(month).padStart(2, '0')}-01`;
    const firstWeekday = new Date(`${firstDate}T00:00:00.000Z`).getUTCDay();

    assert.equal(entries.length, days);
    assert.equal(weeks[0][firstWeekday].date, firstDate);
    assert.deepEqual(entries.map(day => day.day), Array.from({length: days}, (_, index) => index + 1));
    assert.ok(weeks.every(week => week.length === 7));
  });
});

test('calendar date details show only recorded sets and scheduled workout information', () => {
  const sets = [
    {d: '2026-12-18', ex: 'Bench Press', w: 60, r: 8},
    {d: '2026-12-18', ex: 'Squat', w: Infinity, r: 5},
    {d: '2026-12-17', ex: 'Deadlift', w: 100, r: 3},
  ];
  const completedEvents = [{kind: 'workout', date: '2026-12-18'}];

  assert.deepEqual(getWorkoutDateDetails(
    completedEvents,
    schedule,
    sets,
    '2026-12-18',
    asOfDate
  ), {
    date: '2026-12-18',
    status: 'completed',
    workoutName: 'Full body',
    sets: [{exercise: 'Bench Press', weight: 60, reps: 8}],
  });
  assert.deepEqual(getWorkoutDateDetails([], schedule, sets, '2026-12-21', asOfDate), {
    date: '2026-12-21',
    status: 'planned',
    workoutName: 'Strength',
    sets: [],
  });
  assert.deepEqual(getWorkoutDateDetails([], schedule, sets, '2026-12-17', asOfDate), {
    date: '2026-12-17',
    status: 'rest',
    workoutName: null,
    sets: [{exercise: 'Deadlift', weight: 100, reps: 3}],
  });
  assert.equal(getWorkoutDateDetails([], schedule, sets, 'invalid', asOfDate), null);
});
