const {startOfWeek} = require('./dates');
const {getCompletedWorkoutDays, isValidDate, isValidWorkoutSet} = require('./trainingAnalytics');

const addDays = (dateString, count) => {
  const date = new Date(`${dateString}T00:00:00.000Z`);
  date.setUTCDate(date.getUTCDate() + count);
  return date.toISOString().slice(0, 10);
};

const getScheduledWeekdays = schedule => new Set(
  schedule && typeof schedule === 'object' && !Array.isArray(schedule)
    ? Object.keys(schedule).filter(day => /^[0-6]$/.test(day)).map(Number)
    : []
);

const getCompletedWorkoutDates = (xpEvents, asOfDate) =>
  new Set(getCompletedWorkoutDays(xpEvents, 'all', asOfDate));

const getWeekday = dateString => new Date(`${dateString}T00:00:00.000Z`).getUTCDay();

const getWorkoutDayStatus = (date, scheduledWeekdays, completedDates, asOfDate) => {
  if (completedDates.has(date)) return 'completed';
  const isScheduled = scheduledWeekdays.has(getWeekday(date));
  if (isScheduled && date >= asOfDate) return 'planned';
  if (date > asOfDate) return 'future';
  return isScheduled ? 'missed' : 'rest';
};

const getWorkoutStreaks = (xpEvents, schedule, asOfDate) => {
  if (!isValidDate(asOfDate)) {
    return {current: 0, longest: 0, unit: 'scheduled workouts', hasSchedule: false};
  }
  const scheduledWeekdays = getScheduledWeekdays(schedule);
  const completedDates = getCompletedWorkoutDates(xpEvents, asOfDate);
  if (!scheduledWeekdays.size || !completedDates.size) {
    return {current: 0, longest: 0, unit: 'scheduled workouts', hasSchedule: scheduledWeekdays.size > 0};
  }

  const firstCompletedDate = [...completedDates].sort()[0];
  let date = firstCompletedDate;
  let activeRun = 0;
  let longest = 0;

  while (date <= asOfDate) {
    if (scheduledWeekdays.has(getWeekday(date))) {
      if (completedDates.has(date)) activeRun += 1;
      else activeRun = 0;
      longest = Math.max(longest, activeRun);
    }
    date = addDays(date, 1);
  }

  return {
    current: activeRun,
    longest,
    unit: 'scheduled workouts',
    hasSchedule: true,
  };
};

const getWorkoutConsistency = (xpEvents, schedule, asOfDate) => {
  if (!isValidDate(asOfDate)) {
    return {
      weekly: {completed: 0, planned: 0, percentage: null},
      monthly: {completed: 0, planned: 0, percentage: null},
    };
  }

  const scheduledWeekdays = getScheduledWeekdays(schedule);
  const completedDates = getCompletedWorkoutDates(xpEvents, asOfDate);
  const weekStart = startOfWeek(new Date(`${asOfDate}T12:00:00`));
  const monthStart = `${asOfDate.slice(0, 7)}-01`;
  const countRange = startDate => {
    let completed = 0;
    let planned = 0;
    for (let date = startDate; date <= asOfDate; date = addDays(date, 1)) {
      if (!scheduledWeekdays.has(getWeekday(date))) continue;
      planned += 1;
      if (completedDates.has(date)) completed += 1;
    }
    return {
      completed,
      planned,
      percentage: planned ? Math.round((completed / planned) * 100) : null,
    };
  };

  return {
    weekly: countRange(weekStart),
    monthly: countRange(monthStart),
  };
};

const getWorkoutCalendar = (xpEvents, schedule, year, month, asOfDate) => {
  if (
    !Number.isInteger(year) ||
    year < 1 ||
    !Number.isInteger(month) ||
    month < 1 ||
    month > 12 ||
    !isValidDate(asOfDate)
  ) return [];

  const scheduledWeekdays = getScheduledWeekdays(schedule);
  const completedDates = getCompletedWorkoutDates(xpEvents, asOfDate);
  const monthStart = `${year}-${String(month).padStart(2, '0')}-01`;
  const numberOfDays = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const leadingDays = getWeekday(monthStart);
  const cells = Array.from({length: leadingDays}, () => null);

  for (let day = 1; day <= numberOfDays; day++) {
    const date = `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    const status = getWorkoutDayStatus(date, scheduledWeekdays, completedDates, asOfDate);
    cells.push({date, day, status});
  }
  while (cells.length % 7) cells.push(null);

  const weeks = [];
  for (let index = 0; index < cells.length; index += 7) {
    weeks.push(cells.slice(index, index + 7));
  }
  return weeks;
};

const getWorkoutDateDetails = (xpEvents, schedule, sets, date, asOfDate) => {
  if (!isValidDate(date) || !isValidDate(asOfDate)) return null;
  const scheduledWeekdays = getScheduledWeekdays(schedule);
  const completedDates = getCompletedWorkoutDates(xpEvents, asOfDate);
  const weekday = getWeekday(date);
  const isScheduled = scheduledWeekdays.has(weekday);
  const workoutName = isScheduled && schedule && typeof schedule[weekday] === 'string'
    ? schedule[weekday].trim() || 'Workout'
    : isScheduled
      ? 'Workout'
      : null;
  const dateSets = date <= asOfDate && Array.isArray(sets)
    ? sets.filter(set => isValidWorkoutSet(set) && set.d === date)
      .map(set => ({exercise: set.ex.trim(), weight: set.w, reps: set.r}))
    : [];
  return {
    date,
    status: getWorkoutDayStatus(date, scheduledWeekdays, completedDates, asOfDate),
    workoutName,
    sets: dateSets,
  };
};

module.exports = {
  getWorkoutCalendar,
  getWorkoutConsistency,
  getWorkoutDateDetails,
  getWorkoutStreaks,
};
