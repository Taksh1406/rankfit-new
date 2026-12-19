import React, {useMemo, useState} from 'react';
import {ActivityIndicator, ScrollView, StyleSheet, Text, TouchableOpacity, View} from 'react-native';
import {CameraView} from 'expo-camera';
import Chip from '../components/Chip';
import Field from '../components/Field';
import styles from '../constants/styles';
import {colors, radii, spacing, typography} from '../constants/theme';
import {
  aggregateNutritionDay,
  calculateMacroCalories,
  getRecentFoodEntries,
  mealPerServing,
  MEAL_CATEGORIES,
  NUTRITION_GOALS,
  nutritionDayType,
  nutritionProgress,
  nutritionTargetsForDate,
  normalizeMealInput,
} from '../utils/nutrition';
import {getNutritionLoggingProgress} from '../utils/nutritionRewards';

const EMPTY_DRAFT = Object.freeze({
  name: '',
  category: 'breakfast',
  servings: '1',
  servingUnit: 'serving',
  calories: '',
  protein: '',
  carbohydrates: '',
  fat: '',
  fiber: '',
  estimated: false,
  source: 'manual',
});

const formatAmount = value => Number.isFinite(value)
  ? Number(value.toFixed(1)).toLocaleString()
  : '—';

export default function FuelScreen({
  addMeal,
  busy,
  cam,
  cameraRef,
  currentDate,
  deleteMeal,
  editMeal,
  est,
  isMinor,
  meals,
  nutritionDayOverrides,
  nutritionGoal,
  nutritionTargets,
  permission,
  reqPerm,
  setCam,
  setEst,
  setNutritionDayType,
  setNutritionGoal,
  setNutritionTargets,
  schedule,
  setMsg,
  snap,
}) {
  const [draft, setDraft] = useState({...EMPTY_DRAFT});
  const [search, setSearch] = useState('');
  const [dateSelection, setDateSelection] = useState({date: currentDate, followsToday: true});
  const [editingIndex, setEditingIndex] = useState(null);
  const [pendingDeleteIndex, setPendingDeleteIndex] = useState(null);
  const [editingTargets, setEditingTargets] = useState(false);
  const [targetProfile, setTargetProfile] = useState('default');
  const [targetDraft, setTargetDraft] = useState({...nutritionTargets.default});
  const selectedDate = dateSelection.followsToday ? currentDate : dateSelection.date;
  const daySummary = useMemo(
    () => aggregateNutritionDay(meals, selectedDate),
    [meals, selectedDate]
  );
  const dayType = nutritionDayType(selectedDate, schedule, nutritionDayOverrides);
  const selectedTargets = nutritionTargetsForDate(
    nutritionTargets,
    selectedDate,
    schedule,
    nutritionDayOverrides
  );
  const targetValues = selectedTargets.targets;
  const targetMacroEnergy = ['protein', 'carbohydrates', 'fat'].every(field =>
    String(targetDraft[field] ?? '').trim() !== '' &&
    Number.isFinite(Number(targetDraft[field])) &&
    Number(targetDraft[field]) >= 0
  )
    ? calculateMacroCalories(
      Number(targetDraft.protein),
      Number(targetDraft.carbohydrates),
      Number(targetDraft.fat)
    )
    : null;
  const loggingProgress = getNutritionLoggingProgress(meals, selectedDate);
  const selectableDates = useMemo(() => [...new Set([
    currentDate,
    ...(Array.isArray(meals) ? meals.map(meal => meal.d) : []),
  ])].filter(date => /^\d{4}-\d{2}-\d{2}$/.test(date)).sort().reverse(), [meals, currentDate]);
  const selectedMeals = useMemo(() => (Array.isArray(meals) ? meals : [])
    .map((meal, index) => ({meal, index}))
    .filter(({meal}) => meal.d === selectedDate)
    .reverse(), [meals, selectedDate]);
  const previousFoods = useMemo(
    () => getRecentFoodEntries(meals, search, 5),
    [meals, search]
  );

  const updateDraft = (field, value) => setDraft(current => ({...current, [field]: value}));
  const chooseDate = date => setDateSelection({
    date,
    followsToday: date === currentDate,
  });
  const selectPreviousFood = food => {
    const values = food.perServing || {};
    setDraft({
      ...EMPTY_DRAFT,
      name: food.name,
      category: food.category || 'snack',
      servingUnit: food.servingUnit || 'serving',
      calories: String(values.calories ?? ''),
      protein: values.protein === undefined ? '' : String(values.protein),
      carbohydrates: values.carbohydrates === undefined ? '' : String(values.carbohydrates),
      fat: values.fat === undefined ? '' : String(values.fat),
      fiber: values.fiber === undefined ? '' : String(values.fiber),
      estimated: Boolean(food.estimated),
      source: food.source || 'previous-log',
    });
    setSearch(food.name);
  };
  const beginEdit = (index, meal) => {
    const values = mealPerServing(meal) || {};
    setDraft({
      ...EMPTY_DRAFT,
      name: meal.name,
      category: meal.category || 'snack',
      servings: String(meal.servingQuantity || 1),
      servingUnit: meal.servingUnit || 'serving',
      calories: String(values.calories ?? ''),
      protein: values.protein === undefined ? '' : String(values.protein),
      carbohydrates: values.carbohydrates === undefined ? '' : String(values.carbohydrates),
      fat: values.fat === undefined ? '' : String(values.fat),
      fiber: values.fiber === undefined ? '' : String(values.fiber),
      estimated: Boolean(meal.estimated),
      source: meal.source || 'manual',
    });
    setEditingIndex(index);
    setSearch('');
  };
  const cancelEdit = () => {
    setEditingIndex(null);
    setDraft({...EMPTY_DRAFT});
  };
  const saveMeal = () => {
    const validation = normalizeMealInput(draft);
    if (!validation.valid) {
      setMsg(validation.error);
      return;
    }
    const editedMeal = editingIndex === null ? null : meals[editingIndex];
    if (editingIndex !== null && !editedMeal) {
      setMsg('This meal is no longer available. Refresh the history and try again.');
      setEditingIndex(null);
      setDraft({...EMPTY_DRAFT});
      return;
    }
    const savedDate = editedMeal ? editedMeal.d : currentDate;
    const saved = editingIndex === null
      ? addMeal(draft)
      : editMeal(editingIndex, draft);
    if (!saved) {
      setMsg('The meal could not be saved. Check the values and try again.');
      return;
    }
    setMsg(editingIndex === null ? 'Meal added.' : 'Meal updated.');
    setEditingIndex(null);
    setDraft({...EMPTY_DRAFT});
    setSearch('');
    chooseDate(savedDate);
  };
  const saveTargetProfile = () => {
    if (!setNutritionTargets(targetProfile, targetDraft)) {
      setMsg('Enter finite targets greater than zero for calories and each nutrient.');
      return;
    }
    setMsg(`${targetProfile === 'default' ? 'Default' : targetProfile} nutrition targets saved.`);
  };
  const summaryValue = (field, unit, target) => {
    if (field === 'calories') {
      if (daySummary.calories === null) return {value: '—', detail: 'No meals logged'};
      const progress = nutritionProgress(daySummary.calories, target);
      return {
        value: `${formatAmount(daySummary.calories)} ${unit}`,
        detail: `${Math.round(progress.percentage)}% of target · ${formatAmount(progress.remaining)} ${unit} remaining`,
        percentage: progress.percentage,
      };
    }
    const nutrient = daySummary.nutrients[field];
    if (nutrient.value === null) return {value: '—', detail: 'Nutrition data not entered'};
    const progress = nutritionProgress(nutrient.value, target);
    return {
      value: `${formatAmount(nutrient.value)} ${unit}`,
      detail: `${nutrient.knownMeals}/${nutrient.totalMeals} meals with data · ${Math.round(progress.percentage)}% of target`,
      percentage: progress.percentage,
    };
  };
  const displayMacros = meal => {
    const values = [
      ['Protein', meal.protein],
      ['Carbs', meal.carbohydrates],
      ['Fat', meal.fat],
      ['Fiber', meal.fiber],
    ].filter(([, value]) => Number.isFinite(value));
    return values.length
      ? values.map(([label, value]) => `${label} ${formatAmount(value)} g`).join(' · ')
      : 'Macro information not entered';
  };

  return (
    <View>
      <View style={styles.sectionHeader}>
        <View>
          <Text style={styles.eyebrow}>NUTRITION</Text>
          <Text style={styles.sectionTitle}>{selectedDate === currentDate ? 'Fuel today' : 'Meal history'}</Text>
        </View>
        <View style={styles.calorieBadge}>
          <Text style={styles.calorieBadgeText}>{daySummary.calories === null ? '—' : formatAmount(daySummary.calories)} kcal</Text>
        </View>
      </View>
      <Text style={styles.nutritionGuidance}>
        {isMinor
          ? 'Food gives your growing body energy for learning, activity, and recovery. Regular meals and a variety of foods can help support your wellbeing.'
          : 'Targets are editable starting points, not prescriptions. Recorded calories and any marked estimates are approximate; use logging as information, not as a judgment.'}
      </Text>

      <View style={localStyles.summaryCard}>
        <View style={localStyles.summaryHeading}>
          <Text style={localStyles.cardTitle}>Daily nutrition</Text>
          <Text style={localStyles.smallText}>{selectedDate} · {daySummary.mealCount} meals</Text>
        </View>
        <View style={localStyles.summaryGrid}>
          <SummaryMetric label="Calories" {...summaryValue('calories', 'kcal', targetValues.calories)} />
          <SummaryMetric label="Protein" {...summaryValue('protein', 'g', targetValues.protein)} />
          <SummaryMetric label="Carbohydrates" {...summaryValue('carbohydrates', 'g', targetValues.carbohydrates)} />
          <SummaryMetric label="Fat" {...summaryValue('fat', 'g', targetValues.fat)} />
          <SummaryMetric label="Fiber" {...summaryValue('fiber', 'g', targetValues.fiber)} />
        </View>
        {daySummary.calorieDifferenceFromMacros !== null && (
          <Text style={localStyles.note}>
            Macro-derived calories: about {formatAmount(daySummary.macroEnergyKcal)} kcal (4/4/9 estimate); recorded calories remain unchanged.
          </Text>
        )}
      </View>

      <View style={localStyles.card}>
        <Text style={localStyles.cardTitle}>Day type and targets</Text>
        <Text style={localStyles.body}>
          {dayType ? `This date is classified as a ${dayType} day.` : 'No workout schedule is set for this date; default targets are active.'}
        </Text>
        <View style={localStyles.chipRow}>
          <Chip active={!nutritionDayOverrides[selectedDate]} label="Use schedule" onPress={() => setNutritionDayType(selectedDate, null)} />
          <Chip active={nutritionDayOverrides[selectedDate] === 'training'} label="Training day" onPress={() => setNutritionDayType(selectedDate, 'training')} />
          <Chip active={nutritionDayOverrides[selectedDate] === 'rest'} label="Rest day" onPress={() => setNutritionDayType(selectedDate, 'rest')} />
        </View>
        <Text style={styles.inputLabel}>GENERAL GOAL</Text>
        <View style={localStyles.chipRow}>
          {NUTRITION_GOALS.map(goal => (
            <Chip key={goal.id} active={nutritionGoal === goal.id} label={goal.label} onPress={() => setNutritionGoal(goal.id)} />
          ))}
        </View>
        <Text style={localStyles.note}>This goal label does not automatically change your targets.</Text>
        <TouchableOpacity
          accessibilityRole="button"
          style={localStyles.toggleButton}
          onPress={() => setEditingTargets(value => !value)}>
          <Text style={localStyles.toggleText}>{editingTargets ? 'Hide target editor' : 'Edit nutrition targets'}</Text>
        </TouchableOpacity>
        {editingTargets && (
          <View style={localStyles.targetEditor}>
            <View style={localStyles.chipRow}>
              {['default', 'training', 'rest'].map(profile => (
                <Chip
                  key={profile}
                  active={targetProfile === profile}
                  label={`${profile[0].toUpperCase()}${profile.slice(1)}`}
                  onPress={() => {
                    setTargetProfile(profile);
                    setTargetDraft({...nutritionTargets[profile]});
                  }}
                />
              ))}
            </View>
            <Text style={localStyles.note}>Targets are not changed automatically when your schedule or goal changes.</Text>
            <View style={localStyles.targetFields}>
              {[
                ['calories', 'Calories (kcal)'],
                ['protein', 'Protein (g)'],
                ['carbohydrates', 'Carbs (g)'],
                ['fat', 'Fat (g)'],
                ['fiber', 'Fiber (g)'],
              ].map(([field, label]) => (
                <View key={field} style={localStyles.targetField}>
                  <Field
                    value={targetDraft[field]}
                    setValue={value => setTargetDraft(current => ({...current, [field]: value}))}
                    placeholder={label}
                    numeric
                  />
                </View>
              ))}
            </View>
            <Text style={localStyles.note}>
              {targetMacroEnergy === null
                ? 'Complete all three macro targets to compare their estimated energy.'
                : `These macro targets imply about ${formatAmount(targetMacroEnergy)} kcal using 4/4/9; target calories remain separate and may differ.`}
            </Text>
            <TouchableOpacity accessibilityRole="button" style={styles.primaryButton} onPress={saveTargetProfile}>
              <Text style={styles.primaryButtonText}>SAVE {targetProfile.toUpperCase()} TARGETS</Text>
            </TouchableOpacity>
          </View>
        )}
      </View>

      {cam ? (
        <View>
          <CameraView ref={cameraRef} style={styles.camera} facing="back" />
          <View style={styles.row}>
            <TouchableOpacity activeOpacity={0.85} style={[styles.primaryButton, styles.flex]} onPress={snap}><Text style={styles.primaryButtonText}>CAPTURE MEAL</Text></TouchableOpacity>
            <TouchableOpacity activeOpacity={0.85} style={[styles.secondaryButton, styles.flex]} onPress={() => setCam(false)}><Text style={styles.secondaryButtonText}>CLOSE</Text></TouchableOpacity>
          </View>
        </View>
      ) : (
        <TouchableOpacity
          activeOpacity={0.85}
          style={styles.cameraButton}
          onPress={async () => {
            try {
              if (!permission || !permission.granted) {
                const result = await reqPerm();
                if (!result.granted) {
                  setMsg('Camera permission is needed for photo estimates.');
                  return;
                }
              }
              setEst(null);
              setCam(true);
            } catch (error) {
              setMsg(`Could not access the camera: ${error.message || String(error)}`);
            }
          }}>
          <View style={styles.cameraIcon}><Text style={styles.cameraIconText}>⌾</Text></View>
          <View style={styles.flex}>
            <Text style={styles.cameraTitle}>Scan your meal</Text>
            <Text style={styles.cameraText}>Photo sent to your configured assistant service for a calorie estimate</Text>
          </View>
          <Text style={styles.chevron}>›</Text>
        </TouchableOpacity>
      )}

      {busy && <ActivityIndicator style={styles.loader} color="#F0C800" />}

      {est && !!est.name && (
        <View style={styles.estimateCard}>
          <Text style={styles.estimateLabel}>PHOTO ESTIMATE</Text>
          <Text style={styles.estimateName}>{est.name}</Text>
          <View style={styles.row}>
            <Field value={est.kcal} setValue={value => setEst({...est, kcal: value})} placeholder="kcal" numeric icon="KC" />
            <TouchableOpacity
              activeOpacity={0.85}
              style={[styles.primaryButton, styles.flex]}
              onPress={() => {
                if (addMeal(est.name, est.kcal, {
                  category: 'snack',
                  estimated: true,
                  source: 'photo-estimate',
                })) {
                  setEst(null);
                  setMsg('Photo estimate added. Macro values were not inferred.');
                } else {
                  setMsg('Enter a finite calorie amount greater than zero.');
                }
              }}>
              <Text style={styles.primaryButtonText}>ADD MEAL</Text>
            </TouchableOpacity>
          </View>
          <Text style={styles.disclaimer}>Photo estimates can be off. Adjust the calories if needed.</Text>
        </View>
      )}

      <View style={localStyles.card}>
        <Text style={localStyles.cardTitle}>{editingIndex === null ? 'Add a meal' : `Edit meal · ${meals[editingIndex] && meals[editingIndex].d}`}</Text>
        <Text style={localStyles.note}>Enter values from a label or another source. Blank macros stay unknown; nothing is filled in for you.</Text>
        <Text style={styles.inputLabel}>SEARCH YOUR PREVIOUS ENTRIES</Text>
        <Text style={localStyles.note}>Only your saved entries are searchable here; RankFit does not use a verified food catalog or external nutrition API.</Text>
        <Field value={search} setValue={setSearch} placeholder="Search foods you have logged" icon="⌕" />
        {search.trim() !== '' && previousFoods.length > 0 && (
          <View style={localStyles.searchResults}>
            {previousFoods.map((food, index) => (
              <TouchableOpacity
                key={`${food.name.toLowerCase()}-${index}`}
                accessibilityRole="button"
                style={localStyles.searchResult}
                onPress={() => selectPreviousFood(food)}>
                <Text style={localStyles.searchName}>{food.name}</Text>
                <Text style={localStyles.smallText}>
                  Previous {food.estimated ? 'estimated entry' : 'entry'} · {formatAmount(food.perServing.calories)} kcal / {food.servingUnit || 'serving'}
                </Text>
              </TouchableOpacity>
            ))}
          </View>
        )}
        {search.trim() !== '' && previousFoods.length === 0 && (
          <Text style={localStyles.note}>No matching saved foods. Add values from a source you trust.</Text>
        )}
        <Field value={draft.name} setValue={value => updateDraft('name', value)} placeholder="Food name" icon="🍽" />
        <Text style={styles.inputLabel}>MEAL</Text>
        <View style={localStyles.chipRow}>
          {MEAL_CATEGORIES.map(category => (
            <Chip
              key={category.id}
              active={draft.category === category.id}
              label={category.label}
              onPress={() => updateDraft('category', category.id)}
            />
          ))}
        </View>
        <View style={localStyles.fieldRow}>
          <Field value={draft.servings} setValue={value => updateDraft('servings', value)} placeholder="Quantity" numeric />
          <Field value={draft.servingUnit} setValue={value => updateDraft('servingUnit', value)} placeholder="Serving unit" />
        </View>
        <Text style={styles.inputLabel}>PER SERVING · LEAVE UNKNOWN MACROS BLANK</Text>
        <View style={localStyles.fieldRow}>
          <Field value={draft.calories} setValue={value => updateDraft('calories', value)} placeholder="Calories (kcal)" numeric />
          <Field value={draft.protein} setValue={value => updateDraft('protein', value)} placeholder="Protein (g)" numeric />
        </View>
        <View style={localStyles.fieldRow}>
          <Field value={draft.carbohydrates} setValue={value => updateDraft('carbohydrates', value)} placeholder="Carbs (g)" numeric />
          <Field value={draft.fat} setValue={value => updateDraft('fat', value)} placeholder="Fat (g)" numeric />
        </View>
        <View style={localStyles.fieldRow}>
          <Field value={draft.fiber} setValue={value => updateDraft('fiber', value)} placeholder="Fiber (g)" numeric />
          <Chip
            active={draft.estimated}
            label={draft.estimated ? 'Estimated values' : 'Mark as estimated'}
            onPress={() => updateDraft('estimated', !draft.estimated)}
          />
        </View>
        <Text style={localStyles.note}>Calories and macros are saved from the same serving quantity. 4/4/9 macro calories are only an estimate and can differ from labels.</Text>
        <TouchableOpacity accessibilityRole="button" style={styles.primaryButton} onPress={saveMeal}>
          <Text style={styles.primaryButtonText}>{editingIndex === null ? 'ADD MEAL' : 'SAVE CHANGES'}</Text>
        </TouchableOpacity>
        {editingIndex !== null && (
          <TouchableOpacity accessibilityRole="button" style={styles.secondaryButton} onPress={cancelEdit}>
            <Text style={styles.secondaryButtonText}>CANCEL EDIT</Text>
          </TouchableOpacity>
        )}
      </View>

      <View style={styles.listHeader}>
        <Text style={styles.sectionTitleSmall}>Meal history</Text>
        <Text style={styles.countText}>{selectedMeals.length} entries</Text>
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={localStyles.dateList}>
        {selectableDates.map(date => (
          <Chip
            key={date}
            active={selectedDate === date}
            label={date === currentDate ? 'Today' : date}
            onPress={() => {
              chooseDate(date);
              setPendingDeleteIndex(null);
            }}
          />
        ))}
      </ScrollView>
      {selectedMeals.length === 0
        ? <View style={styles.emptyCard}><Text style={styles.emptyIcon}>🥗</Text><Text style={styles.emptyTitle}>No meals logged for this date</Text><Text style={styles.emptyText}>Missing logs are not counted as zero intake.</Text></View>
        : selectedMeals.map(({meal, index}) => (
            <View key={`${meal.d}-${index}`} style={localStyles.mealCard}>
              <View style={localStyles.mealHeader}>
                <View style={localStyles.mealIcon}><Text style={localStyles.mealIconText}>F</Text></View>
                <View style={styles.flex}>
                  <Text style={styles.logName}>{meal.name}</Text>
                  <Text style={localStyles.smallText}>
                    {(MEAL_CATEGORIES.find(category => category.id === meal.category) || {label: 'Meal'}).label}
                    {' · '}{formatAmount(meal.kcal)} kcal
                    {meal.servingQuantity ? ` · ${formatAmount(meal.servingQuantity)} ${meal.servingUnit || 'serving'}` : ''}
                  </Text>
                </View>
                {meal.estimated && <Text style={localStyles.estimateTag}>EST.</Text>}
              </View>
              <Text style={localStyles.smallText}>{displayMacros(meal)}</Text>
              {pendingDeleteIndex === index ? (
                <View style={localStyles.confirmRow}>
                  <Text style={localStyles.note}>Delete this meal?</Text>
                  <TouchableOpacity accessibilityRole="button" onPress={() => setPendingDeleteIndex(null)}>
                    <Text style={localStyles.actionText}>CANCEL</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    accessibilityRole="button"
                    onPress={() => {
                      if (deleteMeal(index)) setMsg('Meal deleted. Previously earned XP is unchanged.');
                      setPendingDeleteIndex(null);
                    }}>
                    <Text style={localStyles.deleteText}>DELETE</Text>
                  </TouchableOpacity>
                </View>
              ) : (
                <View style={localStyles.actionRow}>
                  <TouchableOpacity accessibilityRole="button" style={localStyles.actionButton} onPress={() => beginEdit(index, meal)}>
                    <Text style={localStyles.actionText}>EDIT</Text>
                  </TouchableOpacity>
                  <TouchableOpacity accessibilityRole="button" style={localStyles.actionButton} onPress={() => setPendingDeleteIndex(index)}>
                    <Text style={localStyles.deleteText}>DELETE</Text>
                  </TouchableOpacity>
                </View>
              )}
            </View>
          ))}

      <View style={localStyles.card}>
        <Text style={localStyles.cardTitle}>Logging rewards</Text>
        <Text style={localStyles.body}>First food log: 5 XP · all main meals in one day: 10 XP · five logged days this week: 20 XP · seven-day logging challenge: 30 XP.</Text>
        <Text style={localStyles.body}>
          This week: {loggingProgress.loggedDays}/5 days toward consistency · {loggingProgress.loggedDays}/7 days toward the weekly challenge · {loggingProgress.mainMeals.filter(item => item.complete).length}/3 main meals logged on {selectedDate}.
        </Text>
        <Text style={localStyles.note}>Rewards are for recording meals, not for eating more or meeting a nutrition target. Earned XP stays in your ledger if a meal is later edited or deleted.</Text>
      </View>
    </View>
  );
}

function SummaryMetric({label, value, detail, percentage}) {
  return (
    <View style={localStyles.summaryMetric}>
      <Text style={localStyles.metricLabel}>{label}</Text>
      <Text style={localStyles.metricValue}>{value}</Text>
      {Number.isFinite(percentage) && (
        <View style={localStyles.progressTrack}>
          <View style={[localStyles.progressFill, {width: `${Math.min(100, Math.max(0, percentage))}%`}]} />
        </View>
      )}
      <Text style={localStyles.metricDetail}>{detail}</Text>
    </View>
  );
}

const localStyles = StyleSheet.create({
  summaryCard: {borderRadius: radii.md, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface, padding: spacing.md, marginBottom: spacing.md},
  summaryHeading: {flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: spacing.sm},
  summaryGrid: {flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between'},
  summaryMetric: {width: '48%', minHeight: 76, justifyContent: 'center', borderRadius: radii.md, backgroundColor: colors.chrome, padding: spacing.sm, marginBottom: spacing.sm},
  metricLabel: {color: colors.tabInactive, fontSize: typography.caption, fontWeight: '800'},
  metricValue: {color: colors.accent, fontSize: typography.body + 1, fontWeight: '900', marginTop: spacing.xxs},
  metricDetail: {color: colors.textMuted, fontSize: typography.caption - 1, marginTop: spacing.xxs},
  progressTrack: {height: 5, borderRadius: 3, backgroundColor: colors.border, overflow: 'hidden', marginTop: spacing.xs},
  progressFill: {height: '100%', borderRadius: 3, backgroundColor: colors.accent},
  card: {borderRadius: radii.md, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface, padding: spacing.md, marginBottom: spacing.md},
  cardTitle: {color: colors.text, fontSize: typography.body + 2, fontWeight: '900', marginBottom: spacing.sm},
  body: {color: colors.textMuted, fontSize: typography.caption + 1, lineHeight: 18, marginBottom: spacing.xs},
  note: {color: colors.tabInactive, fontSize: typography.caption, lineHeight: 17, marginTop: spacing.xs},
  smallText: {color: colors.textMuted, fontSize: typography.caption, lineHeight: 17},
  chipRow: {flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs, marginBottom: spacing.sm},
  toggleButton: {minHeight: 44, alignItems: 'center', justifyContent: 'center', borderTopWidth: 1, borderTopColor: colors.border, marginTop: spacing.sm},
  toggleText: {color: colors.accent, fontSize: typography.body, fontWeight: '800'},
  targetEditor: {marginTop: spacing.sm},
  targetFields: {flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between'},
  targetField: {width: '48%'},
  fieldRow: {flexDirection: 'row', gap: spacing.sm, alignItems: 'center'},
  searchResults: {borderRadius: radii.md, borderWidth: 1, borderColor: colors.border, overflow: 'hidden', marginBottom: spacing.sm},
  searchResult: {minHeight: 54, justifyContent: 'center', paddingHorizontal: spacing.md, borderBottomWidth: 1, borderBottomColor: colors.border},
  searchName: {color: colors.text, fontSize: typography.body, fontWeight: '800'},
  dateList: {maxHeight: 52, marginBottom: spacing.sm},
  mealCard: {borderBottomWidth: 1, borderBottomColor: colors.border, paddingVertical: spacing.md},
  mealHeader: {flexDirection: 'row', alignItems: 'center', marginBottom: spacing.xs},
  mealIcon: {width: 36, height: 36, borderRadius: 18, backgroundColor: colors.chrome, alignItems: 'center', justifyContent: 'center', marginRight: spacing.sm},
  mealIconText: {color: colors.accent, fontWeight: '900'},
  estimateTag: {color: colors.accent, fontSize: typography.caption, fontWeight: '900', marginLeft: spacing.xs},
  actionRow: {flexDirection: 'row', marginTop: spacing.sm},
  actionButton: {minWidth: 72, minHeight: 40, justifyContent: 'center', marginRight: spacing.md},
  actionText: {color: colors.accent, fontSize: typography.caption, fontWeight: '900'},
  deleteText: {color: '#FF8A80', fontSize: typography.caption, fontWeight: '900'},
  confirmRow: {minHeight: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: spacing.xs},
});
