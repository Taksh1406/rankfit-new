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

test('applyVoicePlanToState rejects weight challenge completion without a real qualifying set', () => {
  const base = createEmptyState();
  const withChallenge = {
    ...base,
    challengeStartDate: '2026-12-14',
    challengeCycle: 1,
    challenges: [{id: '1:2026-12-14:benchpress', ex: 'Bench Press', weight: 82.5, reps: 5, startDate: '2026-12-14'}],
  };
  const rejected = applyVoicePlanToState(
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
  assert.equal(rejected.nextState.sets.length, 0);
  assert.equal(rejected.xpEarned, 0);
  assert.ok(!rejected.nextState.xpEvents.some(e => e.id === 'challenge:1:2026-12-14:benchpress'));

  const withQualifyingSet = {
    ...withChallenge,
    sets: [{id: 's1', d: '2026-12-18', ex: 'Bench Press', w: 82.5, r: 5}],
  };
  const completed = applyVoicePlanToState(
    withQualifyingSet,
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
  assert.equal(completed.nextState.sets.length, 1);
  assert.ok(completed.xpEarned >= 100);
  assert.ok(completed.nextState.xpEvents.some(e => e.id === 'challenge:1:2026-12-14:benchpress'));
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

test('applyVoicePlanToState requires sets to finish workout and keeps voice steps non-reward-eligible', () => {
  const base = createEmptyState();
  const emptyFinish = applyVoicePlanToState(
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
  assert.equal(emptyFinish.nextState.stepGoal, 12000);
  assert.equal(emptyFinish.nextState.p.w, '75.5');
  assert.equal(emptyFinish.nextState.meals.length, 1);
  assert.equal(emptyFinish.nextState.stepDays[0].steps, 10000);
  assert.equal(emptyFinish.nextState.stepDays[0].rewardEligible, false);
  assert.ok(!emptyFinish.nextState.xpEvents.some(e => e.id === 'workout:2026-12-18'));
  assert.ok(!emptyFinish.nextState.xpEvents.some(e => e.kind === 'steps'));
  assert.equal(emptyFinish.xpEarned, 5);

  const withSetFinish = applyVoicePlanToState(
    base,
    {
      sets: [{exercise: 'bench press', weightKg: 70, reps: 8, isPr: false}],
      completeChallenges: [],
      meals: [],
      steps: null,
      finishWorkout: true,
      newStepGoal: null,
      newBodyWeightKg: null,
      lastSetQuery: null,
    },
    '2026-12-18'
  );
  assert.ok(withSetFinish.nextState.xpEvents.some(e => e.id === 'workout:2026-12-18'));
  assert.ok(withSetFinish.xpEarned >= 50);
});

test('applyVoicePlanToState does not award walking challenge XP while incomplete', () => {
  const base = {
    ...createEmptyState(),
    stepDays: [
      {
        date: '2026-12-18',
        steps: 3000,
        goalAtSync: 10000,
        source: 'health-connect' as const,
        syncedAt: '2026-12-18T12:00:00.000Z',
        rewardEligible: true,
      },
    ],
  };
  const res = applyVoicePlanToState(
    base,
    {
      sets: [],
      completeChallenges: [
        {targetType: 'walking', challengeId: 'walk-daily-6000', title: 'Daily 6K Walk', xpPoints: 40},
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
  assert.equal(res.xpEarned, 0);
  assert.ok(!res.nextState.xpEvents.some(e => e.id.includes('walk')));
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
