import React, {useMemo, useState} from 'react';
import {ScrollView, StyleSheet, Text, TouchableOpacity, View} from 'react-native';
import AnalyticsChart from './AnalyticsChart';
import Chip from './Chip';
import WorkoutCalendar from './WorkoutCalendar';
import styles from '../constants/styles';
import {getAchievementProgress} from '../utils/achievements';
import {
  getCompletedWorkoutCount,
  getExerciseNames,
  getExerciseProgression,
  getExternalLoadVolume,
  getMuscleGroupDistribution,
  getPersonalRecordHistory,
  getTrainingDayCount,
  getTrainingSeries,
  getWorkoutHistory,
  normalizeExerciseName,
} from '../utils/trainingAnalytics';
import {getQuestProgress} from '../utils/quests';
import {getWorkoutConsistency, getWorkoutStreaks} from '../utils/streaks';
const {colors, radii, spacing, typography} = require('../constants/theme');

const PERIOD_OPTIONS = [
  ['7d', '7 DAYS'],
  ['30d', '30 DAYS'],
  ['90d', '90 DAYS'],
  ['all', 'ALL TIME'],
];
const HISTORY_DATES_PER_PAGE = 14;
const EMPTY_ARRAY = Object.freeze([]);
const EMPTY_OBJECT = Object.freeze({});

const prettyNumber = value => Number.isFinite(value)
  ? value.toLocaleString(undefined, {maximumFractionDigits: 2})
  : '0';

export default function TrainingAnalyticsDashboard({S, currentDate, includeStepAchievements = true}) {
  const [period, setPeriod] = useState('7d');
  const [selectedExercise, setSelectedExercise] = useState('');
  const [selectedHistoryExercise, setSelectedHistoryExercise] = useState('');
  const [historyDatesShown, setHistoryDatesShown] = useState(HISTORY_DATES_PER_PAGE);
  const state = S || {};
  const sets = useMemo(
    () => Array.isArray(state.sets) ? state.sets : EMPTY_ARRAY,
    [state.sets]
  );
  const xpEvents = useMemo(
    () => Array.isArray(state.xpEvents) ? state.xpEvents : EMPTY_ARRAY,
    [state.xpEvents]
  );
  const stepDays = useMemo(
    () => Array.isArray(state.stepDays) ? state.stepDays : EMPTY_ARRAY,
    [state.stepDays]
  );
  const schedule = useMemo(
    () => state.schedule && typeof state.schedule === 'object' && !Array.isArray(state.schedule)
      ? state.schedule
      : EMPTY_OBJECT,
    [state.schedule]
  );
  const series = useMemo(
    () => getTrainingSeries(sets, period, currentDate),
    [sets, period, currentDate]
  );
  const totalVolume = useMemo(
    () => getExternalLoadVolume(sets, period, currentDate),
    [sets, period, currentDate]
  );
  const trainingDays = useMemo(
    () => getTrainingDayCount(sets, period, currentDate),
    [sets, period, currentDate]
  );
  const completedWorkouts = useMemo(
    () => getCompletedWorkoutCount(xpEvents, period, currentDate),
    [xpEvents, period, currentDate]
  );
  const exercises = useMemo(
    () => getExerciseNames(sets, currentDate),
    [sets, currentDate]
  );
  const effectiveExercise = selectedExercise && exercises.some(exercise =>
    normalizeExerciseName(exercise) === normalizeExerciseName(selectedExercise)
  ) ? selectedExercise : exercises[0] || '';
  const progression = useMemo(() => effectiveExercise
    ? getExerciseProgression(sets, effectiveExercise, period, currentDate)
    : null, [sets, effectiveExercise, period, currentDate]);
  const records = useMemo(
    () => getPersonalRecordHistory(sets, period, currentDate),
    [sets, period, currentDate]
  );
  const history = useMemo(
    () => getWorkoutHistory(sets, period, currentDate, selectedHistoryExercise || undefined),
    [sets, period, currentDate, selectedHistoryExercise]
  );
  const distribution = useMemo(
    () => getMuscleGroupDistribution(sets, period, currentDate),
    [sets, period, currentDate]
  );
  const streaks = useMemo(
    () => getWorkoutStreaks(xpEvents, schedule, currentDate),
    [xpEvents, schedule, currentDate]
  );
  const consistency = useMemo(
    () => getWorkoutConsistency(xpEvents, schedule, currentDate),
    [xpEvents, schedule, currentDate]
  );
  const achievements = useMemo(
    () => getAchievementProgress({sets, xpEvents, stepDays}, currentDate),
    [sets, xpEvents, stepDays, currentDate]
  );
  const visibleAchievements = includeStepAchievements
    ? achievements
    : achievements.filter(achievement => !achievement.metric.startsWith('step-'));
  const quests = useMemo(
    () => getQuestProgress({xpEvents, schedule}, currentDate),
    [xpEvents, schedule, currentDate]
  );
  const historyPage = useMemo(() => {
    const groups = [];
    for (const item of history) {
      let group = groups[groups.length - 1];
      if (!group || group.date !== item.date) {
        if (groups.length >= historyDatesShown) return {groups, hasMore: true};
        group = {date: item.date, entries: []};
        groups.push(group);
      }
      group.entries.push(item);
    }
    return {groups, hasMore: false};
  }, [history, historyDatesShown]);

  return (
    <View>
      <View style={styles.listHeader}>
        <Text style={styles.sectionTitleSmall}>Training analytics</Text>
        <Text style={styles.countText}>Actual logged data</Text>
      </View>
      <View style={localStyles.periodRow}>
        {PERIOD_OPTIONS.map(([value, label]) => (
          <Chip
            key={value}
            active={period === value}
            label={label}
            onPress={() => {
              setPeriod(value);
              setHistoryDatesShown(HISTORY_DATES_PER_PAGE);
            }}
          />
        ))}
      </View>

      <View style={localStyles.statRow}>
        <MetricCard label="EXTERNAL-LOAD VOLUME" value={`${prettyNumber(totalVolume)} kg·reps`} />
        <MetricCard label="TRAINING DAYS" value={String(trainingDays)} />
      </View>
      <View style={localStyles.statRow}>
        <MetricCard label="COMPLETED WORKOUTS" value={String(completedWorkouts)} />
        <MetricCard label="PERIOD" value={period === 'all' ? 'All time' : `Rolling ${period}`} />
      </View>
      <Text style={localStyles.helper}>
        Volume is external load (weight × reps); workout counts use completed-workout XP events.
      </Text>

      <AnalyticsChart
        title="External-load volume"
        subtitle="kg × reps per period bucket"
        data={series}
        valueKey="externalLoadVolume"
      />
      <AnalyticsChart
        title="Training frequency"
        subtitle="Distinct days with valid set records"
        data={series}
        valueKey="trainingDayCount"
        color={colors.success}
      />
      <AnalyticsChart
        title="Muscle-group distribution"
        subtitle="Primary mapped group; unknown exercises remain unclassified"
        data={distribution.map(item => ({label: item.muscleGroup, volume: item.externalLoadVolume}))}
        valueKey="volume"
        color="#9B8AFB"
      />

      <View style={styles.listHeader}>
        <Text style={styles.sectionTitleSmall}>Exercise progression</Text>
        <Text style={styles.countText}>Choose an exercise</Text>
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={localStyles.exerciseRow}>
        {exercises.map(exercise => (
          <Chip
            key={normalizeExerciseName(exercise)}
            active={normalizeExerciseName(effectiveExercise) === normalizeExerciseName(exercise)}
            label={exercise}
            onPress={() => setSelectedExercise(exercise)}
          />
        ))}
      </ScrollView>
      {!progression ? (
        <Text style={localStyles.helper}>Log a set to see exercise-specific progression.</Text>
      ) : (
        <>
          <View style={localStyles.statRow}>
            <MetricCard
              label="BEST RECORDED WEIGHT"
              value={progression.bestWeight ? `${prettyNumber(progression.bestWeight.weight)} kg` : '—'}
              detail={progression.bestWeight ? `${progression.bestWeight.reps} reps · ${progression.bestWeight.date}` : ''}
            />
            <MetricCard
              label="BEST RECORDED REPS"
              value={progression.bestReps ? `${prettyNumber(progression.bestReps.reps)} reps` : '—'}
              detail={progression.bestReps ? `${prettyNumber(progression.bestReps.weight)} kg · ${progression.bestReps.date}` : ''}
            />
          </View>
          <AnalyticsChart
            title="Estimated 1RM trend"
            subtitle="Epley estimate from sets of 1–12 reps; not a measured max"
            data={progression.estimatedOneRepMaxTrend.map(point => ({
              label: point.date.slice(5),
              estimate: point.estimatedOneRepMax,
            }))}
            valueKey="estimate"
            color="#68B7FF"
          />
          <Text style={localStyles.helper}>
            Estimates are calculated from the strongest set logged on each date. Use recorded performance as the source of truth.
          </Text>
        </>
      )}

      <View style={styles.listHeader}>
        <Text style={styles.sectionTitleSmall}>Personal record history</Text>
        <Text style={styles.countText}>{records.length} milestones</Text>
      </View>
      {records.length === 0 ? (
        <EmptyText text="New best-weight or same-weight rep milestones will appear here." />
      ) : records.map((record, index) => (
        <View key={`${record.date}-${normalizeExerciseName(record.exercise)}-${index}`} style={localStyles.historyRow}>
          <Text style={localStyles.recordBadge}>PR</Text>
          <View style={localStyles.historyCopy}>
            <Text style={localStyles.historyTitle}>{record.exercise}</Text>
            <Text style={localStyles.historyDetail}>{record.weight} kg × {record.reps} reps · {record.date}</Text>
          </View>
        </View>
      ))}

      <View style={styles.listHeader}>
        <Text style={styles.sectionTitleSmall}>Workout consistency</Text>
        <Text style={styles.countText}>Rest days don’t break streaks</Text>
      </View>
      {!streaks.hasSchedule && (
        <Text style={localStyles.helper}>Set planned workout days to track a rest-day-aware streak.</Text>
      )}
      <View style={localStyles.statRow}>
        <MetricCard label="CURRENT STREAK" value={`${streaks.current} planned workouts`} />
        <MetricCard label="LONGEST STREAK" value={`${streaks.longest} planned workouts`} />
      </View>
      <View style={localStyles.statRow}>
        <MetricCard
          label="THIS WEEK"
          value={consistency.weekly.planned ? `${consistency.weekly.completed}/${consistency.weekly.planned}` : '—'}
          detail={consistency.weekly.percentage === null ? 'No planned days' : `${consistency.weekly.percentage}% of planned days`}
        />
        <MetricCard
          label="THIS MONTH"
          value={consistency.monthly.planned ? `${consistency.monthly.completed}/${consistency.monthly.planned}` : '—'}
          detail={consistency.monthly.percentage === null ? 'No planned days' : `${consistency.monthly.percentage}% of planned days`}
        />
      </View>
      <WorkoutCalendar xpEvents={xpEvents} schedule={schedule} sets={sets} asOfDate={currentDate} />

      <View style={styles.listHeader}>
        <Text style={styles.sectionTitleSmall}>Daily and weekly quests</Text>
        <Text style={styles.countText}>Workouts only · no calorie rewards</Text>
      </View>
      <QuestCard quest={quests.daily} />
      <QuestCard quest={quests.weekly} />

      <View style={styles.listHeader}>
        <Text style={styles.sectionTitleSmall}>Achievements</Text>
        <Text style={styles.countText}>
          {visibleAchievements.filter(achievement => achievement.unlocked).length}/{visibleAchievements.length} unlocked
        </Text>
      </View>
      {visibleAchievements.map(achievement => (
        <View key={achievement.id} style={[localStyles.achievementRow, achievement.unlocked && localStyles.unlockedRow]}>
          <View style={localStyles.historyCopy}>
            <Text style={localStyles.historyTitle}>{achievement.title}</Text>
            <Text style={localStyles.historyDetail}>{achievement.description}</Text>
            <Text style={localStyles.achievementProgress}>
              {achievement.unlocked
                ? `Unlocked ${achievement.unlockedAt} · +${achievement.xp} XP`
                : `${achievement.progress}/${achievement.target} progress · +${achievement.xp} XP`}
            </Text>
          </View>
          <Text style={localStyles.achievementIcon}>{achievement.unlocked ? '✓' : '◇'}</Text>
        </View>
      ))}

      <View style={styles.listHeader}>
        <Text style={styles.sectionTitleSmall}>Workout history</Text>
        <Text style={styles.countText}>{history.length} sets</Text>
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={localStyles.exerciseRow}>
        <Chip
          active={!selectedHistoryExercise}
          label="All exercises"
          onPress={() => {
            setSelectedHistoryExercise('');
            setHistoryDatesShown(HISTORY_DATES_PER_PAGE);
          }}
        />
        {exercises.map(exercise => (
          <Chip
            key={`history-${normalizeExerciseName(exercise)}`}
            active={normalizeExerciseName(selectedHistoryExercise) === normalizeExerciseName(exercise)}
            label={exercise}
            onPress={() => {
              setSelectedHistoryExercise(exercise);
              setHistoryDatesShown(HISTORY_DATES_PER_PAGE);
            }}
          />
        ))}
      </ScrollView>
      {history.length === 0 ? (
        <EmptyText text="No sets are recorded for this filter yet." />
      ) : historyPage.groups.map(({date, entries}) => (
        <View key={date} style={localStyles.workoutDay}>
          <View style={localStyles.workoutDayHeader}>
            <Text style={localStyles.historyTitle}>{date}</Text>
            <Text style={localStyles.historyDetail}>{entries.length} sets</Text>
          </View>
          {entries.map((entry, index) => (
            <View key={`${date}-${normalizeExerciseName(entry.exercise)}-${index}`} style={localStyles.historyRow}>
              <View style={localStyles.historyCopy}>
                <Text style={localStyles.historyTitle}>{entry.exercise}</Text>
                <Text style={localStyles.historyDetail}>{entry.weight} kg × {entry.reps} reps</Text>
              </View>
            </View>
          ))}
          {historyPage.hasMore && (
            <TouchableOpacity
              accessibilityRole="button"
              style={localStyles.loadMoreButton}
              onPress={() => setHistoryDatesShown(count => count + HISTORY_DATES_PER_PAGE)}>
              <Text style={localStyles.loadMoreText}>SHOW OLDER WORKOUT DATES</Text>
            </TouchableOpacity>
          )}
        </View>
      ))}
    </View>
  );
}

function MetricCard({label, value, detail}) {
  return (
    <View style={localStyles.metricCard}>
      <Text style={localStyles.metricLabel}>{label}</Text>
      <Text style={localStyles.metricValue}>{value}</Text>
      {!!detail && <Text style={localStyles.metricDetail}>{detail}</Text>}
    </View>
  );
}

function QuestCard({quest}) {
  const progress = quest.target ? Math.min(quest.progress / quest.target, 1) : 0;
  return (
    <View style={localStyles.questCard}>
      <View style={localStyles.questTop}>
        <Text style={localStyles.historyTitle}>{quest.title}</Text>
        <Text style={localStyles.questReward}>{quest.rewardXp ? `+${quest.rewardXp} XP` : 'REST'}</Text>
      </View>
      {quest.restDay ? (
        <Text style={localStyles.historyDetail}>Recovery day — no workout is required or rewarded today.</Text>
      ) : (
        <>
          <View style={localStyles.questTrack}>
            <View style={[localStyles.questFill, {width: `${progress * 100}%`}]} />
          </View>
          <Text style={localStyles.historyDetail}>
            {quest.progress}/{quest.target} completed workout days · {quest.status === 'complete' ? 'Complete' : 'In progress'}
          </Text>
        </>
      )}
    </View>
  );
}

function EmptyText({text}) {
  return (
    <View style={localStyles.emptyCard}>
      <Text style={localStyles.historyDetail}>{text}</Text>
    </View>
  );
}

const localStyles = StyleSheet.create({
  periodRow: {flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, marginBottom: spacing.sm},
  statRow: {flexDirection: 'row', gap: spacing.sm, marginBottom: spacing.sm},
  metricCard: {flex: 1, minHeight: 76, justifyContent: 'center', borderRadius: radii.md, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface, padding: spacing.md},
  metricLabel: {color: colors.tabInactive, fontSize: typography.caption - 1, fontWeight: '800', letterSpacing: 0.6},
  metricValue: {color: colors.accent, fontSize: typography.body + 3, fontWeight: '900', marginTop: spacing.xs},
  metricDetail: {color: colors.textMuted, fontSize: typography.caption, marginTop: spacing.xs},
  helper: {color: colors.tabInactive, fontSize: typography.caption + 1, lineHeight: 17, marginBottom: spacing.md},
  exerciseRow: {paddingBottom: spacing.sm},
  historyRow: {minHeight: 56, flexDirection: 'row', alignItems: 'center', borderBottomWidth: 1, borderBottomColor: colors.border, paddingVertical: spacing.sm},
  recordBadge: {width: 36, height: 30, textAlign: 'center', textAlignVertical: 'center', color: colors.accent, fontSize: typography.caption, fontWeight: '900', marginRight: spacing.sm},
  historyCopy: {flex: 1},
  historyTitle: {color: colors.text, fontSize: typography.body, fontWeight: '800'},
  historyDetail: {color: colors.tabInactive, fontSize: typography.caption + 1, marginTop: spacing.xs},
  achievementRow: {minHeight: 72, flexDirection: 'row', alignItems: 'center', borderBottomWidth: 1, borderBottomColor: colors.border, paddingVertical: spacing.sm, paddingHorizontal: spacing.xs},
  unlockedRow: {backgroundColor: '#18251B'},
  achievementProgress: {color: colors.accent, fontSize: typography.caption, fontWeight: '700', marginTop: spacing.xs},
  achievementIcon: {color: colors.success, fontSize: 22, fontWeight: '900', marginHorizontal: spacing.sm},
  questCard: {borderRadius: radii.md, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface, padding: spacing.md, marginBottom: spacing.sm},
  questTop: {flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center'},
  questReward: {color: colors.accent, fontSize: typography.caption, fontWeight: '900', marginLeft: spacing.sm},
  questTrack: {height: 7, borderRadius: 4, backgroundColor: colors.chrome, overflow: 'hidden', marginTop: spacing.md, marginBottom: spacing.sm},
  questFill: {height: '100%', backgroundColor: colors.accent, borderRadius: 4},
  emptyCard: {borderRadius: radii.md, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface, padding: spacing.md, marginBottom: spacing.sm},
  workoutDay: {borderRadius: radii.md, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface, marginBottom: spacing.sm, paddingHorizontal: spacing.md},
  workoutDayHeader: {minHeight: 42, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderBottomWidth: 1, borderBottomColor: colors.border},
  loadMoreButton: {minHeight: 44, borderRadius: radii.md, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.chrome, alignItems: 'center', justifyContent: 'center', marginBottom: spacing.md},
  loadMoreText: {color: colors.accent, fontSize: typography.caption, fontWeight: '900'},
});
