const {daysBetween} = require('./dates');
const {personalRecords} = require('./workouts');

const refreshChallenges = (state, date) => {
  const records = personalRecords(state.sets);
  const expired = state.challengeStartDate && daysBetween(state.challengeStartDate, date) >= state.challengeFrequency;
  const startsCycle = !state.challengeStartDate || expired;
  const currentChallenges = expired || !state.challengeStartDate ? [] : state.challenges;
  const missingRecords = records.filter(record =>
    record.w > 0 && !currentChallenges.some(challenge => challenge.ex.toLowerCase() === record.ex.toLowerCase())
  );
  if (!missingRecords.length) return state;
  const cycleStart = startsCycle ? date : state.challengeStartDate;
  const cycle = startsCycle ? (state.challengeCycle || 0) + 1 : (state.challengeCycle || 1);
  const newChallenges = missingRecords.map(record => {
    const increment = Math.max(1, Math.round(record.w * 0.025 * 2) / 2);
    return {
      id: `${cycle}:${cycleStart}:${record.ex.toLowerCase()}`,
      ex: record.ex,
      weight: Math.round((record.w + increment) * 2) / 2,
      reps: record.r,
      startDate: date,
    };
  });
  return {
    ...state,
    challengeStartDate: cycleStart,
    challengeCycle: cycle,
    challenges: [...currentChallenges, ...newChallenges],
  };
};

const awardCompletedChallengeXp = (state, date) => {
  const earnedIds = new Set(state.xpEvents.map(event => event.id));
  const completed = state.challenges.filter(challenge =>
    !earnedIds.has(`challenge:${challenge.id}`) &&
    state.sets.some(set =>
      set.d >= challenge.startDate &&
      set.ex.toLowerCase() === challenge.ex.toLowerCase() &&
      set.w >= challenge.weight &&
      set.r >= challenge.reps
    )
  );
  if (!completed.length) return state;
  return {
    ...state,
    xpEvents: [
      ...state.xpEvents,
      ...completed.map(challenge => ({
        id: `challenge:${challenge.id}`,
        kind: 'challenge',
        date,
        points: 100,
        label: `${challenge.ex} weight challenge`,
      })),
    ],
  };
};

module.exports = {awardCompletedChallengeXp, refreshChallenges};
