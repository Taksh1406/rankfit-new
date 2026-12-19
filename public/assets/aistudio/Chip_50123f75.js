import React from 'react';
import {StyleSheet, Text, TouchableOpacity} from 'react-native';
const {colors, radii, spacing, typography} = require('../constants/theme');

export default function Chip({active, label, onPress, icon}) {
  return (
    <TouchableOpacity
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{selected: Boolean(active)}}
      hitSlop={2}
      activeOpacity={0.75}
      onPress={onPress}
      style={[styles.chip, active && styles.chipActive]}>
      {!!icon && <Text style={styles.icon}>{icon}</Text>}
      <Text style={[styles.text, active && styles.textActive]}>{label}</Text>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  chip: {
    minHeight: 44,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    paddingHorizontal: spacing.md,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: spacing.xxs,
  },
  chipActive: {backgroundColor: colors.accent, borderColor: colors.accent},
  icon: {fontSize: typography.body, marginRight: spacing.xs + 2},
  text: {color: colors.textMuted, fontSize: typography.body, fontWeight: '700'},
  textActive: {color: colors.accentInk},
});
