const {isValidDate} = require('./trainingAnalytics');

const DEFAULT_STEP_GOAL = 10000;
const WALKING_XP_MILESTONES = Object.freeze([
  {steps: 5000, totalXp: 10, xp: 10},
  {steps: 7500, totalXp: 15, xp: 5},
  {steps: 10000, totalXp: 25, xp: 10},
  {steps: 12500, totalXp: 35, xp: 10},
  {steps: 15000, totalXp: 50, xp: 15},
]);
const WALKING_CHALLENGES = Object.freeze([
  {id: 'walk-10k-five-days', title: '10,000 steps on five days', metric: 'threshold-days', threshold: 10000, target: 5, rewardXp: 20},
  {id: 'walk-50k-week', title: 'Accumulate 50,000 steps this week', metric: 'total-steps', target: 50000, rewardXp: 20},
  {id: 'walk-goal-seven-days', title: 'Reach your daily goal on seven days', metric: 'goal-days', target: 7, rewardXp: 20},
]);
const CHALLENGE_BY_ID = new Map(WALKING_CHALLENGES.map(challenge => [challenge.id, challenge]));
const STEP_LENGTH_METERS = 0.75;

const isPositiveSafeInteger = value => Number.isSafeInteger(value) && value > 0;

const validateStepGoal = value => {
  if (typeof value === 'string' && value.trim() === '') return null;
  const parsed = typeof value === 'number' ? value : Number(value);
  return isPositiveSafeInteger(parsed) ? parsed : null;
};

const isValidStepRecord = record => (
  record !== null &&
  typeof record === 'object' &&
  isValidDate(record.date) &&
  Number.isSafeInteger(record.steps) &&
  record.steps >= 0 &&
  isPositiveSafeInteger(record.goalAtSync) &&
  record.source === 'health-connect' &&
  typeof record.syncedAt === 'string' &&
  Number.isFinite(Date.parse(record.syncedAt)) &&
  typeof record.rewardEligible === 'boolean'
);

const normalizeStepRecords = records => {
  if (!Array.isArray(records)) return [];
  const byDate = new Map();
  records.forEach(record => {
    if (!isValidStepRecord(record)) return;
    const previous = byDate.get(record.date);
    if (!previous || Date.parse(record.syncedAt) >= Date.parse(previous.syncedAt)) {
      byDate.set(record.date, {...record});
    }
  });
  return [...byDate.values()].sort((a, b) => a.date.localeCompare(b.date));
};

const mergeStepRecords = (existing, incoming, currentGoal) => {
  const goal = validateStepGoal(currentGoal) || DEFAULT_STEP_GOAL;
  const byDate = new Map(normalizeStepRecords(existing).map(record => [record.date, record]));
  normalizeStepRecords(incoming).forEach(record => {
    const previous = byDate.get(record.date);
    byDate.set(record.date, {
      ...record,
      goalAtSync: previous ? previous.goalAtSync : record.goalAtSync || goal,
    });
  });
  return [...byDate.values()].sort((a, b) => a.date.localeCompare(b.date));
};

const addCalendarDays = (date, amount) => {
  const shifted = new Date(`${date}T00:00:00.000Z`);
  shifted.setUTCDate(shifted.getUTCDate() + amount);
  return shifted.toISOString().slice(0, 10);
};

const weekStartForDate = date => {
  if (!isValidDate(date)) return null;
  const weekday = new Date(`${date}T00:00:00.000Z`).getUTCDay();
  return addCalendarDays(date, -((weekday + 6) % 7));
};

const monthStartForDate = date => isValidDate(date) ? `${date.slice(0, 7)}-01` : null;

const getStepActivityStatus = (steps, goal = DEFAULT_STEP_GOAL) => {
  if (!Number.isSafeInteger(steps) || steps < 0) return 'unknown';
  if (steps === 0) return 'no-activity';
  return steps >= (validateStepGoal(goal) || DEFAULT_STEP_GOAL) ? 'goal-reached' : 'in-progress';
};

const addStepWindow = (stepMap, startDate, dayCount) => {
  const result = [];
  for (let index = 0; index < dayCount; index++) {
    const date = addCalendarDays(startDate, index);
    result.push({date, value: stepMap.has(date) ? stepMap.get(date).steps : null});
  }
  return result;
};

const makePeriodSeries = (stepMap, currentDate, count, period) => {
  const result = [];
  const weekStart = weekStartForDate(currentDate);
  const monthStart = monthStartForDate(currentDate);
  for (let index = count - 1; index >= 0; index--) {
    let startDate;
    let endDate;
    let label;
    if (period === 'week') {
      startDate = addCalendarDays(weekStart, -7 * index);
      endDate = addCalendarDays(startDate, 6);
      label = startDate.slice(5);
    } else {
      const monthDate = new Date(`${monthStart}T00:00:00.000Z`);
      monthDate.setUTCMonth(monthDate.getUTCMonth() - index);
      startDate = monthDate.toISOString().slice(0, 10);
      const nextMonth = new Date(`${startDate}T00:00:00.000Z`);
      nextMonth.setUTCMonth(nextMonth.getUTCMonth() + 1);
      endDate = addCalendarDays(nextMonth.toISOString().slice(0, 10), -1);
      label = startDate.slice(0, 7);
    }
    const records = [...stepMap.entries()]
      .filter(([date]) => date >= startDate && date <= endDate && date <= currentDate)
      .map(([, record]) => record);
    result.push({
      label,
      value: records.length
        ? records.reduce((sum, record) => sum + record.steps, 0)
        : null,
      trackedDays: records.length,
      goalDays: records.filter(record => record.steps >= record.goalAtSync).length,
    });
  }
  return result;
};

const getStepAnalytics = (records, goal, currentDate) => {
  const dailyGoal = validateStepGoal(goal) || DEFAULT_STEP_GOAL;
  const validDate = isValidDate(currentDate);
  const stepDays = normalizeStepRecords(records).filter(record =>
    validDate && record.date <= currentDate
  );
  const stepMap = new Map(stepDays.map(record => [record.date, record]));
  const todayRecord = validDate ? stepMap.get(currentDate) || null : null;
  const weekStart = validDate ? weekStartForDate(currentDate) : null;
  const monthStart = validDate ? monthStartForDate(currentDate) : null;
  const weekDays = stepDays.filter(record => record.date >= weekStart);
  const monthDays = stepDays.filter(record => record.date >= monthStart);
  const sumSteps = entries => entries.reduce((sum, entry) => sum + entry.steps, 0);
  const goalDays = entries => entries.filter(entry => entry.steps >= entry.goalAtSync).length;
  const weekGoalDays = goalDays(weekDays);
  const monthGoalDays = goalDays(monthDays);
  const maxDay = stepDays.reduce((best, entry) => !best || entry.steps > best.steps ? entry : best, null);

  return {
    today: todayRecord ? todayRecord.steps : null,
    todayKnown: Boolean(todayRecord),
    todayGoal: dailyGoal,
    todayGoalReached: todayRecord ? todayRecord.steps >= dailyGoal : false,
    todayRemaining: todayRecord ? Math.max(0, dailyGoal - todayRecord.steps) : null,
    todayPercentage: todayRecord ? Math.round((todayRecord.steps / dailyGoal) * 100) : null,
    estimatedDistanceKm: todayRecord ? (todayRecord.steps * STEP_LENGTH_METERS) / 1000 : null,
    activityStatus: todayRecord ? getStepActivityStatus(todayRecord.steps, dailyGoal) : 'unknown',
    averageDailySteps: stepDays.length ? sumSteps(stepDays) / stepDays.length : null,
    trackedDays: stepDays.length,
    highestDay: maxDay ? {date: maxDay.date, steps: maxDay.steps} : null,
    weekly: {
      totalSteps: weekDays.length ? sumSteps(weekDays) : null,
      trackedDays: weekDays.length,
      goalDays: weekGoalDays,
      goalPercentage: weekDays.length ? Math.round((weekGoalDays / weekDays.length) * 100) : null,
    },
    monthly: {
      totalSteps: monthDays.length ? sumSteps(monthDays) : null,
      trackedDays: monthDays.length,
      goalDays: monthGoalDays,
      goalPercentage: monthDays.length ? Math.round((monthGoalDays / monthDays.length) * 100) : null,
    },
    dailySeries: validDate
      ? addStepWindow(stepMap, addCalendarDays(currentDate, -6), 7)
      : [],
    weeklySeries: validDate ? makePeriodSeries(stepMap, currentDate, 6, 'week') : [],
    monthlySeries: validDate ? makePeriodSeries(stepMap, currentDate, 6, 'month') : [],
  };
};

const awardStepMilestoneXp = (state, records, asOfDate) => {
  if (
    !state ||
    !Array.isArray(state.xpEvents) ||
    !Array.isArray(records) ||
    !isValidDate(asOfDate) ||
    !isValidDate(state.stepTrackingStartedOn)
  ) return state;

  const existingIds = new Set(state.xpEvents.map(event => event && event.id));
  const newEvents = [];
  normalizeStepRecords(records).forEach(record => {
    if (
      !record.rewardEligible ||
      record.date < state.stepTrackingStartedOn ||
      record.date > asOfDate
    ) return;
    WALKING_XP_MILESTONES.forEach(milestone => {
      const id = `steps:${record.date}:${milestone.steps}`;
      if (record.steps >= milestone.steps && !existingIds.has(id)) {
        newEvents.push({
          id,
          kind: 'steps',
          date: record.date,
          points: milestone.xp,
          label: `${milestone.steps.toLocaleString()} steps`,
        });
        existingIds.add(id);
      }
    });
  });
  return newEvents.length
    ? {...state, xpEvents: [...state.xpEvents, ...newEvents]}
    : state;
};

const selectWalkingChallenge = (currentChallenge, challengeId, currentDate, goal) => {
  const challenge = CHALLENGE_BY_ID.get(challengeId);
  const weekStart = weekStartForDate(currentDate);
  if (!challenge || !weekStart) return null;
  if (currentChallenge && currentChallenge.weekStart === weekStart) return currentChallenge;
  return {
    weekStart,
    id: challenge.id,
    goal: challenge.metric === 'goal-days' ? validateStepGoal(goal) || DEFAULT_STEP_GOAL : null,
  };
};

const getWalkingChallengeProgress = (records, selectedChallenge, currentDate) => {
  const currentWeek = weekStartForDate(currentDate);
  const challenge = selectedChallenge && CHALLENGE_BY_ID.get(selectedChallenge.id);
  if (!currentWeek || !challenge || selectedChallenge.weekStart !== currentWeek) {
    return {
      id: null,
      title: 'Optional walking challenge',
      progress: 0,
      target: 0,
      rewardXp: 0,
      status: selectedChallenge && challenge ? 'expired' : 'not-started',
      weekStart: currentWeek,
    };
  }

  const weekEnd = addCalendarDays(currentWeek, 6);
  const weekRecords = normalizeStepRecords(records).filter(record =>
    record.rewardEligible &&
    record.date >= currentWeek &&
    record.date <= weekEnd &&
    record.date <= currentDate
  );
  let progress;
  if (challenge.metric === 'total-steps') {
    progress = weekRecords.reduce((sum, record) => sum + record.steps, 0);
  } else {
    progress = weekRecords.filter(record =>
      record.steps >= (challenge.metric === 'goal-days' ? selectedChallenge.goal : challenge.threshold)
    ).length;
  }
  const complete = progress >= challenge.target;
  return {
    id: `quest:walking:${currentWeek}:${challenge.id}`,
    title: challenge.title,
    progress: Math.min(progress, challenge.target),
    rawProgress: progress,
    target: challenge.target,
    rewardXp: challenge.rewardXp,
    status: complete ? 'complete' : 'in-progress',
    weekStart: currentWeek,
    challengeId: challenge.id,
  };
};

const normalizeZoneOffset = zoneOffset => {
  if (typeof zoneOffset === 'string') {
    return /^(?:Z|[+-]\d{2}:\d{2})$/i.test(zoneOffset) ? zoneOffset : null;
  }
  if (!zoneOffset || typeof zoneOffset !== 'object') return null;
  if (typeof zoneOffset.id === 'string') return normalizeZoneOffset(zoneOffset.id);
  if (!Number.isSafeInteger(zoneOffset.totalSeconds) || Math.abs(zoneOffset.totalSeconds) > 64800) {
    return null;
  }
  const minutes = Math.trunc(zoneOffset.totalSeconds / 60);
  const sign = minutes < 0 ? '-' : '+';
  const absolute = Math.abs(minutes);
  return `${sign}${String(Math.floor(absolute / 60)).padStart(2, '0')}:${String(absolute % 60).padStart(2, '0')}`;
};

const toHealthConnectLocalDate = (timestamp, zoneOffset) => {
  if (typeof timestamp !== 'string') return null;
  const localDate = timestamp.match(/^(\d{4}-\d{2}-\d{2})(?:T|$)/);
  if (!localDate || !isValidDate(localDate[1])) return null;
  const offset = normalizeZoneOffset(zoneOffset);
  const timestampOffset = timestamp.match(/([+-]\d{2}:\d{2}|Z)(?:\[[^\]]+\])?$/i);
  if (offset && timestampOffset) {
    const timestampZone = timestampOffset[1].toUpperCase() === 'Z'
      ? 'Z'
      : timestampOffset[1];
    if (timestampZone === offset) return localDate[1];
    if (!Number.isFinite(Date.parse(timestamp))) return null;
    const [hours, minutes] = offset === 'Z'
      ? [0, 0]
      : offset.slice(1).split(':').map(Number);
    const offsetMinutes = offset === 'Z'
      ? 0
      : (hours * 60 + minutes) * (offset[0] === '+' ? 1 : -1);
    return new Date(Date.parse(timestamp) + offsetMinutes * 60000).toISOString().slice(0, 10);
  }
  if (offset || timestamp.includes('[') || timestampOffset) return localDate[1];
  if (!Number.isFinite(Date.parse(timestamp))) return null;
  const date = new Date(timestamp);
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

const getLocalMidnightIso = date => {
  if (!isValidDate(date)) return null;
  const [year, month, day] = date.split('-').map(Number);
  return new Date(year, month - 1, day).toISOString();
};

const getRecentStepStartDate = (currentDate, dayCount = 30) => (
  isValidDate(currentDate) && Number.isSafeInteger(dayCount) && dayCount > 0
    ? addCalendarDays(currentDate, -(dayCount - 1))
    : null
);

module.exports = {
  DEFAULT_STEP_GOAL,
  STEP_LENGTH_METERS,
  WALKING_CHALLENGES,
  WALKING_XP_MILESTONES,
  addCalendarDays,
  awardStepMilestoneXp,
  getLocalMidnightIso,
  getRecentStepStartDate,
  getStepActivityStatus,
  getStepAnalytics,
  getWalkingChallengeProgress,
  isValidStepRecord,
  mergeStepRecords,
  normalizeStepRecords,
  selectWalkingChallenge,
  toHealthConnectLocalDate,
  validateStepGoal,
  weekStartForDate,
};
