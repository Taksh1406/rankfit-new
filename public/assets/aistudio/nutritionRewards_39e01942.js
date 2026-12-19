const {startOfWeek} = require('./dates');
const {isValidDate, isValidMealRecord} = require('./nutrition');

const MAIN_MEAL_CATEGORIES = Object.freeze(['breakfast', 'lunch', 'dinner']);

const getNutritionLoggingProgress = (meals, date) => {
  if (!isValidDate(date)) {
    return {loggedDays: 0, targetDays: 5, mainMeals: [], sevenDayComplete: false};
  }
  const weekStart = startOfWeek(new Date(`${date}T12:00:00`));
  const weekEnd = new Date(`${weekStart}T12:00:00`);
  weekEnd.setDate(weekEnd.getDate() + 6);
  const weekEndString = new Date(weekEnd.getTime() - weekEnd.getTimezoneOffset() * 60000)
    .toISOString()
    .slice(0, 10);
  const loggedMeals = (Array.isArray(meals) ? meals : [])
    .filter(meal =>
      isValidMealRecord(meal) &&
      meal.d >= weekStart &&
      meal.d <= weekEndString &&
      meal.d <= date
    );
  const loggedDays = new Set(loggedMeals.map(meal => meal.d));
  const todayCategories = new Set(loggedMeals
    .filter(meal => meal.d === date)
    .map(meal => meal.category));
  return {
    loggedDays: loggedDays.size,
    targetDays: 5,
    mainMeals: MAIN_MEAL_CATEGORIES.map(category => ({
      category,
      complete: todayCategories.has(category),
    })),
    sevenDayComplete: loggedDays.size === 7,
  };
};

const awardNutritionLoggingXp = (state, date) => {
  if (
    !state ||
    !Array.isArray(state.meals) ||
    !Array.isArray(state.xpEvents) ||
    !isValidDate(date)
  ) return state;

  const dateMeals = state.meals.filter(meal =>
    isValidMealRecord(meal) && meal.d === date
  );
  if (!dateMeals.length) return state;

  const eventIds = new Set(state.xpEvents.map(event => event && event.id));
  const weekStart = startOfWeek(new Date(`${date}T12:00:00`));
  const progress = getNutritionLoggingProgress(state.meals, date);
  const candidates = [];

  if (!eventIds.has('nutrition:first-log')) {
    candidates.push({
      id: 'nutrition:first-log',
      kind: 'nutrition',
      points: 5,
      label: 'First food log',
    });
  }

  if (
    MAIN_MEAL_CATEGORIES.every(category =>
      dateMeals.some(meal => meal.category === category)
    ) &&
    !eventIds.has(`nutrition:main-meals:${date}`)
  ) {
    candidates.push({
      id: `nutrition:main-meals:${date}`,
      kind: 'nutrition',
      points: 10,
      label: 'Logged all main meals',
    });
  }

  if (
    progress.loggedDays >= 5 &&
    !eventIds.has(`nutrition:consistency:5-days:${weekStart}`)
  ) {
    candidates.push({
      id: `nutrition:consistency:5-days:${weekStart}`,
      kind: 'nutrition',
      points: 20,
      label: 'Five-day nutrition logging consistency',
    });
  }

  if (
    progress.sevenDayComplete &&
    !eventIds.has(`quest:nutrition:7-days:${weekStart}`)
  ) {
    candidates.push({
      id: `quest:nutrition:7-days:${weekStart}`,
      kind: 'quest',
      points: 30,
      label: 'Seven-day nutrition logging challenge',
    });
  }

  if (!candidates.length) return state;
  return {
    ...state,
    xpEvents: [
      ...state.xpEvents,
      ...candidates.map(event => ({...event, date})),
    ],
  };
};

module.exports = {
  MAIN_MEAL_CATEGORIES,
  awardNutritionLoggingXp,
  getNutritionLoggingProgress,
};
