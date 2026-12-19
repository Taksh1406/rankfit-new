const {getCompletedWorkoutDays, isValidDate} = require('./trainingAnalytics');
const {startOfWeek} = require('./dates');
const {getWalkingChallengeProgress} = require('./stepTracking');

const DAILY_QUEST_XP = 10;
const WEEKLY_QUEST_XP = 20;
const WEEKLY_QUEST_DEFAULT_TARGET = 2;
const WEEKLY_QUEST_MAX_TARGET = 2;

const getScheduledWeekdays = schedule => new Set(
  schedule && typeof schedule === 'object' && !Array.isArray(schedule)
    ? Object.keys(schedule).filter(day => /^[0-6]$/.test(day)).map(Number)
    : []
);

const getQuestProgress = (state, date) => {
  const xpEvents = Array.isArray(state && state.xpEvents) ? state.xpEvents : [];
  const schedule = state && state.schedule;
  const scheduledWeekdays = getScheduledWeekdays(schedule);
  if (!isValidDate(date)) {
    return {
      daily: {id: null, title: 'Daily workout quest', progress: 0, target: 0, rewardXp: 0, status: 'unavailable'},
      weekly: {id: null, title: 'Weekly consistency', progress: 0, target: WEEKLY_QUEST_DEFAULT_TARGET, rewardXp: WEEKLY_QUEST_XP, status: 'unavailable'},
      walking: getWalkingChallengeProgress(state && state.stepDays, state && state.walkingChallenge, date),
    };
  }

  const completedDays = getCompletedWorkoutDays(xpEvents, 'all', date);
  const completedSet = new Set(completedDays);
  const weekday = new Date(`${date}T00:00:00.000Z`).getUTCDay();
  const weekStart = startOfWeek(new Date(`${date}T12:00:00`));
  const weeklyDays = completedDays.filter(completedDate => completedDate >= weekStart);
  const weeklyTarget = scheduledWeekdays.size
    ? Math.min(WEEKLY_QUEST_MAX_TARGET, scheduledWeekdays.size)
    : WEEKLY_QUEST_DEFAULT_TARGET;
  const dailyScheduled = scheduledWeekdays.has(weekday);

  const daily = dailyScheduled
    ? {
        id: `quest:daily:${date}`,
        title: "Complete today's planned workout",
        progress: completedSet.has(date) ? 1 : 0,
        target: 1,
        rewardXp: DAILY_QUEST_XP,
        status: completedSet.has(date) ? 'complete' : 'in-progress',
        restDay: false,
      }
    : {
        id: `quest:daily:${date}`,
        title: 'Rest and recover',
        progress: 0,
        target: 0,
        rewardXp: 0,
        status: 'rest-day',
        restDay: true,
      };

  const weeklyProgress = Math.min(weeklyDays.length, weeklyTarget);
  const weekly = {
    id: `quest:weekly:${weekStart}`,
    title: `Complete workouts on ${weeklyTarget} different day${weeklyTarget === 1 ? '' : 's'} this week`,
    progress: weeklyProgress,
    target: weeklyTarget,
    rewardXp: WEEKLY_QUEST_XP,
    status: weeklyProgress >= weeklyTarget ? 'complete' : 'in-progress',
    restDay: false,
  };

  return {
    daily,
    weekly,
    walking: getWalkingChallengeProgress(state && state.stepDays, state && state.walkingChallenge, date),
  };
};

const awardCompletedQuestXp = (state, date) => {
  if (!state || !Array.isArray(state.xpEvents) || !isValidDate(date)) return state;
  const quests = getQuestProgress(state, date);
  const existingIds = new Set(state.xpEvents.map(event => event && event.id));
  const eligible = [quests.daily, quests.weekly, quests.walking].filter(quest =>
    quest &&
    quest.rewardXp > 0 &&
    quest.status === 'complete' &&
    !existingIds.has(quest.id)
  );
  if (!eligible.length) return state;
  return {
    ...state,
    xpEvents: [
      ...state.xpEvents,
      ...eligible.map(quest => ({
        id: quest.id,
        kind: 'quest',
        date,
        points: quest.rewardXp,
        label: quest.title,
      })),
    ],
  };
};

module.exports = {
  DAILY_QUEST_XP,
  WEEKLY_QUEST_XP,
  awardCompletedQuestXp,
  getQuestProgress,
};
