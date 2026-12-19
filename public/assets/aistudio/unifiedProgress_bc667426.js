const {getAchievementProgress} = require('./achievements');
const {daysBetween, shiftMonth, startOfWeek} = require('./dates');
const {aggregateNutritionDay, isValidMealRecord} = require('./nutrition');
const {getXpProgress} = require('./progression');
const {normalizeStepRecords} = require('./stepTracking');
const {
  getPersonalRecordHistory,
  isValidDate,
  isValidWorkoutSet,
} = require('./trainingAnalytics');

const addDays = (date, amount) => {
  const parsed = new Date(`${date}T00:00:00.000Z`);
  parsed.setUTCDate(parsed.getUTCDate() + amount);
  return parsed.toISOString().slice(0, 10);
};

const getRange = (period, currentDate) => {
  if (period === 'weekly') {
    const startDate = startOfWeek(new Date(`${currentDate}T12:00:00`));
    const days = daysBetween(startDate, currentDate) + 1;
    const previousStart = addDays(startDate, -7);
    return {
      label: 'This week',
      startDate,
      endDate: currentDate,
      days,
      previousStartDate: previousStart,
      previousEndDate: addDays(previousStart, days - 1),
      previousLabel: 'matching days last week',
    };
  }

  const startDate = `${currentDate.slice(0, 7)}-01`;
  const days = Number(currentDate.slice(8, 10));
  const previousStart = shiftMonth(startDate, -1);
  const previousMonthDays = new Date(Date.UTC(
    Number(previousStart.slice(0, 4)),
    Number(previousStart.slice(5, 7)),
    0
  )).getUTCDate();
  const previousDays = Math.min(days, previousMonthDays);
  return {
    label: 'This month',
    startDate,
    endDate: currentDate,
    days,
    previousStartDate: previousStart,
    previousEndDate: addDays(previousStart, previousDays - 1),
    previousLabel: 'matching dates last month',
  };
};

const inRange = (date, range) => date >= range.startDate && date <= range.endDate;

const finiteSum = values => values.reduce((total, value) => {
  const next = total + value;
  return Number.isFinite(next) ? next : total;
}, 0);

const countScheduledDays = (range, weekdays) => {
  let plannedDays = 0;
  for (let date = range.startDate; date <= range.endDate; date = addDays(date, 1)) {
    const weekday = new Date(`${date}T00:00:00.000Z`).getUTCDay();
    if (weekdays.has(weekday)) plannedDays += 1;
  }
  return plannedDays;
};

const buildPeriodReport = (range, data) => {
  const workoutEvents = data.xpEvents.filter(event =>
    event.kind === 'workout' && inRange(event.date, range)
  );
  const completedWorkoutDates = new Set(workoutEvents.map(event => event.date));
  const sets = data.sets.filter(set => inRange(set.d, range));
  const trainingDates = new Set(sets.map(set => set.d));
  const volume = finiteSum(sets.map(set => set.w * set.r));
  const scheduled = countScheduledDays(range, data.scheduledWeekdays);
  const completedScheduledDays = [...completedWorkoutDates].filter(date =>
    data.scheduledWeekdays.has(new Date(`${date}T00:00:00.000Z`).getUTCDay())
  ).length;

  const stepDays = data.stepDays.filter(record => inRange(record.date, range));
  const stepTotal = stepDays.length ? finiteSum(stepDays.map(record => record.steps)) : null;
  const stepGoalDays = stepDays.filter(record => record.steps >= record.goalAtSync).length;

  const mealDates = [...data.mealsByDate.keys()].filter(date => inRange(date, range));
  const nutritionDays = mealDates.map(date => aggregateNutritionDay(data.mealsByDate.get(date), date));
  const calorieDays = nutritionDays.filter(day => day.calories !== null);
  const totalCalories = calorieDays.length
    ? finiteSum(calorieDays.map(day => day.calories))
    : null;
  const averageCaloriesPerLoggedDay = calorieDays.length
    ? totalCalories / calorieDays.length
    : null;
  const averageMacros = {};
  const completeMacroDays = {};
  for (const field of ['protein', 'carbohydrates', 'fat']) {
    const completeDays = nutritionDays.filter(day => day.nutrients[field].complete);
    completeMacroDays[field] = completeDays.length;
    averageMacros[field] = completeDays.length
      ? finiteSum(completeDays.map(day => day.nutrients[field].value)) / completeDays.length
      : null;
  }

  const periodXp = data.xpEvents.filter(event => inRange(event.date, range));
  const achievements = new Set(periodXp
    .filter(event => event.kind === 'achievement' && typeof event.id === 'string')
    .map(event => event.id));
  const personalRecords = data.personalRecords.filter(record =>
    inRange(record.date, range)
  );

  return {
    range,
    completedWorkouts: completedWorkoutDates.size,
    trainingDays: trainingDates.size,
    workoutVolume: sets.length ? volume : null,
    plannedDays: scheduled,
    completedScheduledDays,
    workoutConsistency: scheduled
      ? Math.round((completedScheduledDays / scheduled) * 100)
      : null,
    stepTotal,
    stepTrackedDays: stepDays.length,
    averageSteps: stepDays.length ? stepTotal / stepDays.length : null,
    stepGoalDays,
    stepGoalRate: stepDays.length ? (stepGoalDays / stepDays.length) * 100 : null,
    nutritionLoggedDays: mealDates.length,
    nutritionLoggingRate: range.days
      ? (mealDates.length / range.days) * 100
      : 0,
    totalCalories,
    averageCaloriesPerLoggedDay,
    averageMacros,
    completeMacroDays,
    xpEarned: finiteSum(periodXp.map(event => event.points)),
    xpEventCount: periodXp.length,
    achievementsUnlocked: achievements.size,
    personalRecords,
  };
};

const comparison = (current, previous, hasCurrentData, hasPreviousData) => (
  hasCurrentData && hasPreviousData
    ? {current, previous, delta: current - previous}
    : null
);

const buildComparisons = (current, previous) => ({
  workouts: comparison(
    current.completedWorkouts,
    previous.completedWorkouts,
    current.completedWorkouts > 0,
    previous.completedWorkouts > 0
  ),
  trainingDays: comparison(
    current.trainingDays,
    previous.trainingDays,
    current.trainingDays > 0,
    previous.trainingDays > 0
  ),
  workoutVolume: comparison(
    current.workoutVolume,
    previous.workoutVolume,
    current.workoutVolume !== null,
    previous.workoutVolume !== null
  ),
  workoutConsistency: comparison(
    current.workoutConsistency,
    previous.workoutConsistency,
    current.workoutConsistency !== null,
    previous.workoutConsistency !== null
  ),
  averageSteps: comparison(
    current.averageSteps,
    previous.averageSteps,
    current.averageSteps !== null,
    previous.averageSteps !== null
  ),
  stepGoalRate: comparison(
    current.stepGoalRate,
    previous.stepGoalRate,
    current.stepGoalRate !== null,
    previous.stepGoalRate !== null
  ),
  nutritionLoggingRate: comparison(
    current.nutritionLoggingRate,
    previous.nutritionLoggingRate,
    current.nutritionLoggedDays > 0,
    previous.nutritionLoggedDays > 0
  ),
  averageCalories: comparison(
    current.averageCaloriesPerLoggedDay,
    previous.averageCaloriesPerLoggedDay,
    current.averageCaloriesPerLoggedDay !== null,
    previous.averageCaloriesPerLoggedDay !== null
  ),
  averageProtein: comparison(
    current.averageMacros.protein,
    previous.averageMacros.protein,
    current.completeMacroDays.protein > 0,
    previous.completeMacroDays.protein > 0
  ),
  averageCarbohydrates: comparison(
    current.averageMacros.carbohydrates,
    previous.averageMacros.carbohydrates,
    current.completeMacroDays.carbohydrates > 0,
    previous.completeMacroDays.carbohydrates > 0
  ),
  averageFat: comparison(
    current.averageMacros.fat,
    previous.averageMacros.fat,
    current.completeMacroDays.fat > 0,
    previous.completeMacroDays.fat > 0
  ),
  xpEarned: comparison(
    current.xpEarned,
    previous.xpEarned,
    current.xpEventCount > 0,
    previous.xpEventCount > 0
  ),
  achievementsUnlocked: comparison(
    current.achievementsUnlocked,
    previous.achievementsUnlocked,
    current.achievementsUnlocked > 0,
    previous.achievementsUnlocked > 0
  ),
});

const getPeriodInsights = (report, comparisons, periodLabel) => {
  const insights = [];
  if (report.personalRecords.length) {
    const record = report.personalRecords[report.personalRecords.length - 1];
    insights.push(`New all-time personal record: ${record.exercise}, ${record.weight} kg × ${record.reps} reps on ${record.date}.`);
  }
  const frequency = comparisons.trainingDays || comparisons.workouts;
  if (frequency && frequency.delta > 0) {
    insights.push(`Recorded training frequency increased compared with the ${periodLabel}.`);
  } else if (frequency && frequency.delta < 0) {
    insights.push(`Recorded training frequency decreased compared with the ${periodLabel}.`);
  }
  if (comparisons.stepGoalRate && comparisons.stepGoalRate.delta > 0) {
    insights.push(`Step-goal consistency improved compared with the ${periodLabel}.`);
  }
  if (comparisons.nutritionLoggingRate && comparisons.nutritionLoggingRate.delta > 0) {
    insights.push(`Nutrition logging was more consistent than during the ${periodLabel}.`);
  }
  if (!insights.length) {
    insights.push(report.completedWorkouts || report.stepTrackedDays || report.nutritionLoggedDays
      ? 'More recorded data in both periods will make comparisons and insights available.'
      : 'Log workouts, sync steps, or add meals to build your progress reports.');
  }
  return insights.slice(0, 3);
};

const getUnifiedProgressReports = (state, currentDate) => {
  if (!isValidDate(currentDate)) return null;
  const source = state && typeof state === 'object' ? state : {};
  const sets = (Array.isArray(source.sets) ? source.sets : [])
    .filter(set => isValidWorkoutSet(set) && set.d <= currentDate);
  const xpEvents = (Array.isArray(source.xpEvents) ? source.xpEvents : [])
    .filter(event => event && isValidDate(event.date) &&
      event.date <= currentDate &&
      typeof event.points === 'number' &&
      Number.isFinite(event.points) &&
      event.points >= 0
    );
  const stepDays = normalizeStepRecords(source.stepDays)
    .filter(record => record.date <= currentDate);
  const mealsByDate = new Map();
  (Array.isArray(source.meals) ? source.meals : [])
    .filter(meal => isValidMealRecord(meal) && meal.d <= currentDate)
    .forEach(meal => {
      const entries = mealsByDate.get(meal.d) || [];
      entries.push(meal);
      mealsByDate.set(meal.d, entries);
    });
  const scheduledWeekdays = new Set(
    source.schedule && typeof source.schedule === 'object' && !Array.isArray(source.schedule)
      ? Object.keys(source.schedule).filter(day => /^[0-6]$/.test(day)).map(Number)
      : []
  );
  const data = {
    sets,
    xpEvents,
    stepDays,
    mealsByDate,
    scheduledWeekdays,
    personalRecords: getPersonalRecordHistory(sets, 'all', currentDate),
  };
  const weeklyRange = getRange('weekly', currentDate);
  const monthlyRange = getRange('monthly', currentDate);
  const weekly = buildPeriodReport(
    weeklyRange,
    data
  );
  const weeklyPrevious = buildPeriodReport({
    startDate: weeklyRange.previousStartDate,
    endDate: weeklyRange.previousEndDate,
    days: daysBetween(weeklyRange.previousStartDate, weeklyRange.previousEndDate) + 1,
  }, data);
  const monthly = buildPeriodReport(
    monthlyRange,
    data
  );
  const monthlyPrevious = buildPeriodReport({
    startDate: monthlyRange.previousStartDate,
    endDate: monthlyRange.previousEndDate,
    days: daysBetween(monthlyRange.previousStartDate, monthlyRange.previousEndDate) + 1,
  }, data);
  const weeklyComparisons = buildComparisons(weekly, weeklyPrevious);
  const monthlyComparisons = buildComparisons(monthly, monthlyPrevious);
  const achievements = getAchievementProgress(source, currentDate);
  const unlockedAchievements = achievements.filter(item => item.unlocked);
  const nextAchievement = achievements.find(item => !item.unlocked) || null;
  const xpProgress = getXpProgress(xpEvents);

  return {
    overall: {
      totalXp: xpProgress.totalXp,
      level: xpProgress.level,
      levelProgress: xpProgress.levelProgress,
      achievementsUnlocked: unlockedAchievements.length,
      achievementTotal: achievements.length,
      nextAchievement: nextAchievement && {
        title: nextAchievement.title,
        progress: nextAchievement.progress,
        target: nextAchievement.target,
      },
    },
    weekly: {
      current: weekly,
      previous: weeklyPrevious,
      comparisons: weeklyComparisons,
      insights: getPeriodInsights(weekly, weeklyComparisons, weeklyRange.previousLabel),
    },
    monthly: {
      current: monthly,
      previous: monthlyPrevious,
      comparisons: monthlyComparisons,
      insights: getPeriodInsights(monthly, monthlyComparisons, monthlyRange.previousLabel),
    },
  };
};

module.exports = {
  getUnifiedProgressReports,
};
