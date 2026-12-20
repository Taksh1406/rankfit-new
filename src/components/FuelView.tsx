import React, {useEffect, useMemo, useRef, useState} from 'react';
import {Camera, Loader2, Pencil, Plus, ScanLine, Search, Sparkles, Trash2, Utensils} from 'lucide-react';
import type {MealCategory, MealEntry, NutritionDayType, NutritionGoalId, NutritionPeriod, RankFitState, TargetProfileKey} from '../types/rankfit';
import {
  addDays,
  aggregateNutritionDay,
  calculateMacroCalories,
  formatShortDate,
  getNutritionAnalytics,
  getNutritionLoggingProgress,
  getRecentFoodEntries,
  isMinorProfile,
  MEAL_CATEGORIES,
  mealPerServing,
  NUTRITION_GOALS,
  nutritionDayType,
  nutritionTargetsForDate,
} from '../utils/rankfitLogic';
import {InteractiveBarChart, ProgressRing} from './SvgCharts';
import {LiveMealScanner} from './LiveMealScanner';
import {aiFetch} from '../lib/aiFetch';

const BOWL_IMAGE = '/src/assets/images/rankfit_fuel_bowl_1797623419853.jpg';

const EMPTY_DRAFT = {
  name: '',
  category: 'lunch' as MealCategory,
  servings: '1',
  servingUnit: 'serving',
  calories: '',
  protein: '',
  carbohydrates: '',
  fat: '',
  fiber: '',
  estimated: false,
};

async function compressImageToJpeg(file: File, maxDim = 1024): Promise<{base64: string; mimeType: string}> {
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Could not read the selected image file.'));
    reader.readAsDataURL(file);
  });

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error('Could not decode the selected image.'));
    el.src = dataUrl;
  });

  const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
  const width = Math.max(1, Math.round(img.width * scale));
  const height = Math.max(1, Math.round(img.height * scale));
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Could not process image in this browser.');
  ctx.drawImage(img, 0, 0, width, height);
  const jpegUrl = canvas.toDataURL('image/jpeg', 0.82);
  return {base64: jpegUrl.replace(/^data:image\/jpeg;base64,/, ''), mimeType: 'image/jpeg'};
}

export function FuelView({
  state,
  currentDate,
  onAddMeal,
  onEditMeal,
  onDeleteMeal,
  onSetNutritionTargets,
  onSetNutritionGoal,
  onSetNutritionDayType,
  onShowToast,
}: {
  state: RankFitState;
  currentDate: string;
  onAddMeal: (input: Record<string, unknown>, date?: string) => boolean;
  onEditMeal: (id: string, input: Record<string, unknown>) => boolean;
  onDeleteMeal: (id: string) => void;
  onSetNutritionTargets: (profile: TargetProfileKey, values: Record<string, unknown>) => boolean;
  onSetNutritionGoal: (goal: NutritionGoalId) => void;
  onSetNutritionDayType: (date: string, type: NutritionDayType | null) => void;
  onShowToast: (msg: string, tone?: 'neutral' | 'success' | 'celebration' | 'error') => void;
}) {
  const [selectedDate, setSelectedDate] = useState(currentDate);
  const [draft, setDraft] = useState({...EMPTY_DRAFT});
  const [editingId, setEditingId] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [showTargets, setShowTargets] = useState(false);
  const [targetProfile, setTargetProfile] = useState<TargetProfileKey>('default');
  const [targetDraft, setTargetDraft] = useState({...state.nutritionTargets.default});
  const [analyticsPeriod, setAnalyticsPeriod] = useState<NutritionPeriod>('7d');
  const [photoPreview, setPhotoPreview] = useState<string | null>(null);
  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [photoNote, setPhotoNote] = useState('');
  const [photoBusy, setPhotoBusy] = useState(false);
  const [photoAnalysisStatus, setPhotoAnalysisStatus] = useState<{text: string; isError?: boolean} | null>(null);
  const [bowlImgFailed, setBowlImgFailed] = useState(false);
  const [scannerOpen, setScannerOpen] = useState(false);
  const fileRef = useRef<HTMLInputElement | null>(null);
  const prevCurrentDateRef = useRef(currentDate);

  // Advance selectedDate seamlessly across midnight when the user was viewing "today"
  useEffect(() => {
    const prevToday = prevCurrentDateRef.current;
    if (prevToday !== currentDate) {
      setSelectedDate(cur => (cur === prevToday ? currentDate : cur));
      prevCurrentDateRef.current = currentDate;
    }
  }, [currentDate]);

  // FIX: Keep targetDraft synced whenever profile or saved targets change externally
  useEffect(() => {
    setTargetDraft({...state.nutritionTargets[targetProfile]});
  }, [targetProfile, state.nutritionTargets]);

  useEffect(() => () => {
    if (photoPreview) URL.revokeObjectURL(photoPreview);
  }, [photoPreview]);

  const dateChoices = useMemo(
    () => Array.from({length: 7}, (_, i) => addDays(currentDate, i - 6)).reverse(),
    [currentDate]
  );

  const summary = useMemo(() => aggregateNutritionDay(state.meals, selectedDate), [state.meals, selectedDate]);
  const dayType = nutritionDayType(selectedDate, state.schedule, state.nutritionDayOverrides);
  const activeTargets = nutritionTargetsForDate(
    state.nutritionTargets,
    selectedDate,
    state.schedule,
    state.nutritionDayOverrides
  ).targets;
  const mealsForDate = useMemo(
    () => state.meals.filter(m => m.d === selectedDate).reverse(),
    [state.meals, selectedDate]
  );
  const previousFoods = useMemo(() => getRecentFoodEntries(state.meals, search, 5), [state.meals, search]);
  const analytics = useMemo(
    () =>
      getNutritionAnalytics(
        state.meals,
        analyticsPeriod,
        currentDate,
        state.schedule,
        state.nutritionDayOverrides,
        state.nutritionTargets,
        state.xpEvents
      ),
    [state.meals, analyticsPeriod, currentDate, state.schedule, state.nutritionDayOverrides, state.nutritionTargets, state.xpEvents]
  );
  const loggingProgress = useMemo(() => getNutritionLoggingProgress(state.meals, selectedDate), [state.meals, selectedDate]);
  const isMinor = isMinorProfile(state.p);

  const targetMacroEnergy = calculateMacroCalories(
    Number(targetDraft.protein),
    Number(targetDraft.carbohydrates),
    Number(targetDraft.fat)
  );

  const handleSaveMeal = (e: React.FormEvent) => {
    e.preventDefault();
    const ok = editingId
      ? onEditMeal(editingId, draft)
      : onAddMeal(draft, selectedDate); // FIX: Save to selectedDate instead of forcing today!
    if (ok) {
      setEditingId(null);
      setDraft({...EMPTY_DRAFT});
      setSearch('');
    }
  };

  const beginEdit = (meal: MealEntry) => {
    const per = mealPerServing(meal);
    setEditingId(meal.id);
    setDraft({
      name: meal.name,
      category: meal.category || 'snack',
      servings: String(meal.servingQuantity || 1),
      servingUnit: meal.servingUnit || 'serving',
      calories: String(Math.round(per.calories * 10) / 10),
      protein: per.protein === undefined ? '' : String(Math.round(per.protein * 10) / 10),
      carbohydrates: per.carbohydrates === undefined ? '' : String(Math.round(per.carbohydrates * 10) / 10),
      fat: per.fat === undefined ? '' : String(Math.round(per.fat * 10) / 10),
      fiber: per.fiber === undefined ? '' : String(Math.round(per.fiber * 10) / 10),
      estimated: Boolean(meal.estimated),
    });
  };

  const handlePhotoChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (photoPreview) URL.revokeObjectURL(photoPreview);
    setPhotoPreview(URL.createObjectURL(file));
    setPhotoFile(file);
    setPhotoAnalysisStatus(null);
    setDraft(d => ({...d, estimated: true, name: d.name || file.name.replace(/\.[^.]+$/, '').replace(/[-_]/g, ' ')}));
  };

  const handleAnalyzePhoto = async () => {
    if (!photoFile) return;
    setPhotoBusy(true);
    setPhotoAnalysisStatus(null);
    try {
      const {base64, mimeType} = await compressImageToJpeg(photoFile);
      const res = await aiFetch('/api/ai/analyze-meal-photo', {
        imageBase64: base64,
        mimeType,
        note: photoNote.trim(),
      });
      const data = (await res.json().catch(() => ({}))) as {
        name?: string;
        category?: MealCategory;
        servingQuantity?: number;
        servingUnit?: string;
        calories?: number;
        protein?: number;
        carbohydrates?: number;
        fat?: number;
        fiber?: number;
        confidence?: string;
        notes?: string;
        error?: string;
      };
      if (!res.ok) {
        const msg = data.error || 'Could not analyze that meal photo right now.';
        setPhotoAnalysisStatus({text: msg, isError: true});
        onShowToast(msg, 'error');
        return;
      }
      setDraft({
        name: data.name || draft.name || 'Estimated meal',
        category: data.category || draft.category,
        servings: String(data.servingQuantity || 1),
        servingUnit: data.servingUnit || 'serving',
        calories: String(Math.round(data.calories || 0)),
        protein: data.protein !== undefined ? String(Math.round(data.protein * 10) / 10) : '',
        carbohydrates: data.carbohydrates !== undefined ? String(Math.round(data.carbohydrates * 10) / 10) : '',
        fat: data.fat !== undefined ? String(Math.round(data.fat * 10) / 10) : '',
        fiber: data.fiber !== undefined ? String(Math.round(data.fiber * 10) / 10) : '',
        estimated: true,
      });
      const summaryNote = [
        data.confidence ? `${data.confidence} confidence` : null,
        data.notes || 'Review and tweak before saving.',
      ]
        .filter(Boolean)
        .join(' · ');
      setPhotoAnalysisStatus({text: summaryNote});
      onShowToast('Estimated macros filled in — review before saving.', 'success');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Could not analyze that photo.';
      setPhotoAnalysisStatus({text: msg, isError: true});
      onShowToast(msg, 'error');
    } finally {
      setPhotoBusy(false);
    }
  };

  return (
    <div className="space-y-6 animate-rf-view">
      {/* Header + Date Scroller */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-ink-subtle">Nutrition &amp; energy</p>
          <h1 className="text-3xl font-extrabold text-ink tracking-tight mt-1">
            {selectedDate === currentDate ? 'Fuel today' : formatShortDate(selectedDate)}
          </h1>
          <p className="text-xs text-ink-muted mt-1 max-w-xl">
            {isMinor
              ? 'Food gives your growing body energy for learning, sport, and recovery.'
              : 'Editable starting targets — blank macros stay unknown rather than counting as zero.'}
          </p>
        </div>

        <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
          {dateChoices.map(d => {
            const active = selectedDate === d;
            return (
              <button
                key={d}
                type="button"
                onClick={() => {
                  setSelectedDate(d);
                  setEditingId(null);
                }}
                className={`px-3 py-2 rounded-xl text-xs font-semibold transition-all whitespace-nowrap shrink-0 tabular-nums ${
                  active ? 'bg-ink text-volt' : 'bg-surface border border-line text-ink-muted hover:text-ink'
                }`}
              >
                {d === currentDate ? 'Today' : formatShortDate(d)}
              </button>
            );
          })}
        </div>
      </div>

      {/* Top Visual Summary */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        <div className="lg:col-span-8 rounded-2xl bg-surface border border-line p-5 sm:p-6 flex flex-col justify-between gap-5">
          <div className="flex flex-col sm:flex-row sm:items-center gap-6">
            <ProgressRing
              value={summary.calories ?? 0}
              max={activeTargets.calories}
              size={122}
              strokeWidth={11}
              color="var(--rf-ring-workout, #E8542F)"
            >
              <span className="font-display text-2xl font-extrabold text-ink tabular-nums leading-none">
                {summary.calories === null ? '—' : Math.round(summary.calories).toLocaleString()}
              </span>
              <span className="text-[11px] text-ink-subtle tabular-nums">
                / {Math.round(activeTargets.calories).toLocaleString()}
              </span>
            </ProgressRing>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 flex-1">
              {[
                {label: 'Protein', key: 'protein' as const, color: 'var(--rf-ring-fuel, #128F5B)'},
                {label: 'Carbs', key: 'carbohydrates' as const, color: 'var(--rf-ring-steps, #2764DF)'},
                {label: 'Fat', key: 'fat' as const, color: 'var(--rf-chart-purple, #7353E8)'},
                {label: 'Fiber', key: 'fiber' as const, color: 'var(--rf-chart-bar, #141916)'},
              ].map(({label, key, color}) => {
                const n = summary.nutrients[key];
                const pct = n.value !== null ? Math.min(100, (n.value / activeTargets[key]) * 100) : 0;
                return (
                  <div key={key} className="space-y-1.5">
                    <p className="text-xs text-ink-subtle">{label}</p>
                    <p className="font-display text-xl font-extrabold text-ink tabular-nums leading-tight">
                      {n.value === null ? '—' : `${Math.round(n.value)}g`}
                    </p>
                    <div className="h-2 rounded-full bg-canvas overflow-hidden">
                      <div className="h-full rounded-full transition-all duration-300" style={{width: `${pct}%`, backgroundColor: color}} />
                    </div>
                    <p className="text-[11px] text-ink-subtle tabular-nums">
                      {n.value === null ? 'Not entered' : `${n.knownMeals}/${n.totalMeals} · ${activeTargets[key]}g`}
                    </p>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="pt-4 border-t border-line flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs text-ink-subtle mr-1">Day type:</span>
              {[
                {id: null, label: 'Auto'},
                {id: 'training' as const, label: 'Training'},
                {id: 'rest' as const, label: 'Rest'},
              ].map(opt => {
                const active = (state.nutritionDayOverrides[selectedDate] || null) === opt.id;
                return (
                  <button
                    key={opt.label}
                    type="button"
                    onClick={() => onSetNutritionDayType(selectedDate, opt.id)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                      active ? 'bg-ink text-volt' : 'bg-canvas text-ink-muted hover:text-ink'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
              {dayType && (
                <span className="text-xs text-ink-subtle ml-1">Active: {dayType}</span>
              )}
            </div>

            <button
              type="button"
              onClick={() => setShowTargets(v => !v)}
              className="text-xs font-semibold text-ink hover:underline"
            >
              {showTargets ? 'Hide targets' : 'Edit nutrition targets'}
            </button>
          </div>
        </div>

        <div className="lg:col-span-4 rounded-2xl overflow-hidden bg-ink text-white relative min-h-[180px] flex flex-col justify-end p-5">
          {!bowlImgFailed && (
            <img
              src={BOWL_IMAGE}
              alt="Fresh athlete grain bowl with grilled chicken, avocado, and sweet potato"
              referrerPolicy="no-referrer"
              onError={() => setBowlImgFailed(true)}
              className="absolute inset-0 w-full h-full object-cover opacity-80"
            />
          )}
          <div className="absolute inset-0 bg-gradient-to-t from-[#101512]/90 via-[#101512]/40 to-transparent" />
          <div className="relative z-10">
            <p className="text-xs text-volt font-semibold">Logging rewards</p>
            <p className="font-display text-xl font-bold mt-0.5 tabular-nums">
              {loggingProgress.loggedDays}/7 days this week
            </p>
            <p className="text-xs text-white/75 mt-1">
              {loggingProgress.mainMeals.filter(m => m.complete).length}/3 main meals {selectedDate === currentDate ? 'today' : `on ${formatShortDate(selectedDate)}`}
            </p>
          </div>
        </div>
      </div>

      {/* Editable Targets Panel */}
      {showTargets && (
        <section className="rounded-2xl bg-surface border border-line p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-1.5 bg-canvas p-1 rounded-xl">
              {(['default', 'training', 'rest'] as const).map(profile => (
                <button
                  key={profile}
                  type="button"
                  onClick={() => setTargetProfile(profile)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold capitalize transition-colors ${
                    targetProfile === profile ? 'bg-surface text-ink shadow-xs' : 'text-ink-subtle hover:text-ink'
                  }`}
                >
                  {profile}
                </button>
              ))}
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              {NUTRITION_GOALS.map(g => (
                <button
                  key={g.id}
                  type="button"
                  onClick={() => onSetNutritionGoal(g.id)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                    state.nutritionGoal === g.id ? 'bg-volt text-ink' : 'bg-canvas text-ink-muted hover:text-ink'
                  }`}
                >
                  {g.label}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
            {([
              ['calories', 'Calories (kcal)'],
              ['protein', 'Protein (g)'],
              ['carbohydrates', 'Carbs (g)'],
              ['fat', 'Fat (g)'],
              ['fiber', 'Fiber (g)'],
            ] as const).map(([field, label]) => (
              <div key={field}>
                <label className="block text-xs text-ink-muted mb-1">{label}</label>
                <input
                  type="number"
                  min="1"
                  step="any"
                  value={targetDraft[field]}
                  onChange={e => setTargetDraft(cur => ({...cur, [field]: Number(e.target.value)}))}
                  className="w-full h-10 rounded-xl bg-canvas border border-line px-3 font-mono text-sm tabular-nums"
                />
              </div>
            ))}
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-xs text-ink-subtle">
              {targetMacroEnergy === null
                ? 'Enter all three macros to compare implied energy.'
                : `Implied macro energy: ~${Math.round(targetMacroEnergy).toLocaleString()} kcal (4/4/9 rule).`}
            </p>
            <button
              type="button"
              onClick={() => onSetNutritionTargets(targetProfile, targetDraft as unknown as Record<string, unknown>)}
              className="h-10 px-4 rounded-xl bg-ink text-volt text-xs font-bold"
            >
              Save {targetProfile} targets
            </button>
          </div>
        </section>
      )}

      {/* Meal Form + Meal History */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <form onSubmit={handleSaveMeal} className="lg:col-span-6 rounded-2xl bg-surface border border-line p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-bold text-ink">
                {editingId ? 'Edit meal' : `Log meal · ${selectedDate === currentDate ? 'Today' : formatShortDate(selectedDate)}`}
              </h2>
              <p className="text-xs text-ink-subtle mt-0.5">Saves directly to the selected date.</p>
            </div>
            <input
              ref={fileRef}
              type="file"
              accept="image/*"
              onChange={handlePhotoChange}
              className="hidden"
            />
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => setScannerOpen(true)}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-volt hover:bg-volt-hover text-xs font-extrabold text-ink transition-colors whitespace-nowrap shrink-0"
              >
                <ScanLine className="w-3.5 h-3.5" /> Scan meal
              </button>
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-canvas text-xs font-semibold text-ink hover:bg-surface-muted transition-colors whitespace-nowrap shrink-0"
              >
                <Camera className="w-3.5 h-3.5" /> Photo
              </button>
            </div>
          </div>

          {photoPreview && (
            <div className="space-y-2.5 rounded-xl border border-line bg-canvas p-2.5">
              <div className="relative rounded-lg overflow-hidden h-36 bg-surface">
                <img src={photoPreview} alt="Selected meal preview" className="w-full h-full object-cover" />
                <button
                  type="button"
                  onClick={() => {
                    URL.revokeObjectURL(photoPreview);
                    setPhotoPreview(null);
                    setPhotoFile(null);
                    setPhotoNote('');
                    setPhotoAnalysisStatus(null);
                    if (fileRef.current) fileRef.current.value = '';
                  }}
                  className="absolute top-2 right-2 px-2.5 py-1 rounded-lg bg-ink/80 text-white text-xs font-semibold"
                >
                  Remove
                </button>
              </div>
              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  type="text"
                  value={photoNote}
                  onChange={e => setPhotoNote(e.target.value)}
                  placeholder="Optional note (e.g. half portion, olive oil)"
                  disabled={photoBusy}
                  className="flex-1 h-9 rounded-lg bg-surface border border-line px-3 text-xs text-ink"
                />
                <button
                  type="button"
                  onClick={() => void handleAnalyzePhoto()}
                  disabled={photoBusy}
                  className="h-9 px-3.5 rounded-lg bg-ink text-volt text-xs font-bold inline-flex items-center justify-center gap-1.5 hover:bg-ink/90 disabled:opacity-60 whitespace-nowrap shrink-0"
                >
                  {photoBusy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
                  {photoBusy ? 'Analyzing…' : 'Estimate macros with AI'}
                </button>
              </div>
              {photoAnalysisStatus && (
                <p className={`text-xs ${photoAnalysisStatus.isError ? 'text-coral' : 'text-ink-muted'}`}>
                  {photoAnalysisStatus.text}
                </p>
              )}
            </div>
          )}

          {/* Previous food search */}
          <div className="relative">
            <Search className="w-4 h-4 text-ink-subtle absolute left-3 top-3" />
            <input
              type="text"
              value={search}
              onChange={e => setSearch(e.target.value)}
              placeholder="Search your previously logged foods"
              className="w-full h-10 rounded-xl bg-canvas border border-line pl-9 pr-3 text-sm"
            />
            {search.trim() && previousFoods.length > 0 && (
              <div className="mt-1 rounded-xl border border-line bg-surface divide-y divide-line overflow-hidden">
                {previousFoods.map(food => (
                  <button
                    key={food.id}
                    type="button"
                    onClick={() => {
                      setDraft({
                        name: food.name,
                        category: food.category || 'snack',
                        servings: '1',
                        servingUnit: food.servingUnit || 'serving',
                        calories: String(Math.round(food.perServing.calories)),
                        protein: food.perServing.protein === undefined ? '' : String(Math.round(food.perServing.protein)),
                        carbohydrates: food.perServing.carbohydrates === undefined ? '' : String(Math.round(food.perServing.carbohydrates)),
                        fat: food.perServing.fat === undefined ? '' : String(Math.round(food.perServing.fat)),
                        fiber: food.perServing.fiber === undefined ? '' : String(Math.round(food.perServing.fiber)),
                        estimated: Boolean(food.estimated),
                      });
                      setSearch('');
                    }}
                    className="w-full px-3 py-2 flex items-center justify-between text-left hover:bg-canvas"
                  >
                    <span className="text-sm font-medium text-ink">{food.name}</span>
                    <span className="font-mono text-xs text-ink-subtle tabular-nums">{Math.round(food.perServing.calories)} kcal</span>
                  </button>
                ))}
              </div>
            )}
          </div>

          <input
            type="text"
            value={draft.name}
            onChange={e => setDraft(d => ({...d, name: e.target.value}))}
            placeholder="Food name"
            aria-label="Food name"
            className="w-full h-11 rounded-xl bg-canvas border border-line px-3.5 text-sm font-medium"
          />

          <div className="flex flex-wrap gap-1.5">
            {MEAL_CATEGORIES.map(c => (
              <button
                key={c.id}
                type="button"
                onClick={() => setDraft(d => ({...d, category: c.id}))}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                  draft.category === c.id ? 'bg-ink text-volt' : 'bg-canvas text-ink-muted hover:text-ink'
                }`}
              >
                {c.label}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs text-ink-muted mb-1">Servings</label>
              <input
                type="number"
                step="0.25"
                min="0.1"
                value={draft.servings}
                onChange={e => setDraft(d => ({...d, servings: e.target.value}))}
                className="w-full h-10 rounded-xl bg-canvas border border-line px-3 font-mono text-sm tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs text-ink-muted mb-1">Unit</label>
              <input
                type="text"
                value={draft.servingUnit}
                onChange={e => setDraft(d => ({...d, servingUnit: e.target.value}))}
                className="w-full h-10 rounded-xl bg-canvas border border-line px-3 text-sm"
              />
            </div>
            <div className="col-span-2 sm:col-span-1">
              <label className="block text-xs text-ink-muted mb-1">Calories</label>
              <input
                type="number"
                min="1"
                step="any"
                value={draft.calories}
                onChange={e => setDraft(d => ({...d, calories: e.target.value}))}
                placeholder="kcal"
                className="w-full h-10 rounded-xl bg-canvas border border-line px-3 font-mono text-sm tabular-nums"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {([
              ['protein', 'Protein (g)'],
              ['carbohydrates', 'Carbs (g)'],
              ['fat', 'Fat (g)'],
              ['fiber', 'Fiber (g)'],
            ] as const).map(([field, label]) => (
              <div key={field}>
                <label className="block text-xs text-ink-muted mb-1">{label}</label>
                <input
                  type="number"
                  min="0"
                  step="any"
                  value={draft[field]}
                  onChange={e => setDraft(d => ({...d, [field]: e.target.value}))}
                  placeholder="—"
                  className="w-full h-10 rounded-xl bg-canvas border border-line px-3 font-mono text-sm tabular-nums"
                />
              </div>
            ))}
          </div>

          <label className="inline-flex items-center gap-2 text-xs text-ink-muted cursor-pointer">
            <input
              type="checkbox"
              checked={draft.estimated}
              onChange={e => setDraft(d => ({...d, estimated: e.target.checked}))}
              className="rounded border-line accent-ink"
            />
            Mark values as estimated
          </label>

          <div className="flex items-center gap-2">
            <button
              type="submit"
              className="flex-1 h-11 rounded-xl bg-volt text-ink text-sm font-bold inline-flex items-center justify-center gap-2 hover:bg-volt-hover transition-colors"
            >
              <Plus className="w-4 h-4" />
              {editingId ? 'Save changes' : 'Add meal'}
            </button>
            {editingId && (
              <button
                type="button"
                onClick={() => {
                  setEditingId(null);
                  setDraft({...EMPTY_DRAFT});
                }}
                className="h-11 px-4 rounded-xl bg-canvas text-ink text-sm font-semibold"
              >
                Cancel
              </button>
            )}
          </div>
        </form>

        {/* Meals for selected date */}
        <div className="lg:col-span-6 rounded-2xl bg-surface border border-line p-5">
          <div className="flex items-center justify-between mb-3">
            <div className="flex items-center gap-2">
              <Utensils className="w-4 h-4 text-ink" />
              <h2 className="text-base font-bold text-ink">
                {selectedDate === currentDate ? 'Today’s meals' : `Meals · ${formatShortDate(selectedDate)}`}
              </h2>
            </div>
            <span className="text-xs text-ink-subtle tabular-nums">{mealsForDate.length} logged</span>
          </div>

          {mealsForDate.length === 0 ? (
            <p className="text-sm text-ink-subtle py-10 text-center">
              No meals logged for this date yet. Missing logs are never counted as zero.
            </p>
          ) : (
            <div className="divide-y divide-line">
              {mealsForDate.map(meal => {
                const macros = [
                  meal.protein !== undefined ? `P ${Math.round(meal.protein)}g` : null,
                  meal.carbohydrates !== undefined ? `C ${Math.round(meal.carbohydrates)}g` : null,
                  meal.fat !== undefined ? `F ${Math.round(meal.fat)}g` : null,
                  meal.fiber !== undefined ? `Fib ${Math.round(meal.fiber)}g` : null,
                ].filter(Boolean);
                return (
                  <div key={meal.id} className="py-3.5 flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-ink">
                        {meal.name}
                        {meal.estimated && <span className="text-xs font-normal text-ink-subtle"> · est.</span>}
                      </p>
                      <p className="text-xs text-ink-subtle mt-0.5 capitalize">
                        {meal.category || 'snack'}
                        {meal.servingQuantity ? ` · ${meal.servingQuantity} ${meal.servingUnit || 'serving'}` : ''}
                      </p>
                      <p className="text-xs font-mono text-ink-muted mt-1 tabular-nums">
                        {macros.length ? macros.join(' · ') : 'Macros not entered'}
                      </p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className="font-mono text-sm font-bold text-ink tabular-nums mr-1">
                        {Math.round(meal.kcal)} kcal
                      </span>
                      <button
                        type="button"
                        onClick={() => beginEdit(meal)}
                        aria-label={`Edit ${meal.name}`}
                        className="p-2 rounded-lg text-ink-subtle hover:text-ink hover:bg-canvas transition-colors"
                      >
                        <Pencil className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteMeal(meal.id)}
                        aria-label={`Delete ${meal.name}`}
                        className="p-2 rounded-lg text-ink-subtle hover:text-coral hover:bg-[#FFF3F0] transition-colors"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Nutrition Analytics */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-xl font-bold text-ink">Nutrition analytics</h2>
            <p className="text-xs text-ink-subtle">Protein averages use all complete protein days independently of missing fats/carbs.</p>
          </div>
          <div className="flex items-center gap-1 bg-surface border border-line p-1 rounded-xl">
            {(['7d', '30d', '90d', 'all'] as const).map(p => (
              <button
                key={p}
                type="button"
                onClick={() => setAnalyticsPeriod(p)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                  analyticsPeriod === p ? 'bg-ink text-volt' : 'text-ink-muted hover:text-ink'
                }`}
              >
                {p === 'all' ? 'All' : p}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="rounded-2xl bg-surface border border-line p-4">
            <p className="text-xs text-ink-subtle">Logged days</p>
            <p className="font-display text-2xl font-extrabold text-ink mt-1 tabular-nums">
              {analytics.summary.loggedDays}/{analytics.summary.dateCount}
            </p>
          </div>
          <div className="rounded-2xl bg-surface border border-line p-4">
            <p className="text-xs text-ink-subtle">Avg calories</p>
            <p className="font-display text-2xl font-extrabold text-ink mt-1 tabular-nums">
              {analytics.summary.averageCalories === null ? '—' : `${Math.round(analytics.summary.averageCalories).toLocaleString()}`}
            </p>
          </div>
          <div className="rounded-2xl bg-surface border border-line p-4">
            <p className="text-xs text-ink-subtle">Avg protein</p>
            <p className="font-display text-2xl font-extrabold text-emerald mt-1 tabular-nums">
              {analytics.summary.avgProtein === null ? '—' : `${Math.round(analytics.summary.avgProtein)}g`}
            </p>
            <p className="text-[11px] text-ink-subtle mt-0.5 tabular-nums">{analytics.summary.proteinCompleteDays} complete days</p>
          </div>
          <div className="rounded-2xl bg-surface border border-line p-4">
            <p className="text-xs text-ink-subtle">Macro split</p>
            <p className="font-mono text-sm font-bold text-ink mt-2 tabular-nums">
              {analytics.summary.macroDistribution
                ? `P ${analytics.summary.macroDistribution.protein}% · C ${analytics.summary.macroDistribution.carbohydrates}% · F ${analytics.summary.macroDistribution.fat}%`
                : 'Log P/C/F'}
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <InteractiveBarChart
            title="Daily calories"
            subtitle="Average kcal per logged day"
            data={analytics.series.map(s => ({label: s.label, value: s.calories}))}
            unit="kcal"
            color="var(--rf-chart-bar, #141916)"
            accentColor="var(--rf-ring-workout, #E8542F)"
          />
          <InteractiveBarChart
            title="Protein trend"
            subtitle="Average grams per complete protein day"
            data={analytics.series.map(s => ({label: s.label, value: s.protein}))}
            unit="g"
            color="var(--rf-ring-fuel, #128F5B)"
            accentColor="var(--rf-chart-accent, #C8F135)"
          />
        </div>
      </section>

      <LiveMealScanner
        open={scannerOpen}
        targetDateLabel={selectedDate === currentDate ? 'Today' : formatShortDate(selectedDate)}
        onClose={() => setScannerOpen(false)}
        onLogMeal={payload => onAddMeal(payload, selectedDate)}
      />
    </div>
  );
}
