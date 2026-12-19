import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  where,
  writeBatch,
  type FieldValue,
} from 'firebase/firestore';
import type {
  MealCategory,
  MealEntry,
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

async function listOwnedSubcollection(uid: string, sub: UserSubcollection) {
  const path = `users/${uid}/${sub}`;
  try {
    return await getDocs(
      query(collection(db, 'users', uid, sub), where('ownerId', '==', uid), limit(QUERY_LIMIT))
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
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

  const payload: Record<string, unknown> = {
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
    stepGoal: clampNum(state.stepGoal, 1, 200000, 8000),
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

  return payload;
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
    goalAtSync: clampInt(rec.goalAtSync, 1, 200000, 8000),
    source,
    syncedAt: clampStr(rec.syncedAt || new Date().toISOString(), 40),
    rewardEligible: Boolean(rec.rewardEligible),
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
  const [setsSnap, mealsSnap, stepsSnap, xpSnap, chalSnap] = await Promise.all([
    listOwnedSubcollection(uid, 'sets'),
    listOwnedSubcollection(uid, 'meals'),
    listOwnedSubcollection(uid, 'stepDays'),
    listOwnedSubcollection(uid, 'xpEvents'),
    listOwnedSubcollection(uid, 'challenges'),
  ]);

    const sets: WorkoutSet[] = setsSnap.docs.map(d => {
      const data = d.data();
      return {
        id: d.id,
        d: String(data.d || today()),
        ex: String(data.ex || ''),
        w: Number(data.w ?? 0),
        r: Number(data.r ?? 1),
      };
    });

    const meals: MealEntry[] = mealsSnap.docs.map(d => {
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
      return entry;
    });

    const stepDays: StepRecord[] = stepsSnap.docs.map(d => {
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
        goalAtSync: Number(data.goalAtSync ?? userData.stepGoal ?? 8000),
        source: src,
        syncedAt: String(data.syncedAt || new Date().toISOString()),
        rewardEligible: Boolean(data.rewardEligible),
      };
    });

    const xpEvents: XpEvent[] = xpSnap.docs.map(d => {
      const data = d.data();
      return {
        id: String(data.logicalId || d.id),
        kind: String(data.kind || 'xp'),
        date: String(data.date || today()),
        points: Number(data.points ?? 0),
        label: String(data.label || ''),
      };
    });

    const challenges: WeightChallenge[] = chalSnap.docs.map(d => {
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
      stepGoal: userData.stepGoal ?? 8000,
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
    const snap = await listOwnedSubcollection(uid, sub);
    snap.docs.forEach(d => refs.push(d.ref));
  }
  try {
    for (let i = 0; i < refs.length; i += MAX_BATCH_OPS) {
      const batch = writeBatch(db);
      refs.slice(i, i + MAX_BATCH_OPS).forEach(r => batch.delete(r));
      await batch.commit();
    }
    await deleteDoc(doc(db, 'users', uid));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, userPath);
  }
}

/**
 * Replaces the user's cloud snapshot atomically (chunked to respect Firestore 500-op batch limits).
 * Preserves existing createdAt on profile update so strict firestore.rules immutability passes.
 * Note: xpEvents are append-only in rules; existing xpEvent doc IDs are skipped rather than overwritten.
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
    const [xpSnap, setsSnap, mealsSnap, stepsSnap, chalSnap] = await Promise.all([
      listOwnedSubcollection(uid, 'xpEvents'),
      listOwnedSubcollection(uid, 'sets'),
      listOwnedSubcollection(uid, 'meals'),
      listOwnedSubcollection(uid, 'stepDays'),
      listOwnedSubcollection(uid, 'challenges'),
    ]);
    xpSnap.docs.forEach(d => existingXpIds.add(d.id));
    setsSnap.docs.forEach(d => existingSets.set(d.id, d.data().createdAt));
    mealsSnap.docs.forEach(d => existingMeals.set(d.id, d.data().createdAt));
    stepsSnap.docs.forEach(d => existingSteps.set(d.id, d.data().createdAt));
    chalSnap.docs.forEach(d => existingChallenges.set(d.id, d.data().createdAt));
  }

  try {

    type WriteOp =
      | {kind: 'set'; ref: ReturnType<typeof doc>; data: Record<string, unknown>}
      | {kind: 'delete'; ref: ReturnType<typeof doc>};

    const ops: WriteOp[] = [];
    ops.push({kind: 'set', ref: userRef, data: buildProfilePayload(state, uid, profileCreatedAt)});

    const nextSetIds = new Set<string>();
    for (const s of state.sets) {
      const id = toDocId(s.id);
      nextSetIds.add(id);
      ops.push({
        kind: 'set',
        ref: doc(db, 'users', uid, 'sets', id),
        data: buildSetPayload(s, uid, existingSets.get(id)),
      });
    }
    for (const oldId of existingSets.keys()) {
      if (!nextSetIds.has(oldId)) {
        ops.push({kind: 'delete', ref: doc(db, 'users', uid, 'sets', oldId)});
      }
    }

    const nextMealIds = new Set<string>();
    for (const m of state.meals) {
      const id = toDocId(m.id);
      const data = buildMealPayload(m, uid, existingMeals.get(id));
      if (!data) continue;
      nextMealIds.add(id);
      ops.push({kind: 'set', ref: doc(db, 'users', uid, 'meals', id), data});
    }
    for (const oldId of existingMeals.keys()) {
      if (!nextMealIds.has(oldId)) {
        ops.push({kind: 'delete', ref: doc(db, 'users', uid, 'meals', oldId)});
      }
    }

    const nextStepDates = new Set<string>();
    for (const rec of state.stepDays) {
      const data = buildStepPayload(rec, uid, existingSteps.get(rec.date));
      if (!data) continue;
      nextStepDates.add(rec.date);
      ops.push({kind: 'set', ref: doc(db, 'users', uid, 'stepDays', rec.date), data});
    }
    for (const oldDate of existingSteps.keys()) {
      if (!nextStepDates.has(oldDate)) {
        ops.push({kind: 'delete', ref: doc(db, 'users', uid, 'stepDays', oldDate)});
      }
    }

    for (const ev of state.xpEvents) {
      const id = toDocId(ev.id);
      if (existingXpIds.has(id)) continue; // append-only rule
      const data = buildXpEventPayload(ev, uid);
      if (!data) continue;
      ops.push({kind: 'set', ref: doc(db, 'users', uid, 'xpEvents', id), data});
    }

    const nextChalIds = new Set<string>();
    for (const ch of state.challenges) {
      const id = toDocId(ch.id);
      const data = buildChallengePayload(ch, uid, existingChallenges.get(id));
      if (!data) continue;
      nextChalIds.add(id);
      ops.push({kind: 'set', ref: doc(db, 'users', uid, 'challenges', id), data});
    }
    for (const oldId of existingChallenges.keys()) {
      if (!nextChalIds.has(oldId)) {
        ops.push({kind: 'delete', ref: doc(db, 'users', uid, 'challenges', oldId)});
      }
    }

    // First batch ALWAYS includes users/{uid} so existsAfter() passes in firestore.rules
    for (let i = 0; i < ops.length; i += MAX_BATCH_OPS) {
      const batch = writeBatch(db);
      for (const op of ops.slice(i, i + MAX_BATCH_OPS)) {
        if (op.kind === 'set') batch.set(op.ref, op.data as Record<string, FieldValue | unknown>);
        else batch.delete(op.ref);
      }
      await batch.commit();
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
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, userPath);
  }
}
