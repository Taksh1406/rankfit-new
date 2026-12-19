import React from 'react';
import {StyleSheet, Text, TouchableOpacity, View} from 'react-native';
const {TAB_ITEMS} = require('../navigation/tabs');
const {colors, components, radii, typography} = require('../constants/theme');

export default function TabBar({activeTab, onTabChange}) {
  return (
    <View accessibilityRole="tablist" style={styles.bar}>
      {TAB_ITEMS.map(([key, icon, label]) => (
        <TouchableOpacity
          key={key}
          accessibilityRole="tab"
          accessibilityLabel={label}
          accessibilityState={{selected: activeTab === key}}
          hitSlop={4}
          activeOpacity={0.8}
          onPress={() => onTabChange(key)}
          style={[styles.tab, activeTab === key && styles.tabActive]}>
          <Text style={styles.icon}>{icon}</Text>
          <Text style={[styles.label, activeTab === key && styles.labelActive]}>{label}</Text>
        </TouchableOpacity>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    height: components.tabBarHeight,
    flexDirection: 'row',
    backgroundColor: colors.chrome,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    paddingHorizontal: 3,
    paddingTop: 5,
    paddingBottom: 5,
  },
  tab: {
    flex: 1,
    borderRadius: radii.md,
    justifyContent: 'center',
    alignItems: 'center',
    minWidth: 0,
    marginHorizontal: 2,
  },
  tabActive: {backgroundColor: colors.accent},
  icon: {fontSize: typography.input, height: 20},
  label: {color: colors.tabInactive, fontSize: 9, fontWeight: '800', letterSpacing: 0.1},
  labelActive: {color: colors.accentInk},
});
