import {
  collection,
  deleteDoc,
  doc,
  documentId,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  startAfter,
  where,
  writeBatch,
  type FieldValue,
  type Query,
  type QueryDocumentSnapshot,
  type QuerySnapshot,
} from 'firebase/firestore';
import type {
  MealCategory,
  MealEntry,
  MealSource,
  NutritionDayType,
  NutritionGoalId,
  NutritionTargetProfiles,
  NutritionTargets,
  RankFitState,
  StepRecord,
  WalkingChallengeSelection,
  WeightChallenge,
  WorkoutSet,
  XpEvent,
} from '../types/rankfit';
import {
  DEFAULT_NUTRITION_TARGETS,
  DEFAULT_STEP_GOAL,
  isValidDate,
  normalizeState,
  stripLegacyDemoData,
  today,
  WALKING_CHALLENGES,
} from '../utils/rankfitLogic';
import {db, handleFirestoreError, OperationType} from './firebase';

const MAX_BATCH_OPS = 400;
const QUERY_LIMIT = 500;
const USER_SUBCOLLECTIONS = ['sets', 'meals', 'stepDays', 'xpEvents', 'challenges'] as const;
type UserSubcollection = (typeof USER_SUBCOLLECTIONS)[number];
const VALID_MEAL_SOURCES: ReadonlySet<MealSource> = new Set([
  'manual',
  'photo-estimate',
  'assistant-estimate',
  'previous-log',
]);

// Cache profile doc createdAt timestamps in memory per UID so delta updates avoid redundant reads
const profileCreatedAtCache = new Map<string, unknown>();

/**
 * Fetches every document in an owner-scoped subcollection using cursor pagination
 * (orderBy(documentId()) + startAfter(lastDoc)) so accounts with >500 sets/meals/XP events
 * are never truncated.
 */
async function listOwnedSubcollection(uid: string, sub: UserSubcollection): Promise<QueryDocumentSnapshot[]> {
  const path = `users/${uid}/${sub}`;
  const allDocs: QueryDocumentSnapshot[] = [];
  let cursor: QueryDocumentSnapshot | null = null;
  try {
    while (true) {
      const q: Query = cursor
        ? query(
            collection(db, 'users', uid, sub),
            where('ownerId', '==', uid),
            orderBy(documentId()),
            startAfter(cursor),
            limit(QUERY_LIMIT)
          )
        : query(
            collection(db, 'users', uid, sub),
            where('ownerId', '==', uid),
            orderBy(documentId()),
            limit(QUERY_LIMIT)
          );
      const snap: QuerySnapshot = await getDocs(q);
      allDocs.push(...snap.docs);
      if (snap.docs.length < QUERY_LIMIT) break;
      cursor = snap.docs[snap.docs.length - 1];
    }
    return allDocs;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export function clearCloudCaches(uid?: string): void {
  if (uid) profileCreatedAtCache.delete(uid);
  else profileCreatedAtCache.clear();
}

export function toDocId(raw: string): string {
  const cleaned = String(raw || '')
    .replace(/[^a-zA-Z0-9_-]/g, '_')
    .replace(/_+/g, '_')
    .replace(/^_|_$/g, '')
    .slice(0, 128);
  return cleaned || `doc_${Date.now()}`;
}

function clampStr(v: unknown, max: number): string {
  return String(v ?? '').trim().slice(0, max);
}

function clampNum(v: unknown, min: number, max: number, fallback: number): number {
  const n = Number(v);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, n));
}

function clampInt(v: unknown, min: number, max: number, fallback: number): number {
  return Math.round(clampNum(v, min, max, fallback));
}

function sanitizeTargets(t: NutritionTargets | undefined, fallback: NutritionTargets): NutritionTargets {
  return {
    calories: clampNum(t?.calories, 1, 20000, fallback.calories),
    protein: clampNum(t?.protein, 1, 1000, fallback.protein),
    carbohydrates: clampNum(t?.carbohydrates, 1, 3000, fallback.carbohydrates),
    fat: clampNum(t?.fat, 1, 1000, fallback.fat),
    fiber: clampNum(t?.fiber, 1, 500, fallback.fiber),
  };
}

function serializeWalkingChallenge(
  wc: WalkingChallengeSelection | null,
  fallbackDate: string
): Record<string, unknown> | null {
  if (!wc) return null;
  const def = WALKING_CHALLENGES.find(c => c.id === wc.id) || WALKING_CHALLENGES[0];
  const weekStart = isValidDate(wc.weekStart) ? wc.weekStart : fallbackDate;
  return {
    id: clampStr(def.id, 64),
    title: clampStr(def.title, 120),
    metric: def.metric,
    threshold: Math.max(0, Number(def.threshold) || 0),
    target: Math.max(1, Number(def.target) || 1),
    rewardXp: clampInt(def.rewardXp, 0, 1000, 20),
    weekStart,
    selectedOn: weekStart,
  };
}

function deserializeWalkingChallenge(raw: unknown): WalkingChallengeSelection | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  const id = String(r.id || '');
  if (id !== 'walk-10k-five-days' && id !== 'walk-50k-week' && id !== 'walk-goal-seven-days') return null;
  const weekStart = isValidDate(String(r.weekStart || '')) ? String(r.weekStart) : today();
  const goal = typeof r.goal === 'number' && Number.isFinite(r.goal) ? r.goal : null;
  return {weekStart, id, goal};
}

function profileComparableSignature(state: RankFitState): string {
  return JSON.stringify({
    p: state.p,
    nutritionGoal: state.nutritionGoal,
    nutritionTargets: state.nutritionTargets,
    nutritionDayOverrides: state.nutritionDayOverrides,
    schedule: state.schedule,
    stepGoal: state.stepGoal,
    stepTrackingStartedOn: state.stepTrackingStartedOn,
    walkingChallenge: state.walkingChallenge,
    challengeFrequency: state.challengeFrequency,
    challengeStartDate: state.challengeStartDate,
    challengeCycle: state.challengeCycle,
  });
}

function stableJson(v: unknown): string {
  return JSON.stringify(v ?? null);
}

export function buildProfilePayload(
  state: RankFitState,
  uid: string,
  createdAt?: unknown
): Record<string, unknown> {
  const safeSchedule: Record<string, string> = {};
  Object.entries(state.schedule || {})
    .slice(0, 7)
    .forEach(([k, v]) => {
      safeSchedule[k] = clampStr(v, 80);
    });

  const safeOverrides: Record<string, NutritionDayType> = {};
  Object.entries(state.nutritionDayOverrides || {})
    .slice(0, 400)
    .forEach(([k, v]) => {
      if (isValidDate(k) && (v === 'training' || v === 'rest')) {
        safeOverrides[k] = v;
      }
    });

  const nutritionTargets: NutritionTargetProfiles = {
    default: sanitizeTargets(state.nutritionTargets?.default, DEFAULT_NUTRITION_TARGETS),
    training: sanitizeTargets(state.nutritionTargets?.training, DEFAULT_NUTRITION_TARGETS),
    rest: sanitizeTargets(state.nutritionTargets?.rest, DEFAULT_NUTRITION_TARGETS),
  };

  return {
    ownerId: uid,
    name: clampStr(state.p.name, 80),
    sex: state.p.sex === 'f' ? 'f' : 'm',
    age: clampStr(state.p.age, 8),
    h: clampStr(state.p.h, 12),
    w: clampStr(state.p.w, 12),
    act: clampNum(state.p.act, 1, 3, 1.55),
    goal: clampNum(state.p.goal, -2000, 2000, 0),
    maintenanceEstimateEnabled: Boolean(state.p.maintenanceEstimateEnabled),
    nutritionGoal:
      state.nutritionGoal === 'maintain-weight' ||
      state.nutritionGoal === 'muscle-development' ||
      state.nutritionGoal === 'general-fitness'
        ? state.nutritionGoal
        : 'general-fitness',
    nutritionTargets,
    nutritionDayOverrides: safeOverrides,
    schedule: safeSchedule,
    stepGoal: clampNum(state.stepGoal, 1, 200000, DEFAULT_STEP_GOAL),
    stepTrackingStartedOn:
      state.stepTrackingStartedOn && isValidDate(state.stepTrackingStartedOn)
        ? state.stepTrackingStartedOn
        : null,
    walkingChallenge: serializeWalkingChallenge(state.walkingChallenge, today()),
    challengeFrequency: state.challengeFrequency === 14 ? 14 : 7,
    challengeStartDate:
      state.challengeStartDate && isValidDate(state.challengeStartDate)
        ? state.challengeStartDate
        : null,
    challengeCycle: clampNum(state.challengeCycle, 0, 100000, 0),
    createdAt: createdAt ?? serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
}

export function buildSetPayload(setItem: WorkoutSet, uid: string, createdAt?: unknown): Record<string, unknown> {
  return {
    ownerId: uid,
    d: isValidDate(setItem.d) ? setItem.d : today(),
    ex: clampStr(setItem.ex, 80) || 'Exercise',
    w: clampNum(setItem.w, 0, 2000, 0),
    r: clampInt(setItem.r, 1, 500, 1),
    createdAt: createdAt ?? serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
}

export function buildMealPayload(meal: MealEntry, uid: string, createdAt?: unknown): Record<string, unknown> | null {
  const kcal = clampNum(meal.kcal, 0, 30000, 0);
  if (kcal <= 0) return null;
  const name = clampStr(meal.name, 120);
  if (!name) return null;

  const payload: Record<string, unknown> = {
    ownerId: uid,
    d: isValidDate(meal.d) ? meal.d : today(),
    name,
    kcal,
    createdAt: createdAt ?? serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  const validCats: MealCategory[] = ['breakfast', 'lunch', 'dinner', 'snack'];
  if (meal.category && validCats.includes(meal.category)) payload.category = meal.category;
  if (typeof meal.servingQuantity === 'number' && meal.servingQuantity > 0 && meal.servingQuantity <= 1000) {
    payload.servingQuantity = meal.servingQuantity;
  }
  if (typeof meal.servingUnit === 'string' && meal.servingUnit.trim()) {
    payload.servingUnit = clampStr(meal.servingUnit, 40);
  }
  if (typeof meal.protein === 'number' && Number.isFinite(meal.protein)) {
    payload.protein = clampNum(meal.protein, 0, 2000, 0);
  }
  if (typeof meal.carbohydrates === 'number' && Number.isFinite(meal.carbohydrates)) {
    payload.carbohydrates = clampNum(meal.carbohydrates, 0, 5000, 0);
  }
  if (typeof meal.fat === 'number' && Number.isFinite(meal.fat)) {
    payload.fat = clampNum(meal.fat, 0, 2000, 0);
  }
  if (typeof meal.fiber === 'number' && Number.isFinite(meal.fiber)) {
    payload.fiber = clampNum(meal.fiber, 0, 500, 0);
  }
  if (typeof meal.estimated === 'boolean') {
    payload.estimated = meal.estimated;
  }
  if (meal.source && VALID_MEAL_SOURCES.has(meal.source)) {
    payload.source = meal.source;
  }

  return payload;
}

export function buildStepPayload(rec: StepRecord, uid: string, createdAt?: unknown): Record<string, unknown> | null {
  if (!isValidDate(rec.date)) return null;
  const source =
    rec.source === 'health-connect'
      ? 'health-connect'
      : rec.source === 'sample'
        ? 'manual-demo'
        : 'browser-log';
  return {
    ownerId: uid,
    date: rec.date,
    steps: clampInt(rec.steps, 0, 300000, 0),
    goalAtSync: clampInt(rec.goalAtSync, 1, 200000, DEFAULT_STEP_GOAL),
    source,
    syncedAt: clampStr(rec.syncedAt || new Date().toISOString(), 40),
    rewardEligible: source === 'health-connect' && Boolean(rec.rewardEligible),
    createdAt: createdAt ?? serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
}

export function buildXpEventPayload(ev: XpEvent, uid: string): Record<string, unknown> | null {
  const logicalId = clampStr(ev.id, 160);
  if (!logicalId) return null;
  return {
    ownerId: uid,
    logicalId,
    kind: clampStr(ev.kind, 32) || 'xp',
    date: isValidDate(ev.date) ? ev.date : today(),
    points: clampInt(ev.points, 0, 5000, 0),
    label: clampStr(ev.label, 120),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
}

export function buildChallengePayload(
  ch: WeightChallenge,
  uid: string,
  createdAt?: unknown
): Record<string, unknown> | null {
  const logicalId = clampStr(ch.id, 160);
  const weight = Number(ch.weight);
  if (!logicalId || !Number.isFinite(weight) || weight <= 0) return null;
  return {
    ownerId: uid,
    logicalId,
    ex: clampStr(ch.ex, 80) || 'Lift',
    weight: clampNum(weight, 0.1, 2000, 20),
    reps: clampInt(ch.reps, 1, 500, 1),
    startDate: isValidDate(ch.startDate) ? ch.startDate : today(),
    createdAt: createdAt ?? serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
}

async function getProfileCreatedAt(uid: string): Promise<{exists: boolean; createdAt: unknown}> {
  if (profileCreatedAtCache.has(uid)) {
    return {exists: true, createdAt: profileCreatedAtCache.get(uid)};
  }
  const userRef = doc(db, 'users', uid);
  const snap = await getDoc(userRef);
  if (snap.exists()) {
    const createdAt = snap.data().createdAt;
    if (createdAt !== undefined) profileCreatedAtCache.set(uid, createdAt);
    return {exists: true, createdAt};
  }
  return {exists: false, createdAt: undefined};
}

export async function loadCloudState(uid: string): Promise<{
  exists: boolean;
  state: RankFitState | null;
  hadLegacyDemo: boolean;
  onlyDemoData: boolean;
}> {
  const userPath = `users/${uid}`;
  let userSnap;
  try {
    const userRef = doc(db, 'users', uid);
    userSnap = await getDoc(userRef);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, userPath);
  }

  if (!userSnap.exists()) {
    return {exists: false, state: null, hadLegacyDemo: false, onlyDemoData: false};
  }

  const userData = userSnap.data();
  if (userData.createdAt !== undefined) {
    profileCreatedAtCache.set(uid, userData.createdAt);
  }

  const [setDocs, mealDocs, stepDocs, xpDocs, chalDocs] = await Promise.all([
    listOwnedSubcollection(uid, 'sets'),
    listOwnedSubcollection(uid, 'meals'),
    listOwnedSubcollection(uid, 'stepDays'),
    listOwnedSubcollection(uid, 'xpEvents'),
    listOwnedSubcollection(uid, 'challenges'),
  ]);

  const sets: WorkoutSet[] = setDocs.map(d => {
    const data = d.data();
    return {
      id: d.id,
      d: String(data.d || today()),
      ex: String(data.ex || ''),
      w: Number(data.w ?? 0),
      r: Number(data.r ?? 1),
    };
  });

  const meals: MealEntry[] = mealDocs.map(d => {
    const data = d.data();
    const entry: MealEntry = {
      id: d.id,
      d: String(data.d || today()),
      name: String(data.name || ''),
      kcal: Number(data.kcal ?? 0),
    };
    if (data.category) entry.category = data.category as MealCategory;
    if (typeof data.servingQuantity === 'number') entry.servingQuantity = data.servingQuantity;
    if (typeof data.servingUnit === 'string') entry.servingUnit = data.servingUnit;
    if (typeof data.protein === 'number') entry.protein = data.protein;
    if (typeof data.carbohydrates === 'number') entry.carbohydrates = data.carbohydrates;
    if (typeof data.fat === 'number') entry.fat = data.fat;
    if (typeof data.fiber === 'number') entry.fiber = data.fiber;
    if (typeof data.estimated === 'boolean') entry.estimated = data.estimated;
    if (typeof data.source === 'string' && VALID_MEAL_SOURCES.has(data.source as MealSource)) {
      entry.source = data.source as MealSource;
    }
    return entry;
  });

  const stepDays: StepRecord[] = stepDocs.map(d => {
    const data = d.data();
    const src =
      data.source === 'health-connect'
        ? 'health-connect'
        : data.source === 'manual-demo'
          ? 'sample'
          : 'browser-log';
    return {
      date: String(data.date || d.id),
      steps: Number(data.steps ?? 0),
      goalAtSync: Number(data.goalAtSync ?? userData.stepGoal ?? DEFAULT_STEP_GOAL),
      source: src,
      syncedAt: String(data.syncedAt || new Date().toISOString()),
      rewardEligible: src === 'health-connect' && Boolean(data.rewardEligible),
    };
  });

  const xpEvents: XpEvent[] = xpDocs.map(d => {
    const data = d.data();
    return {
      id: String(data.logicalId || d.id),
      kind: String(data.kind || 'xp'),
      date: String(data.date || today()),
      points: Number(data.points ?? 0),
      label: String(data.label || ''),
    };
  });

  const challenges: WeightChallenge[] = chalDocs.map(d => {
    const data = d.data();
    return {
      id: String(data.logicalId || d.id),
      ex: String(data.ex || ''),
      weight: Number(data.weight ?? 0),
      reps: Number(data.reps ?? 1),
      startDate: String(data.startDate || today()),
    };
  });

  const rawAssembled = {
    p: {
      name: userData.name || '',
      sex: userData.sex === 'f' ? 'f' : 'm',
      age: userData.age || '',
      h: userData.h || '',
      w: userData.w || '',
      act: userData.act ?? 1.55,
      goal: userData.goal ?? 0,
      maintenanceEstimateEnabled: Boolean(userData.maintenanceEstimateEnabled),
    },
    sets,
    meals,
    nutritionGoal: (userData.nutritionGoal as NutritionGoalId) || 'general-fitness',
    nutritionTargets: userData.nutritionTargets,
    nutritionDayOverrides: userData.nutritionDayOverrides || {},
    stepGoal: userData.stepGoal ?? DEFAULT_STEP_GOAL,
    stepDays,
    stepTrackingStartedOn: userData.stepTrackingStartedOn ?? null,
    walkingChallenge: deserializeWalkingChallenge(userData.walkingChallenge),
    schedule: userData.schedule || {},
    xpEvents,
    challengeFrequency: userData.challengeFrequency === 14 ? 14 : 7,
    challengeStartDate: userData.challengeStartDate ?? null,
    challengeCycle: userData.challengeCycle ?? 0,
    challenges,
  };
  const {cleaned, hadLegacyDemo, onlyDemoData} = stripLegacyDemoData(rawAssembled);
  const assembled = normalizeState(cleaned);

  return {exists: true, state: assembled, hadLegacyDemo, onlyDemoData};
}

export async function clearCloudUserData(uid: string): Promise<void> {
  const userPath = `users/${uid}`;
  const refs: ReturnType<typeof doc>[] = [];
  for (const sub of USER_SUBCOLLECTIONS) {
    const docs = await listOwnedSubcollection(uid, sub);
    docs.forEach(d => refs.push(d.ref));
  }
  try {
    for (let i = 0; i < refs.length; i += MAX_BATCH_OPS) {
      const batch = writeBatch(db);
      refs.slice(i, i + MAX_BATCH_OPS).forEach(r => batch.delete(r));
      await batch.commit();
    }
    await deleteDoc(doc(db, 'users', uid));
    profileCreatedAtCache.delete(uid);
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, userPath);
  }
}

type WriteOp =
  | {kind: 'set'; ref: ReturnType<typeof doc>; data: Record<string, unknown>}
  | {kind: 'delete'; ref: ReturnType<typeof doc>};

async function commitOps(ops: WriteOp[]): Promise<void> {
  for (let i = 0; i < ops.length; i += MAX_BATCH_OPS) {
    const batch = writeBatch(db);
    for (const op of ops.slice(i, i + MAX_BATCH_OPS)) {
      if (op.kind === 'set') batch.set(op.ref, op.data as Record<string, FieldValue | unknown>);
      else batch.delete(op.ref);
    }
    await batch.commit();
  }
}

/**
 * Delta-syncs ONLY documents that changed, were added, or were explicitly deleted
 * between prevState and nextState.
 *
 * - Never scans full collections on edits (cuts Firestore read/write quota burn drastically).
 * - Never deletes cloud documents added by another device that simply weren't in local state.
 */
export async function syncDeltaToCloud(
  uid: string,
  prevState: RankFitState,
  nextState: RankFitState
): Promise<number> {
  const userPath = `users/${uid}`;
  const userRef = doc(db, 'users', uid);

  try {
    const ops: WriteOp[] = [];
    const {exists: profileExists, createdAt: cachedProfileCreatedAt} = await getProfileCreatedAt(uid);
    const profileChanged = !profileExists || profileComparableSignature(prevState) !== profileComparableSignature(nextState);

    if (profileChanged) {
      ops.push({kind: 'set', ref: userRef, data: buildProfilePayload(nextState, uid, cachedProfileCreatedAt)});
    }

    // Sets delta
    const prevSets = new Map(prevState.sets.map(s => [toDocId(s.id), s]));
    const nextSets = new Map(nextState.sets.map(s => [toDocId(s.id), s]));
    for (const [id, nextSet] of nextSets) {
      const prevSet = prevSets.get(id);
      if (!prevSet || stableJson(prevSet) !== stableJson(nextSet)) {
        const ref = doc(db, 'users', uid, 'sets', id);
        let createdAt: unknown;
        if (prevSet) {
          const snap = await getDoc(ref);
          createdAt = snap.exists() ? snap.data().createdAt : undefined;
        }
        ops.push({kind: 'set', ref, data: buildSetPayload(nextSet, uid, createdAt)});
      }
    }
    for (const oldId of prevSets.keys()) {
      if (!nextSets.has(oldId)) {
        ops.push({kind: 'delete', ref: doc(db, 'users', uid, 'sets', oldId)});
      }
    }

    // Meals delta
    const prevMeals = new Map(prevState.meals.map(m => [toDocId(m.id), m]));
    const nextMeals = new Map(nextState.meals.map(m => [toDocId(m.id), m]));
    for (const [id, nextMeal] of nextMeals) {
      const prevMeal = prevMeals.get(id);
      if (!prevMeal || stableJson(prevMeal) !== stableJson(nextMeal)) {
        const ref = doc(db, 'users', uid, 'meals', id);
        let createdAt: unknown;
        if (prevMeal) {
          const snap = await getDoc(ref);
          createdAt = snap.exists() ? snap.data().createdAt : undefined;
        }
        const data = buildMealPayload(nextMeal, uid, createdAt);
        if (data) ops.push({kind: 'set', ref, data});
      }
    }
    for (const oldId of prevMeals.keys()) {
      if (!nextMeals.has(oldId)) {
        ops.push({kind: 'delete', ref: doc(db, 'users', uid, 'meals', oldId)});
      }
    }

    // Steps delta (check existing doc before writing so createdAt stays immutable on updates)
    const prevSteps = new Map(prevState.stepDays.map(r => [r.date, r]));
    const nextSteps = new Map(nextState.stepDays.map(r => [r.date, r]));
    for (const [date, nextRec] of nextSteps) {
      const prevRec = prevSteps.get(date);
      if (!prevRec || stableJson(prevRec) !== stableJson(nextRec)) {
        const ref = doc(db, 'users', uid, 'stepDays', date);
        const snap = await getDoc(ref);
        const createdAt = snap.exists() ? snap.data().createdAt : undefined;
        const data = buildStepPayload(nextRec, uid, createdAt);
        if (data) ops.push({kind: 'set', ref, data});
      }
    }
    for (const oldDate of prevSteps.keys()) {
      if (!nextSteps.has(oldDate)) {
        ops.push({kind: 'delete', ref: doc(db, 'users', uid, 'stepDays', oldDate)});
      }
    }

    // XP events (append-only; only write brand-new events that don't already exist remotely)
    const prevXpIds = new Set(prevState.xpEvents.map(e => toDocId(e.id)));
    for (const ev of nextState.xpEvents) {
      const id = toDocId(ev.id);
      if (prevXpIds.has(id)) continue;
      const ref = doc(db, 'users', uid, 'xpEvents', id);
      const snap = await getDoc(ref);
      if (snap.exists()) continue;
      const data = buildXpEventPayload(ev, uid);
      if (data) ops.push({kind: 'set', ref, data});
    }

    // Challenges delta
    const prevChallenges = new Map(prevState.challenges.map(c => [toDocId(c.id), c]));
    const nextChallenges = new Map(nextState.challenges.map(c => [toDocId(c.id), c]));
    for (const [id, nextCh] of nextChallenges) {
      const prevCh = prevChallenges.get(id);
      if (!prevCh || stableJson(prevCh) !== stableJson(nextCh)) {
        const ref = doc(db, 'users', uid, 'challenges', id);
        let createdAt: unknown;
        if (prevCh) {
          const snap = await getDoc(ref);
          createdAt = snap.exists() ? snap.data().createdAt : undefined;
        }
        const data = buildChallengePayload(nextCh, uid, createdAt);
        if (data) ops.push({kind: 'set', ref, data});
      }
    }
    for (const oldId of prevChallenges.keys()) {
      if (!nextChallenges.has(oldId)) {
        ops.push({kind: 'delete', ref: doc(db, 'users', uid, 'challenges', oldId)});
      }
    }

    if (ops.length === 0) return 0;
    await commitOps(ops);
    if (!profileExists) {
      const refreshed = await getDoc(userRef);
      if (refreshed.exists() && refreshed.data().createdAt !== undefined) {
        profileCreatedAtCache.set(uid, refreshed.data().createdAt);
      }
    }
    return ops.length;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, userPath);
  }
}

/**
 * Non-destructive upsert of local state into Firestore (used for initial local-to-cloud backup
 * and manual Sync button). Never deletes cloud documents that aren't present locally so two
 * devices cannot accidentally wipe each other's history.
 */
export async function pushFullStateToCloud(uid: string, state: RankFitState): Promise<void> {
  const userPath = `users/${uid}`;
  const userRef = doc(db, 'users', uid);
  let existingUser;
  try {
    existingUser = await getDoc(userRef);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, userPath);
  }
  const profileCreatedAt = existingUser.exists() ? existingUser.data().createdAt : undefined;

  const existingXpIds = new Set<string>();
  const existingSets = new Map<string, unknown>();
  const existingMeals = new Map<string, unknown>();
  const existingSteps = new Map<string, unknown>();
  const existingChallenges = new Map<string, unknown>();

  if (existingUser.exists()) {
    const [xpDocs, setDocs, mealDocs, stepDocs, chalDocs] = await Promise.all([
      listOwnedSubcollection(uid, 'xpEvents'),
      listOwnedSubcollection(uid, 'sets'),
      listOwnedSubcollection(uid, 'meals'),
      listOwnedSubcollection(uid, 'stepDays'),
      listOwnedSubcollection(uid, 'challenges'),
    ]);
    xpDocs.forEach(d => existingXpIds.add(d.id));
    setDocs.forEach(d => existingSets.set(d.id, d.data().createdAt));
    mealDocs.forEach(d => existingMeals.set(d.id, d.data().createdAt));
    stepDocs.forEach(d => existingSteps.set(d.id, d.data().createdAt));
    chalDocs.forEach(d => existingChallenges.set(d.id, d.data().createdAt));
  }

  try {
    const ops: WriteOp[] = [];
    ops.push({kind: 'set', ref: userRef, data: buildProfilePayload(state, uid, profileCreatedAt)});

    for (const s of state.sets) {
      const id = toDocId(s.id);
      ops.push({
        kind: 'set',
        ref: doc(db, 'users', uid, 'sets', id),
        data: buildSetPayload(s, uid, existingSets.get(id)),
      });
    }

    for (const m of state.meals) {
      const id = toDocId(m.id);
      const data = buildMealPayload(m, uid, existingMeals.get(id));
      if (!data) continue;
      ops.push({kind: 'set', ref: doc(db, 'users', uid, 'meals', id), data});
    }

    for (const rec of state.stepDays) {
      const data = buildStepPayload(rec, uid, existingSteps.get(rec.date));
      if (!data) continue;
      ops.push({kind: 'set', ref: doc(db, 'users', uid, 'stepDays', rec.date), data});
    }

    for (const ev of state.xpEvents) {
      const id = toDocId(ev.id);
      if (existingXpIds.has(id)) continue; // append-only rule
      const data = buildXpEventPayload(ev, uid);
      if (!data) continue;
      ops.push({kind: 'set', ref: doc(db, 'users', uid, 'xpEvents', id), data});
    }

    for (const ch of state.challenges) {
      const id = toDocId(ch.id);
      const data = buildChallengePayload(ch, uid, existingChallenges.get(id));
      if (!data) continue;
      ops.push({kind: 'set', ref: doc(db, 'users', uid, 'challenges', id), data});
    }

    // First batch ALWAYS includes users/{uid} so existsAfter() passes in firestore.rules
    await commitOps(ops);
    if (profileCreatedAt !== undefined) {
      profileCreatedAtCache.set(uid, profileCreatedAt);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, userPath);
  }
}

export async function upsertCloudProfile(uid: string, state: RankFitState): Promise<void> {
  const userPath = `users/${uid}`;
  try {
    const userRef = doc(db, 'users', uid);
    const snap = await getDoc(userRef);
    const createdAt = snap.exists() ? snap.data().createdAt : undefined;
    await setDoc(userRef, buildProfilePayload(state, uid, createdAt));
    if (createdAt !== undefined) profileCreatedAtCache.set(uid, createdAt);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, userPath);
  }
}
