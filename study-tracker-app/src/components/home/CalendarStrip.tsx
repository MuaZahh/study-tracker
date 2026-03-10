import React, { useMemo } from 'react';
import { View, Text, StyleSheet, Platform, TouchableOpacity } from 'react-native';
import Svg, { Circle as SvgCircle } from 'react-native-svg';
import { useTheme } from '@/src/components/common/ThemeContext';
import { FontFamily, ThemeColors, Typography } from '@/src/constants/theme';
import { formatLocalDate } from '@/src/lib/dates';
import { sw } from '@/src/constants/responsive';

const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const CIRCLE_SIZE = sw(42);

interface CalendarStripProps {
  selectedDate: string; // YYYY-MM-DD
  onSelectDate: (date: string) => void;
}

export function CalendarStrip({ selectedDate, onSelectDate }: CalendarStripProps) {
  const { colors, isDark } = useTheme();
  const styles = useMemo(() => createStyles(colors, isDark), [colors, isDark]);

  const today = new Date();
  const todayStr = formatLocalDate(today);
  const todayDay = today.getDay();

  // Build Mon–Sun of the current week
  const days = useMemo(() => {
    const result = [];
    const day = today.getDay(); // 0=Sun, 1=Mon, ...
    const mondayOffset = day === 0 ? -6 : 1 - day; // how many days back to Monday
    for (let i = 0; i < 7; i++) {
      const d = new Date(today);
      d.setDate(d.getDate() + mondayOffset + i);
      const dateStr = formatLocalDate(d);
      result.push({
        label: DAYS[d.getDay()],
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
        const isHighlighted = day.isSelected;
        return (
          <TouchableOpacity
            key={i}
            style={styles.dayColumn}
            onPress={() => onSelectDate(day.dateStr)}
            activeOpacity={0.7}
          >
            <Text style={[styles.dayLabel, (isHighlighted || day.isToday) && styles.dayLabelToday]}>{day.label}</Text>
            {isHighlighted ? (
              <View style={[styles.todayCircle, !day.isToday && styles.selectedCircle]}>
                <Text style={[styles.todayText, !day.isToday && styles.selectedText]}>{day.date}</Text>
              </View>
            ) : day.isToday ? (
              <View style={styles.circleWrapper}>
                <View style={styles.todayOutline} />
                <Text style={[styles.dateText, styles.todayUnselectedText]}>{day.date}</Text>
              </View>
            ) : (
              <View style={styles.circleWrapper}>
                {Platform.OS === 'android' ? (
                  <Svg width={CIRCLE_SIZE} height={CIRCLE_SIZE}>
                    <SvgCircle
                      cx={CIRCLE_SIZE / 2}
                      cy={CIRCLE_SIZE / 2}
                      r={CIRCLE_SIZE / 2 - 1}
                      stroke={colors.grayDark}
                      strokeWidth={1.5}
                      strokeDasharray="5 4"
                      fill="transparent"
                    />
                  </Svg>
                ) : (
                  <View style={styles.dashedCircle} />
                )}
                <Text style={styles.dateText}>{day.date}</Text>
              </View>
            )}
          </TouchableOpacity>
        );
      })}
    </View>
  );
}

const createStyles = (colors: ThemeColors, isDark: boolean) =>
  StyleSheet.create({
    container: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      marginBottom: sw(20),
    },
    dayColumn: {
      alignItems: 'center',
      gap: sw(4),
    },
    dayLabel: {
      ...Typography.overline,
      color: colors.gray,
    },
    dayLabelToday: {
      color: colors.primaryText,
    },
    todayCircle: {
      width: CIRCLE_SIZE,
      height: CIRCLE_SIZE,
      borderRadius: CIRCLE_SIZE / 2,
      backgroundColor: colors.accent,
      alignItems: 'center',
      justifyContent: 'center',
    },
    todayText: {
      ...Typography.bodyLead,
      color: colors.accentText,
    },
    selectedCircle: {
      backgroundColor: colors.card2,
    },
    selectedText: {
      color: colors.primaryText,
    },
    circleWrapper: {
      width: CIRCLE_SIZE,
      height: CIRCLE_SIZE,
      alignItems: 'center',
      justifyContent: 'center',
    },
    dashedCircle: {
      ...StyleSheet.absoluteFillObject,
      borderRadius: CIRCLE_SIZE / 2,
      borderWidth: 1.5,
      borderColor: colors.grayDark,
      borderStyle: 'dashed',
    },
    dateText: {
      ...Typography.body,
      color: colors.gray,
    },
    todayOutline: {
      ...StyleSheet.absoluteFillObject,
      borderRadius: CIRCLE_SIZE / 2,
      borderWidth: 2,
      borderColor: colors.accent,
    },
    todayUnselectedText: {
      color: colors.accent,
    },
  });
