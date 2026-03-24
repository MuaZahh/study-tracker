import React, { useMemo } from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { useTheme } from '@/src/components/common/ThemeContext';
import { ThemeColors, Typography, BorderRadius } from '@/src/constants/theme';
import { formatLocalDate } from '@/src/lib/dates';
import { sw, sh, ms } from '@/src/constants/responsive';

const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const CARD_HEIGHT = ms(46, 0.3);

interface CalendarStripProps {
  selectedDate: string; // YYYY-MM-DD
  onSelectDate: (date: string) => void;
}

export const CalendarStrip = React.memo(function CalendarStrip({ selectedDate, onSelectDate }: CalendarStripProps) {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);

  const today = new Date();
  const todayStr = formatLocalDate(today);
  const todayDay = today.getDay();

  // Build Mon–Sun of the current week
  const days = useMemo(() => {
    const result = [];
    const day = today.getDay(); // 0=Sun, 1=Mon, ...
    const mondayOffset = day === 0 ? -6 : 1 - day;
    for (let i = 0; i < 7; i++) {
      const d = new Date(today);
      d.setDate(d.getDate() + mondayOffset + i);
      const dateStr = formatLocalDate(d);
      result.push({
        label: DAYS[d.getDay()].toUpperCase(),
        date: d.getDate(),
        dateStr,
        isToday: dateStr === todayStr,
        isSelected: dateStr === selectedDate,
      });
    }
    return result;
  }, [todayDay, selectedDate]);

  return (
    <View style={styles.container}>
      {days.map((day, i) => {
        const isActive = day.isSelected;
        return (
          <TouchableOpacity
            key={i}
            style={styles.dayColumn}
            onPress={() => onSelectDate(day.dateStr)}
            activeOpacity={0.7}
          >
            <Text style={[
              styles.dayLabel,
              isActive && styles.dayLabelActive,
            ]}>
              {day.label}
            </Text>
            <View style={[
              styles.dateCard,
              isActive && styles.dateCardActive,
              !isActive && day.isToday && styles.dateCardToday,
            ]}>
              <Text style={[
                styles.dateText,
                isActive && styles.dateTextActive,
                !isActive && day.isToday && styles.dateTextToday,
              ]}>
                {day.date}
              </Text>
            </View>
          </TouchableOpacity>
        );
      })}
    </View>
  );
});

const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    container: {
      flexDirection: 'row',
      width: '100%',
    },
    dayColumn: {
      flex: 1,
      alignItems: 'center',
      gap: sh(6),
    },
    dayLabel: {
      ...Typography.overline,
      color: colors.secondaryText,
    },
    dayLabelActive: {
      color: colors.primaryText,
    },
    dateCard: {
      height: CARD_HEIGHT,
      aspectRatio: 1,
      borderRadius: BorderRadius.md,
      backgroundColor: colors.card,
      alignItems: 'center',
      justifyContent: 'center',
    },
    dateCardActive: {
      backgroundColor: colors.accent,
    },
    dateCardToday: {
      borderWidth: 1.5,
      borderColor: colors.accent,
    },
    dateText: {
      ...Typography.bodyLead,
      color: colors.secondaryText,
    },
    dateTextActive: {
      color: colors.accentText,
    },
    dateTextToday: {
      color: colors.accent,
    },
  });
