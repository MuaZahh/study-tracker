import React, { useState, useMemo, useCallback } from 'react';
import { View, Text, FlatList, TouchableOpacity, StyleSheet } from 'react-native';
import { Calendar, AlertTriangle } from 'lucide-react-native';
import { RevisionItem } from './RevisionItem';
import { StudySession } from '@/src/types/database';
import { useTheme } from '@/src/components/common/ThemeContext';
import { Typography, Spacing, BorderRadius, ThemeColors } from '@/src/constants/theme';
import { ms, sh } from '@/src/constants/responsive';

interface RevisionEntry {
  sessionId: string;
  revisionId: string;
  chapterName: string;
  cycle: string;
  completed: boolean;
}

interface EventsTabProps {
  studySessions: StudySession[];
  onToggleRevision: (sessionId: string, revisionId: string, completed: boolean) => void;
  onManage: () => void;
}

function formatDateHeader(date: Date): string {
  const days = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  return `Due on ${days[date.getDay()]}, ${months[date.getMonth()]} ${date.getDate()}`;
}

function toDateString(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function getWeekDays(selectedDate: Date): Date[] {
  const day = selectedDate.getDay();
  // Start from Monday (day 1). If Sunday (0), go back 6 days.
  const mondayOffset = day === 0 ? -6 : 1 - day;
  const monday = new Date(selectedDate);
  monday.setDate(selectedDate.getDate() + mondayOffset);

  const days: Date[] = [];
  for (let i = 0; i < 7; i++) {
    const d = new Date(monday);
    d.setDate(monday.getDate() + i);
    days.push(d);
  }
  return days;
}

const DAY_LABELS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

export function EventsTab({ studySessions, onToggleRevision, onManage }: EventsTabProps) {
  const [selectedDate, setSelectedDate] = useState(() => new Date());
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);

  const todayStr = useMemo(() => toDateString(new Date()), []);
  const selectedStr = toDateString(selectedDate);
  const isFutureDate = selectedStr > todayStr;
  const weekDays = useMemo(() => getWeekDays(selectedDate), [selectedStr]);

  // Single pass: collect revisions for selected date + overdue count
  const { revisionsForDate, overdueCount } = useMemo(() => {
    const cutoff = new Date();
    cutoff.setDate(cutoff.getDate() - 7);
    const cutoffStr = toDateString(cutoff);
    const entries: RevisionEntry[] = [];
    let overdue = 0;
    for (const session of studySessions) {
      for (const rev of session.revisions) {
        if (rev.date === selectedStr) {
          entries.push({
            sessionId: session.id,
            revisionId: rev.id,
            chapterName: session.chapter_name,
            cycle: rev.cycle,
            completed: rev.completed,
          });
        }
        if (!rev.completed && rev.date < todayStr && rev.date >= cutoffStr) {
          overdue++;
        }
      }
    }
    return { revisionsForDate: entries, overdueCount: overdue };
  }, [studySessions, selectedStr, todayStr]);

  const handleToggle = useCallback(
    (entry: RevisionEntry) => {
      onToggleRevision(entry.sessionId, entry.revisionId, !entry.completed);
    },
    [onToggleRevision]
  );

  const renderRevisionItem = useCallback(
    ({ item }: { item: RevisionEntry }) => (
      <RevisionItem
        chapterName={item.chapterName}
        cycle={item.cycle}
        completed={item.completed}
        disabled={isFutureDate}
        onToggle={() => handleToggle(item)}
      />
    ),
    [handleToggle, isFutureDate]
  );

  const revisionKeyExtractor = useCallback(
    (item: RevisionEntry) => `${item.sessionId}-${item.revisionId}`,
    []
  );

  // Empty state
  if (studySessions.length === 0) {
    return (
      <View style={styles.emptyContainer}>
        <Calendar size={48} color={colors.secondaryText} strokeWidth={1} />
        <Text style={styles.emptyTitle}>No Study Sessions</Text>
        <Text style={styles.emptySubtitle}>Tap + to schedule your first study session</Text>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      {/* Week strip */}
      <View style={styles.weekStrip}>
        {weekDays.map((day, i) => {
          const dayStr = toDateString(day);
          const isSelected = dayStr === selectedStr;
          const isToday = dayStr === todayStr;
          return (
            <TouchableOpacity
              key={dayStr}
              style={styles.dayColumn}
              onPress={() => setSelectedDate(new Date(day))}
              activeOpacity={0.7}
            >
              <Text style={[styles.dayLabel, isSelected && styles.dayLabelActive]}>
                {DAY_LABELS[i]}
              </Text>
              <View style={styles.dayCircle}>
                {isSelected && <View style={styles.dayCircleFill} />}
                {isToday && !isSelected && <View style={styles.dayCircleRing} />}
                <Text style={[styles.dayNumber, isSelected && styles.dayNumberSelected]}>
                  {day.getDate()}
                </Text>
              </View>
            </TouchableOpacity>
          );
        })}
      </View>

      {/* Date header + Overdue + Manage */}
      <View style={styles.dateHeader}>
        <Text style={styles.dateHeaderText}>{formatDateHeader(selectedDate)}</Text>
        <View style={styles.dateHeaderRight}>
          {overdueCount > 0 && (
            <View style={styles.overdueBadge}>
              <AlertTriangle size={11} color={colors.destructiveRed} strokeWidth={2.5} />
              <Text style={styles.overdueText}>{overdueCount} overdue</Text>
            </View>
          )}
          <TouchableOpacity onPress={onManage}>
            <Text style={styles.manageLink}>Manage</Text>
          </TouchableOpacity>
        </View>
      </View>

      {/* Revision list */}
      {revisionsForDate.length === 0 ? (
        <View style={styles.noDueContainer}>
          <Text style={styles.noDueText}>No revisions due</Text>
        </View>
      ) : (
        <FlatList
          data={revisionsForDate}
          keyExtractor={revisionKeyExtractor}
          renderItem={renderRevisionItem}
          contentContainerStyle={styles.list}
          showsVerticalScrollIndicator={false}
          removeClippedSubviews={true}
          maxToRenderPerBatch={10}
          windowSize={5}
        />
      )}
    </View>
  );
}

const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    container: {
      flex: 1,
    },
    // Week strip
    weekStrip: {
      flexDirection: 'row',
      justifyContent: 'space-around',
      paddingVertical: Spacing.sm,
      paddingHorizontal: Spacing.sm,
      borderBottomWidth: 1,
      borderBottomColor: colors.border,
    },
    dayColumn: {
      alignItems: 'center',
      gap: 4,
    },
    dayLabel: {
      ...Typography.caption,
      color: colors.secondaryText,
    },
    dayLabelActive: {
      color: colors.focusBlue,
      fontWeight: '600',
    },
    dayCircle: {
      width: 36,
      height: 36,
      alignItems: 'center',
      justifyContent: 'center',
    },
    dayCircleFill: {
      ...StyleSheet.absoluteFillObject,
      backgroundColor: colors.focusBlue,
      borderRadius: 18,
    },
    dayCircleRing: {
      ...StyleSheet.absoluteFillObject,
      borderWidth: 1.5,
      borderColor: colors.focusBlue,
      borderRadius: 18,
    },
    dayNumber: {
      fontSize: 14,
      fontWeight: '600' as const,
      color: colors.primaryText,
    },
    dayNumberSelected: {
      color: '#FFFFFF',
    },
    // Date header
    dateHeader: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      paddingHorizontal: Spacing.md,
      paddingVertical: Spacing.md,
    },
    dateHeaderText: {
      ...Typography.bodyBold,
      color: colors.primaryText,
    },
    dateHeaderRight: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
    },
    overdueBadge: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      paddingHorizontal: 8,
      paddingVertical: 3,
      borderRadius: 10,
      backgroundColor: colors.destructiveRed + '15',
    },
    overdueText: {
      fontSize: ms(11),
      fontWeight: '700',
      color: colors.destructiveRed,
    },
    manageLink: {
      ...Typography.bodySmall,
      color: colors.focusBlue,
      fontWeight: '600',
    },
    // Revision list
    list: {
      paddingHorizontal: Spacing.md,
      paddingBottom: sh(80),
    },
    noDueContainer: {
      flex: 1,
      alignItems: 'center',
      justifyContent: 'center',
      paddingBottom: sh(80),
    },
    noDueText: {
      ...Typography.body,
      color: colors.secondaryText,
    },
    // Empty state
    emptyContainer: {
      flex: 1,
      alignItems: 'center',
      justifyContent: 'center',
      paddingBottom: sh(100),
    },
    emptyTitle: {
      ...Typography.h3,
      color: colors.secondaryText,
      marginTop: Spacing.md,
    },
    emptySubtitle: {
      ...Typography.bodySmall,
      color: colors.secondaryText,
      marginTop: Spacing.xs,
    },
  });
