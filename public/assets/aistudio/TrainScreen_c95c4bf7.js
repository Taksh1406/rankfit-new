import React, {useMemo} from 'react';
import {Text, TouchableOpacity, View, ScrollView} from 'react-native';
import Chip from '../components/Chip';
import Field from '../components/Field';
import styles from '../constants/styles';
const {validateWorkoutSetInput} = require('../utils/workouts');
const {getExerciseNames} = require('../utils/trainingAnalytics');

export default function TrainScreen({
  ex,
  finishWorkout,
  last,
  logSet,
  prs,
  rank,
  r,
  currentDate,
  scheduledDays,
  setEx,
  setMsg,
  setR,
  setW,
  sets,
  todayCompleted,
  todaySchedule,
  w,
}) {
  const recentSets = sets.slice(-15).reverse();
  const exerciseLibrary = useMemo(() => {
    const saved = getExerciseNames(sets, currentDate);
    const namesByKey = new Map();
    ['Bench Press', 'Squat', 'Deadlift', 'Pull Up', ...saved].forEach(name => {
      const key = name.trim().toLowerCase().replace(/[^a-z0-9]/g, '');
      if (!namesByKey.has(key)) namesByKey.set(key, name.trim());
    });
    return [...namesByKey.values()];
  }, [sets, currentDate]);

  return (
    <View>
      <View style={styles.sectionHeader}>
        <View>
          <Text style={styles.eyebrow}>{"TODAY'S WORKOUT"}</Text>
          <Text style={styles.sectionTitle}>Log a set</Text>
        </View>
        <View style={styles.liveBadge}><View style={styles.liveDot} /><Text style={styles.liveText}>LIVE</Text></View>
      </View>

      <View style={styles.scheduleTodayCard}>
        <Text style={styles.scheduleTodayIcon}>{todaySchedule ? '📅' : '💡'}</Text>
        <View style={styles.flex}>
          <Text style={styles.infoLabel}>{todaySchedule ? 'ON YOUR SCHEDULE' : 'TODAY'}</Text>
          <Text style={styles.infoText}>{todaySchedule || (scheduledDays.length ? 'Rest day' : 'Set your weekly plan in Me')}</Text>
        </View>
        {todayCompleted && <Text style={styles.doneTag}>DONE</Text>}
      </View>

      <Text style={styles.inputLabel}>EXERCISE LIBRARY</Text>
      <Text style={styles.countText}>Popular lifts and saved exercises</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.quickRow}>
        {exerciseLibrary.map(label => (
          <Chip key={label.toLowerCase()} active={ex === label} label={label} onPress={() => setEx(label)} />
        ))}
      </ScrollView>

      <Field value={ex} setValue={setEx} placeholder="Exercise name" icon="◎" />
      <View style={styles.row}>
        <Field value={w} setValue={setW} placeholder="Weight (kg)" numeric icon="KG" />
        <Field value={r} setValue={setR} placeholder="Reps" numeric icon="#" />
      </View>

      {!!last && (
        <View style={styles.infoStrip}>
          <Text style={styles.infoIcon}>↻</Text>
          <View style={styles.flex}>
            <Text style={styles.infoLabel}>LAST PERFORMANCE</Text>
            <Text style={styles.infoText}>{last.w} kg × {last.r} · {last.d}</Text>
          </View>
        </View>
      )}
      {!!rank && (
        <View style={styles.rankCard}>
          <Text style={styles.rankIcon}>◆</Text>
          <View style={styles.flex}><Text style={styles.rankLabel}>STRENGTH RANK</Text><Text style={styles.rankText}>{rank}</Text></View>
        </View>
      )}

      <TouchableOpacity
        activeOpacity={0.85}
        style={styles.primaryButton}
        onPress={() => {
          const validation = validateWorkoutSetInput(ex, w, r);
          if (!validation.valid) {
            setMsg(validation.error);
            return;
          }
          if (logSet(ex, w, r)) {
            setW('');
            setR('');
            setMsg('Set logged. Keep moving.');
          } else {
            setMsg('Could not save that set. Please try again.');
          }
        }}>
        <Text style={styles.primaryButtonText}>＋  LOG SET</Text>
      </TouchableOpacity>

      <TouchableOpacity
        activeOpacity={0.85}
        style={[styles.secondaryButton, todayCompleted && styles.completedButton]}
        onPress={finishWorkout}>
        <Text style={[styles.secondaryButtonText, todayCompleted && styles.completedButtonText]}>
          {todayCompleted ? '✓ WORKOUT COMPLETE · 50 XP EARNED' : 'FINISH WORKOUT · EARN 50 XP'}
        </Text>
      </TouchableOpacity>

      <View style={styles.listHeader}>
        <Text style={styles.sectionTitleSmall}>Workout history</Text>
        <Text style={styles.countText}>{sets.length} total</Text>
      </View>
      {sets.length === 0
        ? <View style={styles.emptyCard}><Text style={styles.emptyIcon}>🏋️</Text><Text style={styles.emptyTitle}>Ready for the first set</Text><Text style={styles.emptyText}>Choose an exercise and log your start.</Text></View>
        : recentSets.map((set, index) => (
            <View key={`${set.d}-${index}`} style={styles.logRow}>
              <View style={styles.logIcon}><Text style={styles.logIconText}>#{sets.length - index}</Text></View>
              <View style={styles.flex}><Text style={styles.logName}>{set.ex}</Text><Text style={styles.logDate}>{set.d}</Text></View>
              <Text style={styles.logStats}>{set.w} kg <Text style={styles.logReps}>× {set.r}</Text></Text>
            </View>
          ))}

      <View style={styles.listHeader}>
        <Text style={styles.sectionTitleSmall}>Personal records</Text>
        <Text style={styles.countText}>Best weight × reps</Text>
      </View>
      {prs.length === 0
        ? <View style={styles.emptyCard}><Text style={styles.emptyIcon}>🏆</Text><Text style={styles.emptyTitle}>Your PR board starts here</Text><Text style={styles.emptyText}>Log sets to see your best weight and reps.</Text></View>
        : prs.map(record => (
            <View key={record.ex.toLowerCase()} style={styles.prRow}>
              <View style={styles.prIcon}><Text style={styles.prIconText}>PR</Text></View>
              <View style={styles.flex}><Text style={styles.logName}>{record.ex}</Text><Text style={styles.logDate}>{record.d}</Text></View>
              <Text style={styles.logStats}>{record.w} kg <Text style={styles.logReps}>× {record.r}</Text></Text>
            </View>
          ))}
    </View>
  );
}
