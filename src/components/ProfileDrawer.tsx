import React, {useEffect, useRef, useState} from 'react';
import type {User} from 'firebase/auth';
import {
  Box,
  CheckCircle2,
  Cloud,
  CreditCard,
  Download,
  Droplets,
  Eye,
  EyeOff,
  Layers,
  Lock,
  LogOut,
  Mic,
  Palette,
  RefreshCw,
  RotateCcw,
  Shapes,
  ShieldCheck,
  Sparkles,
  Square,
  Trash2,
  Upload,
  Volume2,
  X,
  Zap,
} from 'lucide-react';
import type {AuthActionResult, CloudSyncStatus} from '../hooks/useRankFit';
import type {Profile, RankFitState} from '../types/rankfit';
import {
  estimateMaintenanceCalories,
  getScheduledDays,
  isAdultProfile,
  isMinorProfile,
  WEEKDAYS,
} from '../utils/rankfitLogic';

export function ProfileDrawer({
  open,
  onClose,
  state,
  user,
  syncStatus,
  lastSyncedAt,
  hasPasswordProvider,
  wakeWordEnabled,
  onToggleWakeWord,
  speakBack,
  onToggleSpeakBack,
  previewTheme,
  onTogglePreviewTheme,
  onSignOut,
  onSyncNow,
  onLinkOrSetPassword,
  onResendVerification,
  onRefreshVerification,
  onSetProfile,
  onSetStepGoal,
  onToggleScheduleDay,
  onSetScheduleName,
  onExportBackup,
  onImportBackup,
  onClearAllData,
}: {
  open: boolean;
  onClose: () => void;
  state: RankFitState;
  user: User;
  syncStatus: CloudSyncStatus;
  lastSyncedAt: string | null;
  hasPasswordProvider: boolean;
  wakeWordEnabled: boolean;
  onToggleWakeWord: () => void;
  speakBack: boolean;
  onToggleSpeakBack: () => void;
  previewTheme: 'default' | 'neumorphic' | 'glassmorphic' | 'liquidglass' | 'spatial' | 'minimal' | 'claymorphic' | 'brutalist' | 'maximalist';
  onTogglePreviewTheme: (theme: 'neumorphic' | 'glassmorphic' | 'liquidglass' | 'spatial' | 'minimal' | 'claymorphic' | 'brutalist' | 'maximalist') => void;
  onSignOut: () => Promise<void>;
  onSyncNow: () => Promise<void>;
  onLinkOrSetPassword: (password: string) => Promise<AuthActionResult>;
  onResendVerification: () => Promise<AuthActionResult>;
  onRefreshVerification: () => Promise<AuthActionResult>;
  onSetProfile: <K extends keyof Profile>(key: K, value: Profile[K]) => void;
  onSetStepGoal: (goal: string | number) => boolean;
  onToggleScheduleDay: (day: number) => void;
  onSetScheduleName: (day: number, name: string) => void;
  onExportBackup: () => void;
  onImportBackup: (json: string) => boolean;
  onClearAllData: () => void;
}) {
  const [confirmClear, setConfirmClear] = useState(false);
  const [pwOpen, setPwOpen] = useState(false);
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPw, setShowPw] = useState(false);
  const [pwBusy, setPwBusy] = useState(false);
  const [pwFeedback, setPwFeedback] = useState<{ok: boolean; text: string} | null>(null);
  const [verifyMsg, setVerifyMsg] = useState('');
  const [stepGoalInput, setStepGoalInput] = useState(String(state.stepGoal));
  const fileRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setStepGoalInput(String(state.stepGoal));
  }, [state.stepGoal]);

  useEffect(() => {
    if (!open) return undefined;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open, onClose]);

  if (!open) return null;

  const p = state.p;
  const scheduledDays = getScheduledDays(state.schedule);
  const isAdult = isAdultProfile(p);
  const isMinor = isMinorProfile(p);
  const maintenance = p.maintenanceEstimateEnabled ? estimateMaintenanceCalories(p) : null;
  const initial = (user.displayName || p.name || user.email || 'U').slice(0, 1).toUpperCase();

  const handleImport = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') onImportBackup(reader.result);
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handlePasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setPwFeedback(null);
    if (newPassword.length < 8) {
      setPwFeedback({ok: false, text: 'Password must be at least 8 characters.'});
      return;
    }
    if (newPassword !== confirmPassword) {
      setPwFeedback({ok: false, text: 'Passwords do not match.'});
      return;
    }
    setPwBusy(true);
    const res = await onLinkOrSetPassword(newPassword);
    setPwBusy(false);
    if (res.ok) {
      setPwFeedback({ok: true, text: res.message || 'Password saved.'});
      setNewPassword('');
      setConfirmPassword('');
    } else {
      setPwFeedback({ok: false, text: res.error || 'Could not update password.'});
    }
  };

  const handleStepGoalSave = (e: React.FormEvent) => {
    e.preventDefault();
    onSetStepGoal(stepGoalInput);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-[#101512]/45 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-label="Profile and settings"
      onClick={e => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-[440px] h-full bg-canvas border-l border-line shadow-2xl flex flex-col animate-rf-drawer pt-safe pb-safe">
        {/* Sticky Drawer Header */}
        <div className="px-5 py-4 bg-surface border-b border-line flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            {user.photoURL ? (
              <img
                src={user.photoURL}
                alt=""
                referrerPolicy="no-referrer"
                className="w-10 h-10 rounded-full object-cover border border-line shrink-0"
              />
            ) : (
              <div className="w-10 h-10 rounded-full bg-ink text-volt font-display text-base font-extrabold flex items-center justify-center shrink-0">
                {initial}
              </div>
            )}
            <div className="min-w-0">
              <h2 className="font-display text-base font-extrabold text-ink truncate leading-tight">
                {user.displayName || p.name || 'Your Account'}
              </h2>
              <p className="text-xs text-ink-subtle truncate">{user.email}</p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close profile menu"
            className="w-9 h-9 rounded-xl bg-canvas border border-line flex items-center justify-center text-ink-muted hover:text-ink shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Scrollable Sections */}
        <div className="flex-1 overflow-y-auto px-5 py-5 space-y-5">
          {/* Email Verification Banner (only if email/password user isn't verified yet) */}
          {!user.emailVerified && (
            <section className="rounded-2xl bg-[#FFF8E6] border border-[#E9D28A] p-4 space-y-2.5">
              <p className="text-xs font-bold text-[#6E5100]">Verify your email for cloud sync</p>
              <p className="text-xs text-[#6E5100]/90 leading-relaxed">
                Click the verification link sent to <span className="font-semibold">{user.email}</span> so your data backs up across devices.
              </p>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={async () => {
                    const res = await onRefreshVerification();
                    setVerifyMsg(res.ok ? res.message || 'Verified!' : res.error || '');
                  }}
                  className="h-8 px-3 rounded-lg bg-ink text-volt text-xs font-bold"
                >
                  I’ve verified
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    const res = await onResendVerification();
                    setVerifyMsg(res.ok ? res.message || 'Sent!' : res.error || '');
                  }}
                  className="h-8 px-3 rounded-lg bg-white border border-[#E9D28A] text-ink text-xs font-semibold"
                >
                  Resend email
                </button>
              </div>
              {verifyMsg && <p className="text-[11px] font-medium text-[#6E5100]">{verifyMsg}</p>}
            </section>
          )}

          {/* Account & Security */}
          <section className="rounded-2xl bg-surface border border-line p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-semibold text-ink-muted">
                <Cloud className="w-4 h-4 text-ink" />
                <span>
                  {!user.emailVerified
                    ? 'Saving locally until verified'
                    : syncStatus === 'syncing'
                      ? 'Syncing changes…'
                      : syncStatus === 'error'
                        ? 'Sync paused — saved locally'
                        : lastSyncedAt
                          ? 'Cloud synced'
                          : 'Connected'}
                </span>
              </div>
              {user.emailVerified && (
                <button
                  type="button"
                  onClick={() => void onSyncNow()}
                  disabled={syncStatus === 'syncing'}
                  className="h-8 px-3 rounded-lg bg-canvas border border-line text-xs font-bold text-ink inline-flex items-center gap-1.5 hover:bg-surface-muted disabled:opacity-60"
                >
                  <RefreshCw className={`w-3 h-3 ${syncStatus === 'syncing' ? 'animate-spin' : ''}`} />
                  Sync
                </button>
              )}
            </div>

            <div className="pt-2 border-t border-line flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <ShieldCheck className="w-4 h-4 text-emerald shrink-0" />
                <span className="text-xs font-semibold text-ink truncate">
                  {hasPasswordProvider ? 'Google + password active' : 'No password set yet'}
                </span>
              </div>
              <button
                type="button"
                onClick={() => {
                  setPwOpen(v => !v);
                  setPwFeedback(null);
                }}
                className="text-xs font-bold text-ink underline underline-offset-2 shrink-0"
              >
                {hasPasswordProvider ? 'Change' : 'Set password'}
              </button>
            </div>

            {pwOpen && (
              <form onSubmit={handlePasswordSubmit} className="space-y-2.5 pt-1">
                <div className="relative">
                  <Lock className="w-3.5 h-3.5 text-ink-subtle absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type={showPw ? 'text' : 'password'}
                    value={newPassword}
                    onChange={e => setNewPassword(e.target.value)}
                    placeholder="New password (8+ chars)"
                    aria-label="New password"
                    autoComplete="new-password"
                    className="w-full h-10 rounded-xl bg-canvas border border-line pl-9 pr-10 text-xs"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPw(v => !v)}
                    aria-label={showPw ? 'Hide password' : 'Show password'}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-ink-subtle"
                  >
                    {showPw ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                  </button>
                </div>
                <input
                  type={showPw ? 'text' : 'password'}
                  value={confirmPassword}
                  onChange={e => setConfirmPassword(e.target.value)}
                  placeholder="Confirm password"
                  aria-label="Confirm password"
                  autoComplete="new-password"
                  className="w-full h-10 rounded-xl bg-canvas border border-line px-3 text-xs"
                />
                {pwFeedback && (
                  <p
                    className={`text-[11px] font-medium flex items-center gap-1.5 ${
                      pwFeedback.ok ? 'text-emerald' : 'text-coral'
                    }`}
                  >
                    {pwFeedback.ok && <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />}
                    {pwFeedback.text}
                  </p>
                )}
                <button
                  type="submit"
                  disabled={pwBusy}
                  className="w-full h-9 rounded-xl bg-ink text-volt text-xs font-bold disabled:opacity-60"
                >
                  {pwBusy ? 'Saving…' : hasPasswordProvider ? 'Update password' : 'Save password'}
                </button>
              </form>
            )}

            <button
              type="button"
              onClick={() => {
                onClose();
                void onSignOut();
              }}
              className="w-full h-9 rounded-xl bg-canvas border border-line text-xs font-bold text-ink-muted hover:text-coral hover:border-coral/30 inline-flex items-center justify-center gap-2 transition-colors"
            >
              <LogOut className="w-3.5 h-3.5" /> Sign out
            </button>
          </section>

          {/* Body & Profile */}
          <section className="rounded-2xl bg-surface border border-line p-4 space-y-3.5">
            <div>
              <h3 className="text-sm font-bold text-ink">Body &amp; profile</h3>
              <p className="text-[11px] text-ink-subtle">Used for strength ranks and optional nutrition guidance.</p>
            </div>

            <div>
              <label htmlFor="drawer-name" className="block text-xs font-medium text-ink-muted mb-1">
                Display name
              </label>
              <input
                id="drawer-name"
                type="text"
                value={p.name || ''}
                onChange={e => onSetProfile('name', e.target.value)}
                placeholder="Your name"
                className="w-full h-10 rounded-xl bg-canvas border border-line px-3 text-sm"
              />
            </div>

            <div>
              <p className="text-xs font-medium text-ink-muted mb-1.5">Gender</p>
              <div className="flex items-center gap-2">
                {([
                  ['m', 'Male'],
                  ['f', 'Female'],
                ] as const).map(([val, label]) => (
                  <button
                    key={val}
                    type="button"
                    onClick={() => onSetProfile('sex', val)}
                    className={`flex-1 h-10 rounded-xl text-xs font-bold transition-colors ${
                      p.sex === val ? 'bg-ink text-volt' : 'bg-canvas border border-line text-ink-muted'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2.5">
              <div>
                <label htmlFor="drawer-age" className="block text-[11px] font-medium text-ink-muted mb-1">
                  Age
                </label>
                <input
                  id="drawer-age"
                  type="number"
                  value={p.age ?? ''}
                  onChange={e => onSetProfile('age', e.target.value)}
                  placeholder="—"
                  className="w-full h-10 rounded-xl bg-canvas border border-line px-2.5 font-mono text-sm tabular-nums"
                />
              </div>
              <div>
                <label htmlFor="drawer-h" className="block text-[11px] font-medium text-ink-muted mb-1">
                  Height (cm)
                </label>
                <input
                  id="drawer-h"
                  type="number"
                  value={p.h ?? ''}
                  onChange={e => onSetProfile('h', e.target.value)}
                  placeholder="—"
                  className="w-full h-10 rounded-xl bg-canvas border border-line px-2.5 font-mono text-sm tabular-nums"
                />
              </div>
              <div>
                <label htmlFor="drawer-w" className="block text-[11px] font-medium text-ink-muted mb-1">
                  Weight (kg)
                </label>
                <input
                  id="drawer-w"
                  type="number"
                  step="0.5"
                  value={p.w ?? ''}
                  onChange={e => onSetProfile('w', e.target.value)}
                  placeholder="—"
                  className="w-full h-10 rounded-xl bg-canvas border border-line px-2.5 font-mono text-sm tabular-nums"
                />
              </div>
            </div>

            <div>
              <p className="text-xs font-medium text-ink-muted mb-1.5">Activity level</p>
              <div className="grid grid-cols-2 gap-2">
                {[
                  [1.2, 'Sedentary'],
                  [1.375, 'Light'],
                  [1.55, 'Moderate'],
                  [1.725, 'Very active'],
                ].map(([val, label]) => (
                  <button
                    key={label}
                    type="button"
                    onClick={() => onSetProfile('act', val as number)}
                    className={`h-9 rounded-xl text-xs font-semibold transition-colors ${
                      p.act === val ? 'bg-ink text-volt' : 'bg-canvas border border-line text-ink-muted'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            <div className="rounded-xl bg-canvas p-3.5 space-y-1.5">
              <p className="text-xs font-semibold text-ink">
                {isAdult ? 'Adult maintenance estimate' : 'Nutrition guidance'}
              </p>
              {isAdult ? (
                <>
                  <p className="text-xs text-ink-muted">
                    {p.maintenanceEstimateEnabled
                      ? maintenance
                        ? `~${maintenance.toLocaleString()} kcal/day (estimate only).`
                        : 'Enter age, height, and weight to calculate.'
                      : 'Hidden until you turn it on.'}
                  </p>
                  <button
                    type="button"
                    onClick={() => onSetProfile('maintenanceEstimateEnabled', !p.maintenanceEstimateEnabled)}
                    className="text-xs font-bold text-ink underline"
                  >
                    {p.maintenanceEstimateEnabled ? 'Hide estimate' : 'Show estimate'}
                  </button>
                </>
              ) : (
                <p className="text-xs text-ink-muted leading-relaxed">
                  {isMinor
                    ? 'Calorie estimates are only shown to adults.'
                    : 'Enter your age to view nutrition guidance.'}
                </p>
              )}
            </div>
          </section>

          {/* App Settings */}
          <section className="rounded-2xl bg-surface border border-line p-4 space-y-3.5">
            <h3 className="text-sm font-bold text-ink">Settings</h3>

            {/* Neumorphism Preview Toggle */}
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-start gap-2.5 min-w-0">
                <Layers className="w-4 h-4 text-ink shrink-0 mt-0.5" />
                <div>
                  <p className="text-xs font-bold text-ink">Neumorphism preview</p>
                  <p className="text-[11px] text-ink-subtle leading-snug">
                    Soft sculpted clay look. Only one preview runs at a time.
                  </p>
                </div>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={previewTheme === 'neumorphic'}
                aria-label="Toggle neumorphism preview"
                onClick={() => onTogglePreviewTheme('neumorphic')}
                className={`w-11 h-6 rounded-full transition-colors relative shrink-0 overflow-hidden ${
                  previewTheme === 'neumorphic' ? 'bg-ink' : 'bg-line'
                }`}
              >
                <span
                  className={`absolute left-0.5 top-0.5 w-5 h-5 rounded-full shadow-sm transition-transform ${
                    previewTheme === 'neumorphic' ? 'translate-x-5 bg-volt' : 'translate-x-0 bg-white'
                  }`}
                />
              </button>
            </div>

            {/* Glassmorphism Preview Toggle */}
            <div className="flex items-center justify-between gap-3 pt-2 border-t border-line">
              <div className="flex items-start gap-2.5 min-w-0">
                <Sparkles className="w-4 h-4 text-ink shrink-0 mt-0.5" />
                <div>
                  <p className="text-xs font-bold text-ink">Glassmorphism preview</p>
                  <p className="text-[11px] text-ink-subtle leading-snug">
                    Frosted translucent cards over a soft color backdrop.
                  </p>
                </div>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={previewTheme === 'glassmorphic'}
                aria-label="Toggle glassmorphism preview"
                onClick={() => onTogglePreviewTheme('glassmorphic')}
                className={`w-11 h-6 rounded-full transition-colors relative shrink-0 overflow-hidden ${
                  previewTheme === 'glassmorphic' ? 'bg-ink' : 'bg-line'
                }`}
              >
                <span
                  className={`absolute left-0.5 top-0.5 w-5 h-5 rounded-full shadow-sm transition-transform ${
                    previewTheme === 'glassmorphic' ? 'translate-x-5 bg-volt' : 'translate-x-0 bg-white'
                  }`}
                />
              </button>
            </div>

            {/* Liquid Glass Preview Toggle */}
            <div className="flex items-center justify-between gap-3 pt-2 border-t border-line">
              <div className="flex items-start gap-2.5 min-w-0">
                <Droplets className="w-4 h-4 text-ink shrink-0 mt-0.5" />
                <div>
                  <p className="text-xs font-bold text-ink">Liquid glass preview</p>
                  <p className="text-[11px] text-ink-subtle leading-snug">
                    High-refraction crystal glass with specular rims and a live backdrop.
                  </p>
                </div>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={previewTheme === 'liquidglass'}
                aria-label="Toggle liquid glass preview"
                onClick={() => onTogglePreviewTheme('liquidglass')}
                className={`w-11 h-6 rounded-full transition-colors relative shrink-0 overflow-hidden ${
                  previewTheme === 'liquidglass' ? 'bg-ink' : 'bg-line'
                }`}
              >
                <span
                  className={`absolute left-0.5 top-0.5 w-5 h-5 rounded-full shadow-sm transition-transform ${
                    previewTheme === 'liquidglass' ? 'translate-x-5 bg-volt' : 'translate-x-0 bg-white'
                  }`}
                />
              </button>
            </div>

            {/* Spatial UI Preview Toggle */}
            <div className="flex items-center justify-between gap-3 pt-2 border-t border-line">
              <div className="flex items-start gap-2.5 min-w-0">
                <Box className="w-4 h-4 text-ink shrink-0 mt-0.5" />
                <div>
                  <p className="text-xs font-bold text-ink">Spatial UI preview</p>
                  <p className="text-[11px] text-ink-subtle leading-snug">
                    Dark cinematic environments, floating glass panels, and electric yellow accents.
                  </p>
                </div>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={previewTheme === 'spatial'}
                aria-label="Toggle spatial UI preview"
                onClick={() => onTogglePreviewTheme('spatial')}
                className={`w-11 h-6 rounded-full transition-colors relative shrink-0 overflow-hidden ${
                  previewTheme === 'spatial' ? 'bg-ink' : 'bg-line'
                }`}
              >
                <span
                  className={`absolute left-0.5 top-0.5 w-5 h-5 rounded-full shadow-sm transition-transform ${
                    previewTheme === 'spatial' ? 'translate-x-5 bg-volt' : 'translate-x-0 bg-white'
                  }`}
                />
              </button>
            </div>

            {/* Minimalism Preview Toggle */}
            <div className="flex items-center justify-between gap-3 pt-2 border-t border-line">
              <div className="flex items-start gap-2.5 min-w-0">
                <Square className="w-4 h-4 text-ink shrink-0 mt-0.5" />
                <div>
                  <p className="text-xs font-bold text-ink">Minimalism preview</p>
                  <p className="text-[11px] text-ink-subtle leading-snug">
                    Gallery white, monochrome ink, crisp hairlines, zero shadows.
                  </p>
                </div>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={previewTheme === 'minimal'}
                aria-label="Toggle minimalism preview"
                onClick={() => onTogglePreviewTheme('minimal')}
                className={`w-11 h-6 rounded-full transition-colors relative shrink-0 overflow-hidden ${
                  previewTheme === 'minimal' ? 'bg-ink' : 'bg-line'
                }`}
              >
                <span
                  className={`absolute left-0.5 top-0.5 w-5 h-5 rounded-full shadow-sm transition-transform ${
                    previewTheme === 'minimal' ? 'translate-x-5 bg-volt' : 'translate-x-0 bg-white'
                  }`}
                />
              </button>
            </div>

            {/* Claymorphism Preview Toggle */}
            <div className="flex items-center justify-between gap-3 pt-2 border-t border-line">
              <div className="flex items-start gap-2.5 min-w-0">
                <Shapes className="w-4 h-4 text-ink shrink-0 mt-0.5" />
                <div>
                  <p className="text-xs font-bold text-ink">Claymorphism preview</p>
                  <p className="text-[11px] text-ink-subtle leading-snug">
                    Plump 3D matte pillow cards with puffy rounded buttons.
                  </p>
                </div>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={previewTheme === 'claymorphic'}
                aria-label="Toggle claymorphism preview"
                onClick={() => onTogglePreviewTheme('claymorphic')}
                className={`w-11 h-6 rounded-full transition-colors relative shrink-0 overflow-hidden ${
                  previewTheme === 'claymorphic' ? 'bg-ink' : 'bg-line'
                }`}
              >
                <span
                  className={`absolute left-0.5 top-0.5 w-5 h-5 rounded-full shadow-sm transition-transform ${
                    previewTheme === 'claymorphic' ? 'translate-x-5 bg-volt' : 'translate-x-0 bg-white'
                  }`}
                />
              </button>
            </div>

            {/* Brutalism Preview Toggle */}
            <div className="flex items-center justify-between gap-3 pt-2 border-t border-line">
              <div className="flex items-start gap-2.5 min-w-0">
                <Zap className="w-4 h-4 text-ink shrink-0 mt-0.5" />
                <div>
                  <p className="text-xs font-bold text-ink">Brutalism preview</p>
                  <p className="text-[11px] text-ink-subtle leading-snug">
                    Thick black borders, sharp corners, and hard offset drop shadows.
                  </p>
                </div>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={previewTheme === 'brutalist'}
                aria-label="Toggle brutalism preview"
                onClick={() => onTogglePreviewTheme('brutalist')}
                className={`w-11 h-6 rounded-full transition-colors relative shrink-0 overflow-hidden ${
                  previewTheme === 'brutalist' ? 'bg-ink' : 'bg-line'
                }`}
              >
                <span
                  className={`absolute left-0.5 top-0.5 w-5 h-5 rounded-full shadow-sm transition-transform ${
                    previewTheme === 'brutalist' ? 'translate-x-5 bg-volt' : 'translate-x-0 bg-white'
                  }`}
                />
              </button>
            </div>

            {/* Maximalism Preview Toggle */}
            <div className="flex items-center justify-between gap-3 pt-2 border-t border-line">
              <div className="flex items-start gap-2.5 min-w-0">
                <Palette className="w-4 h-4 text-ink shrink-0 mt-0.5" />
                <div>
                  <p className="text-xs font-bold text-ink">Maximalism preview</p>
                  <p className="text-[11px] text-ink-subtle leading-snug">
                    Layered jewel tones, double-framed cards, and bold stacked shadows.
                  </p>
                </div>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={previewTheme === 'maximalist'}
                aria-label="Toggle maximalism preview"
                onClick={() => onTogglePreviewTheme('maximalist')}
                className={`w-11 h-6 rounded-full transition-colors relative shrink-0 overflow-hidden ${
                  previewTheme === 'maximalist' ? 'bg-ink' : 'bg-line'
                }`}
              >
                <span
                  className={`absolute left-0.5 top-0.5 w-5 h-5 rounded-full shadow-sm transition-transform ${
                    previewTheme === 'maximalist' ? 'translate-x-5 bg-volt' : 'translate-x-0 bg-white'
                  }`}
                />
              </button>
            </div>

            {/* Wake Word Toggle */}
            <div className="flex items-center justify-between gap-3 pt-2 border-t border-line">
              <div className="flex items-start gap-2.5 min-w-0">
                <Mic className="w-4 h-4 text-ink shrink-0 mt-0.5" />
                <div>
                  <p className="text-xs font-bold text-ink">“Hey RankFit” wake word</p>
                  <p className="text-[11px] text-ink-subtle leading-snug">
                    Hands-free voice trigger while the app is open.
                  </p>
                </div>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={wakeWordEnabled}
                aria-label="Toggle Hey RankFit wake word"
                onClick={onToggleWakeWord}
                className={`w-11 h-6 rounded-full transition-colors relative shrink-0 overflow-hidden ${
                  wakeWordEnabled ? 'bg-ink' : 'bg-line'
                }`}
              >
                <span
                  className={`absolute left-0.5 top-0.5 w-5 h-5 rounded-full shadow-sm transition-transform ${
                    wakeWordEnabled ? 'translate-x-5 bg-volt' : 'translate-x-0 bg-white'
                  }`}
                />
              </button>
            </div>

            {/* Spoken Replies Toggle */}
            <div className="flex items-center justify-between gap-3 pt-2 border-t border-line">
              <div className="flex items-start gap-2.5 min-w-0">
                <Volume2 className="w-4 h-4 text-ink shrink-0 mt-0.5" />
                <div>
                  <p className="text-xs font-bold text-ink">Spoken voice replies</p>
                  <p className="text-[11px] text-ink-subtle leading-snug">
                    Read back confirmations after logging by voice.
                  </p>
                </div>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={speakBack}
                aria-label="Toggle spoken voice replies"
                onClick={onToggleSpeakBack}
                className={`w-11 h-6 rounded-full transition-colors relative shrink-0 overflow-hidden ${
                  speakBack ? 'bg-ink' : 'bg-line'
                }`}
              >
                <span
                  className={`absolute left-0.5 top-0.5 w-5 h-5 rounded-full shadow-sm transition-transform ${
                    speakBack ? 'translate-x-5 bg-volt' : 'translate-x-0 bg-white'
                  }`}
                />
              </button>
            </div>

            {/* Daily Step Goal Quick Setting */}
            <form onSubmit={handleStepGoalSave} className="pt-2 border-t border-line flex items-end gap-2">
              <div className="flex-1">
                <label htmlFor="drawer-step-goal" className="block text-xs font-semibold text-ink mb-1">
                  Daily step goal
                </label>
                <input
                  id="drawer-step-goal"
                  type="number"
                  min={500}
                  max={200000}
                  step={500}
                  value={stepGoalInput}
                  onChange={e => setStepGoalInput(e.target.value)}
                  className="w-full h-9 rounded-xl bg-canvas border border-line px-3 font-mono text-sm tabular-nums"
                />
              </div>
              <button
                type="submit"
                className="h-9 px-3.5 rounded-xl bg-ink text-volt text-xs font-bold shrink-0"
              >
                Save
              </button>
            </form>

            {/* Plan / Subscription Status */}
            <div className="pt-2 border-t border-line flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-xl bg-canvas border border-line flex items-center justify-center shrink-0">
                <CreditCard className="w-4 h-4 text-ink" />
              </div>
              <div className="min-w-0">
                <p className="text-xs font-bold text-ink">RankFit Free Plan</p>
                <p className="text-[11px] text-ink-subtle truncate">
                  Account ID ready for future subscriptions
                </p>
              </div>
            </div>
          </section>

          {/* Weekly Workout Schedule */}
          <section className="rounded-2xl bg-surface border border-line p-4 space-y-3">
            <div>
              <h3 className="text-sm font-bold text-ink">Weekly workout schedule</h3>
              <p className="text-[11px] text-ink-subtle">Streaks automatically skip your rest days.</p>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {WEEKDAYS.map((day, idx) => {
                const active = Object.prototype.hasOwnProperty.call(state.schedule, idx);
                return (
                  <button
                    key={day}
                    type="button"
                    onClick={() => onToggleScheduleDay(idx)}
                    className={`px-2.5 py-1.5 rounded-lg text-xs font-bold transition-colors ${
                      active ? 'bg-ink text-volt' : 'bg-canvas text-ink-muted hover:text-ink'
                    }`}
                  >
                    {day}
                  </button>
                );
              })}
            </div>
            {scheduledDays.length > 0 && (
              <div className="space-y-2 pt-1">
                {scheduledDays.map(day => (
                  <div key={day} className="flex items-center gap-2.5">
                    <span className="w-9 text-xs font-bold text-ink shrink-0">{WEEKDAYS[day]}</span>
                    <input
                      type="text"
                      value={state.schedule[day] || ''}
                      onChange={e => onSetScheduleName(day, e.target.value)}
                      placeholder="Workout name"
                      aria-label={`${WEEKDAYS[day]} workout name`}
                      className="flex-1 h-9 rounded-xl bg-canvas border border-line px-3 text-xs"
                    />
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Data & Backups */}
          <section className="rounded-2xl bg-surface border border-line p-4 space-y-3">
            <h3 className="text-sm font-bold text-ink">Data &amp; backups</h3>
            <input
              ref={fileRef}
              type="file"
              accept="application/json"
              onChange={handleImport}
              className="hidden"
            />
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={onExportBackup}
                className="h-9 px-3 rounded-xl bg-ink text-volt text-xs font-bold inline-flex items-center justify-center gap-1.5"
              >
                <Download className="w-3.5 h-3.5" /> Export JSON
              </button>
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                className="h-9 px-3 rounded-xl bg-canvas border border-line text-ink text-xs font-bold inline-flex items-center justify-center gap-1.5"
              >
                <Upload className="w-3.5 h-3.5" /> Import JSON
              </button>
            </div>

            {confirmClear ? (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    onClearAllData();
                    setConfirmClear(false);
                  }}
                  className="flex-1 h-9 px-3 rounded-xl bg-coral text-white text-xs font-bold inline-flex items-center justify-center gap-1.5"
                >
                  <Trash2 className="w-3.5 h-3.5" /> Confirm clear
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmClear(false)}
                  className="h-9 px-3 rounded-xl bg-canvas text-ink text-xs font-semibold"
                >
                  Cancel
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmClear(true)}
                className="w-full h-9 px-3 rounded-xl bg-[#FFF3F0] text-coral text-xs font-bold inline-flex items-center justify-center gap-1.5 hover:bg-[#FFE5DE]"
              >
                <RotateCcw className="w-3.5 h-3.5" /> Clear all data
              </button>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
