import React, {useMemo} from 'react';
import {StyleSheet, Text, View} from 'react-native';
import StepAnalyticsDashboard from '../components/StepAnalyticsDashboard';
import StepTrackerCard from '../components/StepTrackerCard';
import styles from '../constants/styles';
import {colors, radii, spacing, typography} from '../constants/theme';
import {getAchievementProgress} from '../utils/achievements';

export default function ActivityScreen({
  S,
  currentDate,
  stats,
  healthStatus,
  connectionMessage,
  syncing,
  lastSyncedAt,
  onSaveGoal,
  onConnectOrSync,
  onSetWalkingChallenge,
}) {
  const walkingAchievements = useMemo(
    () => getAchievementProgress(S, currentDate).filter(item =>
      item.metric === 'step-threshold' || item.metric === 'step-goal-days'
    ),
    [S, currentDate]
  );

  return (
    <View>
      <View style={styles.sectionHeader}>
        <View>
          <Text style={styles.eyebrow}>DAILY MOVEMENT</Text>
          <Text style={styles.sectionTitle}>Activity</Text>
        </View>
      </View>
      <StepTrackerCard
        stats={stats}
        stepGoal={S.stepGoal}
        onSaveGoal={onSaveGoal}
        connectionStatus={healthStatus}
        connectionMessage={connectionMessage}
        syncing={syncing}
        lastSyncedAt={lastSyncedAt}
        onConnectOrSync={onConnectOrSync}
      />
      <StepAnalyticsDashboard
        S={S}
        currentDate={currentDate}
        stats={stats}
        healthStatus={healthStatus}
        onSetWalkingChallenge={onSetWalkingChallenge}
      />

      <View style={styles.listHeader}>
        <Text style={styles.sectionTitleSmall}>Walking achievements</Text>
        <Text style={styles.countText}>Verified step records</Text>
      </View>
      <View style={localStyles.achievementCard}>
        {walkingAchievements.map(item => (
          <View key={item.id} style={localStyles.achievementRow}>
            <View style={styles.flex}>
              <Text style={localStyles.title}>{item.title}</Text>
              <Text style={localStyles.detail}>{item.description}</Text>
            </View>
            <Text style={localStyles.progress}>
              {item.unlocked ? '✓' : `${item.progress}/${item.target}`}
            </Text>
          </View>
        ))}
        {!walkingAchievements.some(item => item.unlocked) && healthStatus === 'unsupported' && (
          <Text style={localStyles.detail}>Connect Health Connect on Android to track verified walking achievements.</Text>
        )}
      </View>
    </View>
  );
}

const localStyles = StyleSheet.create({
  achievementCard: {borderRadius: radii.md, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface, paddingHorizontal: spacing.md, marginBottom: spacing.md},
  achievementRow: {minHeight: 64, flexDirection: 'row', alignItems: 'center', borderBottomWidth: 1, borderBottomColor: colors.border, paddingVertical: spacing.sm},
  title: {color: colors.text, fontSize: typography.body, fontWeight: '800'},
  detail: {color: colors.tabInactive, fontSize: typography.caption + 1, lineHeight: 17, marginTop: spacing.xs},
  progress: {color: colors.accent, fontSize: typography.body, fontWeight: '900', marginLeft: spacing.md},
});
