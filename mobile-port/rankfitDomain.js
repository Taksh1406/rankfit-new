/**
 * RankFit Pure Domain Fixes for Expo / React Native
 * Drop-in helpers addressing every bug identified in the original mobile build:
 * - Canonical Title Case exercise naming (eliminates "bench press" vs "Bench Press" splits)
 * - Bodyweight display ("BW × 10" instead of "0 kg × 10")
 * - Stable, collision-free record IDs
 * - UTC-safe ISO week calculations (no DST drift)
 * - Exact weekly workout counting via workout:YYYY-MM-DD XP events
 * - Valid workout set guard for weight challenges (prevents 0 kg bodyweight challenges)
 * - Independent protein averaging (not dropped when carbs/fat are blank)
 * - Safe unified XP ledger filtering
 */

export const normalizeExerciseName = name =>
  String(name ?? '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');

export const formatExerciseName = name => {
  const cleaned = String(name ?? '')
    .trim()
    .replace(/\s+/g, ' ');
  if (!cleaned) return '';
  return cleaned
    .split(' ')
    .map(word => {
      const lower = word.toLowerCase();
      if (lower === 'rdl' || lower === 'ohp' || lower === 'db' || lower === 'bb') {
        return lower.toUpperCase();
      }
      return lower.charAt(0).toUpperCase() + lower.slice(1);
    })
    .join(' ');
};

export const formatSetLoad = weightKg => {
  const w = Number(weightKg);
  if (!Number.isFinite(w) || w <= 0) return 'BW';
  const rounded = Math.round(w * 10) / 10;
  return `${Number.isInteger(rounded) ? rounded : rounded.toFixed(1)} kg`;
};

export const makeId = (prefix = 'rf') =>
  `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 9)}`;

export const isValidDate = dateStr => {
  if (typeof dateStr !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return false;
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
};

export const addDaysUtc = (dateStr, days) => {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  return dt.toISOString().slice(0, 10);
};

export const weekStartUtc = dateStr => {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  const weekday = dt.getUTCDay(); // 0 = Sun
  const diffToMonday = weekday === 0 ? -6 : 1 - weekday;
  return addDaysUtc(dateStr, diffToMonday);
};

export const isValidWorkoutSet = s =>
  Boolean(
    s &&
      typeof s.ex === 'string' &&
      s.ex.trim().length > 0 &&
      Number.isFinite(Number(s.w)) &&
      Number(s.w) >= 0 &&
      Number.isInteger(Number(s.r)) &&
      Number(s.r) >= 1 &&
      isValidDate(s.d)
  );

export const isWeightedSetForChallenge = s => isValidWorkoutSet(s) && Number(s.w) > 0;

export const getWeeklyWorkoutCount = (xpEvents, dateStr) => {
  const start = weekStartUtc(dateStr);
  const end = addDaysUtc(start, 6);
  const seenDates = new Set();
  for (const ev of xpEvents || []) {
    if (
      ev &&
      typeof ev.id === 'string' &&
      ev.id.startsWith('workout:') &&
      isValidDate(ev.date) &&
      ev.date >= start &&
      ev.date <= end
    ) {
      seenDates.add(ev.date);
    }
  }
  return seenDates.size;
};

/**
 * Independent protein average: includes every day where ALL meals have a known numeric protein value,
 * even if carbohydrates, fat, or fiber were left blank.
 */
export const computeProteinAverage = (meals, datesInRange) => {
  const dateSet = new Set(datesInRange);
  const byDate = new Map();
  for (const m of meals || []) {
    if (!dateSet.has(m.d)) continue;
    if (!byDate.has(m.d)) byDate.set(m.d, []);
    byDate.get(m.d).push(m);
  }
  let totalProtein = 0;
  let completeDays = 0;
  for (const list of byDate.values()) {
    if (list.length === 0) continue;
    const allKnown = list.every(m => typeof m.protein === 'number' && Number.isFinite(m.protein));
    if (allKnown) {
      totalProtein += list.reduce((sum, m) => sum + m.protein, 0);
      completeDays += 1;
    }
  }
  return {
    averageProtein: completeDays > 0 ? Math.round((totalProtein / completeDays) * 10) / 10 : null,
    completeDays,
  };
};

export const filterXpEventsByRange = (xpEvents, startDate, endDate) =>
  (xpEvents || []).filter(ev => ev && isValidDate(ev.date) && ev.date >= startDate && ev.date <= endDate);

/**
 * Normalizes a meal entry to the currently selected date (fixes bug where FuelScreen saved edits/new meals to today).
 */
export const buildMealEntry = (draft, targetDate) => ({
  id: draft.id || makeId('meal'),
  d: isValidDate(targetDate) ? targetDate : new Date().toISOString().slice(0, 10),
  name: String(draft.name || '').trim(),
  category: draft.category || 'snack',
  kcal: Math.round(Number(draft.calories) || 0),
  protein: draft.protein === '' || draft.protein === undefined ? undefined : Number(draft.protein),
  carbohydrates:
    draft.carbohydrates === '' || draft.carbohydrates === undefined ? undefined : Number(draft.carbohydrates),
  fat: draft.fat === '' || draft.fat === undefined ? undefined : Number(draft.fat),
  fiber: draft.fiber === '' || draft.fiber === undefined ? undefined : Number(draft.fiber),
  estimated: Boolean(draft.estimated),
});
