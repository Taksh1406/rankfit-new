import {useEffect, useMemo, useState} from 'react';
import {Dumbbell, Footprints, Home, TrendingUp, Utensils} from 'lucide-react';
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

const PREFS_KEY = 'rankfit.prefs.v1';

interface AppPrefs {
  wakeWordEnabled: boolean;
  speakBack: boolean;
}

const loadPrefs = (): AppPrefs => {
  try {
    const raw = window.localStorage.getItem(PREFS_KEY);
    if (!raw) return {wakeWordEnabled: false, speakBack: true};
    const parsed = JSON.parse(raw) as Partial<AppPrefs>;
    return {
      wakeWordEnabled: Boolean(parsed.wakeWordEnabled),
      speakBack: parsed.speakBack !== false,
    };
  } catch {
    return {wakeWordEnabled: false, speakBack: true};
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
  const currentDate = today();
  const rf = useRankFit();
  const xp = useMemo(() => getXpProgress(rf.state.xpEvents, currentDate), [rf.state.xpEvents, currentDate]);
  const pct = Math.round((xp.levelProgress / XP_PER_LEVEL) * 100);

  useEffect(() => {
    try {
      window.localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
    } catch {
      // ignore storage errors
    }
  }, [prefs]);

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

  const navigate = (tab: TabKey) => {
    if (tab === 'profile') {
      setProfileOpen(true);
      return;
    }
    setActiveTab(tab);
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

  return (
    <div className="min-h-screen bg-canvas text-ink flex flex-col lg:flex-row">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:flex-col lg:w-[248px] lg:shrink-0 lg:sticky lg:top-0 lg:h-screen bg-surface border-r border-line p-5 justify-between">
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
              onClick={() => setProfileOpen(true)}
            />
          </div>

          {/* Compact Level & XP Widget */}
          <button
            type="button"
            onClick={() => navigate('progress')}
            className="w-full text-left rounded-2xl bg-ink text-white p-4 hover:bg-ink/95 transition-colors"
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
                  className={`w-full h-11 px-3.5 rounded-xl flex items-center gap-3 text-sm font-semibold transition-all whitespace-nowrap ${
                    active ? 'bg-volt text-ink' : 'text-ink-muted hover:text-ink hover:bg-canvas'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span>{label}</span>
                </button>
              );
            })}
          </nav>
        </div>

        {/* Account Trigger Card */}
        <button
          type="button"
          onClick={() => setProfileOpen(true)}
          className="rounded-xl bg-canvas border border-line p-2.5 flex items-center gap-2.5 text-left hover:border-ink/30 transition-colors"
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
      </aside>

      {/* Mobile Compact Header with Safe Area Top Inset */}
      <header className="lg:hidden sticky top-0 z-30 h-header-safe pt-safe bg-surface/95 backdrop-blur-md border-b border-line px-4 flex items-center justify-between gap-3">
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
            onClick={() => setProfileOpen(true)}
          />
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 min-w-0 px-4 sm:px-6 lg:px-10 py-6 lg:py-8 pb-28 lg:pb-12">
        <div className="max-w-[1120px] mx-auto">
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

      {/* Mobile Bottom Tab Bar (5 tabs, safe-area bottom inset) */}
      <nav
        aria-label="Mobile navigation"
        className="lg:hidden fixed bottom-0 left-0 right-0 z-30 h-nav-safe pb-safe bg-surface/95 backdrop-blur-md border-t border-line grid grid-cols-5 gap-1 px-2"
      >
        {NAV_ITEMS.map(({key, label, icon: Icon}) => {
          const active = activeTab === key;
          return (
            <button
              key={key}
              type="button"
              onClick={() => navigate(key)}
              aria-current={active ? 'page' : undefined}
              className={`flex flex-col items-center justify-center gap-0.5 rounded-xl my-1.5 transition-colors ${
                active ? 'bg-volt text-ink font-bold' : 'text-ink-subtle'
              }`}
            >
              <Icon className="w-4 h-4" />
              <span className="text-[10px] leading-tight whitespace-nowrap">{label}</span>
            </button>
          );
        })}
      </nav>

      {/* Slide-out Profile & Settings Drawer */}
      <ProfileDrawer
        open={profileOpen}
        onClose={() => setProfileOpen(false)}
        state={rf.state}
        user={rf.user}
        syncStatus={rf.syncStatus}
        lastSyncedAt={rf.lastSyncedAt}
        hasPasswordProvider={rf.hasPasswordProvider}
        wakeWordEnabled={prefs.wakeWordEnabled}
        onToggleWakeWord={handleToggleWakeWord}
        speakBack={prefs.speakBack}
        onToggleSpeakBack={() => setPrefs(p => ({...p, speakBack: !p.speakBack}))}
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
