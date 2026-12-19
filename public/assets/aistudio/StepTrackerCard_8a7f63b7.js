import React, {useState} from 'react';
import {ActivityIndicator, StyleSheet, Text, TextInput, TouchableOpacity, View} from 'react-native';
import {colors, radii, spacing, typography} from '../constants/theme';

const formatSteps = value => Number.isSafeInteger(value) ? value.toLocaleString() : '—';

const statusCopy = {
  checking: 'Checking Health Connect…',
  connected: 'Health Connect connected · foreground sync',
  'permission-required': 'Connect Health Connect to read real step totals.',
  'permission-denied': 'Step permission is off. You can try again in Health Connect.',
  unavailable: 'Health Connect is unavailable on this device.',
  'update-required': 'Install or update Health Connect to continue.',
  unsupported: 'Step tracking is not available on this platform.',
  error: 'Step data could not be loaded.',
};

export default function StepTrackerCard({
  stats,
  stepGoal,
  onSaveGoal,
  connectionStatus,
  connectionMessage,
  syncing,
  lastSyncedAt,
  onConnectOrSync,
}) {
  const [goalDraft, setGoalDraft] = useState(String(stepGoal));
  const [goalMessage, setGoalMessage] = useState('');
  const known = stats.todayKnown;
  const progressWidth = known
    ? `${Math.min(100, (stats.today / stats.todayGoal) * 100)}%`
    : '0%';
  const statusText = connectionMessage || statusCopy[connectionStatus] || statusCopy.error;
  const unavailable = connectionStatus === 'unsupported' || connectionStatus === 'unavailable';
  const actionLabel = syncing
    ? 'SYNCING STEPS…'
    : connectionStatus === 'connected'
      ? 'SYNC STEPS'
      : 'CONNECT HEALTH CONNECT';

  const saveGoal = () => {
    if (onSaveGoal(goalDraft)) {
      setGoalDraft(String(Number(goalDraft)));
      setGoalMessage('Daily step goal saved.');
    } else {
      setGoalMessage('Enter a positive whole-number step goal.');
    }
  };

  return (
    <View style={styles.card}>
      <View style={styles.header}>
        <View style={styles.icon}><Text style={styles.iconText}>↗</Text></View>
        <View style={styles.headerCopy}>
          <Text style={styles.eyebrow}>DAILY MOVEMENT</Text>
          <Text style={styles.title}>Steps</Text>
        </View>
        <Text style={styles.activity}>
          {known
            ? stats.activityStatus === 'goal-reached'
              ? 'GOAL REACHED'
              : stats.activityStatus === 'no-activity'
                ? 'NO STEPS RECORDED'
                : 'IN PROGRESS'
            : 'NO SYNCED DATA'}
        </Text>
      </View>

      <View style={styles.stepsRow}>
        <Text style={styles.steps}>{known ? formatSteps(stats.today) : '—'}</Text>
        <Text style={styles.goal}>/ {formatSteps(stepGoal)} steps</Text>
      </View>
      <View
        accessibilityRole="progressbar"
        accessibilityLabel="Today's step goal progress"
        accessibilityValue={{
          min: 0,
          max: stepGoal,
          now: known ? Math.min(stats.today, stepGoal) : 0,
          text: known ? `${stats.todayPercentage}% completed` : 'No synced step data',
        }}
        style={styles.track}>
        <View style={[styles.fill, {width: progressWidth}]} />
      </View>
      <View style={styles.statsRow}>
        <Text style={styles.stat}>
          {known ? `${stats.todayPercentage}% complete` : 'Progress unavailable'}
        </Text>
        <Text style={styles.stat}>
          {known ? `${formatSteps(stats.todayRemaining)} to goal` : 'Connect to sync'}
        </Text>
      </View>
      <View style={styles.details}>
        <Text style={styles.detail}>
          {known
            ? `${stats.estimatedDistanceKm.toFixed(2)} km estimated · about 0.75 m per step`
            : 'Walking distance appears after a successful health sync.'}
        </Text>
        <Text style={styles.connection}>{statusText}</Text>
        {lastSyncedAt && connectionStatus === 'connected' && (
          <Text style={styles.synced}>Last synced {new Date(lastSyncedAt).toLocaleTimeString()}</Text>
        )}
      </View>

      <View style={styles.goalRow}>
        <TextInput
          accessibilityLabel="Daily step goal"
          accessibilityHint="Enter a positive whole number of steps."
          keyboardType="number-pad"
          value={goalDraft}
          onChangeText={value => {
            setGoalDraft(value);
            setGoalMessage('');
          }}
          style={styles.goalInput}
          placeholder="Daily goal"
          placeholderTextColor={colors.placeholder}
        />
        <TouchableOpacity
          accessibilityRole="button"
          style={styles.goalButton}
          onPress={saveGoal}>
          <Text style={styles.goalButtonText}>SAVE GOAL</Text>
        </TouchableOpacity>
      </View>
      {!!goalMessage && <Text accessibilityLiveRegion="polite" style={styles.feedback}>{goalMessage}</Text>}
      <TouchableOpacity
        accessibilityRole="button"
        accessibilityLabel={actionLabel}
        disabled={syncing || unavailable || connectionStatus === 'checking'}
        onPress={onConnectOrSync}
        style={[styles.actionButton, (syncing || unavailable || connectionStatus === 'checking') && styles.disabled]}>
        {syncing
          ? <ActivityIndicator size="small" color={colors.accentInk} />
          : <Text style={styles.actionText}>{actionLabel}</Text>}
      </TouchableOpacity>
      <Text style={styles.privacy}>
        Read-only Health Connect data · syncs while RankFit is open · no manual steps or background access.
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {borderRadius: radii.md, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface, padding: spacing.md, marginBottom: spacing.md},
  header: {flexDirection: 'row', alignItems: 'center'},
  icon: {width: 38, height: 38, borderRadius: radii.md, backgroundColor: colors.chrome, alignItems: 'center', justifyContent: 'center', marginRight: spacing.sm},
  iconText: {color: colors.accent, fontSize: 22, fontWeight: '900'},
  headerCopy: {flex: 1},
  eyebrow: {color: colors.tabInactive, fontSize: typography.caption - 1, fontWeight: '800', letterSpacing: 0.8},
  title: {color: colors.text, fontSize: typography.body + 3, fontWeight: '900', marginTop: spacing.xxs},
  activity: {color: colors.accent, fontSize: typography.caption - 1, fontWeight: '900', textAlign: 'right', maxWidth: 112},
  stepsRow: {flexDirection: 'row', alignItems: 'baseline', marginTop: spacing.md},
  steps: {color: colors.text, fontSize: 32, fontWeight: '900'},
  goal: {color: colors.textMuted, fontSize: typography.body, marginLeft: spacing.xs},
  track: {height: 10, borderRadius: 6, backgroundColor: colors.chrome, overflow: 'hidden', marginTop: spacing.sm},
  fill: {height: '100%', backgroundColor: colors.accent, borderRadius: 6},
  statsRow: {flexDirection: 'row', justifyContent: 'space-between', marginTop: spacing.xs},
  stat: {color: colors.textMuted, fontSize: typography.caption + 1, fontWeight: '700'},
  details: {marginTop: spacing.md},
  detail: {color: colors.textMuted, fontSize: typography.caption + 1},
  connection: {color: colors.accent, fontSize: typography.caption + 1, marginTop: spacing.xs},
  synced: {color: colors.tabInactive, fontSize: typography.caption, marginTop: spacing.xxs},
  goalRow: {flexDirection: 'row', gap: spacing.sm, marginTop: spacing.md},
  goalInput: {flex: 1, minHeight: 44, borderRadius: radii.md, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.chrome, color: colors.text, paddingHorizontal: spacing.md, fontSize: typography.input},
  goalButton: {minHeight: 44, minWidth: 104, paddingHorizontal: spacing.md, borderRadius: radii.md, backgroundColor: colors.chrome, borderWidth: 1, borderColor: colors.border, alignItems: 'center', justifyContent: 'center'},
  goalButtonText: {color: colors.accent, fontSize: typography.caption, fontWeight: '900'},
  feedback: {color: colors.textMuted, fontSize: typography.caption + 1, marginTop: spacing.xs},
  actionButton: {minHeight: 46, borderRadius: radii.md, backgroundColor: colors.accent, alignItems: 'center', justifyContent: 'center', marginTop: spacing.md},
  actionText: {color: colors.accentInk, fontSize: typography.caption + 1, fontWeight: '900'},
  disabled: {opacity: 0.55},
  privacy: {color: colors.tabInactive, fontSize: typography.caption, lineHeight: 15, marginTop: spacing.sm},
});
