import React, { useMemo } from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { useTheme } from '@/src/components/common/ThemeContext';
import { Typography, FontFamily, ThemeColors, Shadows } from '@/src/constants/theme';
import { sw, sh, ms } from '@/src/constants/responsive';
import type { Subject, TimerSession, StudySession } from '@/src/types/database';

interface StudyHeatmapProps {
  subjects: Subject[];
  allTimerSessions: TimerSession[];
  allStudySessions: StudySession[];
}

const WEEKS = 12;
const DAYS_PER_WEEK = 7;
const TOTAL_DAYS = WEEKS * DAYS_PER_WEEK;
const CELL_SIZE = 12;
const CELL_GAP = 2;
const DAY_LABELS = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];

/** Format a Date to YYYY-MM-DD without timezone shift. */
function toDateStr(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

/** Build a map of date -> total study minutes for the last 84 days. */
function buildActivityMap(
  allTimerSessions: TimerSession[],
  allStudySessions: StudySession[],
  startDate: string,
): Map<string, number> {
  const map = new Map<string, number>();

  for (const ts of allTimerSessions) {
    const date = ts.created_at.slice(0, 10);
    if (date >= startDate) {
      const prev = map.get(date) ?? 0;
      map.set(date, prev + Math.round(ts.duration_seconds / 60));
    }
  }

  for (const ss of allStudySessions) {
    const date = ss.study_date;
    if (date >= startDate) {
      // Count a study session log as 1 minute of activity (presence marker)
      const prev = map.get(date) ?? 0;
      if (prev === 0) {
        map.set(date, 1);
      }
    }
  }

  return map;
}

/** Get the color for a given activity level. */
function getCellColor(minutes: number, colors: ThemeColors): string {
  if (minutes <= 0) return colors.card2;
  if (minutes <= 15) return colors.green + '30';
  if (minutes <= 45) return colors.green + '60';
  return colors.green;
}

/** Compute month labels for the top row, placed at weeks where a new month starts. */
function computeMonthLabels(dates: string[]): { label: string; weekIndex: number }[] {
  const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const labels: { label: string; weekIndex: number }[] = [];
  let lastMonth = -1;

  for (let week = 0; week < WEEKS; week++) {
    // Use the Sunday (first day) of each week column
    const dayIndex = week * DAYS_PER_WEEK;
    if (dayIndex >= dates.length) break;
    const dateStr = dates[dayIndex];
    const month = parseInt(dateStr.slice(5, 7), 10) - 1;
    if (month !== lastMonth) {
      labels.push({ label: MONTHS[month], weekIndex: week });
      lastMonth = month;
    }
  }

  return labels;
}

export function StudyHeatmap({ subjects, allTimerSessions, allStudySessions }: StudyHeatmapProps) {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);

  const { grid, monthLabels } = useMemo(() => {
    // Compute the start date: 84 days ago, aligned to Sunday
    const today = new Date();
    const endDay = today.getDay(); // 0=Sun
    // Go back enough days so that the last column ends on today's week
    const daysBack = TOTAL_DAYS - 1 - endDay;
    const start = new Date(today);
    start.setDate(today.getDate() - daysBack);

    const startStr = toDateStr(start);
    const activityMap = buildActivityMap(allTimerSessions, allStudySessions, startStr);

    // Build flat array of dates (Sunday-first columns)
    const dates: string[] = [];
    const d = new Date(start);
    for (let i = 0; i < TOTAL_DAYS; i++) {
      dates.push(toDateStr(d));
      d.setDate(d.getDate() + 1);
    }

    // Build grid: grid[row][col] = { date, minutes }
    const gridData: { date: string; minutes: number }[][] = [];
    for (let row = 0; row < DAYS_PER_WEEK; row++) {
      const rowData: { date: string; minutes: number }[] = [];
      for (let col = 0; col < WEEKS; col++) {
        const idx = col * DAYS_PER_WEEK + row;
        const date = dates[idx];
        rowData.push({
          date,
          minutes: activityMap.get(date) ?? 0,
        });
      }
      gridData.push(rowData);
    }

    const labels = computeMonthLabels(dates);
    return { grid: gridData, monthLabels: labels };
  }, [allTimerSessions, allStudySessions]);

  const labelWidth = sw(16);
  const gridWidth = WEEKS * (CELL_SIZE + CELL_GAP) - CELL_GAP;

  return (
    <View style={styles.card}>
      <Text style={styles.header}>Study Activity</Text>

      {/* Month labels row */}
      <View style={[styles.monthRow, { marginLeft: labelWidth }]}>
        {monthLabels.map((ml) => (
          <Text
            key={`${ml.label}-${ml.weekIndex}`}
            style={[
              styles.monthLabel,
              { left: ml.weekIndex * (CELL_SIZE + CELL_GAP) },
            ]}
          >
            {ml.label}
          </Text>
        ))}
      </View>

      {/* Grid with day labels */}
      <View style={styles.gridContainer}>
        {/* Day labels column */}
        <View style={[styles.dayLabelsCol, { width: labelWidth }]}>
          {DAY_LABELS.map((label, i) => (
            <View key={i} style={styles.dayLabelCell}>
              <Text style={styles.dayLabel}>{label}</Text>
            </View>
          ))}
        </View>

        {/* Cells grid */}
        <View style={[styles.cellsGrid, { width: gridWidth }]}>
          {grid.map((row, rowIdx) => (
            <View key={rowIdx} style={styles.gridRow}>
              {row.map((cell, colIdx) => (
                <View
                  key={`${rowIdx}-${colIdx}`}
                  style={[
                    styles.cell,
                    { backgroundColor: getCellColor(cell.minutes, colors) },
                  ]}
                />
              ))}
            </View>
          ))}
        </View>
      </View>

      {/* Legend */}
      <View style={styles.legendRow}>
        <Text style={styles.legendText}>Less</Text>
        <View style={[styles.legendCell, { backgroundColor: colors.card2 }]} />
        <View style={[styles.legendCell, { backgroundColor: colors.green + '30' }]} />
        <View style={[styles.legendCell, { backgroundColor: colors.green + '60' }]} />
        <View style={[styles.legendCell, { backgroundColor: colors.green }]} />
        <Text style={styles.legendText}>More</Text>
      </View>
    </View>
  );
}

const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    card: {
      backgroundColor: colors.card,
      borderRadius: ms(16),
      padding: sw(16),
      ...Shadows.card,
    },
    header: {
      ...Typography.h3,
      color: colors.primaryText,
      marginBottom: sh(12),
    },
    monthRow: {
      height: sh(16),
      position: 'relative',
      marginBottom: sh(4),
    },
    monthLabel: {
      ...Typography.captionSmall,
      color: colors.secondaryText,
      position: 'absolute',
    },
    gridContainer: {
      flexDirection: 'row',
    },
    dayLabelsCol: {
      justifyContent: 'space-between',
    },
    dayLabelCell: {
      height: CELL_SIZE,
      marginBottom: CELL_GAP,
      justifyContent: 'center',
    },
    dayLabel: {
      ...Typography.captionSmall,
      color: colors.secondaryText,
      fontSize: ms(9, 0.2),
    },
    cellsGrid: {
      flexDirection: 'column',
    },
    gridRow: {
      flexDirection: 'row',
      gap: CELL_GAP,
      marginBottom: CELL_GAP,
    },
    cell: {
      width: CELL_SIZE,
      height: CELL_SIZE,
      borderRadius: 2,
    },
    legendRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'flex-end',
      gap: sw(4),
      marginTop: sh(8),
    },
    legendText: {
      ...Typography.captionSmall,
      color: colors.secondaryText,
      fontSize: ms(9, 0.2),
    },
    legendCell: {
      width: CELL_SIZE,
      height: CELL_SIZE,
      borderRadius: 2,
    },
  });
