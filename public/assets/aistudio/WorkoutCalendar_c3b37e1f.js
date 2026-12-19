import React, {useState} from 'react';
import {StyleSheet, Text, TouchableOpacity, View} from 'react-native';
import {getWorkoutCalendar, getWorkoutDateDetails} from '../utils/streaks';
const {shiftMonth, WEEKDAYS} = require('../utils/dates');
const {colors, radii, spacing, typography} = require('../constants/theme');

const monthStart = date => `${date.slice(0, 7)}-01`;

export default function WorkoutCalendar({xpEvents, schedule, sets, asOfDate}) {
  const [monthNavigation, setMonthNavigation] = useState(null);
  const [selection, setSelection] = useState({asOfDate, date: asOfDate});
  const selectedDate = selection.asOfDate === asOfDate ? selection.date : asOfDate;
  const selectDate = date => setSelection({asOfDate, date});
  const currentMonth = monthStart(asOfDate);
  const displayMonth = monthNavigation && monthNavigation.baseMonth === currentMonth
    ? monthNavigation.displayMonth
    : currentMonth;

  const displayedDate = new Date(`${displayMonth}T00:00:00.000Z`);
  const year = displayedDate.getUTCFullYear();
  const month = displayedDate.getUTCMonth() + 1;
  const weeks = getWorkoutCalendar(xpEvents, schedule, year, month, asOfDate);
  const selectedDetails = getWorkoutDateDetails(xpEvents, schedule, sets, selectedDate, asOfDate);
  const title = displayedDate.toLocaleDateString(undefined, {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  });
  const selectedTitle = selectedDetails
    ? new Date(`${selectedDetails.date}T12:00:00.000Z`).toLocaleDateString(undefined, {
        weekday: 'long',
        month: 'long',
        day: 'numeric',
        year: 'numeric',
        timeZone: 'UTC',
      })
    : '';
  const statusText = selectedDetails && ({
    completed: 'Workout completed',
    planned: `Planned: ${selectedDetails.workoutName}`,
    missed: `Scheduled workout not marked complete: ${selectedDetails.workoutName}`,
    rest: 'Rest day',
    future: 'No workout scheduled',
  })[selectedDetails.status];

  return (
    <View style={styles.card}>
      <View style={styles.header}>
        <Text style={styles.title}>Workout calendar</Text>
        <View style={styles.monthControls}>
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel="Previous month"
            onPress={() => {
              const previousMonth = shiftMonth(displayMonth, -1);
              setMonthNavigation({baseMonth: currentMonth, displayMonth: previousMonth});
              selectDate(previousMonth);
            }}
            style={styles.monthButton}>
            <Text style={styles.monthButtonText}>‹</Text>
          </TouchableOpacity>
          <Text style={styles.monthTitle}>{title}</Text>
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel="Next month"
            disabled={displayMonth >= currentMonth}
            onPress={() => {
              const nextMonth = shiftMonth(displayMonth, 1);
              setMonthNavigation({baseMonth: currentMonth, displayMonth: nextMonth});
              selectDate(nextMonth);
            }}
            style={[styles.monthButton, displayMonth >= currentMonth && styles.disabledButton]}>
            <Text style={styles.monthButtonText}>›</Text>
          </TouchableOpacity>
        </View>
      </View>

      <View style={styles.grid}>
        {WEEKDAYS.map(day => <Text key={day} style={styles.weekday}>{day}</Text>)}
      </View>
      {weeks.map((week, index) => (
        <View key={`week-${index}`} style={styles.grid}>
          {week.map((day, dayIndex) => day ? (
            <TouchableOpacity
              key={day.date}
              accessibilityRole="button"
              accessibilityLabel={`${day.date}: ${day.status}. Select date`}
              accessibilityState={{selected: selectedDate === day.date}}
              hitSlop={4}
              onPress={() => selectDate(day.date)}
              style={[styles.day, styles[day.status], selectedDate === day.date && styles.selectedDay]}>
              <Text style={[styles.dayText, day.status === 'completed' && styles.completedText]}>{day.day}</Text>
            </TouchableOpacity>
          ) : <View key={`blank-${index}-${dayIndex}`} style={styles.day} />)}
        </View>
      ))}
      {!!selectedDetails && (
        <View style={styles.selectedDetails}>
          <Text style={styles.selectedTitle}>{selectedTitle}</Text>
          <Text style={styles.selectedStatus}>{statusText}</Text>
          {selectedDetails.sets.length
            ? selectedDetails.sets.map((set, index) => (
                <Text key={`${set.exercise}-${index}`} style={styles.setDetail}>
                  {set.exercise} · {set.weight} kg × {set.reps} reps
                </Text>
              ))
            : <Text style={styles.setDetail}>No set records for this date.</Text>}
        </View>
      )}
      <View style={styles.legend}>
        <Legend color={colors.success} label="Completed" />
        <Legend color="#80691D" label="Planned / missed" />
        <Legend color={colors.border} label="Rest / future" />
      </View>
    </View>
  );
}

function Legend({color, label}) {
  return (
    <View style={styles.legendItem}>
      <View style={[styles.legendDot, {backgroundColor: color}]} />
      <Text style={styles.legendText}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {borderRadius: radii.md, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface, padding: spacing.md, marginBottom: spacing.md},
  header: {marginBottom: spacing.sm},
  title: {color: colors.text, fontSize: typography.body + 2, fontWeight: '800'},
  monthControls: {flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: spacing.sm},
  monthButton: {width: 36, height: 32, alignItems: 'center', justifyContent: 'center', borderRadius: radii.md, backgroundColor: colors.chrome},
  disabledButton: {opacity: 0.35},
  monthButtonText: {color: colors.accent, fontSize: 24, lineHeight: 28, fontWeight: '800'},
  monthTitle: {color: colors.textMuted, fontSize: typography.body, fontWeight: '700'},
  grid: {flexDirection: 'row', justifyContent: 'space-between'},
  weekday: {flex: 1, color: colors.tabInactive, fontSize: typography.caption, textAlign: 'center', paddingVertical: spacing.xs, fontWeight: '800'},
  day: {flex: 1, aspectRatio: 1, margin: 2, borderRadius: radii.md, borderWidth: 1, borderColor: 'transparent', alignItems: 'center', justifyContent: 'center'},
  selectedDay: {borderWidth: 2, borderColor: colors.accent},
  dayText: {color: colors.textMuted, fontSize: typography.caption + 1},
  completed: {backgroundColor: '#21382A', borderColor: colors.success},
  completedText: {color: colors.success, fontWeight: '900'},
  planned: {backgroundColor: '#342C19', borderColor: '#80691D'},
  missed: {backgroundColor: '#342C19', borderColor: '#80691D'},
  rest: {backgroundColor: colors.chrome},
  future: {backgroundColor: colors.background, borderColor: colors.border},
  selectedDetails: {borderTopWidth: 1, borderTopColor: colors.border, paddingTop: spacing.sm, marginTop: spacing.sm},
  selectedTitle: {color: colors.text, fontSize: typography.body, fontWeight: '800'},
  selectedStatus: {color: colors.accent, fontSize: typography.caption + 1, fontWeight: '700', marginTop: spacing.xs},
  setDetail: {color: colors.textMuted, fontSize: typography.caption + 1, marginTop: spacing.xs},
  legend: {flexDirection: 'row', justifyContent: 'space-between', marginTop: spacing.md},
  legendItem: {flexDirection: 'row', alignItems: 'center'},
  legendDot: {width: 8, height: 8, borderRadius: 4, marginRight: spacing.xs},
  legendText: {color: colors.tabInactive, fontSize: typography.caption - 1},
});
