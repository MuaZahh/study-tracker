import React, { useState, useEffect, useRef, useMemo, useCallback, useImperativeHandle, forwardRef } from 'react';
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  TextInput,
  StyleSheet,
  Modal,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import { Timer, Clock, Pause, Play, Square, Trash2, X } from 'lucide-react-native';
import { useTheme } from '@/src/components/common/ThemeContext';
import { useAlert } from '@/src/components/common/AlertContext';
import { Typography, Spacing, BorderRadius, Shadows, ThemeColors } from '@/src/constants/theme';
import { ms, sh } from '@/src/constants/responsive';
import { TimerSession } from '@/src/types/database';
import { formatLocalDate } from '@/src/lib/dates';

type TimerMode = 'stopwatch' | 'countdown';
type ViewState = 'log' | 'running';

const PRESET_DURATIONS = [15, 30, 45, 60]; // minutes

interface TimerTabProps {
  subjectId: string;
  subjectName: string;
  timerSessions: TimerSession[];
  onSaveSession: (name: string, durationSeconds: number, mode: TimerMode, startedAt: string) => Promise<void>;
  onDeleteSession: (id: string) => Promise<void>;
}

function formatDuration(seconds: number): string {
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = seconds % 60;
  if (h > 0) return `${h}h ${m}m`;
  if (m > 0) return `${m}m ${s}s`;
  return `${s}s`;
}

function formatTimerDisplay(seconds: number): string {
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = seconds % 60;
  const pad = (n: number) => n.toString().padStart(2, '0');
  if (h > 0) return `${pad(h)}:${pad(m)}:${pad(s)}`;
  return `${pad(m)}:${pad(s)}`;
}

function formatRelativeDate(dateStr: string): string {
  const date = new Date(dateStr);
  const now = new Date();
  const today = formatLocalDate(now);
  const yesterday = new Date(now);
  yesterday.setDate(yesterday.getDate() - 1);
  const yesterdayStr = formatLocalDate(yesterday);
  const sessionDate = formatLocalDate(date);

  if (sessionDate === today) return 'Today';
  if (sessionDate === yesterdayStr) return 'Yesterday';
  return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

export interface TimerTabHandle {
  open: () => void;
}

export const TimerTab = forwardRef<TimerTabHandle, TimerTabProps>(function TimerTab({ subjectId, subjectName, timerSessions, onSaveSession, onDeleteSession }, ref) {
  const { colors } = useTheme();
  const { alert } = useAlert();
  const styles = useMemo(() => createStyles(colors), [colors]);

  const [viewState, setViewState] = useState<ViewState>('log');
  const [setupVisible, setSetupVisible] = useState(false);

  // Setup state
  const [sessionName, setSessionName] = useState('');
  const [mode, setMode] = useState<TimerMode>('stopwatch');
  const [countdownMinutes, setCountdownMinutes] = useState(30);
  const [customMinutes, setCustomMinutes] = useState('');

  // Timer state
  const [isPaused, setIsPaused] = useState(false);
  const [displayTime, setDisplayTime] = useState(0);
  const startTimeRef = useRef(0);
  const pausedAtRef = useRef(0);
  const totalPausedRef = useRef(0);
  const timerModeRef = useRef<TimerMode>('stopwatch');
  const targetSecondsRef = useRef(0);
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const startedAtISORef = useRef('');
  const sessionNameRef = useRef('');

  // Weekly total
  const weeklyTotal = useMemo(() => {
    const now = new Date();
    const startOfWeek = new Date(now);
    startOfWeek.setDate(now.getDate() - now.getDay());
    startOfWeek.setHours(0, 0, 0, 0);

    return timerSessions
      .filter((s) => new Date(s.created_at) >= startOfWeek)
      .reduce((sum, s) => sum + s.duration_seconds, 0);
  }, [timerSessions]);

  const clearInterval_ = useCallback(() => {
    if (intervalRef.current) {
      clearInterval(intervalRef.current);
      intervalRef.current = null;
    }
  }, []);

  useEffect(() => {
    return () => clearInterval_();
  }, [clearInterval_]);

  const startTimer = () => {
    const now = Date.now();
    startTimeRef.current = now;
    pausedAtRef.current = 0;
    totalPausedRef.current = 0;
    timerModeRef.current = mode;
    startedAtISORef.current = new Date(now).toISOString();
    sessionNameRef.current = sessionName.trim();

    if (mode === 'countdown') {
      const mins = customMinutes ? parseInt(customMinutes, 10) : countdownMinutes;
      targetSecondsRef.current = (mins || 30) * 60;
      setDisplayTime(targetSecondsRef.current);
    } else {
      targetSecondsRef.current = 0;
      setDisplayTime(0);
    }

    setIsPaused(false);
    setSetupVisible(false);
    setViewState('running');

    intervalRef.current = setInterval(() => {
      const elapsed = Math.floor((Date.now() - startTimeRef.current - totalPausedRef.current) / 1000);

      if (timerModeRef.current === 'countdown') {
        const remaining = targetSecondsRef.current - elapsed;
        if (remaining <= 0) {
          setDisplayTime(0);
          finishTimer(targetSecondsRef.current);
        } else {
          setDisplayTime(remaining);
        }
      } else {
        setDisplayTime(elapsed);
      }
    }, 1000);
  };

  const pauseTimer = () => {
    pausedAtRef.current = Date.now();
    setIsPaused(true);
    clearInterval_();
  };

  const resumeTimer = () => {
    totalPausedRef.current += Date.now() - pausedAtRef.current;
    pausedAtRef.current = 0;
    setIsPaused(false);

    intervalRef.current = setInterval(() => {
      const elapsed = Math.floor((Date.now() - startTimeRef.current - totalPausedRef.current) / 1000);

      if (timerModeRef.current === 'countdown') {
        const remaining = targetSecondsRef.current - elapsed;
        if (remaining <= 0) {
          setDisplayTime(0);
          finishTimer(targetSecondsRef.current);
        } else {
          setDisplayTime(remaining);
        }
      } else {
        setDisplayTime(elapsed);
      }
    }, 1000);
  };

  const finishTimer = async (durationSeconds: number) => {
    clearInterval_();
    if (durationSeconds > 0) {
      try {
        await onSaveSession(sessionNameRef.current, durationSeconds, timerModeRef.current, startedAtISORef.current);
      } catch (error) {
        console.error('Failed to save timer session:', error);
      }
    }
    setViewState('log');
  };

  const stopTimer = () => {
    clearInterval_();
    let elapsed: number;
    if (isPaused) {
      elapsed = Math.floor((pausedAtRef.current - startTimeRef.current - totalPausedRef.current) / 1000);
    } else {
      elapsed = Math.floor((Date.now() - startTimeRef.current - totalPausedRef.current) / 1000);
    }

    if (timerModeRef.current === 'countdown') {
      const studied = targetSecondsRef.current - Math.max(0, targetSecondsRef.current - elapsed);
      finishTimer(studied);
    } else {
      finishTimer(elapsed);
    }
  };

  const handleDeleteSession = (id: string) => {
    alert('Delete Session', 'Remove this timer session?', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: () => onDeleteSession(id) },
    ]);
  };

  const openSetup = useCallback(() => {
    setSetupVisible(true);
  }, []);

  useImperativeHandle(ref, () => ({ open: openSetup }), [openSetup]);

  // Running view
  if (viewState === 'running') {
    return (
      <View style={styles.runningContainer}>
        <Text style={styles.runningSubject}>{sessionNameRef.current || subjectName}</Text>
        <Text style={styles.runningMode}>
          {timerModeRef.current === 'countdown' ? 'Countdown' : 'Stopwatch'}
        </Text>

        <Text style={styles.timerDisplay}>{formatTimerDisplay(displayTime)}</Text>

        <View style={styles.controlsRow}>
          {isPaused ? (
            <TouchableOpacity style={[styles.controlButton, { backgroundColor: colors.focusBlue }]} onPress={resumeTimer}>
              <Play size={28} color="#FFFFFF" fill="#FFFFFF" />
            </TouchableOpacity>
          ) : (
            <TouchableOpacity style={[styles.controlButton, { backgroundColor: colors.focusBlue }]} onPress={pauseTimer}>
              <Pause size={28} color="#FFFFFF" fill="#FFFFFF" />
            </TouchableOpacity>
          )}
          <TouchableOpacity style={[styles.controlButton, { backgroundColor: colors.destructiveRed }]} onPress={stopTimer}>
            <Square size={24} color="#FFFFFF" fill="#FFFFFF" />
          </TouchableOpacity>
        </View>
      </View>
    );
  }

  // Log view
  return (
    <>
      <ScrollView style={styles.container} contentContainerStyle={timerSessions.length === 0 ? styles.contentEmpty : styles.content} showsVerticalScrollIndicator={false} bounces={false}>
        {timerSessions.length > 0 && (
          <View style={styles.summaryCard}>
            <Timer size={18} color={colors.focusBlue} strokeWidth={2} />
            <Text style={styles.summaryText}>
              {formatDuration(weeklyTotal)} this week
            </Text>
          </View>
        )}

        {timerSessions.length === 0 ? (
          <View style={styles.emptyContainer}>
            <Timer size={48} color={colors.secondaryText} strokeWidth={1} />
            <Text style={styles.emptyTitle}>No Sessions Yet</Text>
            <Text style={styles.emptySubtitle}>Tap + to start a study timer</Text>
          </View>
        ) : (
          <View style={styles.sessionsList}>
            {timerSessions.map((session) => (
              <TouchableOpacity
                key={session.id}
                style={styles.sessionCard}
                onLongPress={() => handleDeleteSession(session.id)}
                activeOpacity={0.7}
              >
                <View style={styles.sessionIcon}>
                  {session.mode === 'countdown' ? (
                    <Clock size={18} color={colors.focusBlue} strokeWidth={2} />
                  ) : (
                    <Timer size={18} color={colors.focusBlue} strokeWidth={2} />
                  )}
                </View>
                <View style={styles.sessionInfo}>
                  {session.name ? <Text style={styles.sessionName}>{session.name}</Text> : null}
                  <Text style={styles.sessionDuration}>{formatDuration(session.duration_seconds)}</Text>
                  <Text style={styles.sessionMode}>{session.mode === 'countdown' ? 'Countdown' : 'Stopwatch'}</Text>
                </View>
                <Text style={styles.sessionDate}>{formatRelativeDate(session.started_at)}</Text>
              </TouchableOpacity>
            ))}
          </View>
        )}
      </ScrollView>

      {/* Setup Modal */}
      <Modal visible={setupVisible} transparent animationType="fade">
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          style={styles.overlay}
        >
          <TouchableOpacity style={styles.overlayBg} activeOpacity={1} onPress={() => setSetupVisible(false)} />
          <View style={styles.sheet}>
            <View style={styles.sheetHeader}>
              <TouchableOpacity onPress={() => setSetupVisible(false)} hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}>
                <X size={22} color={colors.primaryText} />
              </TouchableOpacity>
              <Text style={styles.sheetTitle}>Start Timer</Text>
              <View style={{ width: 22 }} />
            </View>

            <TextInput
              style={styles.nameInput}
              placeholder="What are you studying? (optional)"
              placeholderTextColor={colors.secondaryText}
              value={sessionName}
              onChangeText={setSessionName}
              maxLength={50}
              autoFocus
            />
            <Text style={styles.charCount}>{sessionName.length}/50</Text>

            {/* Mode Toggle */}
            <View style={styles.modeToggle}>
              <TouchableOpacity
                style={[styles.modeOption, mode === 'stopwatch' && styles.modeActive]}
                onPress={() => setMode('stopwatch')}
              >
                <Timer size={16} color={mode === 'stopwatch' ? '#FFFFFF' : colors.secondaryText} strokeWidth={2} />
                <Text style={[styles.modeText, mode === 'stopwatch' && styles.modeTextActive]}>Stopwatch</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.modeOption, mode === 'countdown' && styles.modeActive]}
                onPress={() => setMode('countdown')}
              >
                <Clock size={16} color={mode === 'countdown' ? '#FFFFFF' : colors.secondaryText} strokeWidth={2} />
                <Text style={[styles.modeText, mode === 'countdown' && styles.modeTextActive]}>Countdown</Text>
              </TouchableOpacity>
            </View>

            {/* Duration Presets (countdown only) */}
            {mode === 'countdown' && (
              <>
                <Text style={styles.durationLabel}>Duration</Text>
                <View style={styles.presetsRow}>
                  {PRESET_DURATIONS.map((mins) => (
                    <TouchableOpacity
                      key={mins}
                      style={[
                        styles.presetPill,
                        countdownMinutes === mins && !customMinutes && styles.presetPillActive,
                      ]}
                      onPress={() => { setCountdownMinutes(mins); setCustomMinutes(''); }}
                    >
                      <Text
                        style={[
                          styles.presetText,
                          countdownMinutes === mins && !customMinutes && styles.presetTextActive,
                        ]}
                      >
                        {mins}m
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>
                <TextInput
                  style={styles.customInput}
                  placeholder="Custom (minutes)"
                  placeholderTextColor={colors.secondaryText}
                  keyboardType="number-pad"
                  value={customMinutes}
                  onChangeText={(t) => { if (/^\d*$/.test(t)) setCustomMinutes(t); }}
                />
              </>
            )}

            <TouchableOpacity style={styles.startButton} onPress={startTimer}>
              <Text style={styles.startButtonText}>Start</Text>
            </TouchableOpacity>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </>
  );
});

const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    container: { flex: 1 },
    content: { flexGrow: 1, padding: Spacing.md, paddingBottom: sh(140) },
    contentEmpty: { flexGrow: 1 },
    // Summary
    summaryCard: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: Spacing.sm,
      backgroundColor: colors.focusBlue + '15',
      borderRadius: BorderRadius.md,
      padding: Spacing.md,
      marginBottom: Spacing.md,
    },
    summaryText: {
      ...Typography.bodyBold,
      color: colors.focusBlue,
    },
    // Empty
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
    // Session list
    sessionsList: { gap: Spacing.sm },
    sessionCard: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: colors.white,
      borderRadius: BorderRadius.md,
      padding: Spacing.md,
      ...Shadows.card,
    },
    sessionIcon: {
      width: ms(36),
      height: ms(36),
      borderRadius: ms(18),
      backgroundColor: colors.focusBlue + '15',
      alignItems: 'center',
      justifyContent: 'center',
      marginRight: Spacing.sm,
    },
    sessionInfo: { flex: 1 },
    sessionName: {
      ...Typography.bodyBold,
      color: colors.primaryText,
    },
    sessionDuration: {
      ...Typography.body,
      color: colors.primaryText,
    },
    sessionMode: {
      ...Typography.caption,
      color: colors.secondaryText,
      marginTop: 2,
    },
    sessionDate: {
      ...Typography.bodySmall,
      color: colors.secondaryText,
    },
    // Running timer
    runningContainer: {
      flex: 1,
      alignItems: 'center',
      justifyContent: 'center',
      paddingBottom: sh(140),
    },
    runningSubject: {
      ...Typography.h2,
      color: colors.primaryText,
      marginBottom: Spacing.xs,
    },
    runningMode: {
      ...Typography.bodySmall,
      color: colors.secondaryText,
      marginBottom: Spacing.xxl,
    },
    timerDisplay: {
      fontSize: ms(56),
      fontWeight: '200',
      color: colors.primaryText,
      marginBottom: Spacing.xxl,
      fontFamily: Platform.OS === 'ios' ? undefined : 'monospace',
    },
    controlsRow: {
      flexDirection: 'row',
      gap: ms(Spacing.lg),
    },
    controlButton: {
      width: ms(64),
      height: ms(64),
      borderRadius: ms(32),
      alignItems: 'center',
      justifyContent: 'center',
      ...Shadows.cardLifted,
    },
    // Setup modal
    overlay: {
      flex: 1,
      justifyContent: 'flex-end',
    },
    overlayBg: {
      ...StyleSheet.absoluteFillObject,
      backgroundColor: colors.overlay,
    },
    sheet: {
      backgroundColor: colors.white,
      borderTopLeftRadius: BorderRadius.xl,
      borderTopRightRadius: BorderRadius.xl,
      padding: Spacing.lg,
      paddingBottom: Spacing.xxl,
    },
    sheetHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      marginBottom: Spacing.lg,
    },
    sheetTitle: {
      ...Typography.h3,
      color: colors.primaryText,
    },
    nameInput: {
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: BorderRadius.md,
      padding: Spacing.md,
      ...Typography.body,
      color: colors.primaryText,
      marginBottom: Spacing.sm,
    },
    charCount: {
      ...Typography.caption,
      color: colors.secondaryText,
      textAlign: 'right',
      marginBottom: Spacing.sm,
    },
    modeToggle: {
      flexDirection: 'row',
      backgroundColor: colors.offWhite,
      borderRadius: BorderRadius.md,
      padding: 4,
      marginBottom: Spacing.lg,
    },
    modeOption: {
      flex: 1,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 6,
      paddingVertical: Spacing.sm + 2,
      borderRadius: BorderRadius.sm,
    },
    modeActive: {
      backgroundColor: colors.focusBlue,
    },
    modeText: {
      ...Typography.bodySmall,
      fontWeight: '600',
      color: colors.secondaryText,
    },
    modeTextActive: {
      color: '#FFFFFF',
    },
    durationLabel: {
      ...Typography.bodyBold,
      color: colors.primaryText,
      marginBottom: Spacing.sm,
    },
    presetsRow: {
      flexDirection: 'row',
      gap: Spacing.sm,
      marginBottom: Spacing.sm,
    },
    presetPill: {
      flex: 1,
      paddingVertical: Spacing.sm + 2,
      borderRadius: BorderRadius.md,
      backgroundColor: colors.offWhite,
      alignItems: 'center',
    },
    presetPillActive: {
      backgroundColor: colors.focusBlue,
    },
    presetText: {
      ...Typography.bodySmall,
      fontWeight: '600',
      color: colors.secondaryText,
    },
    presetTextActive: {
      color: '#FFFFFF',
    },
    customInput: {
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: BorderRadius.md,
      padding: Spacing.md,
      ...Typography.body,
      color: colors.primaryText,
      marginBottom: Spacing.lg,
    },
    startButton: {
      backgroundColor: colors.focusBlue,
      borderRadius: BorderRadius.md,
      paddingVertical: Spacing.md,
      alignItems: 'center',
      marginBottom: Spacing.sm,
    },
    startButtonText: {
      ...Typography.button,
    },
  });
