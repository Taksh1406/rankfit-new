import React, {useEffect, useMemo, useRef, useState} from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  SafeAreaView,
  Share,
  ScrollView,
  StatusBar,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import {useCameraPermissions} from 'expo-camera';
import ActivityScreen from './src/screens/ActivityScreen';
import FuelScreen from './src/screens/FuelScreen';
import HomeScreen from './src/screens/HomeScreen';
import TabBar from './src/components/TabBar';
import styles from './src/constants/styles';
import useRankFitState from './src/hooks/useRankFitState';
import useStepTracking from './src/hooks/useStepTracking';
import MeScreen from './src/screens/MeScreen';
import ProgressScreen from './src/screens/ProgressScreen';
import TrainScreen from './src/screens/TrainScreen';
const ask = require('./src/services/fitnessAssistant');
const {getCompletedScheduledWorkoutCount, getScheduledDays, getWeeklyWorkoutCount, hasXpEvent} = require('./src/utils/analytics');
const {startOfWeek, today} = require('./src/utils/dates');
const {
  estimateMaintenanceCalories,
  isMinorProfile,
} = require('./src/utils/nutrition');
const {getXpProgress} = require('./src/utils/progression');
const {getStepAnalytics} = require('./src/utils/stepTracking');
const {
  lastForExercise,
  personalRecords,
  rankForExercise,
  validateWorkoutSetInput,
} = require('./src/utils/workouts');

export default function App() {
  const [tab, setTab] = useState('home');
  const [ex, setEx] = useState('');
  const [w, setW] = useState('');
  const [r, setR] = useState('');
  const [cmd, setCmd] = useState('');
  const [msg, setMsg] = useState('');
  const [cam, setCam] = useState(false);
  const [est, setEst] = useState(null);
  const [busy, setBusy] = useState(false);
  const [perm, reqPerm] = useCameraPermissions();
  const cref = useRef(null);
  const {
    S,
    addMeal,
    deleteMeal,
    awardWorkout,
    editMeal,
    logSet,
    prepareBackupExport,
    ready,
    setChallengeFrequency,
    setStepGoal,
    setWalkingChallenge,
    setExportError,
    setNutritionDayType,
    setNutritionGoal,
    setNutritionTargets,
    setProfile,
    setScheduleName,
    storageFailure,
    storageWarning,
    toggleScheduleDay,
    startStepTracking,
    syncStepRecords,
  } = useRankFitState();
  const stepConnection = useStepTracking({
    ready,
    stepGoal: S.stepGoal,
    stepTrackingStartedOn: S.stepTrackingStartedOn,
    startStepTracking,
    syncStepRecords,
  });

  useEffect(() => {
    if (storageWarning) {
      setMsg('Some saved entries were quarantined. Export the backup from Profile to keep the original data.');
    }
  }, [storageWarning]);

  const p = S.p;
  const currentDate = today();
  const stepStats = useMemo(
    () => getStepAnalytics(S.stepDays, S.stepGoal, currentDate),
    [S.stepDays, S.stepGoal, currentDate]
  );
  const maintenanceEstimate = p.maintenanceEstimateEnabled ? estimateMaintenanceCalories(p) : null;
  const isMinor = isMinorProfile(p);
  const {totalXp, level, levelProgress} = getXpProgress(S.xpEvents);
  const dailyXp = useMemo(
    () => S.xpEvents
      .filter(event => event.date === currentDate)
      .reduce((sum, event) => sum + event.points, 0),
    [S.xpEvents, currentDate]
  );
  const hasTodaySchedule = Object.prototype.hasOwnProperty.call(S.schedule, new Date().getDay());
  const todaySchedule = hasTodaySchedule ? (S.schedule[new Date().getDay()] || 'Workout') : null;
  const todayCompleted = hasXpEvent(S.xpEvents, `workout:${currentDate}`);
  const weekStart = startOfWeek();
  const weeklyWorkoutCount = getWeeklyWorkoutCount(S.xpEvents, weekStart, today());
  const prs = useMemo(() => personalRecords(S.sets), [S.sets]);

  async function snap() {
    setBusy(true);
    setEst(null);
    try {
      const pic = await cref.current.takePictureAsync({base64: true, quality: 0.4});
      setCam(false);
      const result = await ask([
        {type: 'image', source: {type: 'base64', media_type: 'image/jpeg', data: pic.base64}},
        {type: 'text', text: 'Identify the food and estimate typical portions. Reply with JSON only: {"items":[{"name":string,"kcal":number}]}. If it is not food, return {"items":[]}.'},
      ]);
      const items = (result.items || []).filter(item => item.kcal > 0);
      setEst(items.length
        ? {name: items.map(item => item.name).join(', '), kcal: String(Math.round(items.reduce((sum, item) => sum + item.kcal, 0)))}
        : {name: '', kcal: ''});
      if (!items.length) setMsg('No food detected. Try again or log it manually.');
    } catch (error) {
      setCam(false);
      setMsg(`Could not analyze the photo: ${error.message}`);
    }
    setBusy(false);
  }

  async function runCommand() {
    const text = cmd.trim();
    if (!text) return;
    setBusy(true);
    setMsg('');
    try {
      const command = await ask('Convert this gym and nutrition app command into JSON only. Schema: {"action":"log_set"|"last_set"|"log_meal"|"unknown","exercise":string,"weight":number,"reps":number,"meal":string,"kcal":number}. Weights are in kg. For log_meal without calories, estimate kcal. Command: ' + JSON.stringify(text));
      if (command.action === 'log_set') {
        const validation = validateWorkoutSetInput(command.exercise, command.weight, command.reps);
        if (!validation.valid) {
          setMsg(validation.error);
        } else {
          setMsg(logSet(command.exercise, command.weight, command.reps)
            ? `Logged ${validation.exercise}: ${validation.weight} kg × ${validation.reps}`
            : 'Could not save that set. Please try again.');
        }
      } else if (command.action === 'last_set') {
        const last = lastForExercise(S.sets, command.exercise || '');
        setMsg(last ? `Last ${last.ex}: ${last.w} kg × ${last.r} (${last.d})` : 'No record for that exercise yet.');
      } else if (command.action === 'log_meal') {
        setMsg(addMeal(command.meal, command.kcal, {
          category: 'snack',
          estimated: true,
          source: 'assistant-estimate',
        })
          ? `Added ${command.meal}, about ${Math.round(command.kcal)} kcal (estimate)`
          : 'Could not work out that meal.');
      } else {
        setMsg('Try: “log bench 60 kg 8 reps”');
      }
      setCmd('');
    } catch (error) {
      setMsg(`Error: ${error.message}`);
    }
    setBusy(false);
  }

  const last = useMemo(
    () => ex.trim() && lastForExercise(S.sets, ex),
    [S.sets, ex]
  );
  const rank = useMemo(
    () => ex.trim() && rankForExercise(ex, S.sets, p.w),
    [ex, S.sets, p.w]
  );
  const todaySets = useMemo(
    () => S.sets.filter(set => set.d === currentDate).length,
    [S.sets, currentDate]
  );
  const finishWorkout = () => {
    if (!todaySets) {
      setMsg('Log at least one set before completing your workout.');
      return;
    }
    awardWorkout(today(), todaySchedule || 'Workout completed');
    setMsg(todayCompleted ? 'Today’s workout is already complete.' : 'Workout complete! +50 XP');
  };
  const scheduledDays = getScheduledDays(S.schedule);
  const completedScheduledWorkouts = getCompletedScheduledWorkoutCount(scheduledDays, S.xpEvents, weekStart);
  const completedChallengeIds = new Set(S.xpEvents.filter(event => event.kind === 'challenge').map(event => event.id));
  const navigateToTab = nextTab => {
    setMsg('');
    setTab(nextTab);
  };
  const exportBackup = async () => {
    try {
      const message = await prepareBackupExport();
      const result = await Share.share({title: 'RankFit data backup', message});
      if (result.action === Share.sharedAction) setMsg('RankFit backup shared.');
    } catch (error) {
      const exportError = `Could not export backup: ${error.message || String(error)}`;
      if (storageFailure) {
        setExportError(exportError);
      } else {
        setMsg(exportError);
      }
    }
  };

  if (storageFailure) {
    return (
      <SafeAreaView style={styles.storageScreen}>
        <StatusBar barStyle="light-content" />
        <Text style={styles.storageTitle}>RankFit data needs attention</Text>
        <Text style={styles.storageText}>{storageFailure.message}</Text>
        <Text style={styles.storageText}>Your saved value has not been reset. Export a recovery backup before trying anything else.</Text>
        {!!storageFailure.exportError && <Text style={styles.storageText}>{storageFailure.exportError}</Text>}
        <TouchableOpacity activeOpacity={0.85} style={styles.primaryButton} onPress={exportBackup}>
          <Text style={styles.primaryButtonText}>EXPORT RECOVERY BACKUP</Text>
        </TouchableOpacity>
      </SafeAreaView>
    );
  }
  if (!ready) {
    return (
      <SafeAreaView style={styles.storageScreen}>
        <StatusBar barStyle="light-content" />
        <ActivityIndicator color="#F0C800" />
        <Text accessibilityLiveRegion="polite" style={styles.storageText}>Loading saved RankFit data…</Text>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.root}>
      <StatusBar barStyle="light-content" />
      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <View style={styles.appHeader}>
          <View>
            <Text style={styles.brand}>RANKFIT</Text>
            <Text style={styles.dateText}>{new Date().toLocaleDateString(undefined, {weekday: 'long', month: 'short', day: 'numeric'})}</Text>
          </View>
          <View style={styles.sessionBadge}>
            <Text style={styles.sessionBadgeText}>{todaySets} sets today</Text>
          </View>
        </View>

        <ScrollView
          style={styles.flex}
          contentContainerStyle={styles.content}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}>
          {tab === 'home' && (
            <HomeScreen
              addMeal={addMeal}
              currentDate={currentDate}
              dailyXp={dailyXp}
              logSet={logSet}
              S={S}
              setMsg={setMsg}
              stepStats={stepStats}
              todayCompleted={todayCompleted}
              todaySchedule={todaySchedule}
              todaySets={todaySets}
            />
          )}

          {tab === 'train' && (
            <TrainScreen
              ex={ex}
              finishWorkout={finishWorkout}
              last={last}
              logSet={logSet}
              prs={prs}
              rank={rank}
              r={r}
              currentDate={currentDate}
              scheduledDays={scheduledDays}
              setEx={setEx}
              setMsg={setMsg}
              setR={setR}
              setW={setW}
              sets={S.sets}
              todayCompleted={todayCompleted}
              todaySchedule={todaySchedule}
              w={w}
            />
          )}

          {tab === 'activity' && (
            <ActivityScreen
              S={S}
              currentDate={currentDate}
              stats={stepStats}
              healthStatus={stepConnection.status}
              connectionMessage={stepConnection.message}
              syncing={stepConnection.isSyncing}
              lastSyncedAt={stepConnection.lastSyncedAt}
              onSaveGoal={setStepGoal}
              onConnectOrSync={stepConnection.status === 'connected'
                ? stepConnection.syncNow
                : stepConnection.connectAndSync}
              onSetWalkingChallenge={setWalkingChallenge}
            />
          )}

          {tab === 'progress' && (
            <ProgressScreen
              completedChallengeIds={completedChallengeIds}
              completedScheduledWorkouts={completedScheduledWorkouts}
              level={level}
              levelProgress={levelProgress}
              S={S}
              currentDate={currentDate}
              scheduledDays={scheduledDays}
              setChallengeFrequency={setChallengeFrequency}
              totalXp={totalXp}
              weeklyWorkoutCount={weeklyWorkoutCount}
            />
          )}

          {tab === 'fuel' && (
            <FuelScreen
              addMeal={addMeal}
              busy={busy}
              cam={cam}
              cameraRef={cref}
              currentDate={currentDate}
              deleteMeal={deleteMeal}
              editMeal={editMeal}
              est={est}
              isMinor={isMinor}
              meals={S.meals}
              nutritionDayOverrides={S.nutritionDayOverrides}
              nutritionGoal={S.nutritionGoal}
              nutritionTargets={S.nutritionTargets}
              permission={perm}
              reqPerm={reqPerm}
              setCam={setCam}
              setEst={setEst}
              setNutritionDayType={setNutritionDayType}
              setNutritionGoal={setNutritionGoal}
              setNutritionTargets={setNutritionTargets}
              schedule={S.schedule}
              setMsg={setMsg}
              snap={snap}
            />
          )}

          {tab === 'profile' && (
            <MeScreen
              exportBackup={exportBackup}
              onOpenActivity={() => navigateToTab('activity')}
              onOpenFuel={() => navigateToTab('fuel')}
              p={p}
              S={S}
              scheduledDays={scheduledDays}
              setProfile={setProfile}
              setScheduleName={setScheduleName}
              maintenanceEstimate={maintenanceEstimate}
              toggleScheduleDay={toggleScheduleDay}
            />
          )}
        </ScrollView>

        {!!msg && (
          <Text accessibilityRole="alert" accessibilityLiveRegion="polite" style={styles.message}>
            {busy ? 'Working…' : msg}
          </Text>
        )}

        {tab === 'home' && (
          <View style={styles.commandDock}>
            <Text style={styles.countText}>Assistant text is sent to your configured service.</Text>
            <View style={styles.commandRow}>
              <TextInput
                style={styles.commandInput}
                value={cmd}
                onChangeText={setCmd}
                onSubmitEditing={runCommand}
                accessibilityLabel="Fitness assistant command"
                accessibilityHint="Enter a workout or meal command."
                placeholder="Ask: log bench 60 kg 8 reps"
                placeholderTextColor="#777F81"
                editable={!busy}
              />
              <TouchableOpacity activeOpacity={0.85} style={styles.goButton} onPress={runCommand} disabled={busy}>
                {busy ? <ActivityIndicator size="small" color="#101613" /> : <Text style={styles.goText}>GO</Text>}
              </TouchableOpacity>
            </View>
          </View>
        )}
        <TabBar
          activeTab={tab}
          onTabChange={navigateToTab}
        />
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
