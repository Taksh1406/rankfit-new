import React, {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {createPortal} from 'react-dom';
import {
  Camera,
  Check,
  ImagePlus,
  Loader2,
  Minus,
  Plus,
  RefreshCw,
  RotateCcw,
  Sparkles,
  SwitchCamera,
  Trash2,
  X,
  Zap,
  ZapOff,
} from 'lucide-react';
import type {MealCategory} from '../types/rankfit';
import {MEAL_CATEGORIES} from '../utils/rankfitLogic';

export interface ScannedFoodItem {
  id: string;
  name: string;
  portionLabel: string;
  weightGrams: number;
  calories: number;
  protein: number;
  carbohydrates: number;
  fat: number;
  fiber: number;
  multiplier: number;
}

export interface ScannedMealResult {
  name: string;
  category: MealCategory;
  servingQuantity: number;
  servingUnit: string;
  totalWeightGrams: number;
  calories: number;
  protein: number;
  carbohydrates: number;
  fat: number;
  fiber: number;
  sugar: number;
  sodium: number;
  healthScore: number;
  confidence: string;
  notes: string;
  items: ScannedFoodItem[];
}

const PORTION_PRESETS = [0.5, 0.75, 1, 1.25, 1.5, 2];

function requestNativeCameraPermission() {
  try {
    const rn = (window as unknown as {ReactNativeWebView?: {postMessage?: (m: string) => void}})
      .ReactNativeWebView;
    rn?.postMessage?.(JSON.stringify({type: 'REQUEST_CAMERA_PERMISSION'}));
  } catch {
    // ignore outside native WebView
  }
}

async function fileToCompressedJpeg(file: File, maxDim = 1024): Promise<{dataUrl: string; base64: string}> {
  const rawUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Could not read the selected photo.'));
    reader.readAsDataURL(file);
  });
  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error('Could not decode the selected photo.'));
    el.src = rawUrl;
  });
  const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
  const width = Math.max(1, Math.round(img.width * scale));
  const height = Math.max(1, Math.round(img.height * scale));
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Could not process photo in this browser.');
  ctx.drawImage(img, 0, 0, width, height);
  const dataUrl = canvas.toDataURL('image/jpeg', 0.84);
  return {dataUrl, base64: dataUrl.replace(/^data:image\/jpeg;base64,/, '')};
}

export function LiveMealScanner({
  open,
  targetDateLabel,
  onClose,
  onLogMeal,
}: {
  open: boolean;
  targetDateLabel: string;
  onClose: () => void;
  onLogMeal: (mealPayload: Record<string, unknown>) => boolean;
}) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const galleryRef = useRef<HTMLInputElement | null>(null);

  const [facing, setFacing] = useState<'environment' | 'user'>('environment');
  const [cameraState, setCameraState] = useState<'starting' | 'ready' | 'error'>('starting');
  const [cameraError, setCameraError] = useState('');
  const [torchSupported, setTorchSupported] = useState(false);
  const [torchOn, setTorchOn] = useState(false);

  const [capturedUrl, setCapturedUrl] = useState<string | null>(null);
  const [note, setNote] = useState('');
  const [analyzing, setAnalyzing] = useState(false);
  const [scanError, setScanError] = useState('');
  const [result, setResult] = useState<ScannedMealResult | null>(null);
  const [globalScale, setGlobalScale] = useState(1);

  const stopCamera = useCallback(() => {
    const stream = streamRef.current;
    if (stream) {
      stream.getTracks().forEach(t => t.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setTorchOn(false);
    setTorchSupported(false);
  }, []);

  const startCamera = useCallback(
    async (mode: 'environment' | 'user') => {
      stopCamera();
      setCameraState('starting');
      setCameraError('');
      requestNativeCameraPermission();

      if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
        setCameraState('error');
        setCameraError('Live camera is not available in this browser. Upload a photo instead.');
        return;
      }

      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: {ideal: mode},
            width: {ideal: 1280},
            height: {ideal: 960},
          },
          audio: false,
        });
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play().catch(() => {});
        }
        const track = stream.getVideoTracks()[0];
        const caps = (track?.getCapabilities?.() ?? {}) as {torch?: boolean};
        setTorchSupported(Boolean(caps.torch));
        setCameraState('ready');
      } catch (err) {
        const name = (err as {name?: string})?.name || '';
        setCameraState('error');
        if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
          setCameraError(
            'Camera permission was denied. Allow camera access in your browser/app settings, or tap Upload below.'
          );
        } else if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
          setCameraError('No camera was detected on this device. Tap Upload to scan a meal photo.');
        } else {
          setCameraError('Could not start the live camera. Tap Upload to scan a meal photo instead.');
        }
      }
    },
    [stopCamera]
  );

  useEffect(() => {
    if (!open) return undefined;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [open]);

  useEffect(() => {
    if (!open) {
      stopCamera();
      setCapturedUrl(null);
      setResult(null);
      setScanError('');
      setNote('');
      setGlobalScale(1);
      setAnalyzing(false);
      return undefined;
    }
    if (!capturedUrl && !result) {
      void startCamera(facing);
    }
    return () => {
      stopCamera();
    };
  }, [open, facing, capturedUrl, result, startCamera, stopCamera]);

  const toggleTorch = async () => {
    const track = streamRef.current?.getVideoTracks()[0];
    if (!track || !torchSupported) return;
    const next = !torchOn;
    try {
      await track.applyConstraints({advanced: [{torch: next} as MediaTrackConstraintSet]});
      setTorchOn(next);
    } catch {
      setTorchSupported(false);
    }
  };

  const analyzeBase64 = async (base64: string, previewDataUrl: string) => {
    stopCamera();
    setCapturedUrl(previewDataUrl);
    setScanError('');
    setAnalyzing(true);
    setResult(null);
    setGlobalScale(1);

    try {
      const res = await fetch('/api/ai/analyze-meal-photo', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({imageBase64: base64, mimeType: 'image/jpeg', note: note.trim()}),
      });
      const data = (await res.json().catch(() => ({}))) as {
        name?: string;
        category?: MealCategory;
        servingQuantity?: number;
        servingUnit?: string;
        totalWeightGrams?: number;
        calories?: number;
        protein?: number;
        carbohydrates?: number;
        fat?: number;
        fiber?: number;
        sugar?: number;
        sodium?: number;
        healthScore?: number;
        confidence?: string;
        notes?: string;
        items?: Array<Omit<ScannedFoodItem, 'id' | 'multiplier'>>;
        error?: string;
      };

      if (!res.ok) {
        setScanError(data.error || 'Could not measure that meal right now. Try retaking the shot.');
        return;
      }

      const items: ScannedFoodItem[] = Array.isArray(data.items)
        ? data.items.map((it, idx) => ({
            id: `item-${idx}-${Date.now()}`,
            name: it.name || 'Food item',
            portionLabel: it.portionLabel || '1 serving',
            weightGrams: Number(it.weightGrams || 0),
            calories: Number(it.calories || 0),
            protein: Number(it.protein || 0),
            carbohydrates: Number(it.carbohydrates || 0),
            fat: Number(it.fat || 0),
            fiber: Number(it.fiber || 0),
            multiplier: 1,
          }))
        : [];

      setResult({
        name: data.name || 'Scanned meal',
        category: data.category || 'lunch',
        servingQuantity: Number(data.servingQuantity || 1),
        servingUnit: data.servingUnit || 'serving',
        totalWeightGrams: Number(data.totalWeightGrams || 0),
        calories: Number(data.calories || 0),
        protein: Number(data.protein || 0),
        carbohydrates: Number(data.carbohydrates || 0),
        fat: Number(data.fat || 0),
        fiber: Number(data.fiber || 0),
        sugar: Number(data.sugar || 0),
        sodium: Number(data.sodium || 0),
        healthScore: Number(data.healthScore || 7),
        confidence: data.confidence || 'medium',
        notes: data.notes || '',
        items,
      });
    } catch {
      setScanError('Connection failed while measuring your meal. Check your internet and try again.');
    } finally {
      setAnalyzing(false);
    }
  };

  const handleCapture = async () => {
    const video = videoRef.current;
    if (!video || !video.videoWidth || !video.videoHeight || analyzing) return;
    const maxDim = 1024;
    const scale = Math.min(1, maxDim / Math.max(video.videoWidth, video.videoHeight));
    const width = Math.max(1, Math.round(video.videoWidth * scale));
    const height = Math.max(1, Math.round(video.videoHeight * scale));
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(video, 0, 0, width, height);
    const dataUrl = canvas.toDataURL('image/jpeg', 0.85);
    const base64 = dataUrl.replace(/^data:image\/jpeg;base64,/, '');
    await analyzeBase64(base64, dataUrl);
  };

  const handleGalleryFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = '';
    try {
      const {dataUrl, base64} = await fileToCompressedJpeg(file);
      await analyzeBase64(base64, dataUrl);
    } catch (err) {
      setScanError(err instanceof Error ? err.message : 'Could not open that photo.');
    }
  };

  const handleRetake = () => {
    setCapturedUrl(null);
    setResult(null);
    setScanError('');
    setGlobalScale(1);
  };

  const adjustItem = (id: string, delta: number) => {
    setResult(prev => {
      if (!prev) return prev;
      const items = prev.items.map(it => {
        if (it.id !== id) return it;
        const nextMult = Math.max(0.25, Math.min(5, Math.round((it.multiplier + delta) * 4) / 4));
        return {...it, multiplier: nextMult};
      });
      return {...prev, items};
    });
  };

  const removeItem = (id: string) => {
    setResult(prev => {
      if (!prev) return prev;
      return {...prev, items: prev.items.filter(it => it.id !== id)};
    });
  };

  const totals = useMemo(() => {
    if (!result) return null;
    if (result.items.length > 0) {
      const sum = result.items.reduce(
        (acc, it) => ({
          weight: acc.weight + it.weightGrams * it.multiplier,
          calories: acc.calories + it.calories * it.multiplier,
          protein: acc.protein + it.protein * it.multiplier,
          carbohydrates: acc.carbohydrates + it.carbohydrates * it.multiplier,
          fat: acc.fat + it.fat * it.multiplier,
          fiber: acc.fiber + it.fiber * it.multiplier,
        }),
        {weight: 0, calories: 0, protein: 0, carbohydrates: 0, fat: 0, fiber: 0}
      );
      const baseCal = Math.max(1, result.calories);
      const ratio = sum.calories / baseCal;
      return {
        weightGrams: Math.round(sum.weight * globalScale),
        calories: Math.round(sum.calories * globalScale),
        protein: Math.round(sum.protein * globalScale * 10) / 10,
        carbohydrates: Math.round(sum.carbohydrates * globalScale * 10) / 10,
        fat: Math.round(sum.fat * globalScale * 10) / 10,
        fiber: Math.round(sum.fiber * globalScale * 10) / 10,
        sugar: Math.round(result.sugar * ratio * globalScale * 10) / 10,
        sodium: Math.round(result.sodium * ratio * globalScale),
      };
    }
    return {
      weightGrams: Math.round(result.totalWeightGrams * globalScale),
      calories: Math.round(result.calories * globalScale),
      protein: Math.round(result.protein * globalScale * 10) / 10,
      carbohydrates: Math.round(result.carbohydrates * globalScale * 10) / 10,
      fat: Math.round(result.fat * globalScale * 10) / 10,
      fiber: Math.round(result.fiber * globalScale * 10) / 10,
      sugar: Math.round(result.sugar * globalScale * 10) / 10,
      sodium: Math.round(result.sodium * globalScale),
    };
  }, [result, globalScale]);

  const handleSave = () => {
    if (!result || !totals || totals.calories <= 0) return;
    const ok = onLogMeal({
      name: result.name.trim() || 'Scanned meal',
      category: result.category,
      servings: 1,
      servingUnit: totals.weightGrams > 0 ? `plate (~${totals.weightGrams}g)` : result.servingUnit || 'serving',
      calories: totals.calories,
      protein: totals.protein,
      carbohydrates: totals.carbohydrates,
      fat: totals.fat,
      fiber: totals.fiber,
      estimated: true,
      source: 'photo-estimate',
    });
    if (ok) onClose();
  };

  if (!open || typeof document === 'undefined') return null;

  return createPortal(
    <div
      className="fixed inset-0 h-dvh w-screen overflow-hidden z-[60] bg-[#0D110E] text-white flex flex-col"
      role="dialog"
      aria-modal="true"
      aria-label="Live AI Meal Scanner"
    >
      <input
        ref={galleryRef}
        type="file"
        accept="image/*"
        onChange={handleGalleryFile}
        className="hidden"
      />

      {/* Top Overlay Header */}
      <div className="pt-safe px-4 py-3 flex items-center justify-between gap-2 bg-[#0D110E]/90 border-b border-white/10 shrink-0 z-20">
        <div className="flex items-center gap-2 min-w-0">
          <span className="w-8 h-8 rounded-xl bg-volt text-ink flex items-center justify-center shrink-0">
            <Sparkles className="w-4 h-4" />
          </span>
          <div className="min-w-0">
            <p className="text-sm font-extrabold leading-tight truncate">Live Meal Scanner</p>
            <p className="text-[11px] text-white/60 truncate">Saves to {targetDateLabel}</p>
          </div>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          {!capturedUrl && torchSupported && (
            <button
              type="button"
              onClick={() => void toggleTorch()}
              aria-label={torchOn ? 'Turn flash off' : 'Turn flash on'}
              className="w-9 h-9 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center"
            >
              {torchOn ? <Zap className="w-4 h-4 text-volt" /> : <ZapOff className="w-4 h-4 text-white" />}
            </button>
          )}
          {!capturedUrl && cameraState === 'ready' && (
            <button
              type="button"
              onClick={() => setFacing(f => (f === 'environment' ? 'user' : 'environment'))}
              aria-label="Switch camera"
              className="w-9 h-9 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center"
            >
              <SwitchCamera className="w-4 h-4" />
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            aria-label="Close scanner"
            className="w-9 h-9 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
      </div>

      {/* Main Content Area: Live Camera OR Measurement Result */}
      {!result ? (
        <div className="flex-1 flex flex-col min-h-0 relative overflow-hidden">
          <div className="flex-1 relative bg-black flex items-center justify-center overflow-hidden">
            {capturedUrl ? (
              <img src={capturedUrl} alt="Captured meal frame" className="w-full h-full object-contain" />
            ) : (
              <video
                ref={videoRef}
                playsInline
                muted
                autoPlay
                className={`w-full h-full object-cover ${cameraState === 'ready' ? 'opacity-100' : 'opacity-0'}`}
              />
            )}

            {/* Targeting Frame Corners */}
            {cameraState === 'ready' && !capturedUrl && (
              <div className="pointer-events-none absolute inset-0 flex items-center justify-center p-6">
                <div className="w-[min(70vw,280px)] max-h-[65%] aspect-square relative">
                  <span className="absolute top-0 left-0 w-9 h-9 border-t-4 border-l-4 border-volt rounded-tl-2xl" />
                  <span className="absolute top-0 right-0 w-9 h-9 border-t-4 border-r-4 border-volt rounded-tr-2xl" />
                  <span className="absolute bottom-0 left-0 w-9 h-9 border-b-4 border-l-4 border-volt rounded-bl-2xl" />
                  <span className="absolute bottom-0 right-0 w-9 h-9 border-b-4 border-r-4 border-volt rounded-br-2xl" />
                  <p className="absolute -bottom-7 left-0 right-0 text-center text-xs font-semibold text-white/85 drop-shadow">
                    Center your entire plate in frame
                  </p>
                </div>
              </div>
            )}

            {/* Starting / Error States */}
            {!capturedUrl && cameraState === 'starting' && (
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 text-white/75">
                <Loader2 className="w-7 h-7 animate-spin text-volt" />
                <p className="text-xs font-medium">Starting camera…</p>
              </div>
            )}

            {!capturedUrl && cameraState === 'error' && (
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-4 p-6 text-center max-w-sm mx-auto">
                <div className="w-14 h-14 rounded-2xl bg-white/10 flex items-center justify-center">
                  <Camera className="w-7 h-7 text-volt" />
                </div>
                <p className="text-sm font-semibold text-white leading-relaxed">{cameraError}</p>
                <div className="flex items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => void startCamera(facing)}
                    className="h-10 px-4 rounded-xl bg-white/15 hover:bg-white/25 text-xs font-bold inline-flex items-center gap-1.5"
                  >
                    <RefreshCw className="w-3.5 h-3.5" /> Retry camera
                  </button>
                  <button
                    type="button"
                    onClick={() => galleryRef.current?.click()}
                    className="h-10 px-4 rounded-xl bg-volt text-ink text-xs font-extrabold inline-flex items-center gap-1.5"
                  >
                    <ImagePlus className="w-4 h-4" /> Upload photo
                  </button>
                </div>
              </div>
            )}

            {/* Analyzing Overlay */}
            {analyzing && (
              <div className="absolute inset-0 bg-black/60 backdrop-blur-[2px] flex flex-col items-center justify-center gap-3 p-6 text-center">
                <div className="w-16 h-16 rounded-full bg-volt/20 border-2 border-volt flex items-center justify-center animate-pulse">
                  <Loader2 className="w-8 h-8 animate-spin text-volt" />
                </div>
                <p className="font-display text-lg font-extrabold text-volt">Measuring every item…</p>
                <p className="text-xs text-white/75 max-w-xs">
                  Estimating portion weights, calories, protein, carbs, fat, fiber, sugar &amp; sodium with AI.
                </p>
              </div>
            )}

            {/* Scan Error Overlay */}
            {scanError && !analyzing && (
              <div className="absolute inset-x-4 bottom-4 rounded-2xl bg-[#2B1712]/95 border border-coral/50 p-4 space-y-3 text-left">
                <p className="text-xs font-semibold text-white leading-snug">{scanError}</p>
                <button
                  type="button"
                  onClick={handleRetake}
                  className="h-9 px-4 rounded-xl bg-volt text-ink text-xs font-extrabold inline-flex items-center gap-1.5"
                >
                  <RotateCcw className="w-3.5 h-3.5" /> Retake shot
                </button>
              </div>
            )}
          </div>

          {/* Bottom Shutter Bar */}
          <div className="bg-[#0D110E] border-t border-white/10 px-4 pt-3 pb-[max(1rem,env(safe-area-inset-bottom,0px))] space-y-2.5 shrink-0">
            <input
              type="text"
              value={note}
              onChange={e => setNote(e.target.value)}
              placeholder="Optional hint (e.g. cooked in butter, half rice, 2 eggs)"
              disabled={analyzing}
              className="w-full h-10 rounded-xl bg-white/10 border border-white/15 px-3.5 text-xs text-white placeholder:text-white/50 focus:outline-none focus:border-volt"
            />
            <div className="flex items-center justify-around gap-4">
              <button
                type="button"
                onClick={() => galleryRef.current?.click()}
                disabled={analyzing}
                className="w-12 h-12 rounded-2xl bg-white/10 hover:bg-white/20 flex flex-col items-center justify-center gap-0.5 text-[10px] font-semibold disabled:opacity-50"
              >
                <ImagePlus className="w-5 h-5" />
                <span>Photo</span>
              </button>

              <button
                type="button"
                onClick={() => void handleCapture()}
                disabled={cameraState !== 'ready' || analyzing}
                aria-label="Capture and measure meal"
                className="w-[72px] h-[72px] rounded-full border-4 border-white p-1.5 flex items-center justify-center active:scale-95 transition-transform disabled:opacity-40"
              >
                <span className="w-full h-full rounded-full bg-volt flex items-center justify-center">
                  <Camera className="w-6 h-6 text-ink" />
                </span>
              </button>

              <button
                type="button"
                onClick={capturedUrl ? handleRetake : onClose}
                className="w-12 h-12 rounded-2xl bg-white/10 hover:bg-white/20 flex flex-col items-center justify-center gap-0.5 text-[10px] font-semibold"
              >
                {capturedUrl ? <RotateCcw className="w-5 h-5" /> : <X className="w-5 h-5" />}
                <span>{capturedUrl ? 'Retake' : 'Cancel'}</span>
              </button>
            </div>
          </div>
        </div>
      ) : (
        /* AI Measurement Breakdown Sheet */
        <div className="flex-1 min-h-0 flex flex-col bg-canvas text-ink">
          <div className="flex-1 min-h-0 overflow-y-auto">
            {capturedUrl && (
              <div className="relative h-44 bg-ink overflow-hidden shrink-0">
              <img src={capturedUrl} alt={result.name} className="w-full h-full object-cover opacity-90" />
              <div className="absolute inset-0 bg-gradient-to-t from-[#141916]/90 via-transparent to-black/25" />
              <div className="absolute top-3 left-3 flex flex-wrap gap-1.5">
                <span className="px-2.5 py-1 rounded-lg bg-volt text-ink text-[11px] font-extrabold capitalize">
                  {result.confidence} confidence
                </span>
                <span className="px-2.5 py-1 rounded-lg bg-ink/80 text-white text-[11px] font-bold">
                  Balance {result.healthScore}/10
                </span>
              </div>
              {totals && totals.weightGrams > 0 && (
                <span className="absolute bottom-3 right-3 px-2.5 py-1 rounded-lg bg-ink/85 text-volt font-mono text-xs font-bold tabular-nums">
                  ~{totals.weightGrams} g total
                </span>
              )}
              <button
                type="button"
                onClick={handleRetake}
                className="absolute bottom-3 left-3 h-8 px-3 rounded-lg bg-white/90 text-ink text-xs font-bold inline-flex items-center gap-1.5"
              >
                <RotateCcw className="w-3.5 h-3.5" /> Retake
              </button>
              </div>
            )}

          <div className="max-w-[600px] mx-auto p-4 sm:p-5 space-y-4 pb-6">
            {/* Editable Name & Category */}
            <div className="rounded-2xl bg-surface border border-line p-4 space-y-3">
              <input
                type="text"
                value={result.name}
                onChange={e => setResult(r => (r ? {...r, name: e.target.value} : r))}
                aria-label="Meal name"
                className="w-full h-11 rounded-xl bg-canvas border border-line px-3.5 font-display text-base font-extrabold text-ink"
              />
              <div className="flex flex-wrap gap-1.5">
                {MEAL_CATEGORIES.map(c => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => setResult(r => (r ? {...r, category: c.id} : r))}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors ${
                      result.category === c.id ? 'bg-ink text-volt' : 'bg-canvas text-ink-muted'
                    }`}
                  >
                    {c.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Big Macro Readout */}
            {totals && (
              <div className="rounded-2xl bg-ink text-white p-4 space-y-4">
                <div className="flex items-end justify-between gap-3">
                  <div>
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-white/60">Estimated energy</p>
                    <p className="font-display text-4xl font-extrabold text-volt tabular-nums leading-none mt-1">
                      {totals.calories.toLocaleString()}
                      <span className="text-base font-bold text-white/75 ml-1.5">kcal</span>
                    </p>
                  </div>
                  {totals.weightGrams > 0 && (
                    <div className="text-right">
                      <p className="text-[11px] text-white/60">Plate weight</p>
                      <p className="font-mono text-lg font-bold tabular-nums">{totals.weightGrams} g</p>
                    </div>
                  )}
                </div>

                <div className="grid grid-cols-4 gap-2">
                  {[
                    {label: 'Protein', val: `${totals.protein}g`, color: 'text-emerald'},
                    {label: 'Carbs', val: `${totals.carbohydrates}g`, color: 'text-[#73A3FF]'},
                    {label: 'Fat', val: `${totals.fat}g`, color: 'text-[#B59DFF]'},
                    {label: 'Fiber', val: `${totals.fiber}g`, color: 'text-volt'},
                  ].map(m => (
                    <div key={m.label} className="rounded-xl bg-white/10 p-2.5 text-center">
                      <p className="text-[10px] text-white/65 font-semibold">{m.label}</p>
                      <p className={`font-mono text-sm font-extrabold tabular-nums mt-0.5 ${m.color}`}>{m.val}</p>
                    </div>
                  ))}
                </div>

                {(totals.sugar > 0 || totals.sodium > 0) && (
                  <div className="flex items-center justify-between text-xs text-white/75 pt-2 border-t border-white/10 font-mono tabular-nums">
                    <span>Sugar: {totals.sugar} g</span>
                    <span>Sodium: {totals.sodium.toLocaleString()} mg</span>
                  </div>
                )}
              </div>
            )}

            {/* Global Portion Multiplier */}
            <div className="rounded-2xl bg-surface border border-line p-4 space-y-2">
              <p className="text-xs font-bold text-ink">Adjust overall portion size</p>
              <div className="grid grid-cols-6 gap-1.5">
                {PORTION_PRESETS.map(mult => (
                  <button
                    key={mult}
                    type="button"
                    onClick={() => setGlobalScale(mult)}
                    className={`h-9 rounded-xl font-mono text-xs font-bold tabular-nums transition-colors ${
                      globalScale === mult ? 'bg-ink text-volt' : 'bg-canvas border border-line text-ink-muted'
                    }`}
                  >
                    {mult}×
                  </button>
                ))}
              </div>
            </div>

            {/* Itemized Foods Breakdown */}
            {result.items.length > 0 && (
              <div className="rounded-2xl bg-surface border border-line p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <p className="text-xs font-bold text-ink">Detected items ({result.items.length})</p>
                  <p className="text-[11px] text-ink-subtle">Tap − / + to tune each item</p>
                </div>
                <div className="divide-y divide-line">
                  {result.items.map(item => {
                    const eff = item.multiplier * globalScale;
                    const w = Math.round(item.weightGrams * eff);
                    const kcal = Math.round(item.calories * eff);
                    return (
                      <div key={item.id} className="py-3 flex items-center justify-between gap-2">
                        <div className="min-w-0 flex-1">
                          <p className="text-sm font-bold text-ink truncate">{item.name}</p>
                          <p className="text-[11px] text-ink-subtle mt-0.5 tabular-nums">
                            {w > 0 ? `~${w} g · ` : ''}
                            {item.portionLabel}
                            {item.multiplier !== 1 ? ` (${item.multiplier}×)` : ''}
                          </p>
                          <p className="text-[11px] font-mono text-ink-muted tabular-nums mt-0.5">
                            {kcal} kcal · P {Math.round(item.protein * eff)}g · C {Math.round(item.carbohydrates * eff)}g · F {Math.round(item.fat * eff)}g
                          </p>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => adjustItem(item.id, -0.25)}
                            aria-label={`Decrease ${item.name}`}
                            className="w-7 h-7 rounded-lg bg-canvas border border-line flex items-center justify-center hover:bg-surface-muted"
                          >
                            <Minus className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => adjustItem(item.id, 0.25)}
                            aria-label={`Increase ${item.name}`}
                            className="w-7 h-7 rounded-lg bg-canvas border border-line flex items-center justify-center hover:bg-surface-muted"
                          >
                            <Plus className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => removeItem(item.id)}
                            aria-label={`Remove ${item.name}`}
                            className="w-7 h-7 rounded-lg text-ink-subtle hover:text-coral hover:bg-[#FFF3F0] flex items-center justify-center"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {result.notes && (
              <p className="text-xs text-ink-muted bg-surface border border-line rounded-xl p-3 leading-relaxed">
                {result.notes}
              </p>
            )}
          </div>
          </div>

          {/* Pinned Save Footer */}
          <div className="shrink-0 bg-surface border-t border-line px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom,0px))]">
            <div className="max-w-[600px] mx-auto flex items-center gap-2.5">
              <button
                type="button"
                onClick={handleRetake}
                className="h-12 px-4 rounded-xl bg-canvas border border-line text-sm font-bold text-ink shrink-0"
              >
                Retake
              </button>
              <button
                type="button"
                onClick={handleSave}
                disabled={!totals || totals.calories <= 0}
                className="flex-1 h-12 rounded-xl bg-volt hover:bg-volt-hover text-ink text-sm font-extrabold inline-flex items-center justify-center gap-2 disabled:opacity-50"
              >
                <Check className="w-4 h-4" />
                Log meal ({totals ? totals.calories.toLocaleString() : 0} kcal)
              </button>
            </div>
          </div>
        </div>
      )}
    </div>,
    document.body
  );
}
