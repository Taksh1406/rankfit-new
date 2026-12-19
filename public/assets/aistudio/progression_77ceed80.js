const XP_PER_LEVEL = 250;

const getXpProgress = xpEvents => {
  const totalXp = xpEvents.reduce((sum, event) => sum + event.points, 0);
  return {
    totalXp,
    level: Math.floor(totalXp / XP_PER_LEVEL) + 1,
    levelProgress: totalXp % XP_PER_LEVEL,
  };
};

const awardWorkoutXp = (state, date, label) => {
  const eventId = `workout:${date}`;
  if (state.xpEvents.some(event => event.id === eventId)) return state;
  return {
    ...state,
    xpEvents: [...state.xpEvents, {
      id: eventId,
      kind: 'workout',
      date,
      points: 50,
      label,
    }],
  };
};

module.exports = {XP_PER_LEVEL, awardWorkoutXp, getXpProgress};
