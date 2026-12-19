const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const today = () => new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10);
const daysBetween = (from, to) => Math.floor((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86400000);
const localDateString = date => new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 10);

const dateForWeekday = (monday, day) => {
  const date = new Date(`${monday}T12:00:00`);
  date.setDate(date.getDate() + ((day + 6) % 7));
  return localDateString(date);
};

const shiftMonth = (dateString, offset) => {
  if (typeof dateString !== 'string' || !Number.isInteger(offset)) return null;
  const parsed = new Date(`${dateString}T00:00:00.000Z`);
  if (!Number.isFinite(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== dateString) return null;
  parsed.setUTCDate(1);
  parsed.setUTCMonth(parsed.getUTCMonth() + offset);
  return parsed.toISOString().slice(0, 10);
};

const startOfWeek = (currentDate = new Date()) => {
  const date = new Date(currentDate);
  date.setDate(date.getDate() - ((date.getDay() + 6) % 7));
  return localDateString(date);
};

module.exports = {dateForWeekday, daysBetween, localDateString, shiftMonth, startOfWeek, today, WEEKDAYS};
