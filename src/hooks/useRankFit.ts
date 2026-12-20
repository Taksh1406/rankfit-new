import {useCallback, useEffect, useRef, useState} from 'react';
import {
  createUserWithEmailAndPassword,
  EmailAuthProvider,
  linkWithCredential,
  onAuthStateChanged,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updatePassword,
  updateProfile,
  type User,
} from 'firebase/auth';
import {auth, googleProvider} from '../lib/firebase';
import {clearCloudCaches, clearCloudUserData, loadCloudState, pushFullStateToCloud, syncDeltaToCloud} from '../lib/rankfitCloud';
import {applyVoicePlanToState, type VoiceExecutionResult, type VoicePlan} from '../utils/voiceActions';
import type {OnboardingPayload} from '../components/OnboardingWizard';
import type {
  MealEntry,
  NutritionDayType,
  NutritionGoalId,
  Profile,
  RankFitState,
  StepRecord,
  TargetProfileKey,
  ToastNotice,
  WalkingChallengeSelection,
  WorkoutSet,
} from '../types/rankfit';
import {
  awardCompletedChallengeXp,
  awardCompletedQuestXp,
  awardNutritionLoggingXp,
  awardStepMilestoneXp,
  awardWorkoutXp,
  createEmptyState,
  formatSetLoad,
  getXpProgress,
  isValidDate,
  makeId,
  mergeStepRecords,
  normalizeExerciseName,
  normalizeMealInput,
  normalizeState,
  personalRecords,
  refreshAchievements,
  refreshChallenges,
  selectWalkingChallenge,
  today,
  validateNutritionTargets,
  validateStepGoal,
  validateWorkoutSetInput,
} from '../utils/rankfitLogic';

const LEGACY_STORAGE_KEY = 'rankfit.web.v1';
const STORAGE_KEY_PREFIX = 'rankfit.web.v2.';
const PW_SKIP_KEY_PREFIX = 'rankfit.pwPromptSkipped.';
const ONBOARDED_KEY_PREFIX = 'rankfit.onboarded.';

const storageKeyForUid = (uid: string) => `${STORAGE_KEY_PREFIX}${uid}`;

function formatAuthError(err: unknown): string {
  const code = (err as {code?: string})?.code || '';
  switch (code) {
    case 'auth/invalid-email':
      return 'Please enter a valid email address.';
    case 'auth/user-disabled':
      return 'This account has been disabled.';
    case 'auth/user-not-found':
    case 'auth/wrong-password':
    case 'auth/invalid-credential':
      return 'Incorrect email or password. Try again or continue with Google.';
    case 'auth/email-already-in-use':
      return 'That email already has an account. Sign in with Google or your password instead.';
    case 'auth/weak-password':
      return 'Choose a stronger password (at least 8 characters).';
    case 'auth/operation-not-allowed':
      return 'Email/password sign-in isn’t turned on yet in Firebase Console (Authentication → Sign-in method → Email/Password). Use Google Sign-In for now.';
    case 'auth/provider-already-linked':
      return 'A password is already linked to this account.';
    case 'auth/requires-recent-login':
      return 'For security, sign out and sign back in before changing your password.';
    case 'auth/too-many-requests':
      return 'Too many attempts. Please wait a moment and try again.';
    case 'auth/network-request-failed':
      return 'Network error. Check your internet connection and try again.';
    case 'auth/popup-blocked':
      return 'Popup was blocked by your browser. Allow popups for this site and try again.';
    default:
      return 'Could not complete that request right now. Please try again.';
  }
}

export interface AuthActionResult {
  ok: boolean;
  error?: string;
  message?: string;
}

const readPwPromptSkipped = (uid: string): boolean => {
  try {
    return window.localStorage.getItem(`${PW_SKIP_KEY_PREFIX}${uid}`) === '1';
  } catch {
    return false;
  }
};

const readOnboarded = (uid: string): boolean => {
  try {
    return window.localStorage.getItem(`${ONBOARDED_KEY_PREFIX}${uid}`) === '1';
  } catch {
    return false;
  }
};

const writeOnboarded = (uid: string) => {
  try {
    window.localStorage.setItem(`${ONBOARDED_KEY_PREFIX}${uid}`, '1');
  } catch {
    // ignore storage errors
  }
};

const hasUserProfileOrActivity = (s: RankFitState): boolean => {
  const hasStats = Boolean(
    String(s.p.age ?? '').trim() &&
      String(s.p.h ?? '').trim() &&
      String(s.p.w ?? '').trim()
  );
  return hasStats || s.sets.length > 0 || s.meals.length > 0 || s.stepDays.length > 0;
};

const loadStateForUid = (uid: string | null): RankFitState => {
  if (!uid) return createEmptyState();
  try {
    const raw = window.localStorage.getItem(storageKeyForUid(uid));
    if (raw) return normalizeState(JSON.parse(raw));
  } catch {
    // ignore storage errors
  }
  return createEmptyState();
};

const clearLegacyLocalState = () => {
  try {
    window.localStorage.removeItem(LEGACY_STORAGE_KEY);
  } catch {
    // ignore storage errors
  }
};

export type CloudSyncStatus = 'local' | 'syncing' | 'synced' | 'error';

export function useRankFit() {
  const [state, setState] = useState<RankFitState>(() => createEmptyState());
  const [toast, setToast] = useState<ToastNotice | null>(null);
  const [burstKey, setBurstKey] = useState(0);
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [syncStatus, setSyncStatus] = useState<CloudSyncStatus>('local');
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);
  const [passwordPromptSkipped, setPasswordPromptSkipped] = useState(false);
  const [onboarded, setOnboarded] = useState(true);
  const [postHydrationSyncCount, setPostHydrationSyncCount] = useState(0);
  const [, setUserVersion] = useState(0);

  const stateRef = useRef(state);
  const lastSyncedStateRef = useRef<RankFitState | null>(null);
  const cloudReadyUidRef = useRef<string | null>(null);
  const activeUidRef = useRef<string | null>(null);
  const skipNextCloudSyncRef = useRef(false);
  const syncTimerRef = useRef<number | null>(null);
  const suppressClearSyncRef = useRef(false);

  const hasPasswordProvider = Boolean(
    auth.currentUser?.providerData.some(provider => provider.providerId === 'password') ??
      user?.providerData.some(provider => provider.providerId === 'password')
  );

  useEffect(() => {
    stateRef.current = state;
  }, [state]);

  // Persist locally under the active user's scoped key only so accounts never leak across sign-ins
  useEffect(() => {
    const uid = user?.uid;
    if (!uid) return;
    try {
      window.localStorage.setItem(storageKeyForUid(uid), JSON.stringify(state));
    } catch {
      // ignore storage quota errors gracefully
    }
  }, [state, user]);

  const showToast = useCallback(
    (message: string, tone: ToastNotice['tone'] = 'neutral', xpBadge?: string) => {
      setToast({id: Date.now() + Math.random(), message, tone, xpBadge});
      if (tone === 'celebration') setBurstKey(k => k + 1);
    },
    []
  );

  useEffect(() => {
    if (!toast) return undefined;
    const timer = window.setTimeout(() => setToast(null), 3800);
    return () => window.clearTimeout(timer);
  }, [toast]);

  // Listen to Firebase Google Auth state and hydrate from Firestore
  useEffect(() => {
    let active = true;
    const unsub = onAuthStateChanged(auth, async nextUser => {
      if (!active) return;
      setUser(nextUser);
      setAuthReady(true);

      if (!nextUser) {
        const prevUid = activeUidRef.current;
        if (prevUid) clearCloudCaches(prevUid);
        activeUidRef.current = null;
        cloudReadyUidRef.current = null;
        lastSyncedStateRef.current = null;
        const empty = createEmptyState();
        stateRef.current = empty;
        setState(empty);
        clearLegacyLocalState();
        setPasswordPromptSkipped(false);
        setOnboarded(true);
        if (syncTimerRef.current) {
          window.clearTimeout(syncTimerRef.current);
          syncTimerRef.current = null;
        }
        setSyncStatus('local');
        setLastSyncedAt(null);
        return;
      }

      // Immediately isolate local state for this specific user ID
      const switchedUser = activeUidRef.current !== nextUser.uid;
      if (switchedUser) {
        if (activeUidRef.current) clearCloudCaches(activeUidRef.current);
        activeUidRef.current = nextUser.uid;
        lastSyncedStateRef.current = null;
        const scopedInitial = loadStateForUid(nextUser.uid);
        stateRef.current = scopedInitial;
        setState(scopedInitial);
      }

      setPasswordPromptSkipped(readPwPromptSkipped(nextUser.uid));

      // firestore.rules enforces email_verified == true; stay local until verified
      if (!nextUser.emailVerified) {
        cloudReadyUidRef.current = null;
        setSyncStatus('local');
        setLastSyncedAt(null);
        const alreadySetUp = readOnboarded(nextUser.uid) || hasUserProfileOrActivity(stateRef.current);
        if (alreadySetUp) writeOnboarded(nextUser.uid);
        setOnboarded(alreadySetUp);
        return;
      }

      if (cloudReadyUidRef.current === nextUser.uid) return;
      setSyncStatus('syncing');
      try {
        const cloud = await loadCloudState(nextUser.uid);
        if (!active || activeUidRef.current !== nextUser.uid) return;
        if (cloud.exists && cloud.state) {
          if (cloud.onlyDemoData) {
            suppressClearSyncRef.current = true;
            await clearCloudUserData(nextUser.uid);
            const empty = createEmptyState();
            stateRef.current = empty;
            lastSyncedStateRef.current = empty;
            setState(empty);
            setOnboarded(readOnboarded(nextUser.uid));
          } else if (cloud.hadLegacyDemo) {
            await pushFullStateToCloud(nextUser.uid, cloud.state);
            skipNextCloudSyncRef.current = true;
            stateRef.current = cloud.state;
            lastSyncedStateRef.current = cloud.state;
            setState(cloud.state);
            const alreadySetUp = readOnboarded(nextUser.uid) || hasUserProfileOrActivity(cloud.state);
            if (alreadySetUp) writeOnboarded(nextUser.uid);
            setOnboarded(alreadySetUp);
          } else {
            skipNextCloudSyncRef.current = true;
            stateRef.current = cloud.state;
            lastSyncedStateRef.current = cloud.state;
            setState(cloud.state);
            const alreadySetUp = readOnboarded(nextUser.uid) || hasUserProfileOrActivity(cloud.state);
            if (alreadySetUp) writeOnboarded(nextUser.uid);
            setOnboarded(alreadySetUp);
            showToast('Synced your RankFit data from the cloud.', 'success');
          }
        } else {
          // Brand-new cloud account: only push this user's own scoped data (never another account's)
          const initialLocal = stateRef.current;
          await pushFullStateToCloud(nextUser.uid, initialLocal);
          lastSyncedStateRef.current = initialLocal;
          const alreadySetUp = readOnboarded(nextUser.uid) || hasUserProfileOrActivity(initialLocal);
          if (alreadySetUp) writeOnboarded(nextUser.uid);
          setOnboarded(alreadySetUp);
          if (initialLocal.sets.length > 0 || initialLocal.meals.length > 0 || initialLocal.stepDays.length > 0) {
            showToast('Backed up your local data to your Google account.', 'celebration');
          }
        }
        if (!active || activeUidRef.current !== nextUser.uid) return;
        cloudReadyUidRef.current = nextUser.uid;
        setSyncStatus('synced');
        setLastSyncedAt(new Date().toISOString());
        setPostHydrationSyncCount(c => c + 1);
      } catch (err) {
        if (!active) return;
        console.error('Cloud hydration failed:', err);
        setSyncStatus('error');
        const alreadySetUp = readOnboarded(nextUser.uid) || hasUserProfileOrActivity(stateRef.current);
        setOnboarded(alreadySetUp);
        showToast('Could not reach cloud sync. Your changes are still saved locally.', 'error');
      }
    });

    return () => {
      active = false;
      unsub();
    };
  }, [showToast]);

  // Debounced delta cloud sync on local mutations while signed in (writes only changed/deleted IDs)
  useEffect(() => {
    if (!user || cloudReadyUidRef.current !== user.uid) return undefined;
    if (skipNextCloudSyncRef.current) {
      skipNextCloudSyncRef.current = false;
      return undefined;
    }
    if (suppressClearSyncRef.current) {
      suppressClearSyncRef.current = false;
      return undefined;
    }

    if (syncTimerRef.current) window.clearTimeout(syncTimerRef.current);
    setSyncStatus('syncing');
    syncTimerRef.current = window.setTimeout(async () => {
      const targetUid = user.uid;
      const prevSnapshot = lastSyncedStateRef.current ?? createEmptyState();
      const nextSnapshot = stateRef.current;
      try {
        await syncDeltaToCloud(targetUid, prevSnapshot, nextSnapshot);
        if (activeUidRef.current !== targetUid) return;
        lastSyncedStateRef.current = nextSnapshot;
        setSyncStatus('synced');
        setLastSyncedAt(new Date().toISOString());
      } catch (err) {
        console.error('Cloud sync write failed:', err);
        setSyncStatus('error');
      }
    }, 900);

    return () => {
      if (syncTimerRef.current) window.clearTimeout(syncTimerRef.current);
    };
  }, [state, user]);

  const signInWithGoogle = useCallback(async (): Promise<AuthActionResult> => {
    try {
      await signInWithPopup(auth, googleProvider);
      return {ok: true};
    } catch (err) {
      const code = (err as {code?: string})?.code || '';
      if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
        return {ok: false};
      }
      console.error('Google Sign-In failed:', err);
      const msg = formatAuthError(err);
      showToast(msg, 'error');
      return {ok: false, error: msg};
    }
  }, [showToast]);

  const signInWithEmailPassword = useCallback(
    async (email: string, password: string): Promise<AuthActionResult> => {
      const cleanEmail = email.trim();
      if (!cleanEmail || !password) {
        return {ok: false, error: 'Enter both your email and password.'};
      }
      try {
        await signInWithEmailAndPassword(auth, cleanEmail, password);
        return {ok: true};
      } catch (err) {
        console.error('Email sign-in failed:', err);
        return {ok: false, error: formatAuthError(err)};
      }
    },
    []
  );

  const createAccountWithEmailPassword = useCallback(
    async (email: string, password: string, displayName?: string): Promise<AuthActionResult> => {
      const cleanEmail = email.trim();
      const cleanName = (displayName || '').trim().slice(0, 80);
      if (!cleanEmail) return {ok: false, error: 'Enter a valid email address.'};
      if (password.length < 8) return {ok: false, error: 'Password must be at least 8 characters.'};
      try {
        const cred = await createUserWithEmailAndPassword(auth, cleanEmail, password);
        if (cleanName) {
          await updateProfile(cred.user, {displayName: cleanName});
          setState(prev => ({...prev, p: {...prev.p, name: prev.p.name || cleanName}}));
        }
        try {
          await sendEmailVerification(cred.user);
        } catch {
          // non-fatal; user can resend verification from settings
        }
        showToast('Account created! Check your email to verify for cloud sync.', 'celebration');
        return {ok: true, message: 'Account created. We sent a verification link to your email.'};
      } catch (err) {
        console.error('Email sign-up failed:', err);
        return {ok: false, error: formatAuthError(err)};
      }
    },
    [showToast]
  );

  const linkOrSetPassword = useCallback(
    async (newPassword: string): Promise<AuthActionResult> => {
      const current = auth.currentUser;
      if (!current) return {ok: false, error: 'Sign in first to set a password.'};
      if (!current.email) return {ok: false, error: 'No email address is attached to this account.'};
      if (newPassword.length < 8) {
        return {ok: false, error: 'Password must be at least 8 characters.'};
      }
      try {
        const hasPw = current.providerData.some(provider => provider.providerId === 'password');
        if (hasPw) {
          await updatePassword(current, newPassword);
          showToast('Password updated.', 'success');
          return {ok: true, message: 'Your password has been updated.'};
        }
        const credential = EmailAuthProvider.credential(current.email, newPassword);
        await linkWithCredential(current, credential);
        await current.reload();
        setUser(auth.currentUser);
        setUserVersion(v => v + 1);
        try {
          window.localStorage.setItem(`${PW_SKIP_KEY_PREFIX}${current.uid}`, '1');
        } catch {
          // ignore storage errors
        }
        setPasswordPromptSkipped(true);
        showToast('Password saved to your account.', 'celebration');
        return {ok: true, message: 'Password linked! You can now sign in with Google or email + password.'};
      } catch (err) {
        console.error('Password setup failed:', err);
        return {ok: false, error: formatAuthError(err)};
      }
    },
    [showToast]
  );

  const skipPasswordPrompt = useCallback(() => {
    const uid = auth.currentUser?.uid;
    if (uid) {
      try {
        window.localStorage.setItem(`${PW_SKIP_KEY_PREFIX}${uid}`, '1');
      } catch {
        // ignore storage errors
      }
    }
    setPasswordPromptSkipped(true);
  }, []);

  const resendVerificationEmail = useCallback(async (): Promise<AuthActionResult> => {
    const current = auth.currentUser;
    if (!current) return {ok: false, error: 'Not signed in.'};
    try {
      await sendEmailVerification(current);
      showToast('Verification email sent.', 'success');
      return {ok: true, message: 'Verification email sent — check your inbox.'};
    } catch (err) {
      return {ok: false, error: formatAuthError(err)};
    }
  }, [showToast]);

  const refreshEmailVerification = useCallback(async (): Promise<AuthActionResult> => {
    const current = auth.currentUser;
    if (!current) return {ok: false, error: 'Not signed in.'};
    try {
      await current.reload();
      await current.getIdToken(true);
      const refreshed = auth.currentUser;
      if (refreshed?.emailVerified) {
        setUser(refreshed);
        setUserVersion(v => v + 1);
        setSyncStatus('syncing');
        const cloud = await loadCloudState(refreshed.uid);
        if (cloud.exists && cloud.state) {
          if (cloud.onlyDemoData) {
            suppressClearSyncRef.current = true;
            await clearCloudUserData(refreshed.uid);
            const empty = createEmptyState();
            stateRef.current = empty;
            lastSyncedStateRef.current = empty;
            setState(empty);
          } else {
            skipNextCloudSyncRef.current = true;
            stateRef.current = cloud.state;
            lastSyncedStateRef.current = cloud.state;
            setState(cloud.state);
          }
        } else {
          const snapshot = stateRef.current;
          await pushFullStateToCloud(refreshed.uid, snapshot);
          lastSyncedStateRef.current = snapshot;
        }
        cloudReadyUidRef.current = refreshed.uid;
        setSyncStatus('synced');
        setLastSyncedAt(new Date().toISOString());
        showToast('Email verified — cloud sync is now active.', 'celebration');
        return {ok: true, message: 'Email verified!'};
      }
      return {ok: false, error: 'Your email isn’t verified yet. Click the link we emailed you, then try again.'};
    } catch (err) {
      console.error('Verification refresh failed:', err);
      return {ok: false, error: formatAuthError(err)};
    }
  }, [showToast]);

  const sendPasswordReset = useCallback(async (email: string): Promise<AuthActionResult> => {
    const cleanEmail = email.trim();
    if (!cleanEmail) return {ok: false, error: 'Enter your email address first.'};
    try {
      await sendPasswordResetEmail(auth, cleanEmail);
      return {ok: true, message: 'Password reset link sent to your email.'};
    } catch (err) {
      return {ok: false, error: formatAuthError(err)};
    }
  }, []);

  const signOutUser = useCallback(async () => {
    try {
      const uid = activeUidRef.current;
      if (syncTimerRef.current) {
        window.clearTimeout(syncTimerRef.current);
        syncTimerRef.current = null;
      }
      cloudReadyUidRef.current = null;
      lastSyncedStateRef.current = null;
      if (uid) {
        clearCloudCaches(uid);
        try {
          window.localStorage.removeItem(storageKeyForUid(uid));
        } catch {
          // ignore storage errors
        }
      }
      clearLegacyLocalState();
      const empty = createEmptyState();
      stateRef.current = empty;
      setState(empty);
      await signOut(auth);
      showToast('Signed out.', 'neutral');
    } catch (err) {
      console.error('Sign-out failed:', err);
      showToast('Could not sign out right now.', 'error');
    }
  }, [showToast]);

  const syncNow = useCallback(async () => {
    if (!user) return;
    setSyncStatus('syncing');
    try {
      const snapshot = stateRef.current;
      await pushFullStateToCloud(user.uid, snapshot);
      lastSyncedStateRef.current = snapshot;
      cloudReadyUidRef.current = user.uid;
      setSyncStatus('synced');
      setLastSyncedAt(new Date().toISOString());
      showToast('All entries synced to the cloud.', 'success');
    } catch (err) {
      console.error('Manual sync failed:', err);
      setSyncStatus('error');
      showToast('Cloud sync failed. Try again in a moment.', 'error');
    }
  }, [user, showToast]);

  const logSet = useCallback(
    (exercise: string, weight: string | number, reps: string | number, date: string = today()) => {
      const validation = validateWorkoutSetInput(exercise, weight, reps);
      if (!validation.valid) {
        showToast(validation.error, 'error');
        return false;
      }
      const entryDate = isValidDate(date) ? date : today();
      const prev = stateRef.current;
      const key = normalizeExerciseName(validation.exercise);
      const existingMatch = [...prev.sets].reverse().find(s => normalizeExerciseName(s.ex) === key);
      const canonicalEx = existingMatch ? existingMatch.ex : validation.exercise;
      const canonicalEntry: WorkoutSet = {
        id: makeId('set'),
        d: entryDate,
        ex: canonicalEx,
        w: validation.weight,
        r: validation.reps,
      };

      const existingPr = personalRecords(prev.sets).find(p => normalizeExerciseName(p.ex) === key);
      const isPr =
        !existingPr ||
        canonicalEntry.w > existingPr.w ||
        (canonicalEntry.w === existingPr.w && canonicalEntry.r > existingPr.r);

      const prevXp = getXpProgress(prev.xpEvents, entryDate);
      let next: RankFitState = {...prev, sets: [...prev.sets, canonicalEntry]};
      next = awardCompletedChallengeXp(refreshChallenges(next, entryDate), entryDate);
      next = refreshAchievements(next, entryDate);
      const nextXp = getXpProgress(next.xpEvents, entryDate);
      const earnedXp = nextXp.totalXp - prevXp.totalXp;
      const leveledUp = nextXp.level > prevXp.level;

      // Update ref synchronously so back-to-back calls and toasts never read stale state
      stateRef.current = next;
      setState(next);

      const loadLabel = `${formatSetLoad(validation.weight)} × ${validation.reps}`;
      if (leveledUp) {
        showToast(`Level up! Logged ${canonicalEx} ${loadLabel}`, 'celebration', `+${earnedXp} XP`);
      } else if (isPr) {
        showToast(`New PR! ${canonicalEx}: ${loadLabel}`, 'celebration', earnedXp > 0 ? `+${earnedXp} XP` : undefined);
      } else {
        showToast(`Logged ${canonicalEx}: ${loadLabel}`, earnedXp > 0 ? 'celebration' : 'success', earnedXp > 0 ? `+${earnedXp} XP` : undefined);
      }
      return true;
    },
    [showToast]
  );

  const editSet = useCallback(
    (id: string, exercise: string, weight: string | number, reps: string | number) => {
      const validation = validateWorkoutSetInput(exercise, weight, reps);
      if (!validation.valid) {
        showToast(validation.error, 'error');
        return false;
      }
      const date = today();
      setState(prev => {
        const idx = prev.sets.findIndex(s => s.id === id);
        if (idx === -1) return prev;
        const sets = [...prev.sets];
        sets[idx] = {...sets[idx], ex: validation.exercise, w: validation.weight, r: validation.reps};
        const next = refreshAchievements(refreshChallenges({...prev, sets}, date), date);
        stateRef.current = next;
        return next;
      });
      showToast('Set updated.', 'success');
      return true;
    },
    [showToast]
  );

  const deleteSet = useCallback(
    (id: string) => {
      setState(prev => {
        const next = {...prev, sets: prev.sets.filter(s => s.id !== id)};
        stateRef.current = next;
        return next;
      });
      showToast('Set removed. Earned XP stays in your ledger.', 'neutral');
    },
    [showToast]
  );

  const finishWorkout = useCallback(
    (label: string, date: string = today()) => {
      const prev = stateRef.current;
      const daySets = prev.sets.filter(s => s.d === date).length;
      if (!daySets) {
        showToast('Log at least one set before finishing your workout.', 'error');
        return;
      }
      if (prev.xpEvents.some(e => e.id === `workout:${date}`)) {
        showToast("Today's workout is already complete.", 'neutral');
        return;
      }
      const prevXp = getXpProgress(prev.xpEvents, date);
      let next = awardWorkoutXp(prev, date, label || 'Workout');
      next = awardCompletedQuestXp(next, date);
      next = refreshAchievements(next, date);
      const nextXp = getXpProgress(next.xpEvents, date);
      const earnedXp = nextXp.totalXp - prevXp.totalXp;
      const leveledUp = nextXp.level > prevXp.level;

      stateRef.current = next;
      setState(next);

      if (leveledUp) {
        showToast('Workout complete — you leveled up!', 'celebration', `+${earnedXp} XP`);
      } else {
        showToast('Workout complete! Nice work.', 'celebration', `+${earnedXp} XP`);
      }
    },
    [showToast]
  );

  const addMeal = useCallback(
    (input: Parameters<typeof normalizeMealInput>[0], date: string = today()) => {
      const normalized = normalizeMealInput(input);
      if (!normalized.valid) {
        showToast(normalized.error, 'error');
        return false;
      }
      const targetDate = isValidDate(date) ? date : today();
      const entry: MealEntry = {...normalized.meal, id: makeId('meal'), d: targetDate};
      const prev = stateRef.current;
      const prevXp = getXpProgress(prev.xpEvents, targetDate);
      let next: RankFitState = {...prev, meals: [...prev.meals, entry]};
      next = refreshAchievements(awardNutritionLoggingXp(next, targetDate), targetDate);
      const nextXp = getXpProgress(next.xpEvents, targetDate);
      const earnedXp = nextXp.totalXp - prevXp.totalXp;

      stateRef.current = next;
      setState(next);

      showToast(
        `Added ${entry.name} (${Math.round(entry.kcal)} kcal).`,
        earnedXp > 0 ? 'celebration' : 'success',
        earnedXp > 0 ? `+${earnedXp} XP` : undefined
      );
      return true;
    },
    [showToast]
  );

  const editMeal = useCallback(
    (id: string, input: Parameters<typeof normalizeMealInput>[0]) => {
      const normalized = normalizeMealInput(input);
      if (!normalized.valid) {
        showToast(normalized.error, 'error');
        return false;
      }
      setState(prev => {
        const idx = prev.meals.findIndex(m => m.id === id);
        if (idx === -1) return prev;
        const meals = [...prev.meals];
        meals[idx] = {...normalized.meal, id: meals[idx].id, d: meals[idx].d};
        return {...prev, meals};
      });
      showToast('Meal updated.', 'success');
      return true;
    },
    [showToast]
  );

  const deleteMeal = useCallback(
    (id: string) => {
      setState(prev => ({...prev, meals: prev.meals.filter(m => m.id !== id)}));
      showToast('Meal removed. Earned XP stays in your ledger.', 'neutral');
    },
    [showToast]
  );

  const setNutritionTargets = useCallback(
    (profile: TargetProfileKey, values: Record<string, unknown>) => {
      const result = validateNutritionTargets(values);
      if (!result.valid) {
        showToast(result.error, 'error');
        return false;
      }
      setState(prev => ({
        ...prev,
        nutritionTargets: {...prev.nutritionTargets, [profile]: result.targets},
      }));
      showToast(`Saved ${profile} nutrition targets.`, 'success');
      return true;
    },
    [showToast]
  );

  const setNutritionGoal = useCallback((goal: NutritionGoalId) => {
    setState(prev => (prev.nutritionGoal === goal ? prev : {...prev, nutritionGoal: goal}));
  }, []);

  const setNutritionDayType = useCallback((date: string, type: NutritionDayType | null) => {
    if (!isValidDate(date)) return;
    setState(prev => {
      const overrides = {...prev.nutritionDayOverrides};
      if (type === null) delete overrides[date];
      else overrides[date] = type;
      return {...prev, nutritionDayOverrides: overrides};
    });
  }, []);

  const setStepGoal = useCallback(
    (goalInput: string | number) => {
      const validGoal = validateStepGoal(goalInput);
      if (!validGoal) {
        showToast('Enter a positive whole-number step goal.', 'error');
        return false;
      }
      setState(prev => ({...prev, stepGoal: validGoal}));
      showToast(`Daily step goal set to ${validGoal.toLocaleString()}.`, 'success');
      return true;
    },
    [showToast]
  );

  const logStepsForDate = useCallback(
    (stepsInput: string | number, date: string = today(), source: StepRecord['source'] = 'browser-log') => {
      const currentDate = today();
      if (!isValidDate(date) || date > currentDate) {
        showToast('You can only log steps for today or earlier.', 'error');
        return false;
      }
      const steps = typeof stepsInput === 'number' ? stepsInput : Number(String(stepsInput).trim());
      if (!Number.isSafeInteger(steps) || steps < 0) {
        showToast('Steps must be a whole number (0 or higher).', 'error');
        return false;
      }
      const rewardEligible = source === 'health-connect';
      const prev = stateRef.current;
      const prevXp = getXpProgress(prev.xpEvents, date);
      const rec: StepRecord = {
        date,
        steps,
        goalAtSync: prev.stepGoal,
        source,
        syncedAt: new Date().toISOString(),
        rewardEligible,
      };
      const stepDays = mergeStepRecords(prev.stepDays, [rec], prev.stepGoal);
      let next: RankFitState = {...prev, stepDays, stepTrackingStartedOn: prev.stepTrackingStartedOn || date};
      if (rewardEligible) {
        next = awardStepMilestoneXp(next, [rec], date);
        next = awardCompletedQuestXp(next, date);
        next = refreshAchievements(next, date);
      }
      const nextXp = getXpProgress(next.xpEvents, date);
      const earnedXp = nextXp.totalXp - prevXp.totalXp;

      stateRef.current = next;
      setState(next);

      showToast(
        `Saved ${steps.toLocaleString()} steps for ${date}.`,
        earnedXp > 0 ? 'celebration' : 'success',
        earnedXp > 0 ? `+${earnedXp} XP` : undefined
      );
      return true;
    },
    [showToast]
  );

  const lastHcRequestAtRef = useRef(0);

  const importHealthConnectSteps = useCallback(
    (rawRecords: Array<Partial<StepRecord>>, opts?: {silent?: boolean}) => {
      if (!Array.isArray(rawRecords) || rawRecords.length === 0) return 0;
      const nowIso = new Date().toISOString();
      const asOfDate = today();
      const sanitized = rawRecords.filter(
        r =>
          r &&
          isValidDate(String(r.date || '')) &&
          String(r.date) <= asOfDate &&
          Number.isFinite(Number(r.steps)) &&
          Number(r.steps) >= 0
      );
      if (sanitized.length === 0) return 0;

      let earnedXp = 0;
      let stepsChanged = false;
      let validCount = 0;
      let todaySteps: number | null = null;

      setState(prevState => {
        const validRecords: StepRecord[] = sanitized.map(r => ({
          date: String(r.date),
          steps: Math.round(Number(r.steps)),
          goalAtSync: validateStepGoal(r.goalAtSync ?? prevState.stepGoal) || prevState.stepGoal,
          source: 'health-connect' as const,
          syncedAt: typeof r.syncedAt === 'string' && r.syncedAt ? r.syncedAt : nowIso,
          rewardEligible: r.rewardEligible !== false,
        }));
        validCount = validRecords.length;
        const todayRec = validRecords.find(r => r.date === asOfDate);
        todaySteps = todayRec ? todayRec.steps : null;

        const prevXp = getXpProgress(prevState.xpEvents, asOfDate);
        const stepDays = mergeStepRecords(prevState.stepDays, validRecords, prevState.stepGoal);
        const earliestDate = validRecords.map(r => r.date).sort()[0];
        const nextStartedOn = prevState.stepTrackingStartedOn || earliestDate;

        const prevByDate = new Map(prevState.stepDays.map(d => [d.date, d]));
        stepsChanged =
          nextStartedOn !== prevState.stepTrackingStartedOn ||
          stepDays.length !== prevState.stepDays.length ||
          stepDays.some(d => {
            const prev = prevByDate.get(d.date);
            return !prev || prev.steps !== d.steps || prev.source !== d.source;
          });

        let next: RankFitState = {
          ...prevState,
          stepDays,
          stepTrackingStartedOn: nextStartedOn,
        };
        next = awardStepMilestoneXp(next, validRecords, asOfDate);
        next = awardCompletedQuestXp(next, asOfDate);
        next = refreshAchievements(next, asOfDate);
        const nextXp = getXpProgress(next.xpEvents, asOfDate);
        earnedXp = Math.max(0, nextXp.totalXp - prevXp.totalXp);

        if (!stepsChanged && earnedXp === 0) {
          return prevState;
        }
        stateRef.current = next;
        return next;
      });

      if (earnedXp > 0) {
        const summary =
          todaySteps !== null
            ? `Steps updated: ${(todaySteps as number).toLocaleString()} today.`
            : `Synced ${validCount} day${validCount === 1 ? '' : 's'} of steps.`;
        showToast(summary, 'celebration', `+${earnedXp} XP`);
      } else if (!opts?.silent && stepsChanged) {
        const summary =
          todaySteps !== null
            ? `Health Connect synced: ${(todaySteps as number).toLocaleString()} steps today.`
            : `Health Connect synced ${validCount} day${validCount === 1 ? '' : 's'} of steps.`;
        showToast(summary, 'success');
      }
      return validCount;
    },
    [showToast]
  );

  const requestHealthConnectSync = useCallback((silent = true) => {
    const rnWebView = (window as unknown as {ReactNativeWebView?: {postMessage?: (msg: string) => void}}).ReactNativeWebView;
    if (!rnWebView || typeof rnWebView.postMessage !== 'function') {
      return false;
    }
    const now = Date.now();
    if (silent && now - lastHcRequestAtRef.current < 2000) {
      return false;
    }
    lastHcRequestAtRef.current = now;
    rnWebView.postMessage(
      JSON.stringify({
        type: 'REQUEST_HEALTH_CONNECT_SYNC',
        goal: stateRef.current.stepGoal,
        silent,
      })
    );
    if (!silent) {
      showToast('Syncing steps from Health Connect…', 'neutral');
    }
    return true;
  }, [showToast]);

  useEffect(() => {
    const win = window as unknown as {
      rankfitReceiveHealthConnectSteps?: (records: Array<Partial<StepRecord>>) => number;
      __rankfitPendingHealthConnectSteps?: Array<Partial<StepRecord>>;
    };
    win.rankfitReceiveHealthConnectSteps = records => importHealthConnectSteps(records, {silent: true});

    // Consume any step payload pushed by the Android shell before React mounted
    if (Array.isArray(win.__rankfitPendingHealthConnectSteps) && win.__rankfitPendingHealthConnectSteps.length > 0) {
      const pending = win.__rankfitPendingHealthConnectSteps;
      delete win.__rankfitPendingHealthConnectSteps;
      importHealthConnectSteps(pending, {silent: true});
    }

    const onCustomEvent = (ev: Event) => {
      const detail = (ev as CustomEvent<{records?: Array<Partial<StepRecord>>}>).detail;
      if (detail && Array.isArray(detail.records)) {
        importHealthConnectSteps(detail.records, {silent: true});
      }
    };
    const onVisibilityOrFocus = () => {
      if (document.visibilityState === 'visible') {
        requestHealthConnectSync(true);
      }
    };

    window.addEventListener('rankfit-health-connect-steps', onCustomEvent);
    document.addEventListener('visibilitychange', onVisibilityOrFocus);
    window.addEventListener('focus', onVisibilityOrFocus);

    // Sync immediately whenever RankFit opens inside the Android shell
    requestHealthConnectSync(true);

    return () => {
      delete win.rankfitReceiveHealthConnectSteps;
      window.removeEventListener('rankfit-health-connect-steps', onCustomEvent);
      document.removeEventListener('visibilitychange', onVisibilityOrFocus);
      window.removeEventListener('focus', onVisibilityOrFocus);
    };
  }, [importHealthConnectSteps, requestHealthConnectSync]);

  // Re-sync steps once immediately after cloud data hydrates so fresh steps never get overwritten
  useEffect(() => {
    if (postHydrationSyncCount === 0) return;
    lastHcRequestAtRef.current = 0;
    requestHealthConnectSync(true);
  }, [postHydrationSyncCount, requestHealthConnectSync]);

  const setWalkingChallenge = useCallback(
    (challengeId: WalkingChallengeSelection['id']) => {
      const date = today();
      setState(prev => {
        const selected = selectWalkingChallenge(prev.walkingChallenge, challengeId, date, prev.stepGoal);
        if (selected === prev.walkingChallenge) return prev;
        return awardCompletedQuestXp({...prev, walkingChallenge: selected}, date);
      });
      showToast('Weekly walking challenge locked in!', 'success');
    },
    [showToast]
  );

  const setChallengeFrequency = useCallback((freq: 7 | 14) => {
    const date = today();
    // FIX: Immediately refresh challenges when switching frequency!
    setState(prev => refreshChallenges({...prev, challengeFrequency: freq}, date));
    showToast(`Weight challenges set to every ${freq === 7 ? 'week' : '2 weeks'}.`, 'neutral');
  }, [showToast]);

  const setProfile = useCallback(<K extends keyof Profile>(key: K, value: Profile[K]) => {
    setState(prev => ({...prev, p: {...prev.p, [key]: value}}));
  }, []);

  const toggleScheduleDay = useCallback((day: number) => {
    setState(prev => {
      const schedule = {...prev.schedule};
      if (Object.prototype.hasOwnProperty.call(schedule, day)) delete schedule[day];
      else schedule[day] = '';
      return {...prev, schedule};
    });
  }, []);

  const setScheduleName = useCallback((day: number, name: string) => {
    setState(prev => ({...prev, schedule: {...prev.schedule, [day]: name}}));
  }, []);

  const exportBackup = useCallback(() => {
    const payload = JSON.stringify(
      {format: 'rankfit-backup', formatVersion: 2, exportedAt: new Date().toISOString(), data: state},
      null,
      2
    );
    const blob = new Blob([payload], {type: 'application/json'});
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `rankfit-backup-${today()}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('Backup JSON downloaded.', 'success');
  }, [state, showToast]);

  const importBackup = useCallback(
    (jsonText: string) => {
      try {
        const parsed = JSON.parse(jsonText);
        const raw = parsed?.data || parsed?.storage?.liveState?.data || parsed;
        const normalized = normalizeState(raw);
        setState(normalized);
        showToast('Backup restored successfully.', 'celebration');
        return true;
      } catch {
        showToast('Could not read that backup JSON file.', 'error');
        return false;
      }
    },
    [showToast]
  );

  const clearAllData = useCallback(() => {
    if (syncTimerRef.current) {
      window.clearTimeout(syncTimerRef.current);
      syncTimerRef.current = null;
    }
    if (user && cloudReadyUidRef.current === user.uid) {
      suppressClearSyncRef.current = true;
      setSyncStatus('syncing');
      void clearCloudUserData(user.uid)
        .then(() => {
          setSyncStatus('synced');
          setLastSyncedAt(new Date().toISOString());
        })
        .catch(err => {
          console.error('Cloud clear failed:', err);
          setSyncStatus('error');
        });
    }
    const empty = createEmptyState();
    stateRef.current = empty;
    lastSyncedStateRef.current = empty;
    setState(empty);
    showToast('Cleared all saved entries.', 'neutral');
  }, [user, showToast]);

  const executeVoicePlan = useCallback(
    (plan: VoicePlan, date: string = today()): VoiceExecutionResult => {
      let result = applyVoicePlanToState(stateRef.current, plan, date);
      setState(prev => {
        // Re-apply against the latest committed React state so concurrent set logs are never overwritten
        const latest = applyVoicePlanToState(prev, plan, date);
        result = latest;
        if (latest.nextState !== prev) {
          stateRef.current = latest.nextState;
          return latest.nextState;
        }
        return prev;
      });
      if (result.appliedLabels.length > 0) {
        const badge = result.xpEarned > 0 ? `+${result.xpEarned} XP` : undefined;
        const msg = result.leveledUp
          ? `Level ${result.newLevel}! ${result.appliedLabels[0]}`
          : result.prCount > 0
            ? `New PR! ${result.appliedLabels[0]}`
            : result.appliedLabels[0];
        showToast(msg, result.xpEarned > 0 || result.prCount > 0 || result.leveledUp ? 'celebration' : 'success', badge);
      }
      return result;
    },
    [showToast]
  );

  const completeOnboarding = useCallback(
    (payload: OnboardingPayload) => {
      const base = payload.targets;
      const training = {
        calories: Math.min(12000, base.calories + 200),
        protein: Math.min(600, base.protein + 10),
        carbohydrates: Math.min(1200, base.carbohydrates + 40),
        fat: base.fat,
        fiber: base.fiber,
      };
      const rest = {
        calories: Math.max(500, base.calories - 150),
        protein: Math.max(20, base.protein - 5),
        carbohydrates: Math.max(20, base.carbohydrates - 40),
        fat: base.fat,
        fiber: base.fiber,
      };
      setState(prev => ({
        ...prev,
        p: {...prev.p, ...payload.profile},
        nutritionGoal: payload.nutritionGoal,
        nutritionTargets: {
          default: base,
          training,
          rest,
        },
        stepGoal: payload.stepGoal,
        schedule: payload.schedule,
      }));
      const uid = auth.currentUser?.uid;
      if (uid) writeOnboarded(uid);
      setOnboarded(true);
      showToast('Profile & targets saved! You can change them anytime.', 'celebration');
    },
    [showToast]
  );

  const skipOnboarding = useCallback(() => {
    const uid = auth.currentUser?.uid;
    if (uid) writeOnboarded(uid);
    setOnboarded(true);
  }, []);

  const needsOnboarding = Boolean(user && !onboarded);

  return {
    state,
    toast,
    burstKey,
    user,
    authReady,
    syncStatus,
    lastSyncedAt,
    hasPasswordProvider,
    passwordPromptSkipped,
    needsOnboarding,
    completeOnboarding,
    skipOnboarding,
    signInWithGoogle,
    signInWithEmailPassword,
    createAccountWithEmailPassword,
    linkOrSetPassword,
    skipPasswordPrompt,
    resendVerificationEmail,
    refreshEmailVerification,
    sendPasswordReset,
    signOutUser,
    syncNow,
    showToast,
    dismissToast: () => setToast(null),
    logSet,
    editSet,
    deleteSet,
    finishWorkout,
    addMeal,
    editMeal,
    deleteMeal,
    setNutritionTargets,
    setNutritionGoal,
    setNutritionDayType,
    setStepGoal,
    logStepsForDate,
    setWalkingChallenge,
    setChallengeFrequency,
    setProfile,
    toggleScheduleDay,
    setScheduleName,
    exportBackup,
    importBackup,
    clearAllData,
    executeVoicePlan,
    importHealthConnectSteps,
    requestHealthConnectSync,
  };
}
