import React, {useMemo, useState} from 'react';
import {StyleSheet, Text, TouchableOpacity, View} from 'react-native';
import Field from '../components/Field';
import styles from '../constants/styles';
import {colors, radii, spacing, typography} from '../constants/theme';
import {aggregateNutritionDay, nutritionTargetsForDate} from '../utils/nutrition';
import {validateWorkoutSetInput} from '../utils/workouts';

const formatNumber = value => Number.isFinite(value) ? Math.round(value).toLocaleString() : '—';
const progressToTarget = (value, target) => (
  Number.isFinite(value) && Number.isFinite(target) && target > 0
    ? Math.min(100, (value / target) * 100)
    : null
);

export default function HomeScreen({
  addMeal,
  currentDate,
  dailyXp,
  logSet,
  S,
  setMsg,
  stepStats,
  todayCompleted,
  todaySchedule,
  todaySets,
}) {
  const [exercise, setExercise] = useState('');
  const [weight, setWeight] = useState('');
  const [reps, setReps] = useState('');
  const [foodName, setFoodName] = useState('');
  const [foodCalories, setFoodCalories] = useState('');
  const nutrition = useMemo(
    () => aggregateNutritionDay(S.meals, currentDate),
    [S.meals, currentDate]
  );
  const targets = nutritionTargetsForDate(
    S.nutritionTargets,
    currentDate,
    S.schedule,
    S.nutritionDayOverrides
  ).targets;
  const protein = nutrition.nutrients.protein;
  const proteinValue = protein.complete
    ? `${formatNumber(protein.value)} g`
    : protein.knownMeals
      ? `${formatNumber(protein.value)} g · partial`
      : '—';
  const proteinDetail = protein.complete
    ? `of ${formatNumber(targets.protein)} g target`
    : nutrition.logged
      ? `${protein.knownMeals}/${protein.totalMeals} meals include protein`
      : 'No meals logged';
  const stepDetail = stepStats.todayKnown
    ? `${stepStats.todayPercentage}% of ${formatNumber(stepStats.todayGoal)} steps`
    : 'No synced step data';

  const submitSet = () => {
    const result = validateWorkoutSetInput(exercise, weight, reps);
    if (!result.valid) {
      setMsg(result.error);
      return;
    }
    if (!logSet(exercise, weight, reps)) {
      setMsg('Could not save that set. Please try again.');
      return;
    }
    setWeight('');
    setReps('');
    setMsg(`Logged ${result.exercise}: ${result.weight} kg × ${result.reps}.`);
  };

  const submitMeal = () => {
    if (!addMeal(foodName, foodCalories, {category: 'snack'})) {
      setMsg('Enter a food name and calories greater than zero.');
      return;
    }
    setFoodName('');
    setFoodCalories('');
    setMsg('Meal logged. Add macros in Fuel if you have them.');
  };

  return (
    <View>
      <View style={styles.sectionHeader}>
        <View>
          <Text style={styles.eyebrow}>YOUR DAY</Text>
          <Text style={styles.sectionTitle}>Home</Text>
        </View>
        <View style={styles.calorieBadge}>
          <Text style={styles.calorieBadgeText}>+{formatNumber(dailyXp)} XP TODAY</Text>
        </View>
      </View>

      <View style={localStyles.summaryGrid}>
        <SummaryCard
          label="TODAY'S WORKOUT"
          value={todaySchedule || (Object.keys(S.schedule).length ? 'Rest day' : 'Not planned')}
          detail={todayCompleted ? 'Completed' : `${todaySets} sets logged`}
        />
        <SummaryCard
          label="STEPS"
          value={stepStats.todayKnown ? formatNumber(stepStats.today) : '—'}
          detail={stepDetail}
          progress={stepStats.todayKnown ? stepStats.todayPercentage : null}
        />
        <SummaryCard
          label="CALORIES"
          value={nutrition.calories === null ? '—' : `${formatNumber(nutrition.calories)} kcal`}
          detail={nutrition.logged
            ? `of ${formatNumber(targets.calories)} kcal target`
            : 'No meals logged · intake unknown'}
          progress={progressToTarget(nutrition.calories, targets.calories)}
        />
        <SummaryCard
          label="PROTEIN"
          value={proteinValue}
          detail={proteinDetail}
          progress={protein.complete ? progressToTarget(protein.value, targets.protein) : null}
        />
      </View>

      <View style={styles.listHeader}>
        <Text style={styles.sectionTitleSmall}>Quick workout log</Text>
        <Text style={styles.countText}>Add a set</Text>
      </View>
      <View style={localStyles.quickCard}>
        <Field value={exercise} setValue={setExercise} placeholder="Exercise name" icon="◎" />
        <View style={styles.row}>
          <Field value={weight} setValue={setWeight} placeholder="Weight (kg)" numeric icon="KG" />
          <Field value={reps} setValue={setReps} placeholder="Reps" numeric icon="#" />
        </View>
        <TouchableOpacity accessibilityRole="button" style={styles.primaryButton} onPress={submitSet}>
          <Text style={styles.primaryButtonText}>LOG SET</Text>
        </TouchableOpacity>
      </View>

      <View style={styles.listHeader}>
        <Text style={styles.sectionTitleSmall}>Quick meal log</Text>
        <Text style={styles.countText}>Saved as snack</Text>
      </View>
      <View style={localStyles.quickCard}>
        <Field value={foodName} setValue={setFoodName} placeholder="Food name" icon="✎" />
        <Field value={foodCalories} setValue={setFoodCalories} placeholder="Calories" numeric icon="KCAL" />
        <Text style={localStyles.helper}>Nutrition details stay blank unless you enter them in Fuel.</Text>
        <TouchableOpacity accessibilityRole="button" style={styles.primaryButton} onPress={submitMeal}>
          <Text style={styles.primaryButtonText}>LOG MEAL</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

function SummaryCard({label, value, detail, progress}) {
  const valueSize = typeof value === 'string' && value.length > 12 ? typography.caption + 2 : typography.body + 3;
  return (
    <View style={localStyles.summaryCard}>
      <Text style={localStyles.summaryLabel}>{label}</Text>
      <Text numberOfLines={1} style={[localStyles.summaryValue, {fontSize: valueSize}]}>{value}</Text>
      <Text numberOfLines={2} style={localStyles.summaryDetail}>{detail}</Text>
      {progress !== null && progress !== undefined && (
        <View style={localStyles.track}>
          <View style={[localStyles.fill, {width: `${Math.max(0, Math.min(100, progress))}%`}]} />
        </View>
      )}
    </View>
  );
}

const localStyles = StyleSheet.create({
  summaryGrid: {flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between'},
  summaryCard: {width: '48%', minHeight: 104, justifyContent: 'center', borderRadius: radii.md, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface, padding: spacing.md, marginBottom: spacing.sm},
  summaryLabel: {color: colors.tabInactive, fontSize: 9, fontWeight: '800', letterSpacing: 0.5},
  summaryValue: {color: colors.text, fontWeight: '900', marginTop: spacing.xs},
  summaryDetail: {color: colors.textMuted, fontSize: typography.caption, lineHeight: 15, marginTop: spacing.xs},
  track: {height: 5, borderRadius: 3, backgroundColor: colors.chrome, overflow: 'hidden', marginTop: spacing.sm},
  fill: {height: '100%', backgroundColor: colors.accent, borderRadius: 3},
  quickCard: {borderRadius: radii.md, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface, padding: spacing.md, marginBottom: spacing.md},
  helper: {color: colors.tabInactive, fontSize: typography.caption, lineHeight: 16, marginBottom: spacing.sm},
});
