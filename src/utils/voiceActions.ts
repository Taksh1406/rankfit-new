import type {MealCategory, RankFitState, StepRecord, WorkoutSet} from '../types/rankfit';
import {
  awardCompletedChallengeXp,
  awardCompletedQuestXp,
  awardNutritionLoggingXp,
  awardWorkoutXp,
  formatExerciseName,
  formatSetLoad,
  getQuestProgress,
  getXpProgress,
  isValidDate,
  makeId,
  mergeStepRecords,
  normalizeExerciseName,
  normalizeMealInput,
  personalRecords,
  refreshAchievements,
  refreshChallenges,
  today,
  validateStepGoal,
  validateWorkoutSetInput,
} from './rankfitLogic';

export interface VoiceSetAction {
  exercise: string;
  weightKg: number;
  reps: number;
  isPr?: boolean;
}

export interface VoiceChallengeAction {
  targetType: 'weight' | 'walking' | 'daily_quest' | 'custom';
  challengeId: string;
  title: string;
  xpPoints: number;
}

export interface VoiceMealAction {
  name: string;
  category?: MealCategory | string;
  calories: number;
  protein?: number;
  carbohydrates?: number;
  fat?: number;
  fiber?: number;
  estimated?: boolean;
}

export interface VoicePlan {
  sets: VoiceSetAction[];
  completeChallenges: VoiceChallengeAction[];
  meals: VoiceMealAction[];
  steps: number | null;
  finishWorkout: boolean;
  newStepGoal: number | null;
  newBodyWeightKg: number | null;
  lastSetQuery: string | null;
  spokenReply?: string;
}

export interface VoiceExecutionResult {
  nextState: RankFitState;
  appliedLabels: string[];
  xpEarned: number;
  leveledUp: boolean;
  newLevel: number;
  prCount: number;
}

function slugify(raw: string): string {
  return String(raw || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48) || 'challenge';
}

const WAKE_PHRASE_RE =
  /(?:^|\b)(?:hey|hi|ok|okay|a)[,!\s]+(?:rank|ran|ring|frank|crank)[\s-]*(?:fit|fed|feet|bit|kit|it)\b[,!:.?\s]*/i;

export function extractWakeWordCommand(transcript: string): {matched: boolean; command: string} {
  const raw = String(transcript || '').trim();
  if (!raw) return {matched: false, command: ''};
  const match = raw.match(WAKE_PHRASE_RE);
  if (!match || match.index === undefined) return {matched: false, command: ''};
  const after = raw.slice(match.index + match[0].length).trim();
  return {matched: true, command: after};
}

export function applyVoicePlanToState(
  prev: RankFitState,
  plan: VoicePlan,
  dateInput?: string
): VoiceExecutionResult {
  const date = dateInput && isValidDate(dateInput) ? dateInput : today();
  const prevXp = getXpProgress(prev.xpEvents, date);
  let next: RankFitState = prev;
  const appliedLabels: string[] = [];
  let prCount = 0;

  // 1. Update step goal if requested first (so step progress uses the new goal)
  if (plan.newStepGoal !== null && plan.newStepGoal !== undefined) {
    const validGoal = validateStepGoal(plan.newStepGoal);
    if (validGoal) {
      next = {...next, stepGoal: validGoal};
      appliedLabels.push(`Step goal set to ${validGoal.toLocaleString()}`);
    }
  }

  // 2. Update bodyweight if requested
  if (plan.newBodyWeightKg !== null && Number.isFinite(plan.newBodyWeightKg) && plan.newBodyWeightKg >= 20 && plan.newBodyWeightKg <= 350) {
    next = {...next, p: {...next.p, w: String(plan.newBodyWeightKg)}};
    appliedLabels.push(`Bodyweight updated to ${plan.newBodyWeightKg} kg`);
  }

  // 3. Log workout sets & PRs
  for (const s of plan.sets || []) {
    const validation = validateWorkoutSetInput(s.exercise, s.weightKg, s.reps);
    if (!validation.valid) continue;
    const key = normalizeExerciseName(validation.exercise);
    const existingMatch = [...next.sets].reverse().find(item => normalizeExerciseName(item.ex) === key);
    const canonicalEx = existingMatch ? existingMatch.ex : formatExerciseName(validation.exercise);

    const existingPr = personalRecords(next.sets).find(p => normalizeExerciseName(p.ex) === key);
    const beatPr =
      !existingPr ||
      validation.weight > existingPr.w ||
      (validation.weight === existingPr.w && validation.reps > existingPr.r);
    if (beatPr) prCount += 1;

    const entry: WorkoutSet = {
      id: makeId('set'),
      d: date,
      ex: canonicalEx,
      w: validation.weight,
      r: validation.reps,
    };
    next = {...next, sets: [...next.sets, entry]};
    const loadStr = `${formatSetLoad(validation.weight)} × ${validation.reps}`;
    appliedLabels.push(`${beatPr || s.isPr ? 'PR logged' : 'Set logged'}: ${canonicalEx} ${loadStr}`);
  }

  // 4. Complete challenges & award real XP
  for (const ch of plan.completeChallenges || []) {
    if (ch.targetType === 'weight') {
      const target =
        next.challenges.find(c => c.id === ch.challengeId) ||
        next.challenges.find(c => normalizeExerciseName(c.ex) === normalizeExerciseName(ch.title)) ||
        next.challenges.find(c => normalizeExerciseName(ch.title).includes(normalizeExerciseName(c.ex)));
      if (target) {
        const xpId = `challenge:${target.id}`;
        if (!next.xpEvents.some(e => e.id === xpId)) {
          const alreadyHasQualifyingSet = next.sets.some(
            s =>
              s.d >= target.startDate &&
              normalizeExerciseName(s.ex) === normalizeExerciseName(target.ex) &&
              s.w >= target.weight &&
              s.r >= target.reps
          );
          if (!alreadyHasQualifyingSet) {
            appliedLabels.push(
              `Log a real ${target.ex} set of at least ${formatSetLoad(target.weight)} × ${target.reps} to complete this challenge`
            );
          } else {
            next = awardCompletedChallengeXp(next, date);
            appliedLabels.push(`Completed ${target.ex} challenge (${formatSetLoad(target.weight)} × ${target.reps})`);
          }
        } else {
          appliedLabels.push(`${target.ex} challenge already completed`);
        }
        continue;
      }
    }

    if (ch.targetType === 'walking') {
      const quests = getQuestProgress(next, date);
      const q = quests.walking;
      if (q.id && next.xpEvents.some(e => e.id === q.id)) {
        appliedLabels.push('Weekly walking challenge already completed');
      } else if (q.id && q.status === 'complete') {
        next = {
          ...next,
          xpEvents: [
            ...next.xpEvents,
            {
              id: q.id,
              kind: 'quest',
              date,
              points: q.rewardXp || 20,
              label: q.title || ch.title || 'Weekly walking challenge',
            },
          ],
        };
        appliedLabels.push(`Completed ${q.title || 'walking challenge'}`);
      } else if (q.id) {
        appliedLabels.push(
          `Walking challenge is still in progress (${q.rawProgress.toLocaleString()} / ${q.target.toLocaleString()})`
        );
      } else {
        appliedLabels.push('No active walking challenge selected this week');
      }
      continue;
    }

    if (ch.targetType === 'daily_quest') {
      const dayLabel = ch.title || 'Workout';
      const hasSetsToday = next.sets.some(s => s.d === date);
      if (!hasSetsToday) {
        appliedLabels.push('Log at least one set before completing your daily workout quest');
      } else if (!next.xpEvents.some(e => e.id === `workout:${date}`)) {
        next = awardWorkoutXp(next, date, dayLabel);
        appliedLabels.push('Completed daily workout quest');
      } else {
        appliedLabels.push('Daily workout quest already completed');
      }
      continue;
    }

    // Custom spoken challenge completion
    const title = (ch.title || 'Custom challenge').trim().slice(0, 100);
    const customId = `challenge:custom:${date}:${slugify(title)}`;
    if (!next.xpEvents.some(e => e.id === customId)) {
      const pts = Math.max(20, Math.min(100, Math.round(ch.xpPoints || 50)));
      next = {
        ...next,
        xpEvents: [
          ...next.xpEvents,
          {
            id: customId,
            kind: 'challenge',
            date,
            points: pts,
            label: title,
          },
        ],
      };
      appliedLabels.push(`Completed "${title}" (+${pts} XP)`);
    } else {
      appliedLabels.push(`"${title}" already completed today`);
    }
  }

  // 5. Log meals
  for (const m of plan.meals || []) {
    const normalized = normalizeMealInput({
      name: m.name,
      category: m.category || 'snack',
      calories: m.calories,
      protein: m.protein,
      carbohydrates: m.carbohydrates,
      fat: m.fat,
      fiber: m.fiber,
      estimated: Boolean(m.estimated),
      source: 'assistant-estimate',
    });
    if (!normalized.valid) continue;
    next = {...next, meals: [...next.meals, {...normalized.meal, id: makeId('meal'), d: date}]};
    next = awardNutritionLoggingXp(next, date);
    appliedLabels.push(`Meal logged: ${normalized.meal.name} (${Math.round(normalized.meal.kcal)} kcal)`);
  }

  // 6. Log steps (voice/manual entries are tracked for display only; only Health Connect earns step XP)
  if (typeof plan.steps === 'number' && Number.isSafeInteger(plan.steps) && plan.steps >= 0) {
    if (date > today()) {
      appliedLabels.push('Cannot log steps for a future date');
    } else {
      const rec: StepRecord = {
        date,
        steps: plan.steps,
        goalAtSync: next.stepGoal,
        source: 'browser-log',
        syncedAt: new Date().toISOString(),
        rewardEligible: false,
      };
      next = {
        ...next,
        stepDays: mergeStepRecords(next.stepDays, [rec], next.stepGoal),
        stepTrackingStartedOn: next.stepTrackingStartedOn || date,
      };
      appliedLabels.push(`Logged ${plan.steps.toLocaleString()} steps`);
    }
  }

  // 7. Finish workout (require at least one real set logged on that date)
  if (plan.finishWorkout) {
    const hasSetsToday = next.sets.some(s => s.d === date);
    if (!hasSetsToday) {
      appliedLabels.push('Log at least one set before finishing your workout');
    } else if (!next.xpEvents.some(e => e.id === `workout:${date}`)) {
      next = awardWorkoutXp(next, date, 'Workout');
      appliedLabels.push('Finished today’s workout');
    } else {
      appliedLabels.push('Today’s workout was already finished');
    }
  }

  // Recalculate challenges, quests, and achievements cleanly once
  if (plan.sets.length > 0 || plan.completeChallenges.length > 0) {
    next = awardCompletedChallengeXp(refreshChallenges(next, date), date);
  }
  next = awardCompletedQuestXp(next, date);
  next = refreshAchievements(next, date);

  const nextXp = getXpProgress(next.xpEvents, date);
  return {
    nextState: next,
    appliedLabels,
    xpEarned: Math.max(0, nextXp.totalXp - prevXp.totalXp),
    leveledUp: nextXp.level > prevXp.level,
    newLevel: nextXp.level,
    prCount,
  };
}
