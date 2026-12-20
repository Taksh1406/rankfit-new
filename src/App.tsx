import {useEffect, useMemo, useRef, useState} from 'react';
import {Dumbbell, Footprints, Home, TrendingUp, User, Utensils} from 'lucide-react';
import type {TabKey} from './types/rankfit';
import {getXpProgress, today, XP_PER_LEVEL} from './utils/rankfitLogic';
import {useRankFit} from './hooks/useRankFit';
import {HomeView} from './components/HomeView';
import {TrainView} from './components/TrainView';
import {FuelView} from './components/FuelView';
import {ActivityView} from './components/ActivityView';
import {ProgressView} from './components/ProgressView';
import {ProfileDrawer} from './components/ProfileDrawer';
import {AuthGate} from './components/AuthGate';
import {OnboardingWizard} from './components/OnboardingWizard';
import {ToastBanner} from './components/SvgCharts';
import {VoiceAssistant} from './components/VoiceAssistant';
import {SpatialBackdrop} from './components/SpatialBackdrop';
import {ThemeSwatchPicker} from './components/ThemeSwatchPicker';

const PREFS_KEY = 'rankfit.prefs.v1';

export type PreviewTheme =
  | 'default'
  | 'neumorphic'
  | 'glassmorphic'
  | 'liquidglass'
  | 'spatial'
  | 'minimal'
  | 'claymorphic'
  | 'brutalist'
  | 'maximalist';

interface AppPrefs {
  wakeWordEnabled: boolean;
  speakBack: boolean;
  previewTheme: PreviewTheme;
}

const loadPrefs = (): AppPrefs => {
  try {
    const raw = window.localStorage.getItem(PREFS_KEY);
    if (!raw) return {wakeWordEnabled: false, speakBack: true, previewTheme: 'default'};
    const parsed = JSON.parse(raw) as Partial<AppPrefs> & {neumorphismPreview?: boolean};
    const previewTheme: PreviewTheme =
      parsed.previewTheme === 'neumorphic' ||
      parsed.previewTheme === 'glassmorphic' ||
      parsed.previewTheme === 'liquidglass' ||
      parsed.previewTheme === 'spatial' ||
      parsed.previewTheme === 'minimal' ||
      parsed.previewTheme === 'claymorphic' ||
      parsed.previewTheme === 'brutalist' ||
      parsed.previewTheme === 'maximalist'
        ? parsed.previewTheme
        : parsed.neumorphismPreview
          ? 'neumorphic'
          : 'default';
    return {
      wakeWordEnabled: Boolean(parsed.wakeWordEnabled),
      speakBack: parsed.speakBack !== false,
      previewTheme,
    };
  } catch {
    return {wakeWordEnabled: false, speakBack: true, previewTheme: 'default'};
  }
};

const NAV_ITEMS: ReadonlyArray<{key: Exclude<TabKey, 'profile'>; label: string; icon: typeof Home}> = [
  {key: 'home', label: 'Home', icon: Home},
  {key: 'train', label: 'Train', icon: Dumbbell},
  {key: 'fuel', label: 'Fuel', icon: Utensils},
  {key: 'activity', label: 'Activity', icon: Footprints},
  {key: 'progress', label: 'Progress', icon: TrendingUp},
];

function AvatarButton({
  photoURL,
  fallback,
  onClick,
  size = 'sm',
}: {
  photoURL?: string | null;
  fallback: string;
  onClick: () => void;
  size?: 'sm' | 'md';
}) {
  const dim = size === 'sm' ? 'w-9 h-9 text-xs' : 'w-10 h-10 text-sm';
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label="Open profile and settings"
      title="Profile & settings"
      className={`${dim} rounded-full overflow-hidden border-2 border-line hover:border-ink transition-colors flex items-center justify-center bg-ink text-volt font-display font-extrabold shrink-0`}
    >
      {photoURL ? (
        <img src={photoURL} alt="" referrerPolicy="no-referrer" className="w-full h-full object-cover" />
      ) : (
        <span>{fallback}</span>
      )}
    </button>
  );
}

export default function App() {
  const [activeTab, setActiveTab] = useState<Exclude<TabKey, 'profile'>>('home');
  const [profileOpen, setProfileOpen] = useState(false);
  const [prefs, setPrefs] = useState<AppPrefs>(() => loadPrefs());
  const [currentDate, setCurrentDate] = useState(() => today());
  const syncingHistoryRef = useRef(false);
  const rf = useRankFit();
  const xp = useMemo(() => getXpProgress(rf.state.xpEvents, currentDate), [rf.state.xpEvents, currentDate]);
  const pct = Math.round((xp.levelProgress / XP_PER_LEVEL) * 100);

  // Refresh currentDate automatically at local midnight and when returning to the app
  useEffect(() => {
    const checkDate = () => {
      const next = today();
      setCurrentDate(prev => (prev === next ? prev : next));
    };
    const now = new Date();
    const nextMidnight = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 0, 0, 1);
    const delay = Math.max(1000, nextMidnight.getTime() - now.getTime());
    const timer = window.setTimeout(checkDate, delay);
    const onVisibility = () => {
      if (document.visibilityState === 'visible') checkDate();
    };
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('focus', onVisibility);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('focus', onVisibility);
    };
  }, [currentDate]);

  // Keep tabs in browser history so mobile/Android back button navigates tabs instead of exiting immediately
  useEffect(() => {
    const validTab = (value: unknown): value is Exclude<TabKey, 'profile'> =>
      value === 'home' || value === 'train' || value === 'fuel' || value === 'activity' || value === 'progress';

    const initialState = window.history.state as {rfTab?: string; rfProfile?: boolean} | null;
    if (!initialState || (!initialState.rfTab && !initialState.rfProfile)) {
      window.history.replaceState({rfTab: 'home', rfProfile: false}, '');
    } else {
      if (validTab(initialState.rfTab)) setActiveTab(initialState.rfTab);
      if (typeof initialState.rfProfile === 'boolean') setProfileOpen(initialState.rfProfile);
    }

    const onPopState = (ev: PopStateEvent) => {
      const st = ev.state as {rfTab?: string; rfProfile?: boolean} | null;
      syncingHistoryRef.current = true;
      setProfileOpen(Boolean(st?.rfProfile));
      setActiveTab(validTab(st?.rfTab) ? st.rfTab : 'home');
      window.setTimeout(() => {
        syncingHistoryRef.current = false;
      }, 0);
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  useEffect(() => {
    try {
      window.localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
    } catch {
      // ignore storage errors
    }
  }, [prefs]);

  useEffect(() => {
    if (prefs.previewTheme === 'default') {
      delete document.documentElement.dataset.theme;
    } else {
      document.documentElement.dataset.theme = prefs.previewTheme;
    }
  }, [prefs.previewTheme]);

  useEffect(() => {
    document.documentElement.dataset.tab = profileOpen ? 'profile' : activeTab;
  }, [activeTab, profileOpen]);

  const handleSelectPreviewTheme = (theme: PreviewTheme) => {
    setPrefs(p => ({...p, previewTheme: theme}));
  };

  const handleToggleWakeWord = () => {
    if (!prefs.wakeWordEnabled) {
      const win = window as unknown as {SpeechRecognition?: unknown; webkitSpeechRecognition?: unknown};
      if (!win.SpeechRecognition && !win.webkitSpeechRecognition) {
        rf.showToast('“Hey RankFit” wake word isn’t supported in this browser or WebView.', 'error');
        return;
      }
    }
    setPrefs(p => ({...p, wakeWordEnabled: !p.wakeWordEnabled}));
  };

  const openProfile = () => {
    setProfileOpen(true);
    if (!syncingHistoryRef.current) {
      window.history.pushState({rfTab: activeTab, rfProfile: true}, '');
    }
  };

  const closeProfile = () => {
    setProfileOpen(false);
    if (!syncingHistoryRef.current) {
      const st = window.history.state as {rfProfile?: boolean} | null;
      if (st?.rfProfile) window.history.back();
    }
  };

  const navigate = (tab: TabKey) => {
    if (tab === 'profile') {
      openProfile();
      return;
    }
    if (profileOpen) {
      setProfileOpen(false);
    }
    if (tab !== activeTab || profileOpen) {
      setActiveTab(tab);
      if (!syncingHistoryRef.current) {
        window.history.pushState({rfTab: tab, rfProfile: false}, '');
      }
    }
    window.scrollTo({top: 0, behavior: 'smooth'});
  };

  // Show a clean loading state while Firebase Auth initializes
  if (!rf.authReady) {
    return (
      <div className="min-h-screen bg-canvas text-ink flex flex-col items-center justify-center gap-3 pt-safe pb-safe">
        <span className="font-display text-3xl font-extrabold tracking-tight text-ink">RankFit</span>
        <p className="text-xs font-medium text-ink-subtle">Loading your account…</p>
      </div>
    );
  }

  // First-time Login Gate (Gmail / Google Sign-In + Email & Password account creation)
  if (!rf.user) {
    return (
      <>
        <AuthGate
          user={null}
          onSignInWithGoogle={rf.signInWithGoogle}
          onSignInWithEmail={rf.signInWithEmailPassword}
          onCreateAccount={rf.createAccountWithEmailPassword}
          onSendPasswordReset={rf.sendPasswordReset}
          onLinkOrSetPassword={rf.linkOrSetPassword}
          onSkipPasswordSetup={rf.skipPasswordPrompt}
          onSignOut={rf.signOutUser}
        />
        <ToastBanner toast={rf.toast} onDismiss={rf.dismissToast} />
      </>
    );
  }

  // Post-Google Sign-In password creation prompt (skippable & also available later in Profile drawer)
  if (!rf.hasPasswordProvider && !rf.passwordPromptSkipped) {
    return (
      <>
        <AuthGate
          user={rf.user}
          onSignInWithGoogle={rf.signInWithGoogle}
          onSignInWithEmail={rf.signInWithEmailPassword}
          onCreateAccount={rf.createAccountWithEmailPassword}
          onSendPasswordReset={rf.sendPasswordReset}
          onLinkOrSetPassword={rf.linkOrSetPassword}
          onSkipPasswordSetup={rf.skipPasswordPrompt}
          onSignOut={rf.signOutUser}
        />
        <ToastBanner toast={rf.toast} onDismiss={rf.dismissToast} />
      </>
    );
  }

  // First sign-in setup wizard: body & profile, nutrition targets, daily step goal & training days
  if (rf.needsOnboarding) {
    return (
      <>
        <OnboardingWizard
          initialName={rf.user.displayName || ''}
          initialProfile={rf.state.p}
          initialStepGoal={rf.state.stepGoal}
          onComplete={rf.completeOnboarding}
          onSkip={rf.skipOnboarding}
        />
        <ToastBanner toast={rf.toast} onDismiss={rf.dismissToast} />
      </>
    );
  }

  const avatarFallback = (rf.user.displayName || rf.state.p.name || rf.user.email || 'U')
    .slice(0, 1)
    .toUpperCase();

  const isSpatial = prefs.previewTheme === 'spatial';

  return (
    <div className="min-h-screen bg-canvas text-ink flex flex-col lg:flex-row relative">
      {isSpatial && <SpatialBackdrop activeTab={activeTab} profileOpen={profileOpen} />}
      {/* Desktop Sidebar */}
      <aside className="rf-sidebar hidden lg:flex lg:flex-col lg:w-[248px] lg:shrink-0 lg:sticky lg:top-0 lg:h-screen lg:overflow-y-auto gap-5 bg-surface border-r border-line p-5 justify-between relative z-20">
        <div className="space-y-6">
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => navigate('home')}
              className="text-left focus-visible:outline-offset-4"
            >
              <span className="font-display text-2xl font-extrabold tracking-tight text-ink whitespace-nowrap">
                RankFit
              </span>
            </button>
            <AvatarButton
              photoURL={rf.user.photoURL}
              fallback={avatarFallback}
              onClick={openProfile}
            />
          </div>

          {/* Compact Level & XP Widget */}
          <button
            type="button"
            onClick={() => navigate('progress')}
            className="rf-xp-widget w-full text-left rounded-2xl bg-ink text-white p-4 hover:bg-ink/95 transition-colors"
          >
            <div className="flex items-baseline justify-between gap-2">
              <span className="font-display text-lg font-extrabold text-volt">Level {xp.level}</span>
              <span className="font-mono text-xs text-white/75 tabular-nums">{xp.totalXp.toLocaleString()} XP</span>
            </div>
            <div className="h-2 rounded-full bg-white/15 overflow-hidden mt-2.5">
              <div className="h-full rounded-full bg-volt transition-all duration-300" style={{width: `${pct}%`}} />
            </div>
            <p className="text-[11px] text-white/65 mt-1.5 tabular-nums">
              {XP_PER_LEVEL - xp.levelProgress} XP to level {xp.level + 1}
            </p>
          </button>

          <nav aria-label="Primary navigation" className="space-y-1">
            {NAV_ITEMS.map(({key, label, icon: Icon}) => {
              const active = activeTab === key;
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => navigate(key)}
                  aria-current={active ? 'page' : undefined}
                  className={`rf-nav-item w-full h-11 px-3.5 rounded-xl flex items-center gap-3 text-sm font-semibold transition-all whitespace-nowrap ${
                    active ? 'bg-volt text-ink rf-nav-active' : 'text-ink-muted hover:text-ink hover:bg-canvas'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span>{label}</span>
                </button>
              );
            })}
          </nav>
        </div>

        <div className="space-y-3">
          {/* Compact Theme Swatch Picker */}
          <div className="rounded-xl bg-canvas border border-line p-2.5 space-y-2">
            <p className="text-[11px] font-bold text-ink-subtle px-0.5">Theme style</p>
            <ThemeSwatchPicker
              activeTheme={prefs.previewTheme}
              onSelectTheme={handleSelectPreviewTheme}
              compact
            />
          </div>

          {/* Account Trigger Card */}
          <button
            type="button"
            onClick={openProfile}
            className="w-full rounded-xl bg-canvas border border-line p-2.5 flex items-center gap-2.5 text-left hover:border-ink/30 transition-colors"
          >
          {rf.user.photoURL ? (
            <img
              src={rf.user.photoURL}
              alt=""
              referrerPolicy="no-referrer"
              className="w-8 h-8 rounded-full object-cover shrink-0 border border-line"
            />
          ) : (
            <span className="w-8 h-8 rounded-full bg-ink text-volt text-xs font-bold flex items-center justify-center shrink-0">
              {avatarFallback}
            </span>
          )}
          <div className="min-w-0 flex-1">
            <p className="text-xs font-semibold text-ink truncate">
              {rf.user.displayName || rf.state.p.name || rf.user.email}
            </p>
            <p className="text-[11px] text-ink-subtle truncate">
              {!rf.user.emailVerified
                ? 'Verify email'
                : rf.syncStatus === 'syncing'
                  ? 'Syncing…'
                  : rf.syncStatus === 'error'
                    ? 'Sync paused'
                    : 'Profile & settings'}
            </p>
          </div>
          </button>
        </div>
      </aside>

      {/* Mobile Compact Header with Safe Area Top Inset */}
      <header className="rf-header lg:hidden sticky top-0 z-30 h-header-safe pt-safe bg-surface/95 backdrop-blur-md border-b border-line px-4 flex items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => navigate('home')}
          className="font-display text-xl font-extrabold tracking-tight text-ink whitespace-nowrap shrink-0"
        >
          RankFit
        </button>
        <div className="flex items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => navigate('progress')}
            className="font-mono text-xs font-bold text-ink bg-volt px-2.5 py-1.5 rounded-lg whitespace-nowrap shrink-0 tabular-nums"
          >
            Lv {xp.level} · {xp.totalXp.toLocaleString()} XP
          </button>
          <AvatarButton
            photoURL={rf.user.photoURL}
            fallback={avatarFallback}
            onClick={openProfile}
          />
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 min-w-0 px-4 sm:px-6 lg:px-10 py-6 lg:py-8 pb-28 lg:pb-12 relative z-10">
        <div className="max-w-[1120px] mx-auto" key={`${prefs.previewTheme}-${activeTab}`}>
          {activeTab === 'home' && (
            <HomeView
              state={rf.state}
              currentDate={currentDate}
              onNavigate={navigate}
              onLogSet={rf.logSet}
              onAddMeal={rf.addMeal}
              onLogSteps={rf.logStepsForDate}
              onShowToast={rf.showToast}
            />
          )}
          {activeTab === 'train' && (
            <TrainView
              state={rf.state}
              currentDate={currentDate}
              onLogSet={rf.logSet}
              onEditSet={rf.editSet}
              onDeleteSet={rf.deleteSet}
              onFinishWorkout={rf.finishWorkout}
              onNavigate={navigate}
            />
          )}
          {activeTab === 'fuel' && (
            <FuelView
              state={rf.state}
              currentDate={currentDate}
              onAddMeal={rf.addMeal}
              onEditMeal={rf.editMeal}
              onDeleteMeal={rf.deleteMeal}
              onSetNutritionTargets={rf.setNutritionTargets}
              onSetNutritionGoal={rf.setNutritionGoal}
              onSetNutritionDayType={rf.setNutritionDayType}
              onShowToast={rf.showToast}
            />
          )}
          {activeTab === 'activity' && (
            <ActivityView
              state={rf.state}
              currentDate={currentDate}
              onSaveGoal={rf.setStepGoal}
              onLogSteps={rf.logStepsForDate}
              onSetWalkingChallenge={rf.setWalkingChallenge}
              onRequestHealthConnectSync={rf.requestHealthConnectSync}
            />
          )}
          {activeTab === 'progress' && (
            <ProgressView
              state={rf.state}
              currentDate={currentDate}
              onSetChallengeFrequency={rf.setChallengeFrequency}
            />
          )}
        </div>
      </main>

      {/* Mobile Bottom Tab Bar (5 tabs normally; 6 tabs incl. Profile in Spatial UI) */}
      <nav
        aria-label="Mobile navigation"
        className={`rf-mobile-nav lg:hidden fixed bottom-0 left-0 right-0 z-30 h-nav-safe pb-safe bg-surface/95 backdrop-blur-md border-t border-line grid gap-1 px-2 ${
          isSpatial ? 'grid-cols-6' : 'grid-cols-5'
        }`}
      >
        {NAV_ITEMS.map(({key, label, icon: Icon}) => {
          const active = !profileOpen && activeTab === key;
          return (
            <button
              key={key}
              type="button"
              onClick={() => navigate(key)}
              aria-current={active ? 'page' : undefined}
              className={`rf-mobile-tab flex flex-col items-center justify-center gap-0.5 rounded-xl my-1.5 min-h-[44px] transition-all ${
                active ? 'bg-volt text-ink font-bold rf-tab-active' : 'text-ink-subtle'
              }`}
            >
              <Icon className="w-4 h-4 shrink-0" />
              <span className="text-[10px] leading-tight whitespace-nowrap">{label}</span>
            </button>
          );
        })}
        {isSpatial && (
          <button
            type="button"
            onClick={() => navigate('profile')}
            aria-current={profileOpen ? 'page' : undefined}
            className={`rf-mobile-tab flex flex-col items-center justify-center gap-0.5 rounded-xl my-1.5 min-h-[44px] transition-all ${
              profileOpen ? 'bg-volt text-ink font-bold rf-tab-active' : 'text-ink-subtle'
            }`}
          >
            <User className="w-4 h-4 shrink-0" />
            <span className="text-[10px] leading-tight whitespace-nowrap">Profile</span>
          </button>
        )}
      </nav>

      {/* Slide-out Profile & Settings Drawer */}
      <ProfileDrawer
        open={profileOpen}
        onClose={closeProfile}
        state={rf.state}
        user={rf.user}
        syncStatus={rf.syncStatus}
        lastSyncedAt={rf.lastSyncedAt}
        hasPasswordProvider={rf.hasPasswordProvider}
        wakeWordEnabled={prefs.wakeWordEnabled}
        onToggleWakeWord={handleToggleWakeWord}
        speakBack={prefs.speakBack}
        onToggleSpeakBack={() => setPrefs(p => ({...p, speakBack: !p.speakBack}))}
        previewTheme={prefs.previewTheme}
        onSelectPreviewTheme={handleSelectPreviewTheme}
        onSignOut={rf.signOutUser}
        onSyncNow={rf.syncNow}
        onLinkOrSetPassword={rf.linkOrSetPassword}
        onResendVerification={rf.resendVerificationEmail}
        onRefreshVerification={rf.refreshEmailVerification}
        onSetProfile={rf.setProfile}
        onSetStepGoal={rf.setStepGoal}
        onToggleScheduleDay={rf.toggleScheduleDay}
        onSetScheduleName={rf.setScheduleName}
        onExportBackup={rf.exportBackup}
        onImportBackup={rf.importBackup}
        onClearAllData={rf.clearAllData}
      />

      {/* Subtle Celebration Burst */}
      {rf.burstKey > 0 && (
        <div
          key={rf.burstKey}
          aria-hidden="true"
          className="pointer-events-none fixed bottom-28 right-8 z-50 animate-rf-burst text-volt font-display text-2xl font-extrabold drop-shadow"
        >
          ✦
        </div>
      )}

      <VoiceAssistant
        state={rf.state}
        currentDate={currentDate}
        onExecutePlan={rf.executeVoicePlan}
        wakeWordEnabled={prefs.wakeWordEnabled}
        onToggleWakeWord={() => setPrefs(p => ({...p, wakeWordEnabled: !p.wakeWordEnabled}))}
        speakBack={prefs.speakBack}
        onToggleSpeakBack={() => setPrefs(p => ({...p, speakBack: !p.speakBack}))}
      />

      <ToastBanner toast={rf.toast} onDismiss={rf.dismissToast} />
    </div>
  );
}
