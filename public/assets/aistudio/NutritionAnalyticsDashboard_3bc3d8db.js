import React, {useMemo, useState} from 'react';
import {StyleSheet, Text, View} from 'react-native';
import AnalyticsChart from './AnalyticsChart';
import Chip from './Chip';
import {colors, radii, spacing, typography} from '../constants/theme';
import {getNutritionAnalytics, getNutritionWindowSummary} from '../utils/nutrition';

const PERIODS = [
  {id: '7d', label: '7 days'},
  {id: '30d', label: '30 days'},
  {id: '90d', label: '90 days'},
  {id: 'all', label: 'All time'},
];
const formatNumber = value => Number.isFinite(value)
  ? Math.round(value).toLocaleString()
  : '—';

export default function NutritionAnalyticsDashboard({
  currentDate,
  meals,
  nutritionDayOverrides,
  nutritionTargets,
  schedule,
  xpEvents,
}) {
  const [period, setPeriod] = useState('7d');
  const analytics = useMemo(
    () => getNutritionAnalytics(
      meals,
      period,
      currentDate,
      schedule,
      nutritionDayOverrides,
      nutritionTargets,
      xpEvents
    ),
    [meals, period, currentDate, schedule, nutritionDayOverrides, nutritionTargets, xpEvents]
  );
  const week = useMemo(
    () => getNutritionWindowSummary(meals, 'week', currentDate, schedule, nutritionDayOverrides, nutritionTargets, xpEvents),
    [meals, currentDate, schedule, nutritionDayOverrides, nutritionTargets, xpEvents]
  );
  const month = useMemo(
    () => getNutritionWindowSummary(meals, 'month', currentDate, schedule, nutritionDayOverrides, nutritionTargets, xpEvents),
    [meals, currentDate, schedule, nutritionDayOverrides, nutritionTargets, xpEvents]
  );
  const summary = analytics.summary;

  return (
    <View>
      <View style={styles.header}>
        <Text style={styles.title}>Nutrition analytics</Text>
        <Text style={styles.caption}>Logged values include marked estimates · missing entries are not zero</Text>
      </View>
      <View style={styles.periods}>
        {PERIODS.map(option => (
          <Chip
            key={option.id}
            active={period === option.id}
            label={option.label}
            onPress={() => setPeriod(option.id)}
          />
        ))}
      </View>

      <View style={styles.metrics}>
        <Metric
          label="LOGGED DAYS"
          value={summary ? `${summary.loggedDays}/${summary.dateCount}` : '—'}
          detail="Days with at least one meal"
        />
        <Metric
          label="CALORIES"
          value={summary ? formatNumber(summary.calories) : '—'}
          detail={summary ? `${formatNumber(summary.averageCaloriesPerLoggedDay)} avg / logged day` : 'No meal history'}
        />
      </View>
      <View style={styles.metrics}>
        <Metric
          label="WEEKLY AVG"
          value={week ? `${formatNumber(week.averageCaloriesPerLoggedDay)} kcal` : '—'}
          detail={`${week ? week.loggedDays : 0} logged days this week`}
        />
        <Metric
          label="MONTHLY AVG"
          value={month ? `${formatNumber(month.averageCaloriesPerLoggedDay)} kcal` : '—'}
          detail={`${month ? month.loggedDays : 0} logged days this month`}
        />
      </View>
      <View style={styles.metrics}>
        <Metric
          label="PROTEIN"
          value={summary && summary.protein !== null ? `${formatNumber(summary.protein)} g` : '—'}
          detail={summary ? `${summary.completeMacroDays} days with complete macros` : 'No macro history'}
        />
        <Metric
          label="MACRO DATA"
          value={summary ? `${summary.completeMacroDays} days` : '—'}
          detail="Calories, protein, carbs and fat entered"
        />
      </View>

      <AnalyticsChart
        title="Daily calories"
        subtitle="Average per logged day in each period bucket · kcal"
        data={analytics.series.map(item => ({
          label: item.label,
          calories: item.loggedDays ? item.calories / item.loggedDays : null,
        }))}
        valueKey="calories"
        color={colors.accent}
        emptyMessage="Log meals with calorie values to build this trend."
      />
      <AnalyticsChart
        title="Protein"
        subtitle="Average grams per complete logged day in each bucket"
        data={analytics.series.map(item => ({label: item.label, protein: item.protein}))}
        valueKey="protein"
        color="#55D88A"
        emptyMessage="Complete protein values will appear here when available."
      />
      <AnalyticsChart
        title="Carbohydrates"
        subtitle="Average grams per complete logged day in each bucket"
        data={analytics.series.map(item => ({label: item.label, carbohydrates: item.carbohydrates}))}
        valueKey="carbohydrates"
        color="#70B7FF"
        emptyMessage="Complete carbohydrate values will appear here when available."
      />
      <AnalyticsChart
        title="Fat"
        subtitle="Average grams per complete logged day in each bucket"
        data={analytics.series.map(item => ({label: item.label, fat: item.fat}))}
        valueKey="fat"
        color="#D28AFF"
        emptyMessage="Complete fat values will appear here when available."
      />

      <View style={styles.card}>
        <Text style={styles.cardTitle}>Macro distribution</Text>
        {summary && summary.macroDistribution ? (
          <>
            <DistributionRow label="Protein" value={summary.macroDistribution.protein} color="#55D88A" />
            <DistributionRow label="Carbohydrates" value={summary.macroDistribution.carbohydrates} color="#70B7FF" />
            <DistributionRow label="Fat" value={summary.macroDistribution.fat} color="#D28AFF" />
            <Text style={styles.caption}>
              Estimated energy split using 4/4/9 kcal per gram across {summary.macroDistribution.completeDays} complete macro-logged days.
            </Text>
          </>
        ) : (
          <Text style={styles.body}>Enter calories, protein, carbohydrates and fat for each meal to see this estimate.</Text>
        )}
      </View>

      <View style={styles.card}>
        <Text style={styles.cardTitle}>Training and rest days</Text>
        {summary && (summary.trainingRest.training.loggedDays || summary.trainingRest.rest.loggedDays) ? (
          <>
            <Text style={styles.body}>
              Scheduled training days: {summary.trainingRest.training.loggedDays} logged · {formatNumber(summary.trainingRest.training.averageCalories)} kcal average
            </Text>
            <Text style={styles.body}>
              Rest days: {summary.trainingRest.rest.loggedDays} logged · {formatNumber(summary.trainingRest.rest.averageCalories)} kcal average
            </Text>
            <Text style={styles.caption}>Descriptive logged-day averages only; this does not measure or predict workout performance.</Text>
          </>
        ) : (
          <Text style={styles.body}>Set a weekly workout schedule or classify a day to compare logged nutrition by day type.</Text>
        )}
      </View>

      <View style={styles.card}>
        <Text style={styles.cardTitle}>Food logs and completed workouts</Text>
        {summary && (summary.workoutComparison.completedWorkoutDays || summary.workoutComparison.otherLoggedDays) ? (
          <>
            <Text style={styles.body}>
              Completed-workout days: {summary.workoutComparison.completedWorkoutDays} logged · {formatNumber(summary.workoutComparison.completedWorkoutAverageCalories)} kcal average
              {summary.workoutComparison.completedWorkoutAverageProtein === null
                ? ''
                : ` · ${formatNumber(summary.workoutComparison.completedWorkoutAverageProtein)} g protein / fully recorded day`}
            </Text>
            <Text style={styles.body}>
              Other logged days: {summary.workoutComparison.otherLoggedDays} · {formatNumber(summary.workoutComparison.otherDayAverageCalories)} kcal average
              {summary.workoutComparison.otherDayAverageProtein === null
                ? ''
                : ` · ${formatNumber(summary.workoutComparison.otherDayAverageProtein)} g protein / fully recorded day`}
            </Text>
            <Text style={styles.caption}>A descriptive comparison with completed workout XP events; it does not measure or imply training performance or cause.</Text>
          </>
        ) : (
          <Text style={styles.body}>Log meals on both completed-workout and other days to compare the recorded values.</Text>
        )}
      </View>

      <View style={styles.card}>
        <Text style={styles.cardTitle}>Based on your logs</Text>
        {analytics.insights.length
          ? analytics.insights.map((insight, index) => (
              <Text key={`${index}-${insight}`} style={styles.body}>{insight}</Text>
            ))
          : <Text style={styles.body}>Log meals with complete nutrition details to reveal more patterns.</Text>}
        <Text style={styles.caption}>These observations describe logged data only and are not medical advice.</Text>
      </View>
    </View>
  );
}

function Metric({label, value, detail}) {
  return (
    <View style={styles.metric}>
      <Text style={styles.metricLabel}>{label}</Text>
      <Text style={styles.metricValue}>{value}</Text>
      <Text style={styles.metricDetail}>{detail}</Text>
    </View>
  );
}

function DistributionRow({label, value, color}) {
  return (
    <View style={styles.distributionRow}>
      <Text style={styles.distributionLabel}>{label}</Text>
      <View style={styles.track}>
        <View style={[styles.fill, {width: `${Math.min(100, Math.max(0, value))}%`, backgroundColor: color}]} />
      </View>
      <Text style={styles.distributionValue}>{Math.round(value)}%</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  header: {marginTop: spacing.lg, marginBottom: spacing.sm},
  title: {color: colors.text, fontSize: typography.body + 3, fontWeight: '900'},
  caption: {color: colors.tabInactive, fontSize: typography.caption + 1, lineHeight: 17, marginTop: spacing.xs},
  periods: {flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs, marginBottom: spacing.md},
  metrics: {flexDirection: 'row', gap: spacing.sm, marginBottom: spacing.sm},
  metric: {flex: 1, minHeight: 82, justifyContent: 'center', borderRadius: radii.md, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface, padding: spacing.md},
  metricLabel: {color: colors.tabInactive, fontSize: typography.caption - 1, fontWeight: '800'},
  metricValue: {color: colors.accent, fontSize: typography.body + 2, fontWeight: '900', marginTop: spacing.xs},
  metricDetail: {color: colors.textMuted, fontSize: typography.caption, marginTop: spacing.xs},
  card: {borderRadius: radii.md, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface, padding: spacing.md, marginBottom: spacing.md},
  cardTitle: {color: colors.text, fontSize: typography.body + 1, fontWeight: '800', marginBottom: spacing.sm},
  body: {color: colors.textMuted, fontSize: typography.caption + 1, lineHeight: 18, marginBottom: spacing.xs},
  distributionRow: {flexDirection: 'row', alignItems: 'center', marginBottom: spacing.sm},
  distributionLabel: {width: 94, color: colors.textMuted, fontSize: typography.caption + 1},
  track: {flex: 1, height: 8, borderRadius: 4, backgroundColor: colors.chrome, overflow: 'hidden'},
  fill: {height: '100%', borderRadius: 4},
  distributionValue: {width: 42, color: colors.text, fontSize: typography.caption + 1, fontWeight: '800', textAlign: 'right'},
});
