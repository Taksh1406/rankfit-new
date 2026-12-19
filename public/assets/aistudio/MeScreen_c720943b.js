import React from 'react';
import {Text, TouchableOpacity, View} from 'react-native';
import Chip from '../components/Chip';
import Field from '../components/Field';
import styles from '../constants/styles';
import {isAdultProfile, isMinorProfile} from '../utils/nutrition';
const {WEEKDAYS} = require('../utils/dates');

export default function MeScreen({
  exportBackup,
  onOpenActivity,
  onOpenFuel,
  p,
  S,
  scheduledDays,
  setProfile,
  setScheduleName,
  maintenanceEstimate,
  toggleScheduleDay,
}) {
  const isAdult = isAdultProfile(p);
  const isMinor = isMinorProfile(p);

  return (
    <View>
      <View style={styles.sectionHeader}>
        <View><Text style={styles.eyebrow}>MY PROFILE</Text><Text style={styles.sectionTitle}>Body & goals</Text></View>
      </View>

      <View style={styles.infoStrip}>
        <Text style={styles.infoIcon}>①</Text>
        <View style={styles.flex}>
          <Text style={styles.infoLabel}>START WITH YOUR WEEK</Text>
          <Text style={styles.infoText}>Choose your training days and name each workout.</Text>
        </View>
      </View>

      <View style={styles.listHeader}>
        <Text style={styles.sectionTitleSmall}>Weekly workout schedule</Text>
        <Text style={styles.countText}>Choose your days</Text>
      </View>
      <View style={styles.optionGrid}>
        {WEEKDAYS.map((day, index) => (
          <Chip
            key={day}
            active={Object.prototype.hasOwnProperty.call(S.schedule, index)}
            label={day}
            onPress={() => toggleScheduleDay(index)}
          />
        ))}
      </View>
      {scheduledDays.map(day => (
        <View key={day} style={styles.scheduleNameRow}>
          <Text style={styles.scheduleDay}>{WEEKDAYS[day]}</Text>
          <Field
            value={S.schedule[day]}
            setValue={value => setScheduleName(day, value)}
            placeholder="Workout name (e.g. Push day)"
            icon="✎"
          />
        </View>
      ))}

      <Text style={styles.inputLabel}>SEX</Text>
      <View style={styles.segmentRow}>
        <Chip active={p.sex === 'm'} label="Male" icon="♂" onPress={() => setProfile('sex', 'm')} />
        <Chip active={p.sex === 'f'} label="Female" icon="♀" onPress={() => setProfile('sex', 'f')} />
      </View>

      <Text style={styles.inputLabel}>BODY DETAILS</Text>
      <View style={styles.row}>
        <Field value={p.age} setValue={value => setProfile('age', value)} placeholder="Age" numeric icon="#" />
        <Field value={p.h} setValue={value => setProfile('h', value)} placeholder="Height (cm)" numeric icon="CM" />
      </View>
      <Field value={p.w} setValue={value => setProfile('w', value)} placeholder="Weight (kg)" numeric icon="KG" />

      <Text style={styles.inputLabel}>ACTIVITY LEVEL</Text>
      <View style={styles.optionGrid}>
        {[
          [1.2, 'Sedentary', '🛋'],
          [1.375, 'Light', '🚶'],
          [1.55, 'Moderate', '🏃'],
          [1.725, 'Very active', '🔥'],
        ].map(([value, label, icon]) => (
          <Chip key={value} active={p.act === value} label={label} icon={icon} onPress={() => setProfile('act', value)} />
        ))}
      </View>

      <View style={styles.targetCard}>
        <Text style={styles.targetLabel}>{isAdult ? 'OPTIONAL ADULT ESTIMATE' : 'NUTRITION GUIDANCE'}</Text>
        {isAdult ? (
          <>
            <Text style={styles.targetText}>
              {p.maintenanceEstimateEnabled
                ? maintenanceEstimate
                  ? `Estimated maintenance: about ${maintenanceEstimate} kcal per day.`
                  : 'Complete your profile details to view this estimate.'
                : 'An approximate maintenance estimate is available if you choose to show it.'}
            </Text>
            <TouchableOpacity
              activeOpacity={0.85}
              style={styles.secondaryButton}
              onPress={() => setProfile('maintenanceEstimateEnabled', !p.maintenanceEstimateEnabled)}>
              <Text style={styles.secondaryButtonText}>
                {p.maintenanceEstimateEnabled ? 'HIDE ESTIMATE' : 'SHOW ESTIMATE'}
              </Text>
            </TouchableOpacity>
            <Text style={styles.targetDisclaimer}>Estimate only, not a recommendation or medical advice.</Text>
          </>
        ) : (
          <Text style={styles.targetText}>
            {isMinor
              ? 'Your body needs energy for growth and activity. Regular meals and a variety of foods can support wellbeing; ask a trusted adult or healthcare professional for personal guidance.'
              : 'Add your age to see which nutrition guidance is available. Calorie estimates are only shown to adults.'}
          </Text>
        )}
      </View>

      <TouchableOpacity activeOpacity={0.85} style={styles.secondaryButton} onPress={exportBackup}>
        <Text style={styles.secondaryButtonText}>EXPORT DATA BACKUP</Text>
      </TouchableOpacity>

      <View style={styles.listHeader}>
        <Text style={styles.sectionTitleSmall}>Privacy & permissions</Text>
      </View>
      <View style={styles.targetCard}>
        <Text style={styles.targetText}>
          Health Connect is read-only and managed in Activity. Camera access is requested in Fuel when you scan a meal. Assistant text and photos go to your configured HTTPS service; no service is configured by default.
        </Text>
      </View>
      <TouchableOpacity activeOpacity={0.85} style={styles.secondaryButton} onPress={onOpenActivity}>
        <Text style={styles.secondaryButtonText}>HEALTH CONNECT</Text>
      </TouchableOpacity>
      <TouchableOpacity activeOpacity={0.85} style={styles.secondaryButton} onPress={onOpenFuel}>
        <Text style={styles.secondaryButtonText}>CAMERA & MEAL SCAN</Text>
      </TouchableOpacity>
    </View>
  );
}
