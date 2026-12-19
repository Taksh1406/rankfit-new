const {dateForWeekday} = require('./dates');

const hasXpEvent = (xpEvents, eventId) => xpEvents.some(event => event.id === eventId);

const getWeeklyWorkoutCount = (xpEvents, weekStart, currentDate) => xpEvents
  .filter(event => event.kind === 'workout' && event.date >= weekStart && event.date <= currentDate)
  .length;

const getScheduledDays = schedule => Object.keys(schedule).map(Number).sort((a, b) => a - b);

const getCompletedScheduledWorkoutCount = (scheduledDays, xpEvents, weekStart) => scheduledDays
  .filter(day => hasXpEvent(xpEvents, `workout:${dateForWeekday(weekStart, day)}`))
  .length;

module.exports = {
  getCompletedScheduledWorkoutCount,
  getScheduledDays,
  getWeeklyWorkoutCount,
  hasXpEvent,
};
