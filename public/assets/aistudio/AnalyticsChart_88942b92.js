import React from 'react';
import {ScrollView, StyleSheet, Text, View} from 'react-native';
const {colors, radii, spacing, typography} = require('../constants/theme');

const formatValue = value => {
  if (!Number.isFinite(value)) return '0';
  return value.toLocaleString(undefined, {maximumFractionDigits: 2});
};

export default function AnalyticsChart({
  title,
  subtitle,
  data,
  valueKey,
  color = colors.accent,
  emptyMessage = 'Log completed workouts to build this chart.',
}) {
  const chartData = Array.isArray(data) ? data : [];
  const values = chartData.map(item => Number.isFinite(item[valueKey]) ? item[valueKey] : null);
  const numericValues = values.filter(Number.isFinite);
  const maximum = numericValues.reduce((current, value) => Math.max(current, value), 0);

  return (
    <View style={styles.card}>
      <Text style={styles.title}>{title}</Text>
      <Text style={styles.subtitle}>{subtitle}</Text>
      {chartData.length === 0 || numericValues.length === 0 ? (
        <Text style={styles.empty}>{emptyMessage}</Text>
      ) : (
        <ScrollView horizontal showsHorizontalScrollIndicator={false}>
          <View style={styles.chart}>
            {chartData.map((item, index) => {
              const value = values[index];
              const height = maximum > 0 && value > 0 ? Math.max(4, (value / maximum) * 86) : 0;
              return (
                <View key={`${item.label}-${index}`} style={styles.column}>
                  <Text style={styles.value}>{value === null ? '—' : formatValue(value)}</Text>
                  <View style={styles.track}>
                    <View style={[styles.bar, {height, backgroundColor: color}]} />
                  </View>
                  <Text style={styles.label} numberOfLines={1}>{item.label}</Text>
                </View>
              );
            })}
          </View>
        </ScrollView>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    padding: spacing.md,
    marginBottom: spacing.md,
  },
  title: {color: colors.text, fontSize: typography.body + 2, fontWeight: '800'},
  subtitle: {color: colors.textMuted, fontSize: typography.caption + 1, marginTop: spacing.xs},
  empty: {color: colors.tabInactive, fontSize: typography.caption + 2, marginTop: spacing.lg},
  chart: {height: 142, flexDirection: 'row', alignItems: 'flex-end', paddingTop: spacing.sm},
  column: {width: 58, height: 128, alignItems: 'center', justifyContent: 'flex-end', marginRight: spacing.xs},
  value: {height: 17, color: colors.textMuted, fontSize: typography.caption - 1, textAlign: 'center'},
  track: {height: 88, width: 28, borderRadius: 4, backgroundColor: colors.chrome, justifyContent: 'flex-end', overflow: 'hidden'},
  bar: {width: '100%', borderTopLeftRadius: 4, borderTopRightRadius: 4},
  label: {height: 18, width: 58, color: colors.tabInactive, fontSize: typography.caption - 1, textAlign: 'center', marginTop: spacing.xs},
});
