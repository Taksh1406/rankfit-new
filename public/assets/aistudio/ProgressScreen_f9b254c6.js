import React from 'react';
import {Text, View} from 'react-native';
import Chip from '../components/Chip';
import TrainingAnalyticsDashboard from '../components/TrainingAnalyticsDashboard';
import UnifiedProgressDashboard from '../components/UnifiedProgressDashboard';
import styles from '../constants/styles';
import {XP_PER_LEVEL} from '../utils/progression';

export default function ProgressScreen({
  completedChallengeIds,
  completedScheduledWorkouts,
  level,
  levelProgress,
  S,
  currentDate,
  scheduledDays,
  setChallengeFrequency,
  totalXp,
  weeklyWorkoutCount,
}) {
  return (
    <View>
      <View style={styles.sectionHeader}>
        <View><Text style={styles.eyebrow}>YOUR JOURNEY</Text><Text style={styles.sectionTitle}>Progress</Text></View>
        <View style={styles.calorieBadge}><Text style={styles.calorieBadgeText}>{totalXp} XP</Text></View>
      </View>

      <View style={styles.levelCard}>
        <View style={styles.levelTop}>
          <View>
            <Text style={styles.levelEyebrow}>CURRENT LEVEL</Text>
            <Text style={styles.levelNumber}>LEVEL {level}</Text>
          </View>
          <Text style={styles.levelEmblem}>✦</Text>
        </View>
        <View style={styles.levelTrack}><View style={[styles.levelFill, {width: `${(levelProgress / XP_PER_LEVEL) * 100}%`}]} /></View>
        <Text style={styles.levelCaption}>{levelProgress} / {XP_PER_LEVEL} XP to level {level + 1}</Text>
        <Text style={styles.levelRules}>Workout 50 XP · challenge 100 XP · quest and achievement rewards shown below</Text>
      </View>

      <View style={styles.progressStats}>
        <View style={styles.statCard}>
          <Text style={styles.statNumber}>{weeklyWorkoutCount}</Text>
          <Text style={styles.statCaption}>WORKOUTS THIS WEEK</Text>
        </View>
        <View style={styles.statCard}>
          <Text style={styles.statNumber}>{scheduledDays.length ? `${completedScheduledWorkouts}/${scheduledDays.length}` : '—'}</Text>
          <Text style={styles.statCaption}>SCHEDULED DAYS DONE</Text>
        </View>
      </View>

      <UnifiedProgressDashboard S={S} currentDate={currentDate} />
      <TrainingAnalyticsDashboard S={S} currentDate={currentDate} includeStepAchievements={false} />

      <View style={styles.listHeader}>
        <Text style={styles.sectionTitleSmall}>Weight challenges</Text>
        <Text style={styles.countText}>{S.challengeFrequency === 7 ? 'Every week' : 'Every 2 weeks'}</Text>
      </View>
      <View style={styles.segmentRow}>
        <Chip active={S.challengeFrequency === 7} label="Weekly" onPress={() => setChallengeFrequency(7)} />
        <Chip active={S.challengeFrequency === 14} label="Every 2 weeks" onPress={() => setChallengeFrequency(14)} />
      </View>
      {S.challenges.length === 0
        ? <View style={styles.emptyCard}><Text style={styles.emptyIcon}>🎯</Text><Text style={styles.emptyTitle}>Log a lift to unlock challenges</Text><Text style={styles.emptyText}>Your first challenge will build from your PR.</Text></View>
        : S.challenges.map(challenge => {
            const complete = completedChallengeIds.has(`challenge:${challenge.id}`);
            return (
              <View key={challenge.id} style={styles.challengeCard}>
                <View style={styles.challengeIcon}><Text style={styles.challengeIconText}>{complete ? '✓' : '↑'}</Text></View>
                <View style={styles.flex}>
                  <Text style={styles.challengeTitle}>{challenge.ex}</Text>
                  <Text style={styles.challengeDetails}>{challenge.weight} kg × {challenge.reps} reps · +100 XP</Text>
                  <Text style={styles.challengeHint}>{complete ? 'Challenge complete!' : 'Try it with steady form; stop if it feels unsafe.'}</Text>
                </View>
                {complete && <Text style={styles.challengeXp}>+100</Text>}
              </View>
            );
          })}
    </View>
  );
}
