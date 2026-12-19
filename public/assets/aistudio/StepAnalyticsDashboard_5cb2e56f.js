import React, {useMemo} from 'react';
import {StyleSheet, Text, TouchableOpacity, View} from 'react-native';
import AnalyticsChart from './AnalyticsChart';
import {getWalkingChallengeProgress, WALKING_CHALLENGES} from '../utils/stepTracking';
import {colors, radii, spacing, typography} from '../constants/theme';

const formatNumber = value => Number.isFinite(value) ? Math.round(value).toLocaleString() : '—';

export default function StepAnalyticsDashboard({
  S,
  currentDate,
  stats,
  healthStatus,
  onSetWalkingChallenge,
}) {
  const challenge = useMemo(
    () => getWalkingChallengeProgress(S.stepDays, S.walkingChallenge, currentDate),
    [S.stepDays, S.walkingChallenge, currentDate]
  );
  const challengeProgress = challenge.target
    ? Math.min(100, (challenge.progress / challenge.target) * 100)
    : 0;
  const challengeValue = challenge.challengeId === 'walk-50k-week'
    ? formatNumber(challenge.rawProgress)
    : String(challenge.progress);

  return (
    <View>
      <View style={styles.header}>
        <Text style={styles.title}>Step analytics</Text>
        <Text style={styles.caption}>Health Connect history · synced days only</Text>
      </View>
      <View style={styles.metrics}>
        <Metric label="AVERAGE DAILY" value={formatNumber(stats.averageDailySteps)} detail={`${stats.trackedDays} tracked days`} />
        <Metric
          label="HIGHEST DAY"
          value={stats.highestDay ? formatNumber(stats.highestDay.steps) : '—'}
          detail={stats.highestDay ? stats.highestDay.date : 'No synced data'}
        />
      </View>
      <View style={styles.metrics}>
        <Metric
          label="THIS WEEK"
          value={formatNumber(stats.weekly.totalSteps)}
          detail={`${stats.weekly.trackedDays}/7 days synced · ${stats.weekly.goalDays} goal days`}
        />
        <Metric
          label="THIS MONTH"
          value={formatNumber(stats.monthly.totalSteps)}
          detail={`${stats.monthly.trackedDays} days synced · ${stats.monthly.goalDays} goal days`}
        />
      </View>
      <Text style={styles.helper}>
        Goal completion: this week {stats.weekly.goalPercentage === null ? '—' : `${stats.weekly.goalPercentage}% of synced days`}
        {' · '}this month {stats.monthly.goalPercentage === null ? '—' : `${stats.monthly.goalPercentage}% of synced days`}
      </Text>

      <AnalyticsChart
        title="Daily steps"
        subtitle="Last 7 calendar days"
        data={stats.dailySeries.map(item => ({label: item.date.slice(5), steps: item.value}))}
        valueKey="steps"
        color={colors.accent}
        emptyMessage="No daily step history has synced yet."
      />
      <AnalyticsChart
        title="Weekly steps"
        subtitle="Last 6 weeks · totals include synced days only"
        data={stats.weeklySeries.map(item => ({label: item.label, steps: item.value}))}
        valueKey="steps"
        color={colors.success}
        emptyMessage="Weekly step history will appear after a sync."
      />
      <AnalyticsChart
        title="Monthly steps"
        subtitle="Last 6 calendar months · totals include synced days only"
        data={stats.monthlySeries.map(item => ({label: item.label, steps: item.value}))}
        valueKey="steps"
        color="#9B8AFB"
        emptyMessage="Monthly step history will appear after a sync."
      />
      <Text style={styles.helper}>
        An em dash means there is no synced value for that date; it is not counted as zero activity.
      </Text>

      <View style={styles.challengeCard}>
        <View style={styles.challengeHeader}>
          <Text style={styles.challengeTitle}>Optional weekly walking challenge</Text>
          {challenge.rewardXp > 0 && (
            <Text style={styles.reward}>+{challenge.rewardXp} XP</Text>
          )}
        </View>
        {healthStatus === 'unsupported' ? (
          <Text style={styles.challengeCopy}>
            Weekly walking challenges need Android Health Connect, which is not supported on this platform.
          </Text>
        ) : challenge.status === 'in-progress' || challenge.status === 'complete' ? (
          <>
            <Text style={styles.challengeCopy}>{challenge.title}</Text>
            <View style={styles.challengeTrack}>
              <View style={[styles.challengeFill, {width: `${challengeProgress}%`}]} />
            </View>
            <Text style={styles.challengeCopy}>
              {challengeValue}/{formatNumber(challenge.target)} · {challenge.status === 'complete' ? 'Complete' : 'In progress'}
            </Text>
          </>
        ) : (
          <>
            <Text style={styles.challengeCopy}>
              {challenge.status === 'expired'
                ? 'Last week’s challenge is saved. Choose one for this week.'
                : 'Choose one challenge for this week. Your choice locks for the week.'}
            </Text>
            <View style={styles.challengeOptions}>
              {WALKING_CHALLENGES.map(option => (
                <TouchableOpacity
                  key={option.id}
                  accessibilityRole="button"
                  accessibilityLabel={`Start weekly challenge: ${option.title}`}
                  style={styles.challengeOption}
                  onPress={() => onSetWalkingChallenge(option.id)}>
                  <Text style={styles.optionText}>{option.title}</Text>
                  <Text style={styles.optionReward}>+{option.rewardXp} XP</Text>
                </TouchableOpacity>
              ))}
            </View>
          </>
        )}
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

const styles = StyleSheet.create({
  header: {marginTop: spacing.md, marginBottom: spacing.sm},
  title: {color: colors.text, fontSize: typography.body + 3, fontWeight: '900'},
  caption: {color: colors.tabInactive, fontSize: typography.caption + 1, marginTop: spacing.xs},
  metrics: {flexDirection: 'row', gap: spacing.sm, marginBottom: spacing.sm},
  metric: {flex: 1, minHeight: 82, justifyContent: 'center', borderRadius: radii.md, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface, padding: spacing.md},
  metricLabel: {color: colors.tabInactive, fontSize: typography.caption - 1, fontWeight: '800'},
  metricValue: {color: colors.accent, fontSize: typography.body + 3, fontWeight: '900', marginTop: spacing.xs},
  metricDetail: {color: colors.textMuted, fontSize: typography.caption, marginTop: spacing.xs},
  helper: {color: colors.tabInactive, fontSize: typography.caption + 1, lineHeight: 17, marginBottom: spacing.md},
  challengeCard: {borderRadius: radii.md, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface, padding: spacing.md, marginBottom: spacing.md},
  challengeHeader: {flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center'},
  challengeTitle: {flex: 1, color: colors.text, fontSize: typography.body, fontWeight: '800'},
  reward: {color: colors.accent, fontSize: typography.caption, fontWeight: '900', marginLeft: spacing.xs},
  challengeCopy: {color: colors.textMuted, fontSize: typography.caption + 1, lineHeight: 18, marginTop: spacing.sm},
  challengeTrack: {height: 8, borderRadius: 4, backgroundColor: colors.chrome, overflow: 'hidden', marginTop: spacing.md},
  challengeFill: {height: '100%', backgroundColor: colors.accent, borderRadius: 4},
  challengeOptions: {marginTop: spacing.sm},
  challengeOption: {minHeight: 48, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderRadius: radii.md, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.chrome, paddingHorizontal: spacing.md, marginTop: spacing.sm},
  optionText: {flex: 1, color: colors.text, fontSize: typography.caption + 1, fontWeight: '700'},
  optionReward: {color: colors.accent, fontSize: typography.caption, fontWeight: '900', marginLeft: spacing.sm},
});
