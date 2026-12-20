import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const rules = fs.readFileSync(path.resolve('firestore.rules'), 'utf8');
const blueprint = JSON.parse(fs.readFileSync(path.resolve('firebase-blueprint.json'), 'utf8'));

test('firestore.rules enforces global deny-by-default and email verification', () => {
  assert.match(rules, /rules_version = '2';/);
  assert.match(rules, /match \/\{document=\*\*\} \{\s*allow read, write: if false;\s*\}/);
  assert.match(rules, /request\.auth\.token\.email_verified == true/);
  assert.match(rules, /allow list: if false;/);
});

test('every blueprint collection has a matching secured block with list owner checks', () => {
  const paths = Object.keys(blueprint.firestore);
  assert.deepEqual(paths.sort(), [
    '/users/{uid}',
    '/users/{uid}/challenges/{challengeId}',
    '/users/{uid}/meals/{mealId}',
    '/users/{uid}/sets/{setId}',
    '/users/{uid}/stepDays/{date}',
    '/users/{uid}/xpEvents/{eventId}',
  ]);
  for (const col of ['sets', 'meals', 'stepDays', 'xpEvents', 'challenges']) {
    assert.match(rules, new RegExp(`match /${col}/\\{`));
  }
  assert.match(rules, /allow list: if isOwner\(uid\) && existing\(\)\.ownerId == request\.auth\.uid;/);
});

test('validation helpers enforce strict keys, bounds, immutable ownerId, and request.time', () => {
  for (const helper of [
    'isValidUserProfile',
    'isValidWorkoutSet',
    'isValidMealEntry',
    'isValidStepRecord',
    'isValidXpEvent',
    'isValidWeightChallenge',
  ]) {
    assert.match(rules, new RegExp(`function ${helper}\\(`));
  }
  assert.match(rules, /incoming\(\)\.createdAt == request\.time/);
  assert.match(rules, /incoming\(\)\.updatedAt == request\.time/);
  assert.match(rules, /incoming\(\)\.ownerId == existing\(\)\.ownerId/);
  assert.match(rules, /affectedKeys\(\)\.hasOnly\(/);
  assert.match(rules, /isValidId\(/);
  assert.match(rules, /existsAfter\(/);
  assert.match(rules, /'source'/);
  assert.match(rules, /photo-estimate/);
  assert.ok(blueprint.entities?.MealEntry?.properties?.source?.enum?.includes('photo-estimate'));
});
