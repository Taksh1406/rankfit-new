import React, {useEffect, useMemo, useRef, useState} from 'react';
import {CheckCircle2, Loader2, Mic, MicOff, Send, Sparkles, Volume2, VolumeX, X} from 'lucide-react';
import type {RankFitState} from '../types/rankfit';
import {
  aggregateNutritionDay,
  formatSetLoad,
  getQuestProgress,
  getStepAnalytics,
  getXpProgress,
  lastForExercise,
} from '../utils/rankfitLogic';
import {extractWakeWordCommand, type VoiceExecutionResult, type VoicePlan} from '../utils/voiceActions';

interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: ArrayLike<{
    isFinal: boolean;
    length?: number;
    [index: number]: {transcript: string};
  }>;
}

interface SpeechRecognitionLike {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  maxAlternatives: number;
  onstart: (() => void) | null;
  onresult: ((ev: SpeechRecognitionEventLike) => void) | null;
  onerror: ((ev: {error?: string}) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

type SpeechRecognitionCtor = new () => SpeechRecognitionLike;

function getSpeechRecognitionCtor(): SpeechRecognitionCtor | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as {
    SpeechRecognition?: SpeechRecognitionCtor;
    webkitSpeechRecognition?: SpeechRecognitionCtor;
  };
  return w.SpeechRecognition || w.webkitSpeechRecognition || null;
}

function isEmbeddedInIframe(): boolean {
  try {
    return typeof window !== 'undefined' && window.self !== window.top;
  } catch {
    return true;
  }
}

function isMobileDevice(): boolean {
  if (typeof navigator === 'undefined') return false;
  return /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent || '');
}

function isAndroidWebView(): boolean {
  if (typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent || '';
  return /Android/i.test(ua) && /; wv\)/i.test(ua);
}

function describeSpeechError(code: string): {
  status: 'blocked' | 'iframe-blocked' | 'service-blocked' | 'no-mic' | 'error';
  message: string;
} {
  if (code === 'not-allowed') {
    if (isEmbeddedInIframe()) {
      return {
        status: 'iframe-blocked',
        message:
          'This preview window blocks microphone access even when you allow it. Open RankFit directly in Chrome/Safari (in a new tab) to use voice.',
      };
    }
    if (isAndroidWebView()) {
      return {
        status: 'service-blocked',
        message:
          'The Android app WebView is blocking speech recognition. Open RankFit in Chrome on your phone (or rebuild the APK with microphone permission enabled).',
      };
    }
    return {
      status: 'blocked',
      message:
        'Microphone access was denied by the browser or app. Tap the lock icon in the address bar (or App Info → Permissions → Microphone) and reload.',
    };
  }
  if (code === 'service-not-allowed') {
    return {
      status: 'service-blocked',
      message: isAndroidWebView()
        ? 'Voice recognition isn’t supported inside this Android WebView. Open https://rankfit-1.ai.studio in Google Chrome to use voice.'
        : 'Voice recognition service isn’t available in this browser or WebView. Try opening RankFit in Google Chrome, or type commands below.',
    };
  }
  if (code === 'audio-capture') {
    return {
      status: 'no-mic',
      message: 'No working microphone was detected, or another app is currently using it.',
    };
  }
  return {
    status: 'error',
    message: 'Voice capture paused — you can try again or type your command.',
  };
}

function requestNativeMicPermissionIfWebView() {
  try {
    const rn = (window as unknown as {ReactNativeWebView?: {postMessage?: (m: string) => void}})
      .ReactNativeWebView;
    rn?.postMessage?.(JSON.stringify({type: 'REQUEST_MIC_PERMISSION'}));
  } catch {
    // ignore outside native wrapper
  }
}

function playWakeChime() {
  if (typeof window === 'undefined') return;
  try {
    const AudioCtx = window.AudioContext || (window as unknown as {webkitAudioContext?: typeof AudioContext}).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;
    const notes = [587.33, 880];
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + idx * 0.08);
      gain.gain.setValueAtTime(0.001, now + idx * 0.08);
      gain.gain.exponentialRampToValueAtTime(0.12, now + idx * 0.08 + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.08 + 0.16);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + idx * 0.08);
      osc.stop(now + idx * 0.08 + 0.18);
    });
    window.setTimeout(() => void ctx.close(), 450);
  } catch {
    // ignore autoplay-restricted audio contexts
  }
}

interface ReceiptItem {
  id: number;
  heard: string;
  reply: string;
  actions: string[];
  xpEarned: number;
  isError?: boolean;
}

const EXAMPLE_PROMPTS = [
  'I completed my Bench Press challenge',
  'Log my Squat PR 120 kg for 5 reps',
  'I finished today’s workout',
  'Walked 10,000 steps and drank a protein shake',
];

export function VoiceAssistant({
  state,
  currentDate,
  onExecutePlan,
  wakeWordEnabled,
  onToggleWakeWord,
  speakBack,
  onToggleSpeakBack,
}: {
  state: RankFitState;
  currentDate: string;
  onExecutePlan: (plan: VoicePlan, date?: string) => VoiceExecutionResult;
  wakeWordEnabled: boolean;
  onToggleWakeWord: () => void;
  speakBack: boolean;
  onToggleSpeakBack: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [listening, setListening] = useState(false);
  const [wakeActive, setWakeActive] = useState(false);
  const [wakeStatus, setWakeStatus] = useState<
    | 'off'
    | 'starting'
    | 'listening'
    | 'blocked'
    | 'iframe-blocked'
    | 'service-blocked'
    | 'no-mic'
    | 'chime-paused'
    | 'unsupported'
    | 'error'
  >('off');
  const [busy, setBusy] = useState(false);
  const [transcript, setTranscript] = useState('');
  const [micNote, setMicNote] = useState('');
  const [history, setHistory] = useState<ReceiptItem[]>([]);

  const recRef = useRef<SpeechRecognitionLike | null>(null);
  const wakeRecRef = useRef<SpeechRecognitionLike | null>(null);
  const wakeRestartTimerRef = useRef<number | null>(null);
  const wakeBlockedRef = useRef(false);
  const wakeCooldownRef = useRef(0);
  const transcriptRef = useRef('');
  const openRef = useRef(open);
  const busyRef = useRef(busy);
  const submitRef = useRef<(raw: string) => Promise<void>>(async () => {});
  const startCmdRef = useRef<() => void>(() => {});
  const speechSupported = useMemo(() => Boolean(getSpeechRecognitionCtor()), []);

  useEffect(() => {
    transcriptRef.current = transcript;
  }, [transcript]);

  useEffect(() => {
    openRef.current = open;
  }, [open]);

  useEffect(() => {
    busyRef.current = busy;
  }, [busy]);

  useEffect(() => () => {
    recRef.current?.abort();
    wakeRecRef.current?.abort();
    if (wakeRestartTimerRef.current) window.clearTimeout(wakeRestartTimerRef.current);
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
  }, []);

  const speakReply = (text: string) => {
    if (!speakBack || !text || typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    try {
      window.speechSynthesis.cancel();
      const utter = new SpeechSynthesisUtterance(text);
      utter.rate = 1.04;
      window.speechSynthesis.speak(utter);
    } catch {
      // ignore unsupported TTS environments
    }
  };

  const buildContextSnapshot = () => {
    const xp = getXpProgress(state.xpEvents, currentDate);
    const quests = getQuestProgress(state, currentDate);
    const steps = getStepAnalytics(state.stepDays, state.stepGoal, currentDate);
    const nutrition = aggregateNutritionDay(state.meals, currentDate);
    const earnedIds = new Set(state.xpEvents.map(e => e.id));
    const weekday = new Date(`${currentDate}T00:00:00.000Z`).getUTCDay();
    const todayWorkoutName = Object.prototype.hasOwnProperty.call(state.schedule, weekday)
      ? state.schedule[weekday] || 'Workout'
      : null;

    return {
      level: xp.level,
      totalXp: xp.totalXp,
      todayWorkoutName,
      todaySets: state.sets.filter(s => s.d === currentDate).length,
      todaySteps: steps.today ?? 0,
      stepGoal: state.stepGoal,
      todayCalories: nutrition.calories ?? 0,
      recentExercises: Array.from(new Set(state.sets.slice(-40).map(s => s.ex))).slice(0, 20),
      activeChallenges: state.challenges.map(ch => ({
        id: ch.id,
        ex: ch.ex,
        weightKg: ch.weight,
        reps: ch.reps,
        completed: earnedIds.has(`challenge:${ch.id}`),
      })),
      walkingChallenge: {
        id: quests.walking.id,
        title: quests.walking.title,
        status: quests.walking.status,
        progress: quests.walking.rawProgress,
        target: quests.walking.target,
      },
      dailyQuest: {
        id: quests.daily.id,
        title: quests.daily.title,
        status: quests.daily.status,
        rewardXp: quests.daily.rewardXp,
      },
      weeklyQuest: {
        id: quests.weekly.id,
        title: quests.weekly.title,
        status: quests.weekly.status,
        progress: quests.weekly.progress,
        target: quests.weekly.target,
      },
    };
  };

  const submitCommand = async (rawText: string) => {
    const clean = rawText.trim();
    if (!clean || busy) return;
    setBusy(true);
    setMicNote('');

    try {
      const res = await fetch('/api/ai/voice-assistant', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({
          transcript: clean,
          context: buildContextSnapshot(),
        }),
      });
      const data = (await res.json().catch(() => ({}))) as VoicePlan & {error?: string};
      if (!res.ok) {
        const errText = data.error || 'Could not process that voice command right now.';
        setHistory(h => [{id: Date.now(), heard: clean, reply: errText, actions: [], xpEarned: 0, isError: true}, ...h].slice(0, 5));
        speakReply(errText);
        return;
      }

      const result = onExecutePlan(data, currentDate);
      const actions = [...result.appliedLabels];

      let finalReply = data.spokenReply || (actions.length ? 'Done!' : 'Got it.');
      if (data.lastSetQuery) {
        const prev = lastForExercise(state.sets, data.lastSetQuery);
        const lookup = prev
          ? `Last ${prev.ex}: ${formatSetLoad(prev.w)} × ${prev.r} (${prev.d})`
          : `No sets recorded for "${data.lastSetQuery}" yet.`;
        actions.push(lookup);
        if (!result.appliedLabels.length) finalReply = lookup;
      }

      setHistory(h =>
        [
          {
            id: Date.now(),
            heard: clean,
            reply: finalReply,
            actions,
            xpEarned: result.xpEarned,
          },
          ...h,
        ].slice(0, 5)
      );
      setTranscript('');
      speakReply(
        result.xpEarned > 0
          ? `${finalReply} You earned ${result.xpEarned} XP.`
          : finalReply
      );
    } catch {
      const errText = 'Could not reach the voice assistant server. Check your connection and try again.';
      setHistory(h => [{id: Date.now(), heard: clean, reply: errText, actions: [], xpEarned: 0, isError: true}, ...h].slice(0, 5));
    } finally {
      setBusy(false);
    }
  };

  const stopListening = (shouldSubmit = false) => {
    const active = recRef.current;
    recRef.current = null;
    setListening(false);
    if (active) {
      try {
        active.stop();
      } catch {
        // ignore already stopped
      }
    }
    if (shouldSubmit && transcriptRef.current.trim()) {
      void submitCommand(transcriptRef.current);
    }
  };

  const startCommandListening = () => {
    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor) {
      setMicNote('Voice recognition is not supported in this browser — type your command below instead.');
      return;
    }

    // Stop background wake word recognizer & cancel any pending restart so only one mic session runs
    if (wakeRestartTimerRef.current) {
      window.clearTimeout(wakeRestartTimerRef.current);
      wakeRestartTimerRef.current = null;
    }
    if (wakeRecRef.current) {
      try {
        wakeRecRef.current.abort();
      } catch {
        // ignore
      }
      wakeRecRef.current = null;
      setWakeActive(false);
    }

    requestNativeMicPermissionIfWebView();
    setMicNote('');
    setTranscript('');
    transcriptRef.current = '';

    try {
      const rec = new Ctor();
      rec.lang = 'en-US';
      rec.interimResults = true;
      rec.continuous = false;
      rec.maxAlternatives = 1;

      rec.onresult = (ev: SpeechRecognitionEventLike) => {
        let combined = '';
        for (let i = 0; i < ev.results.length; i += 1) {
          combined += ev.results[i][0].transcript;
        }
        const trimmed = combined.trim();
        setTranscript(trimmed);
        transcriptRef.current = trimmed;
      };

      rec.onerror = (ev: {error?: string}) => {
        const code = ev?.error || '';
        if (code === 'no-speech') {
          setMicNote('Didn’t catch that — tap the mic and try again.');
        } else if (code && code !== 'aborted') {
          setMicNote(describeSpeechError(code).message);
        }
        setListening(false);
        recRef.current = null;
      };

      rec.onend = () => {
        setListening(false);
        recRef.current = null;
        if (transcriptRef.current.trim()) {
          void submitRef.current(transcriptRef.current);
        }
      };

      recRef.current = rec;
      setListening(true);
      rec.start();
    } catch {
      setListening(false);
      setMicNote('Could not start microphone in this browser. Type your command below instead.');
    }
  };

  submitRef.current = submitCommand;
  startCmdRef.current = startCommandListening;

  const toggleListening = () => {
    if (listening) {
      stopListening(true);
      return;
    }
    startCommandListening();
  };

  const handleWakeToggle = () => {
    if (!wakeWordEnabled) {
      if (!speechSupported) {
        setWakeStatus('unsupported');
        setMicNote('Always-on wake word isn’t supported in this browser or app WebView — tap the mic or type anytime.');
        return;
      }
      requestNativeMicPermissionIfWebView();
      wakeBlockedRef.current = false;
      setMicNote('');
    }
    onToggleWakeWord();
  };

  // Continuous "Hey RankFit" wake word listener (only runs when enabled & dialog is closed)
  useEffect(() => {
    if (!wakeWordEnabled) {
      wakeBlockedRef.current = false;
      if (wakeRestartTimerRef.current) {
        window.clearTimeout(wakeRestartTimerRef.current);
        wakeRestartTimerRef.current = null;
      }
      if (wakeRecRef.current) {
        try {
          wakeRecRef.current.abort();
        } catch {
          // ignore
        }
        wakeRecRef.current = null;
      }
      setWakeActive(false);
      setWakeStatus('off');
      return undefined;
    }

    // Reset block flag each time user enables wake word (from Profile Drawer or Voice Assist)
    wakeBlockedRef.current = false;

    if (!speechSupported) {
      setWakeActive(false);
      setWakeStatus('unsupported');
      return undefined;
    }

    if (open || busy || listening) {
      if (wakeRestartTimerRef.current) {
        window.clearTimeout(wakeRestartTimerRef.current);
        wakeRestartTimerRef.current = null;
      }
      if (wakeRecRef.current) {
        try {
          wakeRecRef.current.abort();
        } catch {
          // ignore
        }
        wakeRecRef.current = null;
      }
      setWakeActive(false);
      return undefined;
    }

    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor) {
      setWakeStatus('unsupported');
      return undefined;
    }

    const mobile = isMobileDevice();
    let cancelled = false;
    let consecutiveErrors = 0;
    let fastRestarts = 0;
    let startedAt = 0;

    // Reset cooldown when returning cleanly to idle so 2nd+ "Hey RankFit" calls always trigger
    wakeCooldownRef.current = 0;

    const startWakeListener = () => {
      if (cancelled || wakeBlockedRef.current || openRef.current || busyRef.current) return;
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
      try {
        const rec = new Ctor();
        rec.lang = 'en-US';
        // Keep continuous=true on both desktop and mobile so Android Chrome doesn't rapidly stop/restart and chime.
        rec.continuous = true;
        rec.interimResults = true;
        rec.maxAlternatives = 3;

        rec.onstart = () => {
          if (cancelled) return;
          startedAt = Date.now();
          consecutiveErrors = 0;
          setWakeActive(true);
          setWakeStatus('listening');
        };

        rec.onresult = (ev: SpeechRecognitionEventLike) => {
          if (cancelled || openRef.current || busyRef.current) return;
          const now = Date.now();
          if (now < wakeCooldownRef.current) return;

          // Build a rolling window of the last 6 chunks & check all recognition alternatives
          const startIdx = Math.max(0, ev.results.length - 6);
          let parsed: {matched: boolean; command: string} = {matched: false, command: ''};
          const maxAlt = 3;
          for (let alt = 0; alt < maxAlt && !parsed.matched; alt += 1) {
            let rolling = '';
            for (let i = startIdx; i < ev.results.length; i += 1) {
              const item = ev.results[i];
              const pick = item[alt]?.transcript ?? item[0]?.transcript ?? '';
              rolling += `${pick} `;
            }
            parsed = extractWakeWordCommand(rolling);
          }
          if (!parsed.matched) return;

          const isFinal = Boolean(ev.results[ev.results.length - 1]?.isFinal);
          if (parsed.command && !isFinal) return;

          fastRestarts = 0;
          wakeCooldownRef.current = now + 2000;
          try {
            rec.abort();
          } catch {
            // ignore
          }
          wakeRecRef.current = null;
          setWakeActive(false);
          playWakeChime();
          setOpen(true);

          if (parsed.command) {
            setTranscript(parsed.command);
            transcriptRef.current = parsed.command;
            window.setTimeout(() => void submitRef.current(parsed.command), 120);
          } else {
            window.setTimeout(() => startCmdRef.current(), mobile ? 450 : 220);
          }
        };

        rec.onerror = (ev: {error?: string}) => {
          const code = ev?.error || '';
          if (code === 'not-allowed' || code === 'service-not-allowed') {
            wakeBlockedRef.current = true;
            setWakeActive(false);
            setWakeStatus(describeSpeechError(code).status);
          } else if (code === 'audio-capture') {
            consecutiveErrors += 1;
            setWakeActive(false);
            setWakeStatus('no-mic');
          } else if (code !== 'no-speech' && code !== 'aborted') {
            consecutiveErrors += 1;
            setWakeActive(false);
            setWakeStatus('error');
          }
        };

        rec.onend = () => {
          wakeRecRef.current = null;
          setWakeActive(false);
          if (cancelled || wakeBlockedRef.current || openRef.current || busyRef.current) return;

          const sessionMs = startedAt > 0 ? Date.now() - startedAt : 0;
          startedAt = 0;

          // If a mobile browser keeps ending sessions within ~4.5s, stop looping so it doesn't chime continuously.
          if (mobile && sessionMs > 0 && sessionMs < 4500) {
            fastRestarts += 1;
            if (fastRestarts >= 2) {
              wakeBlockedRef.current = true;
              setWakeStatus('chime-paused');
              return;
            }
          } else if (sessionMs >= 6000) {
            fastRestarts = 0;
          }

          if (consecutiveErrors < 4) {
            const delay = Math.min(3500, (mobile ? 1200 : 400) * (consecutiveErrors + 1));
            wakeRestartTimerRef.current = window.setTimeout(startWakeListener, delay);
          }
        };

        wakeRecRef.current = rec;
        setWakeStatus('starting');
        rec.start();
      } catch {
        setWakeActive(false);
        setWakeStatus('error');
      }
    };

    const handleVisibility = () => {
      if (
        document.visibilityState === 'visible' &&
        !wakeRecRef.current &&
        !openRef.current &&
        !busyRef.current &&
        !wakeBlockedRef.current
      ) {
        consecutiveErrors = 0;
        fastRestarts = 0;
        startWakeListener();
      }
    };

    requestNativeMicPermissionIfWebView();
    // Brief handoff delay lets the command mic fully release before re-arming wake listener (fixes 2nd+ calls)
    wakeRestartTimerRef.current = window.setTimeout(startWakeListener, mobile ? 500 : 200);
    document.addEventListener('visibilitychange', handleVisibility);

    return () => {
      cancelled = true;
      document.removeEventListener('visibilitychange', handleVisibility);
      if (wakeRestartTimerRef.current) {
        window.clearTimeout(wakeRestartTimerRef.current);
        wakeRestartTimerRef.current = null;
      }
      if (wakeRecRef.current) {
        try {
          wakeRecRef.current.abort();
        } catch {
          // ignore
        }
        wakeRecRef.current = null;
      }
      setWakeActive(false);
    };
  }, [wakeWordEnabled, open, busy, listening, speechSupported]);

  return (
    <>
      {/* Floating Voice Assistant Button */}
      {!open && (
        <button
          type="button"
          onClick={() => setOpen(true)}
          aria-label="Open RankFit Voice Assistant"
          className="fixed bottom-[calc(76px+env(safe-area-inset-bottom,0px))] lg:bottom-6 right-4 lg:right-6 z-40 h-13 px-4 rounded-full bg-ink text-volt shadow-lg border border-white/10 inline-flex items-center gap-2 font-bold text-sm hover:scale-[1.03] active:scale-[0.97] transition-transform"
        >
          <span className="relative flex items-center justify-center">
            {wakeActive && (
              <span className="absolute -top-0.5 -right-0.5 w-2 h-2 rounded-full bg-emerald animate-pulse" />
            )}
            <Mic className="w-5 h-5" />
          </span>
          <span className="hidden sm:inline">
            {wakeActive ? '“Hey RankFit”' : 'Voice Assist'}
          </span>
        </button>
      )}

      {/* Slide-over / Bottom Sheet */}
      {open && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:justify-end p-0 sm:p-6 bg-[#101512]/50 backdrop-blur-[2px]"
          role="dialog"
          aria-modal="true"
          aria-label="RankFit Voice Assistant"
          onClick={e => {
            if (e.target === e.currentTarget) {
              stopListening(false);
              setOpen(false);
            }
          }}
        >
          <div className="w-full sm:w-[420px] max-h-[86vh] overflow-y-auto rounded-t-3xl sm:rounded-3xl bg-surface border border-line shadow-2xl p-5 pb-safe space-y-4">
            {/* Header */}
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="w-10 h-10 rounded-2xl bg-ink text-volt flex items-center justify-center shrink-0">
                  <Sparkles className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="font-display text-lg font-extrabold text-ink leading-tight">
                    RankFit Voice Assist
                  </h2>
                  <p className="text-xs text-ink-subtle">
                    {wakeWordEnabled ? 'Say “Hey RankFit” anytime while open.' : 'Log PRs, complete challenges, earn XP.'}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={onToggleSpeakBack}
                  aria-label={speakBack ? 'Mute voice replies' : 'Enable voice replies'}
                  title={speakBack ? 'Spoken replies on' : 'Spoken replies muted'}
                  className="p-2 rounded-xl text-ink-muted hover:text-ink hover:bg-canvas transition-colors"
                >
                  {speakBack ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    stopListening(false);
                    setOpen(false);
                  }}
                  aria-label="Close voice assistant"
                  className="p-2 rounded-xl text-ink-muted hover:text-ink hover:bg-canvas transition-colors"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Wake Word Quick Toggle */}
            <div className="px-3.5 py-2.5 rounded-xl bg-canvas border border-line space-y-1.5">
              <div className="flex items-center justify-between gap-3">
                <span className="text-xs font-semibold text-ink">
                  Wake word: “Hey RankFit”
                </span>
                <button
                  type="button"
                  role="switch"
                  aria-checked={wakeWordEnabled}
                  onClick={() => void handleWakeToggle()}
                  className={`h-7 px-3 rounded-lg text-[11px] font-bold transition-colors shrink-0 ${
                    wakeWordEnabled ? 'bg-ink text-volt' : 'bg-surface border border-line text-ink-muted'
                  }`}
                >
                  {wakeWordEnabled ? 'ON' : 'OFF'}
                </button>
              </div>
              {wakeStatus === 'unsupported' && (
                <p className="text-[11px] text-coral leading-snug">
                  Always-on wake word isn’t supported in this browser/WebView. Use the mic button or type below.
                </p>
              )}
              {wakeStatus === 'iframe-blocked' && (
                <p className="text-[11px] text-coral leading-snug">
                  This preview window blocks microphone access even if you allowed it. Open RankFit directly in a new tab or your published link in Chrome to use “Hey RankFit”.
                </p>
              )}
              {wakeStatus === 'service-blocked' && (
                <p className="text-[11px] text-coral leading-snug">
                  Voice recognition service isn’t available in this browser/WebView. Try opening RankFit in Google Chrome, or type below.
                </p>
              )}
              {wakeStatus === 'blocked' && (
                <p className="text-[11px] text-coral leading-snug">
                  Microphone access was denied. Check the address bar lock icon (or phone App Info → Permissions → Microphone) and reload.
                </p>
              )}
              {wakeStatus === 'no-mic' && (
                <p className="text-[11px] text-coral leading-snug">
                  No working microphone found, or another app is currently using it.
                </p>
              )}
              {wakeStatus === 'chime-paused' && (
                <p className="text-[11px] text-ink-muted leading-snug">
                  Paused auto-listening to stop your phone’s repeated start/stop chime. Tap the mic button to speak anytime (or turn wake word off and on to retry).
                </p>
              )}
              {wakeWordEnabled && wakeStatus === 'error' && (
                <p className="text-[11px] text-ink-muted leading-snug">
                  Couldn’t keep background mic open on this device. Tap the mic button anytime.
                </p>
              )}
              {wakeWordEnabled && wakeStatus === 'listening' && (
                <p className="text-[11px] text-emerald font-medium leading-snug">
                  Active when this panel is closed — say “Hey RankFit”.
                </p>
              )}
            </div>

            {/* Mic Orb Button */}
            <div className="rounded-2xl bg-ink text-white p-5 flex flex-col items-center text-center gap-3">
              <button
                type="button"
                onClick={toggleListening}
                disabled={busy}
                aria-label={listening ? 'Stop listening and run command' : 'Start speaking'}
                className={`relative w-16 h-16 rounded-full flex items-center justify-center transition-all active:scale-95 disabled:opacity-60 ${
                  listening
                    ? 'bg-coral text-white ring-8 ring-coral/25 animate-pulse'
                    : 'bg-volt text-ink hover:bg-volt-hover'
                }`}
              >
                {busy ? (
                  <Loader2 className="w-7 h-7 animate-spin" />
                ) : listening ? (
                  <MicOff className="w-7 h-7" />
                ) : (
                  <Mic className="w-7 h-7" />
                )}
              </button>
              <div className="space-y-0.5">
                <p className="text-sm font-bold text-white">
                  {busy
                    ? 'Updating your RankFit log…'
                    : listening
                      ? 'Listening… tap to finish'
                      : speechSupported
                        ? 'Tap the mic and speak'
                        : 'Type what you completed below'}
                </p>
                {transcript && (
                  <p className="text-xs text-volt font-medium max-w-xs mx-auto">
                    “{transcript}”
                  </p>
                )}
              </div>
            </div>

            {micNote && (
              <p className="text-xs text-coral font-medium bg-[#FFF3F0] rounded-xl px-3 py-2">
                {micNote}
              </p>
            )}

            {/* Text Fallback / Precision Input */}
            <form
              onSubmit={e => {
                e.preventDefault();
                void submitCommand(transcript);
              }}
              className="flex items-center gap-2"
            >
              <input
                type="text"
                value={transcript}
                onChange={e => setTranscript(e.target.value)}
                placeholder="Or type a command…"
                aria-label="Voice command text"
                disabled={busy || listening}
                className="flex-1 h-11 rounded-xl bg-canvas border border-line px-3.5 text-sm text-ink placeholder:text-ink-subtle/70"
              />
              <button
                type="submit"
                disabled={busy || listening || !transcript.trim()}
                className="h-11 px-4 rounded-xl bg-ink text-volt text-sm font-bold inline-flex items-center gap-1.5 hover:bg-ink/90 disabled:opacity-50 shrink-0"
              >
                <Send className="w-4 h-4" />
                Run
              </button>
            </form>

            {/* Quick Example Prompts */}
            <div className="space-y-2">
              <p className="text-[11px] font-semibold text-ink-subtle uppercase tracking-wider">
                Try saying
              </p>
              <div className="flex flex-wrap gap-1.5">
                {EXAMPLE_PROMPTS.map(prompt => (
                  <button
                    key={prompt}
                    type="button"
                    disabled={busy}
                    onClick={() => void submitCommand(prompt)}
                    className="px-3 py-1.5 rounded-xl bg-canvas border border-line text-xs font-medium text-ink-muted hover:text-ink hover:border-ink/30 transition-colors text-left"
                  >
                    “{prompt}”
                  </button>
                ))}
              </div>
            </div>

            {/* Action Receipts */}
            {history.length > 0 && (
              <div className="space-y-2.5 pt-2 border-t border-line">
                <p className="text-[11px] font-semibold text-ink-subtle uppercase tracking-wider">
                  Recent actions
                </p>
                <div className="space-y-2">
                  {history.map(item => (
                    <div
                      key={item.id}
                      className={`rounded-2xl p-3.5 border space-y-1.5 ${
                        item.isError
                          ? 'bg-[#FFF3F0] border-coral/30'
                          : 'bg-canvas border-line'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <p className="text-xs text-ink-subtle italic">“{item.heard}”</p>
                        {item.xpEarned > 0 && (
                          <span className="font-mono text-[11px] font-bold bg-volt text-ink px-2 py-0.5 rounded-md shrink-0 tabular-nums">
                            +{item.xpEarned} XP
                          </span>
                        )}
                      </div>
                      <p className={`text-sm font-semibold ${item.isError ? 'text-coral' : 'text-ink'}`}>
                        {item.reply}
                      </p>
                      {item.actions.length > 0 && (
                        <ul className="space-y-1 pt-0.5">
                          {item.actions.map((a, idx) => (
                            <li key={`${item.id}-${idx}`} className="flex items-start gap-1.5 text-xs text-ink-muted">
                              <CheckCircle2 className="w-3.5 h-3.5 text-emerald shrink-0 mt-0.5" />
                              <span>{a}</span>
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </>
  );
}
