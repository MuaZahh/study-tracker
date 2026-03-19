import React, { useState, useCallback, useMemo, useEffect, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  Animated,
  Easing,
  ActivityIndicator,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { CaretLeft, CheckCircle } from 'phosphor-react-native';
import Svg, { Path } from 'react-native-svg';
import { ScreenBackground } from '@/src/components/common/ScreenBackground';
import { useAlert } from '@/src/components/common/AlertContext';
import { useTheme } from '@/src/components/common/ThemeContext';
import { useSubjects } from '@/src/components/common/SubjectsContext';
import { useSubscription } from '@/src/components/common/SubscriptionContext';
import { useBoot } from '@/src/lib/BootContext';
import {
  fetchTodaysPlan,
  updateTaskCompletion,
  enhancePlanWithAI,
  saveEnhancedPlan,
} from '@/src/services/studyPlanService';
import type { StudentContext } from '@/src/services/studyPlanService';
import { resolveSubjectAccent } from '@/src/constants/subjectColors';
import { cacheGet } from '@/src/lib/dataCache';
import { todayLocal } from '@/src/lib/dates';
import {
  Typography,
  FontFamily,
  BorderRadius,
  Spacing,
  ThemeColors,
} from '@/src/constants/theme';
import { sw, sh, ms } from '@/src/constants/responsive';
import type { PlanTask, StudySession } from '@/src/types/database';

// ── Check icon (SVG) ──────────────────────────────────────────────────

function CheckIcon({ color }: { color: string }) {
  return (
    <Svg width={14} height={14} viewBox="0 0 14 14" fill="none">
      <Path
        d="M2 7L5.5 10.5L12 3.5"
        stroke={color}
        strokeWidth={2}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

// ── Animated checkbox ──────────────────────────────────────────────────

const AnimatedCheckbox = React.memo(function AnimatedCheckbox({
  completed,
  onPress,
  colors,
}: {
  completed: boolean;
  onPress: () => void;
  colors: ThemeColors;
}) {
  const fillAnim = useRef(new Animated.Value(completed ? 1 : 0)).current;

  useEffect(() => {
    Animated.timing(fillAnim, {
      toValue: completed ? 1 : 0,
      duration: 200,
      easing: Easing.bezier(0.23, 1, 0.32, 1),
      useNativeDriver: false,
    }).start();
  }, [completed, fillAnim]);

  const bgColor = fillAnim.interpolate({
    inputRange: [0, 1],
    outputRange: ['transparent', colors.green],
  });

  const borderColor = fillAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [colors.grayDark, colors.green],
  });

  return (
    <TouchableOpacity
      onPress={onPress}
      hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
      activeOpacity={0.7}
    >
      <Animated.View
        style={{
          width: ms(24, 0.3),
          height: ms(24, 0.3),
          borderRadius: ms(12, 0.3),
          borderWidth: 1.5,
          borderColor,
          backgroundColor: bgColor,
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        {completed && <CheckIcon color="#fff" />}
      </Animated.View>
    </TouchableOpacity>
  );
});

// ── Task row ───────────────────────────────────────────────────────────

const TaskRow = React.memo(function TaskRow({
  task,
  subjects,
  onToggle,
  onPress,
  colors,
  styles,
  isLast,
}: {
  task: PlanTask;
  subjects: { id: string; name: string; color_index?: number | null; custom_color?: string | null }[];
  onToggle: (taskId: string, completed: boolean) => void;
  onPress: (task: PlanTask) => void;
  colors: ThemeColors;
  styles: ReturnType<typeof createStyles>;
  isLast: boolean;
}) {
  const handleCheckbox = useCallback(() => {
    onToggle(task.id, !task.completed);
  }, [task.id, task.completed, onToggle]);

  const handleRowPress = useCallback(() => {
    onPress(task);
  }, [task, onPress]);

  const subject = subjects.find((s) => s.id === task.subjectId);
  const subjectColor = subject ? resolveSubjectAccent(subject).accent : colors.gray;

  return (
    <>
      <TouchableOpacity
        style={[styles.taskRow, task.completed && styles.taskRowCompleted]}
        activeOpacity={0.7}
        onPress={handleRowPress}
      >
        {/* Left: checkbox */}
        <AnimatedCheckbox
          completed={task.completed}
          onPress={handleCheckbox}
          colors={colors}
        />

        {/* Center column */}
        <View style={styles.taskTextCol}>
          <Text
            style={[
              styles.taskTitle,
              task.completed && styles.taskTitleCompleted,
            ]}
            numberOfLines={2}
          >
            {task.title}
          </Text>

          {/* Subject pill */}
          <View style={[styles.subjectPill, { backgroundColor: subjectColor + '1A' }]}>
            <Text style={[styles.subjectPillText, { color: subjectColor }]} numberOfLines={1}>
              {task.subjectName}
            </Text>
          </View>

          {/* Reason */}
          <Text style={styles.taskReason} numberOfLines={1}>
            {task.reason}
          </Text>

          {/* Coaching note */}
          {task.coachingNote ? (
            <Text style={styles.coachingNote} numberOfLines={2}>
              {task.coachingNote}
            </Text>
          ) : null}
        </View>

        {/* Right: time estimate pill */}
        <View style={styles.timePill}>
          <Text style={styles.timeText}>{task.estimatedMinutes}m</Text>
        </View>
      </TouchableOpacity>

      {!isLast && <View style={styles.divider} />}
    </>
  );
});

// ── Main screen ─────────────────────────────────────────────────────────

export default function TodaysPlanScreen() {
  const router = useRouter();
  const { colors } = useTheme();
  const { subjects } = useSubjects();
  const { bootData } = useBoot();
  const { hasInsights, aiCredits, freeGenerationsRemaining, refreshCredits } = useSubscription();
  const { alert } = useAlert();
  const styles = useMemo(() => createStyles(colors), [colors]);

  const today = todayLocal();
  const [planTasks, setPlanTasks] = useState<PlanTask[]>([]);
  const [aiEnhanced, setAiEnhanced] = useState(false);
  const [dailyMessage, setDailyMessage] = useState<string | null>(null);
  const [enhancing, setEnhancing] = useState(false);
  const [loading, setLoading] = useState(true);

  // Fetch plan on mount
  useEffect(() => {
    let cancelled = false;

    (async () => {
      try {
        const plan = await fetchTodaysPlan();
        if (cancelled) return;
        if (plan) {
          setPlanTasks(plan.tasks);
          setAiEnhanced(plan.ai_enhanced);
          setDailyMessage(plan.daily_message);
        }
      } catch (err) {
        if (__DEV__) console.warn('[TodaysPlan] fetch failed:', err);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();

    return () => { cancelled = true; };
  }, []);

  const completedCount = planTasks.filter((t) => t.completed).length;
  const allDone = planTasks.length > 0 && completedCount === planTasks.length;

  // ── Toggle task ──────────────────────────────────────────────────────
  const handleToggleTask = useCallback(async (taskId: string, completed: boolean) => {
    setPlanTasks((prev) =>
      prev.map((t) => (t.id === taskId ? { ...t, completed } : t)),
    );

    try {
      await updateTaskCompletion(today, taskId, completed);
    } catch (err) {
      setPlanTasks((prev) =>
        prev.map((t) => (t.id === taskId ? { ...t, completed: !completed } : t)),
      );
      if (__DEV__) console.warn('[TodaysPlan] task toggle failed:', err);
    }
  }, [today]);

  // ── Press task → navigate ────────────────────────────────────────────
  const handlePressTask = useCallback((task: PlanTask) => {
    switch (task.type) {
      case 'study_chapter':
      case 'past_paper':
        router.push(`/(tabs)/(home)/subject/${task.subjectId}`);
        break;
      case 'review_flashcards':
        router.push({
          pathname: '/(tabs)/(home)/study-flashcards',
          params: { subjectId: task.subjectId },
        });
        break;
    }
  }, [router]);

  // ── Enhance with AI ──────────────────────────────────────────────────
  const handleEnhanceWithAI = useCallback(async () => {
    const totalAvailable = aiCredits + freeGenerationsRemaining;
    if (totalAvailable <= 0) {
      alert(
        'No Credits',
        'You have no AI credits remaining. Purchase more to enhance your study plan.',
        [
          { text: 'Cancel', style: 'cancel' },
          { text: 'Buy Credits', onPress: () => router.push('/(tabs)/settings/credits') },
        ],
      );
      return;
    }

    setEnhancing(true);
    try {
      const subjectContexts = subjects.map((s) => {
        const chapters = cacheGet<import('@/src/types/database').Chapter[]>(`chapters:${s.id}`)?.data ?? [];
        const sessions = cacheGet<StudySession[]>(`sessions:${s.id}`)?.data ?? [];
        const papers = cacheGet<import('@/src/types/database').PastPaper[]>(`pastPapers:${s.id}`)?.data ?? [];

        const totalCh = chapters.length;
        const completedCh = chapters.filter((c) => c.topicals_completed).length;
        const chapterScore = totalCh > 0 ? (completedCh / totalCh) * 40 : 0;

        let totalDue = 0;
        let completedDue = 0;
        for (const sess of sessions) {
          for (const r of sess.revisions) {
            if (r.date <= today) {
              totalDue++;
              if (r.completed) completedDue++;
            }
          }
        }
        const revisionScore = totalDue > 0 ? (completedDue / totalDue) * 30 : 0;

        let paperScore = 15;
        if (papers.length > 0) {
          const avg = papers.reduce((sum, p) => sum + p.score, 0) / papers.length;
          paperScore = (avg / 100) * 30;
        }

        const readiness_pct = Math.min(100, Math.max(0, Math.round(chapterScore + revisionScore + paperScore)));
        return { name: s.name, exam_date: s.exam_date, readiness_pct };
      });

      const weakest = subjectContexts.reduce(
        (min, s) => (s.readiness_pct < min.readiness_pct ? s : min),
        subjectContexts[0] ?? { name: '', readiness_pct: 100 },
      );

      const streak = bootData?.streak ?? 0;

      const studentContext: StudentContext = {
        subjects: subjectContexts,
        yesterday_completed: 0,
        yesterday_total: 0,
        streak,
        weakest_subject: weakest.name,
      };

      const result = await enhancePlanWithAI(planTasks, studentContext);

      setPlanTasks(result.tasks);
      setAiEnhanced(true);
      setDailyMessage(result.dailyMessage);

      await saveEnhancedPlan(today, result.tasks, result.dailyMessage);
      await refreshCredits();
    } catch (err: any) {
      alert('Enhancement Failed', 'Something went wrong. Please try again.');
      if (__DEV__) console.warn('[TodaysPlan] AI enhance failed:', err);
    } finally {
      setEnhancing(false);
    }
  }, [aiCredits, freeGenerationsRemaining, subjects, today, planTasks, router, refreshCredits, bootData, alert]);

  // ── Render ───────────────────────────────────────────────────────────

  return (
    <ScreenBackground>
      <SafeAreaView style={styles.container} edges={['top']}>
        {/* Header */}
        <View style={styles.header}>
          <TouchableOpacity
            onPress={() => router.back()}
            hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
            activeOpacity={0.7}
          >
            <CaretLeft size={ms(24, 0.3)} color={colors.primaryText} weight="bold" />
          </TouchableOpacity>
          <Text style={styles.headerTitle}>Today's Plan</Text>
          <View style={{ width: ms(24, 0.3) }} />
        </View>

        {loading ? (
          <View style={styles.loadingContainer}>
            <ActivityIndicator size="small" color={colors.gray} />
          </View>
        ) : planTasks.length === 0 ? (
          <View style={styles.emptyContainer}>
            <Text style={styles.emptyTitle}>No plan for today</Text>
            <Text style={styles.emptySubtitle}>
              Set exam dates and log study sessions to get your personalized plan.
            </Text>
          </View>
        ) : allDone ? (
          /* All-done celebration state */
          <View style={styles.allDoneContainer}>
            <CheckCircle size={ms(64, 0.3)} color={colors.green} weight="fill" />
            <Text style={styles.allDoneTitle}>All done for today!</Text>
            <Text style={styles.allDoneSubtitle}>
              Great work! Come back tomorrow for a new plan.
            </Text>
          </View>
        ) : (
          <ScrollView
            style={styles.scroll}
            contentContainerStyle={styles.scrollContent}
            showsVerticalScrollIndicator={false}
            bounces={false}
          >
            {/* Daily message (AI enhanced) */}
            {aiEnhanced && dailyMessage ? (
              <View style={styles.dailyMessageCard}>
                <Text style={styles.dailyMessageText}>{dailyMessage}</Text>
              </View>
            ) : null}

            {/* Task list */}
            {planTasks.map((task, index) => (
              <TaskRow
                key={task.id}
                task={task}
                subjects={subjects}
                onToggle={handleToggleTask}
                onPress={handlePressTask}
                colors={colors}
                styles={styles}
                isLast={index === planTasks.length - 1}
              />
            ))}
          </ScrollView>
        )}

        {/* Bottom section */}
        {!loading && planTasks.length > 0 && !allDone && (
          <View style={styles.bottomSection}>
            {!aiEnhanced && hasInsights ? (
              <TouchableOpacity
                style={[styles.enhanceBtn, enhancing && styles.enhanceBtnDisabled]}
                onPress={handleEnhanceWithAI}
                activeOpacity={0.8}
                disabled={enhancing}
              >
                {enhancing ? (
                  <ActivityIndicator size="small" color="#fff" />
                ) : (
                  <Text style={styles.enhanceBtnText}>Enhance with AI</Text>
                )}
              </TouchableOpacity>
            ) : aiEnhanced ? (
              <View style={styles.enhancedLabel}>
                <Text style={styles.enhancedLabelText}>Enhanced</Text>
              </View>
            ) : null}

            <Text style={styles.progressText}>
              {completedCount} of {planTasks.length} completed
            </Text>
          </View>
        )}
      </SafeAreaView>
    </ScreenBackground>
  );
}

// ── Styles ─────────────────────────────────────────────────────────────

const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    container: {
      flex: 1,
    },

    // Header
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: sw(16),
      paddingVertical: sh(12),
    },
    headerTitle: {
      ...Typography.h2,
      color: colors.primaryText,
    },

    // Loading
    loadingContainer: {
      flex: 1,
      alignItems: 'center',
      justifyContent: 'center',
    },

    // Empty
    emptyContainer: {
      flex: 1,
      alignItems: 'center',
      justifyContent: 'center',
      paddingHorizontal: sw(40),
    },
    emptyTitle: {
      ...Typography.h3,
      color: colors.secondaryText,
      marginBottom: sh(8),
    },
    emptySubtitle: {
      ...Typography.bodySmall,
      color: colors.secondaryText,
      textAlign: 'center',
    },

    // All done
    allDoneContainer: {
      flex: 1,
      alignItems: 'center',
      justifyContent: 'center',
      paddingHorizontal: sw(40),
    },
    allDoneTitle: {
      ...Typography.h3,
      color: colors.primaryText,
      marginTop: sh(16),
    },
    allDoneSubtitle: {
      ...Typography.bodySmall,
      color: colors.secondaryText,
      textAlign: 'center',
      marginTop: sh(8),
    },

    // Scroll
    scroll: {
      flex: 1,
    },
    scrollContent: {
      paddingHorizontal: sw(16),
      paddingTop: sh(8),
      paddingBottom: sh(24),
    },

    // Daily message card
    dailyMessageCard: {
      backgroundColor: colors.purple + '14',
      borderRadius: BorderRadius.md,
      padding: Spacing.smd,
      marginBottom: sh(16),
    },
    dailyMessageText: {
      ...Typography.bodySmall,
      color: colors.purple,
      fontStyle: 'italic',
    },

    // Task row
    taskRow: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      paddingVertical: sh(14),
      gap: sw(12),
    },
    taskRowCompleted: {
      opacity: 0.4,
    },
    taskTextCol: {
      flex: 1,
      minWidth: 0,
    },
    taskTitle: {
      ...Typography.body,
      fontFamily: FontFamily.semiBold,
      color: colors.primaryText,
    },
    taskTitleCompleted: {
      textDecorationLine: 'line-through',
    },
    subjectPill: {
      alignSelf: 'flex-start',
      borderRadius: BorderRadius.full,
      paddingVertical: sh(2),
      paddingHorizontal: sw(8),
      marginTop: sh(4),
    },
    subjectPillText: {
      ...Typography.captionSmall,
      fontFamily: FontFamily.semiBold,
    },
    taskReason: {
      ...Typography.captionSmall,
      color: colors.secondaryText,
      marginTop: sh(4),
    },
    coachingNote: {
      ...Typography.captionSmall,
      color: colors.purple,
      fontStyle: 'italic',
      marginTop: sh(4),
    },
    timePill: {
      backgroundColor: colors.card2,
      borderRadius: BorderRadius.full,
      paddingVertical: sh(3),
      paddingHorizontal: sw(10),
      marginTop: sh(2),
    },
    timeText: {
      ...Typography.captionSmall,
      color: colors.gray,
    },
    divider: {
      height: StyleSheet.hairlineWidth,
      backgroundColor: colors.border,
    },

    // Bottom section
    bottomSection: {
      paddingHorizontal: sw(16),
      paddingVertical: sh(16),
      gap: sh(12),
    },
    enhanceBtn: {
      backgroundColor: colors.purple,
      borderRadius: BorderRadius.md,
      paddingVertical: sh(12),
      alignItems: 'center',
    },
    enhanceBtnDisabled: {
      opacity: 0.4,
    },
    enhanceBtnText: {
      ...Typography.bodySmall,
      fontFamily: FontFamily.semiBold,
      color: '#fff',
    },
    enhancedLabel: {
      alignSelf: 'center',
    },
    enhancedLabelText: {
      ...Typography.captionSmall,
      color: colors.purple,
      fontFamily: FontFamily.semiBold,
    },
    progressText: {
      ...Typography.bodySmall,
      color: colors.secondaryText,
      textAlign: 'center',
    },
  });
