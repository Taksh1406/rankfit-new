import React, {useMemo, useState} from 'react';
import {StyleSheet, Text, View} from 'react-native';
import Chip from './Chip';
import {colors, radii, spacing, typography} from '../constants/theme';
import {getUnifiedProgressReports} from '../utils/unifiedProgress';

const PERIODS = [
  {id: 'weekly', label: 'WEEKLY'},
  {id: 'monthly', label: 'MONTHLY'},
];
const EMPTY_STATE = Object.freeze({});
const formatNumber = value => Number.isFinite(value)
  ? Math.round(value).toLocaleString()
  : '—';
const formatVolume = value => Number.isFinite(value)
  ? value.toLocaleString(undefined, {maximumFractionDigits: 1})
  : '—';
const comparisonSummary = items => {
  const changes = items
    .filter(([, comparison]) => comparison)
    .map(([label, comparison, unit = '', formatter = formatNumber]) =>
      `${comparison.delta > 0 ? '+' : ''}${formatter(comparison.delta)}${unit} ${label}`
    );
  return changes.length ? `${changes.join(' · ')} vs prior` : null;
};

export default function UnifiedProgressDashboard({S, currentDate}) {
  const [period, setPeriod] = useState('weekly');
  const {
    sets,
    meals,
    stepDays,
    xpEvents,
    schedule,
  } = S || EMPTY_STATE;
  const reports = useMemo(
    () => getUnifiedProgressReports({sets, meals, stepDays, xpEvents, schedule}, currentDate),
    [
      sets,
      meals,
      stepDays,
      xpEvents,
      schedule,
      currentDate,
    ]
  );

  if (!reports) {
    return (
      <View style={styles.emptyCard}>
        <Text style={styles.title}>Unified progress</Text>
        <Text style={styles.body}>Reports are unavailable for this date.</Text>
      </View>
    );
  }

  const selected = reports[period];
  const report = selected.current;
  const comparisons = selected.comparisons;
  const availableComparisons = Object.values(comparisons).some(Boolean);
  const macros = report.averageMacros;
  const macroLabel = ['protein', 'carbohydrates', 'fat']
    .map(field => `${field === 'protein' ? 'P' : field === 'carbohydrates' ? 'C' : 'F'} ${formatNumber(macros[field])}g`)
    .join(' · ');
  const achievementProgress = reports.overall.achievementTotal
    ? (reports.overall.achievementsUnlocked / reports.overall.achievementTotal) * 100
    : 0;

  return (
    <View>
      <View style={styles.sectionHeader}>
        <View>
          <Text style={styles.eyebrow}>RECORDED ACTIVITY</Text>
          <Text style={styles.title}>Unified progress</Text>
        </View>
        <Text style={styles.periodLabel}>{selected.current.range.label}</Text>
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

      <View style={styles.reportCard}>
        <Text style={styles.cardTitle}>
          {selected.current.range.startDate} – {selected.current.range.endDate}
        </Text>
        <Text style={styles.caption}>
          Compared with {selected.current.range.previousLabel}; comparisons appear only when both periods have recorded data.
        </Text>
        <Text style={styles.caption}>
          Calorie averages include marked estimates; macro averages use only complete entries for each nutrient.
        </Text>

        <View style={styles.metricGrid}>
          <Metric
            label="WORKOUTS"
            value={String(report.completedWorkouts)}
            detail={`${report.trainingDays} training days with logged sets`}
            comparisonText={comparisonSummary([
              ['workouts', comparisons.workouts],
              ['training days', comparisons.trainingDays],
            ])}
          />
          <Metric
            label="TRAINING VOLUME"
            value={report.workoutVolume === null ? '—' : `${formatVolume(report.workoutVolume)} kg·reps`}
            detail={report.trainingDays ? 'Logged external load' : 'No workout sets recorded'}
            comparisonText={comparisonSummary([
              ['volume', comparisons.workoutVolume, ' kg·reps', formatVolume],
            ])}
          />
          <Metric
            label="SCHEDULE CONSISTENCY"
            value={report.workoutConsistency === null ? '—' : `${report.workoutConsistency}%`}
            detail={report.plannedDays
              ? `${report.completedScheduledDays}/${report.plannedDays} scheduled days completed`
              : 'No workout schedule set'}
            comparisonText={comparisonSummary([
              ['consistency', comparisons.workoutConsistency, ' pp'],
            ])}
          />
          <Metric
            label="AVERAGE STEPS"
            value={report.averageSteps === null ? '—' : formatNumber(report.averageSteps)}
            detail={report.stepTrackedDays
              ? `Across ${report.stepTrackedDays} synced days · ${formatNumber(report.stepTotal)} total`
              : 'No synced step records'}
            comparisonText={comparisonSummary([
              ['average steps', comparisons.averageSteps, ' steps'],
            ])}
          />
          <Metric
            label="STEP GOALS"
            value={report.stepTrackedDays
              ? `${report.stepGoalDays}/${report.stepTrackedDays} days`
              : '—'}
            detail={report.stepGoalRate === null ? 'No synced step records' : `${Math.round(report.stepGoalRate)}% of tracked days`}
            comparisonText={comparisonSummary([
              ['goal rate', comparisons.stepGoalRate, ' pp'],
            ])}
          />
          <Metric
            label="NUTRITION LOGGING"
            value={`${report.nutritionLoggedDays}/${report.range.days} days`}
            detail={`${Math.round(report.nutritionLoggingRate)}% of period · logged days only`}
            comparisonText={comparisonSummary([
              ['logging rate', comparisons.nutritionLoggingRate, ' pp'],
            ])}
          />
          <Metric
            label="AVERAGE CALORIES"
            value={report.averageCaloriesPerLoggedDay === null
              ? '—'
              : `${formatNumber(report.averageCaloriesPerLoggedDay)} kcal`}
            detail={report.nutritionLoggedDays
              ? `${formatNumber(report.totalCalories)} kcal across ${report.nutritionLoggedDays} logged days`
              : 'No meals logged; intake is unknown'}
            comparisonText={comparisonSummary([
              ['calories', comparisons.averageCalories, ' kcal'],
            ])}
          />
          <Metric
            label="AVERAGE MACROS"
            value={macroLabel}
            detail={`Complete logged days · P ${report.completeMacroDays.protein}, C ${report.completeMacroDays.carbohydrates}, F ${report.completeMacroDays.fat}`}
            comparisonText={comparisonSummary([
              ['protein', comparisons.averageProtein, ' g'],
              ['carbohydrates', comparisons.averageCarbohydrates, ' g'],
              ['fat', comparisons.averageFat, ' g'],
            ])}
          />
          <Metric
            label="XP EARNED"
            value={formatNumber(report.xpEarned)}
            detail="From recorded XP events"
            comparisonText={comparisonSummary([
              ['XP', comparisons.xpEarned],
            ])}
          />
          <Metric
            label="ACHIEVEMENTS"
            value={String(report.achievementsUnlocked)}
            detail="Unlocked in this period"
            comparisonText={comparisonSummary([
              ['achievements', comparisons.achievementsUnlocked],
            ])}
          />
        </View>
        {!availableComparisons && (
          <Text style={styles.caption}>There is not enough activity recorded in both periods for a comparison yet.</Text>
        )}
      </View>

      <View style={styles.reportCard}>
        <View style={styles.achievementHeader}>
          <View style={styles.achievementCopy}>
            <Text style={styles.cardTitle}>Achievement progress</Text>
            <Text style={styles.body}>
              {reports.overall.achievementsUnlocked}/{reports.overall.achievementTotal} unlocked · Level {reports.overall.level} · {formatNumber(reports.overall.totalXp)} total XP
            </Text>
          </View>
          <Text style={styles.progressLabel}>
            {reports.overall.achievementTotal
              ? `${Math.round(achievementProgress)}%`
              : '—'}
          </Text>
        </View>
        <View
          accessibilityRole="progressbar"
          accessibilityLabel={`${reports.overall.achievementsUnlocked} of ${reports.overall.achievementTotal} achievements unlocked`}
          accessibilityValue={{min: 0, max: reports.overall.achievementTotal, now: reports.overall.achievementsUnlocked}}
          style={styles.progressTrack}>
          <View style={[styles.progressFill, {width: `${achievementProgress}%`}]} />
        </View>
        <Text style={styles.caption}>
          {reports.overall.nextAchievement
            ? `Next: ${reports.overall.nextAchievement.title} · ${reports.overall.nextAchievement.progress}/${reports.overall.nextAchievement.target}`
            : 'All achievements unlocked.'}
        </Text>
      </View>

      <View style={styles.reportCard}>
        <Text style={styles.cardTitle}>Progress insights</Text>
        {selected.insights.map((insight, index) => (
          <Text key={`${index}-${insight}`} style={styles.body}>{insight}</Text>
        ))}
        <Text style={styles.caption}>
          Based on recorded workouts, synced step days, meal logs, and XP events. Missing step or nutrition data is not treated as zero activity or intake.
        </Text>
      </View>
    </View>
  );
}

function Metric({label, value, detail, comparisonText}) {
  return (
    <View style={styles.metric}>
      <Text style={styles.metricLabel}>{label}</Text>
      <Text style={styles.metricValue}>{value}</Text>
      <Text style={styles.metricDetail}>{detail}</Text>
      {comparisonText && <Text style={styles.comparison}>{comparisonText}</Text>}
    </View>
  );
}

const styles = StyleSheet.create({
  sectionHeader: {flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: spacing.lg, marginBottom: spacing.sm},
  eyebrow: {color: colors.tabInactive, fontSize: typography.caption, fontWeight: '800', letterSpacing: 0.8},
  title: {color: colors.text, fontSize: typography.body + 4, fontWeight: '900', marginTop: spacing.xxs},
  periodLabel: {color: colors.textMuted, fontSize: typography.caption + 1},
  periods: {flexDirection: 'row', gap: spacing.sm, marginBottom: spacing.sm},
  reportCard: {borderRadius: radii.md, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface, padding: spacing.md, marginBottom: spacing.md},
  cardTitle: {color: colors.text, fontSize: typography.body + 1, fontWeight: '800'},
  caption: {color: colors.tabInactive, fontSize: typography.caption, lineHeight: 17, marginTop: spacing.xs},
  metricGrid: {flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', marginTop: spacing.sm},
  metric: {width: '48%', minHeight: 90, justifyContent: 'center', borderRadius: radii.md, backgroundColor: colors.chrome, padding: spacing.sm, marginBottom: spacing.sm},
  metricLabel: {color: colors.tabInactive, fontSize: typography.caption - 1, fontWeight: '800', letterSpacing: 0.5},
  metricValue: {color: colors.accent, fontSize: typography.body + 1, fontWeight: '900', marginTop: spacing.xs},
  metricDetail: {color: colors.textMuted, fontSize: typography.caption, lineHeight: 16, marginTop: spacing.xs},
  comparison: {color: colors.textMuted, fontSize: typography.caption - 1, fontWeight: '700', marginTop: spacing.xs},
  achievementHeader: {flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center'},
  achievementCopy: {flex: 1},
  body: {color: colors.textMuted, fontSize: typography.caption + 1, lineHeight: 18, marginTop: spacing.xs},
  progressLabel: {color: colors.accent, fontSize: typography.body, fontWeight: '900', marginLeft: spacing.sm},
  progressTrack: {height: 8, borderRadius: 4, backgroundColor: colors.chrome, overflow: 'hidden', marginTop: spacing.md},
  progressFill: {height: '100%', backgroundColor: colors.accent, borderRadius: 4},
  emptyCard: {borderRadius: radii.md, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface, padding: spacing.md, marginTop: spacing.md},
});
