import React, { useMemo } from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { useTheme } from '@/src/components/common/ThemeContext';
import { Typography, FontFamily, Spacing, BorderRadius, Shadows, ThemeColors } from '@/src/constants/theme';
import { ms } from '@/src/constants/responsive';
import { StudySession } from '@/src/types/database';
import { formatLocalDate } from '@/src/lib/dates';

// ── Types ────────────────────────────────────────────────────────────────────

interface ReviewForecastProps {
  studySessions: StudySession[];
}

interface DayForecast {
  label: string;
  count: number;
  dateStr: string;
}

// ── Helpers ──────────────────────────────────────────────────────────────────

const DAY_LABELS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;

function computeForecast(studySessions: StudySession[]): DayForecast[] {
  // Collect revision counts for the next 7 days
  const revisionsByDate = new Map<string, number>();

  for (const session of studySessions) {
    for (const r of session.revisions) {
      revisionsByDate.set(r.date, (revisionsByDate.get(r.date) ?? 0) + 1);
    }
  }

  const days: DayForecast[] = [];
  const now = new Date();

  for (let i = 0; i < 7; i++) {
    const d = new Date(now);
    d.setDate(d.getDate() + i);
    const dateStr = formatLocalDate(d);
    const dayOfWeek = d.getDay();
    days.push({
      label: DAY_LABELS[dayOfWeek],
      count: revisionsByDate.get(dateStr) ?? 0,
      dateStr,
    });
  }

  return days;
}

function countColor(count: number, colors: ThemeColors): string {
  if (count <= 0) return colors.grayDark;
  if (count < 5) return colors.green;
  if (count <= 10) return colors.orange;
  return colors.red;
}

// ── Component ────────────────────────────────────────────────────────────────

export function ReviewForecast({ studySessions }: ReviewForecastProps) {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);

  const days = useMemo(
    () => computeForecast(studySessions),
    [studySessions],
  );

  const hasAny = days.some((d) => d.count > 0);
  if (!hasAny) return null;

  return (
    <View style={styles.card}>
      <Text style={styles.header}>UPCOMING REVISIONS</Text>
      <View style={styles.columns}>
        {days.map((day) => (
          <View key={day.dateStr} style={styles.column}>
            <View
              style={[
                styles.badge,
                { backgroundColor: countColor(day.count, colors) + '20' },
              ]}
            >
              <Text
                style={[
                  styles.badgeText,
                  { color: countColor(day.count, colors) },
                ]}
              >
                {day.count}
              </Text>
            </View>
            <Text style={styles.dayLabel}>{day.label}</Text>
          </View>
        ))}
      </View>
    </View>
  );
}

// ── Styles ───────────────────────────────────────────────────────────────────

const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    card: {
      backgroundColor: colors.card,
      borderRadius: BorderRadius.md,
      padding: Spacing.md,
      ...Shadows.card,
    },
    header: {
      ...Typography.overline,
      color: colors.gray,
      marginBottom: Spacing.md,
    },
    columns: {
      flexDirection: 'row',
      justifyContent: 'space-between',
    },
    column: {
      alignItems: 'center',
      gap: Spacing.xs,
    },
    badge: {
      width: ms(36),
      height: ms(36),
      borderRadius: ms(18),
      alignItems: 'center',
      justifyContent: 'center',
    },
    badgeText: {
      ...Typography.caption,
      fontFamily: FontFamily.semiBold,
    },
    dayLabel: {
      ...Typography.captionSmall,
      color: colors.secondaryText,
    },
  });
