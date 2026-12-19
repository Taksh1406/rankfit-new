import React from 'react';
import {StyleSheet, Text, TextInput, View} from 'react-native';
const {colors, radii, spacing, typography, components} = require('../constants/theme');

export default function Field({value, setValue, placeholder, numeric = false, icon}) {
  return (
    <View style={styles.wrap}>
      {!!icon && <Text style={styles.icon}>{icon}</Text>}
      <TextInput
        style={styles.input}
        value={String(value ?? '')}
        onChangeText={setValue}
        placeholder={placeholder}
        accessibilityLabel={placeholder}
        accessibilityHint={numeric ? 'Enter a number.' : 'Enter text.'}
        placeholderTextColor={colors.placeholder}
        keyboardType={numeric ? 'decimal-pad' : 'default'}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    height: components.fieldHeight,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
    marginBottom: spacing.md - 2,
    marginHorizontal: spacing.xxs,
  },
  icon: {
    width: 42,
    textAlign: 'center',
    color: colors.accent,
    fontSize: typography.caption + 1,
    fontWeight: '900',
  },
  input: {
    flex: 1,
    height: components.fieldHeight,
    color: colors.text,
    fontSize: typography.input,
    paddingRight: spacing.md,
  },
});
