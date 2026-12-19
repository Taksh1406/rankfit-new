import assert from 'node:assert/strict';
import test from 'node:test';
import {createEmptyState} from './rankfitLogic';
import {applyVoicePlanToState, extractWakeWordCommand} from './voiceActions';

test('applyVoicePlanToState logs a workout PR and calculates PR count', () => {
  const base = createEmptyState();
  const res = applyVoicePlanToState(
    base,
    {
      sets: [{exercise: 'bench press', weightKg: 90, reps: 5, isPr: true}],
      completeChallenges: [],
      meals: [],
      steps: null,
      finishWorkout: false,
      newStepGoal: null,
      newBodyWeightKg: null,
      lastSetQuery: null,
    },
    '2026-12-18'
  );
  assert.equal(res.nextState.sets.length, 1);
  assert.equal(res.nextState.sets[0].ex, 'Bench Press');
  assert.equal(res.nextState.sets[0].w, 90);
  assert.equal(res.prCount, 1);
  assert.ok(res.appliedLabels.some(l => l.includes('PR logged: Bench Press 90 kg × 5')));
});

test('applyVoicePlanToState completes an active weight challenge and awards +100 XP', () => {
  const base = createEmptyState();
  const withChallenge = {
    ...base,
    challengeStartDate: '2026-12-14',
    challengeCycle: 1,
    challenges: [{id: '1:2026-12-14:benchpress', ex: 'Bench Press', weight: 82.5, reps: 5, startDate: '2026-12-14'}],
  };
  const res = applyVoicePlanToState(
    withChallenge,
    {
      sets: [],
      completeChallenges: [
        {targetType: 'weight', challengeId: '1:2026-12-14:benchpress', title: 'Bench Press challenge', xpPoints: 100},
      ],
      meals: [],
      steps: null,
      finishWorkout: false,
      newStepGoal: null,
      newBodyWeightKg: null,
      lastSetQuery: null,
    },
    '2026-12-18'
  );
  assert.ok(res.xpEarned >= 100);
  assert.ok(res.nextState.xpEvents.some(e => e.id === 'challenge:1:2026-12-14:benchpress'));
  assert.equal(res.nextState.sets.length, 1);
});

test('applyVoicePlanToState completes a custom challenge and prevents duplicate XP on repeat', () => {
  const base = createEmptyState();
  const first = applyVoicePlanToState(
    base,
    {
      sets: [],
      completeChallenges: [{targetType: 'custom', challengeId: '', title: '100 Pushup Challenge', xpPoints: 50}],
      meals: [],
      steps: null,
      finishWorkout: false,
      newStepGoal: null,
      newBodyWeightKg: null,
      lastSetQuery: null,
    },
    '2026-12-18'
  );
  assert.equal(first.xpEarned, 50);

  const second = applyVoicePlanToState(
    first.nextState,
    {
      sets: [],
      completeChallenges: [{targetType: 'custom', challengeId: '', title: '100 Pushup Challenge', xpPoints: 50}],
      meals: [],
      steps: null,
      finishWorkout: false,
      newStepGoal: null,
      newBodyWeightKg: null,
      lastSetQuery: null,
    },
    '2026-12-18'
  );
  assert.equal(second.xpEarned, 0);
});

test('applyVoicePlanToState executes finish workout, steps, meal, and goal updates atomically', () => {
  const base = createEmptyState();
  const res = applyVoicePlanToState(
    base,
    {
      sets: [],
      completeChallenges: [],
      meals: [{name: 'Protein Shake', category: 'snack', calories: 220, protein: 30, estimated: true}],
      steps: 10000,
      finishWorkout: true,
      newStepGoal: 12000,
      newBodyWeightKg: 75.5,
      lastSetQuery: null,
    },
    '2026-12-18'
  );
  assert.equal(res.nextState.stepGoal, 12000);
  assert.equal(res.nextState.p.w, '75.5');
  assert.equal(res.nextState.meals.length, 1);
  assert.equal(res.nextState.stepDays[0].steps, 10000);
  assert.ok(res.nextState.xpEvents.some(e => e.id === 'workout:2026-12-18'));
  assert.ok(res.xpEarned >= 75);
});

test('extractWakeWordCommand matches Hey RankFit variants and isolates spoken command', () => {
  assert.deepEqual(extractWakeWordCommand('Hey RankFit'), {matched: true, command: ''});
  assert.deepEqual(extractWakeWordCommand('hey rank fed'), {matched: true, command: ''});
  assert.deepEqual(extractWakeWordCommand('a rank fit log 10000 steps'), {
    matched: true,
    command: 'log 10000 steps',
  });
  assert.deepEqual(extractWakeWordCommand('hey, rank fit log bench press 80 for 5'), {
    matched: true,
    command: 'log bench press 80 for 5',
  });
  assert.deepEqual(extractWakeWordCommand('Okay Rank-Fit, I walked 10000 steps'), {
    matched: true,
    command: 'I walked 10000 steps',
  });
  assert.deepEqual(extractWakeWordCommand('just talking about workouts'), {
    matched: false,
    command: '',
  });
});
