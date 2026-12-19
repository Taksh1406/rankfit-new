const {getXpProgress} = require('./progression');
const {
  getCompletedWorkoutCount,
  getCompletedWorkoutDays,
  getPersonalRecordHistory,
  isValidDate,
  normalizeExerciseName,
} = require('./trainingAnalytics');
const {daysBetween, startOfWeek} = require('./dates');
const {normalizeStepRecords, weekStartForDate} = require('./stepTracking');

const ACHIEVEMENTS = Object.freeze([
  {id: 'first-workout', title: 'First Workout', description: 'Complete your first workout.', target: 1, xp: 10, metric: 'workouts'},
  {id: 'workouts-10', title: '10 Workouts', description: 'Complete 10 workouts.', target: 10, xp: 25, metric: 'workouts'},
  {id: 'workouts-50', title: '50 Workouts', description: 'Complete 50 workouts.', target: 50, xp: 75, metric: 'workouts'},
  {id: 'workouts-100', title: '100 Workouts', description: 'Complete 100 workouts.', target: 100, xp: 150, metric: 'workouts'},
  {id: 'first-pr', title: 'First Personal Record', description: 'Set your first personal record.', target: 1, xp: 10, metric: 'first-pr'},
  {id: 'prs-three-exercises', title: 'Progress Across Three Exercises', description: 'Set personal records in three exercises.', target: 3, xp: 30, metric: 'pr-exercises'},
  {id: 'level-5', title: 'Level 5', description: 'Reach level 5.', target: 5, xp: 25, metric: 'level'},
  {id: 'level-10', title: 'Level 10', description: 'Reach level 10.', target: 10, xp: 50, metric: 'level'},
  {id: 'steady-week', title: 'Steady Week', description: 'Complete workouts on two days in one week.', target: 2, xp: 20, metric: 'two-day-week'},
  {id: 'steady-month', title: 'Steady Month', description: 'Complete workouts on two days per week for four consecutive weeks.', target: 4, xp: 50, metric: 'consistent-weeks'},
  {id: 'first-5k', title: 'First 5K', description: 'Reach 5,000 verified steps in one day.', target: 1, xp: 0, metric: 'step-threshold', steps: 5000},
  {id: 'daily-walker', title: 'Daily Walker', description: 'Reach 10,000 verified steps in one day.', target: 1, xp: 0, metric: 'step-threshold', steps: 10000},
  {id: 'walking-machine', title: 'Walking Machine', description: 'Reach 15,000 verified steps in one day.', target: 1, xp: 0, metric: 'step-threshold', steps: 15000},
  {id: 'consistent-walker', title: 'Consistent Walker', description: 'Reach your recorded daily step goal on five days in one week.', target: 5, xp: 0, metric: 'step-goal-days'},
  {id: 'weekly-walking-champion', title: 'Weekly Walking Champion', description: 'Reach your recorded daily step goal on seven days in one week.', target: 7, xp: 0, metric: 'step-goal-days'},
]);

const countDistinctWorkoutDaysByWeek = (xpEvents, asOfDate) => {
  const daysByWeek = new Map();
  getCompletedWorkoutDays(xpEvents, 'all', asOfDate).forEach(date => {
    const weekStart = startOfWeek(new Date(`${date}T12:00:00`));
    const days = daysByWeek.get(weekStart) || new Set();
    days.add(date);
    daysByWeek.set(weekStart, days);
  });
  return daysByWeek;
};

const longestConsistentWeekRun = daysByWeek => {
  const qualifyingWeeks = [...daysByWeek.entries()]
    .filter(([, days]) => days.size >= 2)
    .map(([week]) => week)
    .sort();
  let longest = 0;
  let current = 0;
  let previous = null;
  qualifyingWeeks.forEach(week => {
    const consecutive = previous && daysBetween(previous, week) === 7;
    current = consecutive ? current + 1 : 1;
    longest = Math.max(longest, current);
    previous = week;
  });
  return longest;
};

const getAchievementProgress = (state, asOfDate) => {
  const xpEvents = Array.isArray(state && state.xpEvents) ? state.xpEvents : [];
  if (!isValidDate(asOfDate)) return ACHIEVEMENTS.map(achievement => ({
    ...achievement,
    progress: 0,
    unlocked: false,
    unlockedAt: null,
  }));
  const sets = Array.isArray(state && state.sets) ? state.sets : [];
  const stepDays = normalizeStepRecords(state && state.stepDays)
    .filter(record => record.rewardEligible);
  const pastXpEvents = xpEvents.filter(event =>
    event &&
    isValidDate(event.date) &&
    event.date <= asOfDate
  );
  const workoutCount = getCompletedWorkoutCount(xpEvents, 'all', asOfDate);
  const prHistory = getPersonalRecordHistory(sets, 'all', asOfDate);
  const distinctPrExercises = new Set(prHistory.map(record => normalizeExerciseName(record.exercise)));
  const weeks = countDistinctWorkoutDaysByWeek(xpEvents, asOfDate);
  const consistentWeeks = longestConsistentWeekRun(weeks);
  const stepGoalDaysByWeek = new Map();
  stepDays.forEach(record => {
    if (record.steps < record.goalAtSync) return;
    const weekStart = weekStartForDate(record.date);
    const days = stepGoalDaysByWeek.get(weekStart) || new Set();
    days.add(record.date);
    stepGoalDaysByWeek.set(weekStart, days);
  });
  const bestStepGoalDays = Math.max(0, ...[...stepGoalDaysByWeek.values()].map(days => days.size));
  const level = getXpProgress(pastXpEvents).level;
  const unlockedEvents = new Map(pastXpEvents
    .filter(event => event && typeof event.id === 'string')
    .map(event => [event.id, event]));

  return ACHIEVEMENTS.map(achievement => {
    let progress = 0;
    if (achievement.metric === 'workouts') progress = Math.min(workoutCount, achievement.target);
    if (achievement.metric === 'first-pr') progress = Math.min(prHistory.length > 0 ? 1 : 0, achievement.target);
    if (achievement.metric === 'pr-exercises') progress = Math.min(distinctPrExercises.size, achievement.target);
    if (achievement.metric === 'level') progress = Math.min(level, achievement.target);
    if (achievement.metric === 'two-day-week') {
      progress = Math.min(Math.max(0, ...[...weeks.values()].map(days => days.size)), achievement.target);
    }
    if (achievement.metric === 'consistent-weeks') progress = Math.min(consistentWeeks, achievement.target);
    if (achievement.metric === 'step-threshold') {
      progress = Math.min(stepDays.some(record => record.steps >= achievement.steps) ? 1 : 0, achievement.target);
    }
    if (achievement.metric === 'step-goal-days') progress = Math.min(bestStepGoalDays, achievement.target);

    const unlockedEvent = unlockedEvents.get(`achievement:${achievement.id}`);
    return {
      ...achievement,
      progress,
      unlocked: Boolean(unlockedEvent),
      unlockedAt: unlockedEvent ? unlockedEvent.date : null,
    };
  });
};

const awardEligibleAchievements = (state, date) => {
  if (!state || !isValidDate(date) || !Array.isArray(state.xpEvents) || !Array.isArray(state.sets)) return state;
  const existingIds = new Set(state.xpEvents.map(event => event && event.id));
  const earned = getAchievementProgress(state, date)
    .filter(achievement =>
      !existingIds.has(`achievement:${achievement.id}`) &&
      achievement.progress >= achievement.target
    );
  if (!earned.length) return state;
  return {
    ...state,
    xpEvents: [
      ...state.xpEvents,
      ...earned.map(achievement => ({
        id: `achievement:${achievement.id}`,
        kind: 'achievement',
        date,
        points: achievement.xp,
        label: achievement.title,
      })),
    ],
  };
};

const refreshAchievements = (state, date) => {
  let nextState = state;
  for (let attempt = 0; attempt <= ACHIEVEMENTS.length; attempt++) {
    const updated = awardEligibleAchievements(nextState, date);
    if (updated === nextState) break;
    nextState = updated;
  }
  return nextState;
};

module.exports = {
  ACHIEVEMENTS,
  getAchievementProgress,
  refreshAchievements,
};
