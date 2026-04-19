import React, { useState, useCallback, useMemo, useRef, useEffect } from 'react';
import {
  View, Text, TextInput, TouchableOpacity, StyleSheet, ScrollView,
  FlatList, AppState, Modal,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { BottomSheet } from '@/src/components/common/BottomSheet';
import { useFocusEffect } from '@react-navigation/native';
import Svg, { Circle as SvgCircle, Path } from 'react-native-svg';
import {Play, Pause, Square, SkipForward, CaretRight, BookOpen, Clock, MagnifyingGlass, FloppyDisk, Trash, Check} from 'phosphor-react-native';
import { ScreenBackground } from '@/src/components/common/ScreenBackground';
import { useSubjects } from '@/src/components/common/SubjectsContext';
import { useTheme } from '@/src/components/common/ThemeContext';
import { useAuth } from '@/src/components/common/AuthContext';
import { useFAB } from '@/src/components/common/FABContext';
import { useHideTabBarOnScroll } from '@/src/lib/useHideTabBarOnScroll';
import { FontFamily, ThemeColors, BorderRadius, Typography, Spacing } from '@/src/constants/theme';
import { sw, sh, ms, SCREEN_HEIGHT } from '@/src/constants/responsive';
import { resolveSubjectAccent } from '@/src/constants/subjectColors';
import { resolveIcon } from '@/src/constants/icons';
import { cacheSet, cacheGet } from '@/src/lib/dataCache';
import * as Haptics from 'expo-haptics';
import { Audio } from 'expo-av';
import * as db from '@/src/services/supabaseService';
import { useDebouncePress } from '@/src/lib/useDebouncePress';
import type { Subject, TimerSession } from '@/src/types/database';

// Allow sound to play even in silent mode
Audio.setAudioModeAsync({ playsInSilentModeIOS: true }).catch(() => {});

/** Play a short chime + haptic when a timer phase completes */
async function notifyPhaseComplete() {
  try {
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    const { sound } = await Audio.Sound.createAsync(
      require('@/assets/sounds/chime.wav'),
      { shouldPlay: true }
    );
    // Unload after playback finishes
    sound.setOnPlaybackStatusUpdate((status) => {
      if ('didJustFinish' in status && status.didJustFinish) {
        sound.unloadAsync();
      }
    });
  } catch {
    // Haptics alone is fine if sound fails
  }
}

// ── Ring constants ──────────────────────────────────────────────────────────
const RING_SIZE = ms(260, 0.4);
const RING_CX = RING_SIZE / 2;
const RING_CY = RING_SIZE / 2;
const RING_R = Math.round(RING_SIZE * 0.454);
const RING_STROKE = 6;
const CIRCUMFERENCE = 2 * Math.PI * RING_R;

type TimerMode = 'pomodoro' | 'stopwatch';
type TimerPhase = 'idle' | 'focus' | 'break' | 'stopped';

function formatTime(seconds: number): { mm: string; ss: string } {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return { mm: String(m).padStart(2, '0'), ss: String(s).padStart(2, '0') };
}

function formatTimeAgo(isoDate: string): string {
  const diffMs = Date.now() - new Date(isoDate).getTime();
  const mins = Math.floor(diffMs / 60_000);
  if (mins < 1) return 'Just now';
  if (mins < 60) return `${mins} min ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return hrs === 1 ? '1 hour ago' : `${hrs} hours ago`;
  const days = Math.floor(hrs / 24);
  if (days === 1) return 'Yesterday';
  if (days < 7) return `${days} days ago`;
  const weeks = Math.floor(days / 7);
  if (weeks === 1) return '1 week ago';
  if (weeks < 4) return `${weeks} weeks ago`;
  const months = Math.floor(days / 30);
  return months === 1 ? '1 month ago' : `${months} months ago`;
}

function formatDuration(seconds: number): string {
  if (seconds < 60) return `${seconds}s`;
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  if (h > 0) return m > 0 ? `${h}h ${m}m` : `${h}h`;
  return `${m}m`;
}

function formatRelativeDate(dateStr: string): string {
  const d = new Date(dateStr);
  const now = new Date();
  const diffDays = Math.floor((now.getTime() - d.getTime()) / 86400000);
  if (diffDays === 0) return 'Today';
  if (diffDays === 1) return 'Yesterday';
  if (diffDays < 7) return `${diffDays} days ago`;
  return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

// ── Main Screen ─────────────────────────────────────────────────────────────
export default function TimerScreen() {
  const { subjects } = useSubjects();
  const { colors } = useTheme();
  const { user } = useAuth();
  const { setTabBarHidden } = useFAB();
  const handleScroll = useHideTabBarOnScroll();
  const insets = useSafeAreaInsets();
  const styles = useMemo(() => createStyles(colors), [colors]);

  // Setup state
  const [selectedSubject, setSelectedSubject] = useState<Subject | null>(null);
  const [sessionTitle, setSessionTitle] = useState('');
  const [mode, setMode] = useState<TimerMode>('pomodoro');
  const [pickerVisible, setPickerVisible] = useState(false);

  // Pomodoro settings
  const [focusMinutes, setFocusMinutes] = useState(25);
  const [breakMinutes, setBreakMinutes] = useState(5);
  const [totalSessions, setTotalSessions] = useState(4);

  // Timer state
  const [phase, setPhase] = useState<TimerPhase>('idle');
  const [running, setRunning] = useState(false);
  const [timeLeft, setTimeLeft] = useState(0);
  const [elapsed, setElapsed] = useState(0);
  const [currentSession, setCurrentSession] = useState(1);
  const [totalFocusTime, setTotalFocusTime] = useState(0);
  const startedAtRef = useRef<string | null>(null);
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const backgroundTimeRef = useRef<number>(0);

  // Save dialog state
  interface PendingSession {
    subjectId: string;
    subjectName: string;
    iconName: string;
    colorEntry: { accent: string };
    timerMode: TimerMode;
    startedAt: string;
    duration: number;
  }
  const [saveDialogVisible, setSaveDialogVisible] = useState(false);
  const [saveDialogName, setSaveDialogName] = useState('');
  const pendingSessionRef = useRef<PendingSession | null>(null);

  // Recent sessions — raw TimerSession[] from DB/cache, enriched reactively via useMemo
  const [rawRecentSessions, setRawRecentSessions] = useState<TimerSession[]>(() => {
    const cached = cacheGet<TimerSession[]>('recentTimerSessions', 60000);
    return cached?.data ?? [];
  });
  const [recentModalVisible, setRecentModalVisible] = useState(false);
  const [recentSearch, setRecentSearch] = useState('');

  // Build a subject lookup map for O(1) enrichment
  const subjectMap = useMemo(() => {
    const map = new Map<string, Subject>();
    for (const s of subjects) map.set(s.id, s);
    return map;
  }, [subjects]);

  // Enrich raw sessions with live subject metadata, filtering out deleted subjects
  const recentSessions = useMemo(() => {
    return rawRecentSessions
      .filter((s) => subjectMap.has(s.subject_id))
      .map((s) => {
        const subj = subjectMap.get(s.subject_id)!;
        const colorEntry = resolveSubjectAccent(subj);
        return {
          ...s,
          subjectName: subj.name,
          iconName: subj.icon_name,
          iconColor: colorEntry.accent,
          iconBg: colorEntry.accent + '30',
        };
      });
  }, [rawRecentSessions, subjectMap]);

  const loadRecentSessions = useCallback(async (skipCache = false) => {
    if (subjects.length === 0) return;

    // Check cache first
    if (!skipCache) {
      const cached = cacheGet<TimerSession[]>('recentTimerSessions', 60000); // 60s TTL
      if (cached && !cached.isStale) {
        setRawRecentSessions(cached.data);
        return;
      }
    }

    try {
      const results = await Promise.all(
        subjects.map(async (s) => {
          const sessions = await db.fetchTimerSessions(s.id);
          return sessions.slice(0, 10);
        })
      );
      const allSessions = results.flat();
      allSessions.sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
      const top20 = allSessions.slice(0, 20);
      setRawRecentSessions(top20);
      cacheSet('recentTimerSessions', top20);
    } catch (e) {
      if (__DEV__) console.error('Failed to load recent sessions:', e);
    }
  }, [subjects]);

  // Clear stale cached sessions when the signed-in user changes (e.g. sign-out/sign-in)
  useEffect(() => {
    setRawRecentSessions([]);
  }, [user?.id]);

  // Sync selectedSubject with context — update on edit, clear on delete
  useEffect(() => {
    if (!selectedSubject) return;
    const current = subjectMap.get(selectedSubject.id);
    if (!current) {
      // Subject was deleted
      setSelectedSubject(null);
    } else if (
      current.name !== selectedSubject.name ||
      current.icon_name !== selectedSubject.icon_name ||
      current.color_index !== selectedSubject.color_index ||
      current.custom_color !== selectedSubject.custom_color
    ) {
      // Subject was edited — update local copy
      setSelectedSubject(current);
    }
  }, [subjectMap, selectedSubject]);

  // Reset setup fields and refresh recent sessions when tab gains focus while idle
  useFocusEffect(
    useCallback(() => {
      if (phase === 'idle') {
        setSelectedSubject(null);
        setSessionTitle('');
        loadRecentSessions();
      }
    }, [phase, loadRecentSessions])
  );

  // Hide tab bar while timer is actively running, show when paused/idle
  useEffect(() => {
    setTabBarHidden(running);
    return () => { setTabBarHidden(false); };
  }, [running, setTabBarHidden]);

  // Handle app background/foreground for timer accuracy
  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'background') {
        backgroundTimeRef.current = Date.now();
      } else if (state === 'active' && backgroundTimeRef.current > 0 && running) {
        const bgSeconds = Math.floor((Date.now() - backgroundTimeRef.current) / 1000);
        backgroundTimeRef.current = 0;
        if (mode === 'stopwatch') {
          setElapsed((prev) => prev + bgSeconds);
        } else {
          setTimeLeft((prev) => Math.max(0, prev - bgSeconds));
        }
      }
    });
    return () => sub.remove();
  }, [running, mode]);

  // Timer tick
  useEffect(() => {
    if (!running) {
      if (intervalRef.current) clearInterval(intervalRef.current);
      intervalRef.current = null;
      return;
    }
    intervalRef.current = setInterval(() => {
      if (mode === 'stopwatch') {
        setElapsed((prev) => prev + 1);
      } else {
        setTimeLeft((prev) => {
          if (prev <= 1) {
            handlePhaseCompleteRef.current();
            return 0;
          }
          return prev - 1;
        });
      }
    }, 1000);
    return () => {
      if (intervalRef.current) clearInterval(intervalRef.current);
    };
  }, [running, mode]);

  // Track total focus time
  useEffect(() => {
    if (running && phase === 'focus') {
      const id = setInterval(() => setTotalFocusTime((p) => p + 1), 1000);
      return () => clearInterval(id);
    }
  }, [running, phase]);

  const resetTimer = useCallback(() => {
    if (__DEV__) console.log('[TIMER] resetTimer called');
    setPhase('idle');
    setRunning(false);
    setTimeLeft(0);
    setElapsed(0);
    setCurrentSession(1);
    setTotalFocusTime(0);
    setSelectedSubject(null);
    setSessionTitle('');
    startedAtRef.current = null;
  }, []);

  // Prompt user to name & save (or discard) the session
  const promptSaveSession = useCallback(() => {
    const wallDuration = startedAtRef.current
      ? Math.floor((Date.now() - new Date(startedAtRef.current).getTime()) / 1000)
      : 0;
    if (!selectedSubject || !startedAtRef.current) {
      resetTimer();
      return;
    }
    const timerMode = mode;
    const duration = timerMode === 'stopwatch'
      ? Math.max(elapsed, wallDuration)
      : Math.max(totalFocusTime, wallDuration);

    pendingSessionRef.current = {
      subjectId: selectedSubject.id,
      subjectName: selectedSubject.name,
      iconName: selectedSubject.icon_name,
      colorEntry: resolveSubjectAccent(selectedSubject),
      timerMode: mode,
      startedAt: startedAtRef.current,
      duration,
    };
    setSaveDialogName('');
    setSaveDialogVisible(true);
  }, [selectedSubject, mode, elapsed, totalFocusTime, resetTimer]);

  const confirmSaveSession = useDebouncePress(useCallback(async () => {
    const pending = pendingSessionRef.current;
    if (!pending) return;
    const { subjectId, subjectName, iconName, colorEntry, timerMode, startedAt, duration } = pending;
    const title = saveDialogName.trim() || subjectName;

    // Optimistically add to recent list (raw TimerSession — enrichment is derived)
    const optimisticSession: TimerSession = {
      id: `temp-${Date.now()}`,
      subject_id: subjectId,
      name: title,
      duration_seconds: duration,
      mode: (timerMode === 'pomodoro' ? 'countdown' : 'stopwatch') as TimerSession['mode'],
      started_at: startedAt,
      created_at: new Date().toISOString(),
    };
    setRawRecentSessions((prev) => {
      const next = [optimisticSession, ...prev].slice(0, 20);
      cacheSet('recentTimerSessions', next);
      return next;
    });

    // Close dialog & reset
    setSaveDialogVisible(false);
    pendingSessionRef.current = null;
    resetTimer();

    // Save to DB in background
    try {
      await db.createTimerSession(subjectId, title, duration, timerMode === 'pomodoro' ? 'countdown' : 'stopwatch', startedAt);
      const cached = cacheGet<number>(`timerHours:${subjectId}`);
      const currentHours = cached ? cached.data : 0;
      cacheSet(`timerHours:${subjectId}`, currentHours + duration / 3600, { notify: true });
      const cachedSessions = cacheGet<TimerSession[]>(`timerSessions:${subjectId}`);
      if (cachedSessions) {
        const newSession: TimerSession = {
          id: `saved-${Date.now()}`,
          subject_id: subjectId,
          name: title,
          duration_seconds: duration,
          mode: (timerMode === 'pomodoro' ? 'countdown' : 'stopwatch') as TimerSession['mode'],
          started_at: startedAt,
          created_at: new Date().toISOString(),
        };
        cacheSet(`timerSessions:${subjectId}`, [newSession, ...cachedSessions.data]);
      }
      cacheSet('homeDirty', true, { notify: true });
    } catch (e) {
      if (__DEV__) console.error('[TIMER] saveSession ERROR:', e);
    }
  }, [saveDialogName, resetTimer]));

  const discardSession = useCallback(() => {
    setSaveDialogVisible(false);
    pendingSessionRef.current = null;
    resetTimer();
  }, [resetTimer]);

  const handlePhaseComplete = useCallback(() => {
    setRunning(false);
    notifyPhaseComplete();
    if (phase === 'focus') {
      if (currentSession >= totalSessions) {
        promptSaveSession();
        return;
      }
      setPhase('break');
      setTimeLeft(breakMinutes * 60);
      setRunning(true);
    } else if (phase === 'break') {
      setCurrentSession((p) => p + 1);
      setPhase('focus');
      setTimeLeft(focusMinutes * 60);
      setRunning(true);
    }
  }, [phase, currentSession, totalSessions, focusMinutes, breakMinutes, promptSaveSession]);

  // Keep a stable ref to handlePhaseComplete so the timer interval never captures a stale closure
  const handlePhaseCompleteRef = useRef(handlePhaseComplete);
  useEffect(() => { handlePhaseCompleteRef.current = handlePhaseComplete; });

  const handleStart = useDebouncePress(useCallback(() => {
    if (!selectedSubject) return;
    startedAtRef.current = new Date().toISOString();
    setTotalFocusTime(0);
    if (mode === 'pomodoro') {
      setPhase('focus');
      setTimeLeft(focusMinutes * 60);
      setCurrentSession(1);
    } else {
      setPhase('focus');
      setElapsed(0);
    }
    setRunning(true);
  }, [selectedSubject, mode, focusMinutes]));

  const handlePauseResume = useCallback(() => {
    setRunning((prev) => !prev);
  }, []);

  const handleStop = useCallback(() => {
    setRunning(false);
    notifyPhaseComplete();
    promptSaveSession();
  }, [promptSaveSession]);

  const handleSkipBreak = useCallback(() => {
    setCurrentSession((p) => p + 1);
    setPhase('focus');
    setTimeLeft(focusMinutes * 60);
    setRunning(true);
  }, [focusMinutes]);

  type SubjectItem = (typeof subjects)[number];
  const renderSubjectPickerItem = useCallback(({ item }: { item: SubjectItem }) => {
    const colorEntry = resolveSubjectAccent(item);
    const Icon = resolveIcon(item.icon_name);
    const isSelected = selectedSubject?.id === item.id;
    return (
      <TouchableOpacity
        style={[styles.sheetItem, isSelected && styles.sheetItemSelected]}
        onPress={() => setSelectedSubject(item)}
        activeOpacity={0.7}
      >
        <View style={[styles.sheetItemIcon, { backgroundColor: colorEntry.accent + '30' }]}>
          {Icon && <Icon size={18} color={colorEntry.accent} weight="fill" />}
        </View>
        <Text style={styles.sheetItemName}>{item.name}</Text>
        {isSelected && <Check size={18} color={colors.green} weight="bold" />}
      </TouchableOpacity>
    );
  }, [selectedSubject?.id, styles, colors.green]);

  type EnrichedSession = (typeof recentSessions)[number];
  const renderRecentSessionItem = useCallback(({ item: session }: { item: EnrichedSession }) => {
    const SessionIcon = resolveIcon(session.iconName);
    return (
      <View style={styles.recentCard}>
        <View style={[styles.recentIcon, { backgroundColor: session.iconBg }]}>
          {SessionIcon ? (
            <SessionIcon size={15} color={session.iconColor} />
          ) : (
            <Clock size={15} color={session.iconColor} />
          )}
        </View>
        <View style={styles.recentInfo}>
          <Text style={styles.recentName} numberOfLines={1} maxFontSizeMultiplier={1.2}>
            {session.subjectName}
          </Text>
          {session.name && session.name !== session.subjectName ? (
            <Text style={styles.recentSub} numberOfLines={1} maxFontSizeMultiplier={1.2}>
              {session.name} {'\u00B7'} {formatRelativeDate(session.started_at)}
            </Text>
          ) : (
            <Text style={styles.recentSub} numberOfLines={1} maxFontSizeMultiplier={1.2}>
              {formatRelativeDate(session.started_at)}
            </Text>
          )}
        </View>
        <Text style={styles.recentDuration} maxFontSizeMultiplier={1.2}>
          {formatDuration(session.duration_seconds)}
        </Text>
      </View>
    );
  }, [styles]);

  const isActive = phase !== 'idle';

  // Subject accent
  const subjectAccent = selectedSubject ? resolveSubjectAccent(selectedSubject) : null;
  const SubjectIcon = selectedSubject ? resolveIcon(selectedSubject.icon_name) : null;

  // Ring progress — color matches the selected subject
  const accentColor = subjectAccent?.accent ?? colors.green;
  let ringProgress = 0;
  let ringColor = accentColor;
  if (mode === 'pomodoro' && phase === 'focus') {
    const total = focusMinutes * 60;
    ringProgress = total > 0 ? (total - timeLeft) / total : 0;
  } else if (mode === 'pomodoro' && phase === 'break') {
    const total = breakMinutes * 60;
    ringProgress = total > 0 ? (total - timeLeft) / total : 0;
    ringColor = colors.breakBlue; // break stays blue to differentiate
  } else if (mode === 'stopwatch') {
    ringProgress = (elapsed % 3600) / 3600;
  }
  const ringOffset = CIRCUMFERENCE * (1 - ringProgress);

  // Display time
  const displaySeconds = mode === 'stopwatch' ? elapsed : timeLeft;
  const { mm, ss } = formatTime(mode === 'pomodoro' && phase === 'idle' ? focusMinutes * 60 : displaySeconds);

  // Filtered recent sessions for search in BottomSheet
  const filteredRecentSessions = useMemo(
    () => recentSessions.filter((s) => s.name.toLowerCase().includes(recentSearch.toLowerCase())),
    [recentSessions, recentSearch]
  );

  // ── ACTIVE / FOCUS VIEW ─────────────────────────────────────────────────
  if (isActive) {
    return (
      <ScreenBackground>
        <View style={[styles.container, { paddingTop: insets.top }]}>
          <View style={styles.focusScreen}>
            {/* Minimal top bar — subject pill + title */}
            <View style={styles.focusHeader}>
              {subjectAccent && SubjectIcon && (
                <View style={[styles.focusPill, { backgroundColor: subjectAccent.accent + '14' }]}>
                  <SubjectIcon size={13} color={subjectAccent.accent} />
                  <Text style={[styles.focusPillText, { color: subjectAccent.accent }]} numberOfLines={1}>
                    {selectedSubject!.name}
                  </Text>
                </View>
              )}
              {sessionTitle ? (
                <Text style={styles.focusTitle} numberOfLines={1}>{sessionTitle}</Text>
              ) : null}
            </View>

            {/* Large timer ring — centered */}
            <View style={styles.focusRingArea}>
              <View style={styles.ringWrap}>
                <Svg width={RING_SIZE} height={RING_SIZE} viewBox={`0 0 ${RING_SIZE} ${RING_SIZE}`}>
                  <SvgCircle
                    cx={RING_CX} cy={RING_CY} r={RING_R}
                    fill="none" stroke={colors.track} strokeWidth={RING_STROKE} opacity={0.5}
                  />
                  {ringProgress > 0 && (
                    <SvgCircle
                      cx={RING_CX} cy={RING_CY} r={RING_R}
                      fill="none" stroke={ringColor}
                      strokeWidth={RING_STROKE}
                      strokeLinecap="round"
                      strokeDasharray={CIRCUMFERENCE}
                      strokeDashoffset={ringOffset}
                      rotation={-90}
                      origin={`${RING_CX}, ${RING_CY}`}
                    />
                  )}
                </Svg>
                <View style={styles.timerDisplay}>
                  <Text style={[styles.timerTime, { color: ringColor }]} maxFontSizeMultiplier={1.2}>
                    {mm}<Text style={{ color: ringColor, opacity: 0.4 }}>:{ss}</Text>
                  </Text>
                  <Text style={[styles.timerLabel, phase === 'break' && { color: colors.breakBlue }]} maxFontSizeMultiplier={1.2}>
                    {phase === 'break' ? 'BREAK' : mode === 'stopwatch' ? 'STOPWATCH' : 'FOCUS'}
                  </Text>
                </View>
              </View>

              {/* Pomodoro session dots */}
              {mode === 'pomodoro' && (
                <View style={styles.focusDotsArea}>
                  <View style={styles.pomoDots}>
                    {Array.from({ length: totalSessions }, (_, i) => (
                      <View
                        key={i}
                        style={[
                          styles.pomoDot,
                          i < currentSession - 1 && styles.pomoDotCompleted,
                          i === currentSession - 1 && styles.pomoDotCurrent,
                        ]}
                      />
                    ))}
                  </View>
                  <Text style={styles.pomoStatus}>
                    {phase === 'break'
                      ? `Break \u00B7 Session ${currentSession + 1} next`
                      : `Session ${currentSession} of ${totalSessions}`}
                  </Text>
                </View>
              )}
            </View>

            {/* Controls */}
            <View style={styles.focusControls}>
              <TouchableOpacity
                style={styles.btnSecondary}
                onPress={phase === 'break' ? handleSkipBreak : handleStop}
                activeOpacity={0.7}
                testID="timer.button.stop"
              >
                {phase === 'break' ? (
                  <SkipForward size={18} color={colors.gray} />
                ) : (
                  <Square size={18} color={colors.gray} weight="fill" />
                )}
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.btnPlayLarge}
                onPress={handlePauseResume}
                activeOpacity={0.8}
              >
                {running ? (
                  <Pause size={28} color={colors.accentText} weight="fill" />
                ) : (
                  <Play size={28} color={colors.accentText} weight="fill" />
                )}
              </TouchableOpacity>
            </View>
          </View>

          {/* Save Session Dialog */}
          <Modal visible={saveDialogVisible} transparent animationType="fade" statusBarTranslucent>
            <View style={styles.saveOverlay}>
              <View style={styles.saveDialogCard}>
                <Text style={styles.saveDialogTitle}>Save Session</Text>
                {pendingSessionRef.current && (
                  <View style={styles.saveSummary}>
                    <View style={styles.saveSummaryRow}>
                      <Text style={styles.saveSummaryLabel}>Subject</Text>
                      <Text style={styles.saveSummaryValue}>{pendingSessionRef.current.subjectName}</Text>
                    </View>
                    <View style={styles.saveSummaryRow}>
                      <Text style={styles.saveSummaryLabel}>Duration</Text>
                      <Text style={styles.saveSummaryValue}>{formatDuration(pendingSessionRef.current.duration)}</Text>
                    </View>
                    <View style={styles.saveSummaryRow}>
                      <Text style={styles.saveSummaryLabel}>Mode</Text>
                      <Text style={styles.saveSummaryValue}>
                        {pendingSessionRef.current.timerMode === 'pomodoro' ? 'Pomodoro' : 'Stopwatch'}
                      </Text>
                    </View>
                  </View>
                )}
                <View style={styles.saveInputWrap}>
                  <TextInput
                    style={styles.saveInput}
                    placeholder="Session name (optional)"
                    placeholderTextColor={colors.secondaryText}
                    maxLength={50}
                    value={saveDialogName}
                    onChangeText={setSaveDialogName}
                    autoFocus
                    returnKeyType="done"
                    onSubmitEditing={confirmSaveSession}
                  />
                </View>
                <View style={styles.saveActions}>
                  <TouchableOpacity
                    style={styles.saveDiscardBtn}
                    onPress={discardSession}
                    activeOpacity={0.7}
                  >
                    <Trash size={16} color={colors.red} />
                    <Text style={styles.saveDiscardText}>Discard</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={styles.saveSaveBtn}
                    onPress={confirmSaveSession}
                    activeOpacity={0.8}
                    testID="timer.button.save"
                  >
                    <FloppyDisk size={16} color={colors.accentText} weight="fill" />
                    <Text style={styles.saveSaveText}>Save Session</Text>
                  </TouchableOpacity>
                </View>
              </View>
            </View>
          </Modal>
        </View>
      </ScreenBackground>
    );
  }

  // ── SETUP VIEW ──────────────────────────────────────────────────────────
  return (
    <ScreenBackground>
      <View style={[styles.container, { paddingTop: insets.top }]}>
        <ScrollView style={styles.scrollFlex} contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false} bounces={false} overScrollMode="never" onScroll={handleScroll} scrollEventThrottle={16}>
          <Text style={styles.screenTitle}>Timer</Text>

          {/* Subject selector */}
          <TouchableOpacity
            style={styles.selectorCard}
            onPress={() => setPickerVisible(true)}
            activeOpacity={0.7}
          >
            <View style={[
              styles.selectorIcon,
              { backgroundColor: subjectAccent ? subjectAccent.accent + '30' : colors.card2 },
            ]}>
              {SubjectIcon ? (
                <SubjectIcon size={18} color={subjectAccent!.accent} weight="fill" />
              ) : (
                <BookOpen size={18} color={colors.grayDark} />
              )}
            </View>
            <View style={styles.selectorText}>
              <Text style={styles.selectorLabel}>SUBJECT</Text>
              {selectedSubject ? (
                <Text style={styles.selectorName}>{selectedSubject.name}</Text>
              ) : (
                <Text style={styles.selectorPlaceholder}>Select a subject...</Text>
              )}
            </View>
            <CaretRight size={16} color={colors.grayDark} weight="bold" />
          </TouchableOpacity>

          {/* Mode toggle */}
          <View style={styles.modeToggle}>
            <TouchableOpacity
              style={[styles.modeOption, mode === 'pomodoro' && styles.modeOptionActive]}
              onPress={() => setMode('pomodoro')}
              activeOpacity={0.7}
            >
              <Clock size={15} color={mode === 'pomodoro' ? colors.primaryText : colors.gray} />
              <Text style={[styles.modeText, mode === 'pomodoro' && styles.modeTextActive]} maxFontSizeMultiplier={1.2}>Pomodoro</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.modeOption, mode === 'stopwatch' && styles.modeOptionActive]}
              onPress={() => setMode('stopwatch')}
              activeOpacity={0.7}
            >
              <Clock size={15} color={mode === 'stopwatch' ? colors.primaryText : colors.gray} />
              <Text style={[styles.modeText, mode === 'stopwatch' && styles.modeTextActive]} maxFontSizeMultiplier={1.2}>Stopwatch</Text>
            </TouchableOpacity>
          </View>

          {/* Pomodoro settings */}
          {mode === 'pomodoro' && (
            <View style={styles.pomoSettingsCard}>
              <PomoSettingRow
                label="Focus" description="Time spent studying" value={focusMinutes} unit="min"
                onInc={() => setFocusMinutes((p) => Math.min(60, p + 5))}
                onDec={() => setFocusMinutes((p) => Math.max(5, p - 5))}
                styles={styles}
              />
              <View style={styles.pomoSettingsDivider} />
              <PomoSettingRow
                label="Break" description="Rest between sessions" value={breakMinutes} unit="min"
                onInc={() => setBreakMinutes((p) => Math.min(30, p + 1))}
                onDec={() => setBreakMinutes((p) => Math.max(1, p - 1))}
                styles={styles}
              />
              <View style={styles.pomoSettingsDivider} />
              <PomoSettingRow
                label="Sessions" description="Focus rounds to complete" value={totalSessions}
                onInc={() => setTotalSessions((p) => Math.min(8, p + 1))}
                onDec={() => setTotalSessions((p) => Math.max(1, p - 1))}
                styles={styles}
              />
            </View>
          )}

          {/* Start button */}
          <TouchableOpacity
            style={[styles.startBtn, !selectedSubject && styles.startBtnDisabled]}
            onPress={handleStart}
            activeOpacity={0.8}
            disabled={!selectedSubject}
            testID="timer.button.start"
          >
            <Play size={20} color={colors.accentText} weight="fill" />
            <Text style={styles.startBtnText}>
              Start {mode === 'pomodoro' ? 'Focus' : 'Timer'}
            </Text>
          </TouchableOpacity>

          {/* Recent Timers — inline preview + VIEW ALL */}
          {recentSessions.length > 0 && (
            <View style={styles.recentSection}>
              <View style={styles.recentHeader}>
                <Text style={styles.recentTitle}>Recent Timers</Text>
                {recentSessions.length > 2 && (
                  <TouchableOpacity
                    onPress={() => {
                      setRecentSearch('');
                      setRecentModalVisible(true);
                    }}
                    activeOpacity={0.7}
                  >
                    <Text style={styles.recentViewAll}>VIEW ALL</Text>
                  </TouchableOpacity>
                )}
              </View>
              {recentSessions.slice(0, 2).map((session) => {
                const Icon = resolveIcon(session.iconName);
                const duration = formatDuration(session.duration_seconds);
                const timeAgo = formatTimeAgo(session.started_at);
                const hasDistinctName = session.name && session.name !== session.subjectName;
                return (
                  <View key={session.id} style={styles.previewCard}>
                    <View style={[styles.previewIcon, { backgroundColor: session.iconColor + '30' }]}>
                      {Icon && <Icon size={ms(16)} color={session.iconColor} weight="fill" />}
                    </View>
                    <View style={styles.previewText}>
                      <Text style={styles.previewName} numberOfLines={1} maxFontSizeMultiplier={1.2}>{session.subjectName}</Text>
                      <Text style={styles.previewMeta} numberOfLines={1} maxFontSizeMultiplier={1.2}>
                        {hasDistinctName ? `${session.name} · ${timeAgo}` : timeAgo}
                      </Text>
                    </View>
                    <Text style={styles.previewDuration} maxFontSizeMultiplier={1.2}>{duration}</Text>
                  </View>
                );
              })}
            </View>
          )}

          {/* Bottom spacer — tab bar footprint + breathing room */}
          <View style={{ height: ms(72, 0.3) + Math.max(insets.bottom, Spacing.smd) + Spacing.md }} />
        </ScrollView>

        {/* Subject Picker Modal */}
        <BottomSheet
          visible={pickerVisible}
          onClose={() => setPickerVisible(false)}
          paddingBottom={insets.bottom + Spacing.xs}
        >
          <Text style={styles.sheetTitle}>Select Subject</Text>
          <FlatList
            data={subjects}
            keyExtractor={(item) => item.id}
            bounces={false}
            overScrollMode="never"
            style={{ maxHeight: SCREEN_HEIGHT * 0.45 }}
            renderItem={renderSubjectPickerItem}
          />
        </BottomSheet>

        {/* Recent Timers Modal */}
        <BottomSheet
          visible={recentModalVisible}
          onClose={() => setRecentModalVisible(false)}
          paddingBottom={insets.bottom + Spacing.xs}
        >
          <Text style={styles.sheetTitle}>Recent Timers</Text>
          <View style={styles.recentSearchWrap}>
            <MagnifyingGlass size={16} color={colors.secondaryText} />
            <TextInput
              style={styles.recentSearchInput}
              placeholder="Search by session name..."
              placeholderTextColor={colors.secondaryText}
              value={recentSearch}
              onChangeText={setRecentSearch}
            />
          </View>
          <FlatList
            data={filteredRecentSessions}
            keyExtractor={(item) => item.id}
            style={{ maxHeight: SCREEN_HEIGHT * 0.45 }}
            nestedScrollEnabled
            bounces={false}
            overScrollMode="never"
            showsVerticalScrollIndicator={false}
            ListEmptyComponent={
              <View style={styles.recentEmpty}>
                <Text style={styles.recentEmptyTitle}>No results</Text>
                <Text style={styles.recentEmptySub}>Try a different search term</Text>
              </View>
            }
            renderItem={renderRecentSessionItem}
          />
        </BottomSheet>
      </View>
    </ScreenBackground>
  );
}

// ── Pomodoro Setting Row ────────────────────────────────────────────────────
type PomoStyles = ReturnType<typeof createStyles>;

const PomoSettingRow = React.memo(function PomoSettingRow({
  label, description, value, unit, onInc, onDec, styles,
}: {
  label: string; description: string; value: number; unit?: string;
  onInc: () => void; onDec: () => void; styles: PomoStyles;
}) {
  return (
    <View style={styles.pomoRow}>
      <View style={styles.pomoLabelWrap}>
        <Text style={styles.pomoLabel} maxFontSizeMultiplier={1.2}>{label}</Text>
        <Text style={styles.pomoDescription} maxFontSizeMultiplier={1.2}>{description}</Text>
      </View>
      <View style={styles.pomoControls}>
        <TouchableOpacity onPress={onDec} activeOpacity={0.6} style={styles.pomoBtn}>
          <Text style={styles.pomoBtnLabel}>−</Text>
        </TouchableOpacity>
        <Text style={styles.pomoValue}>
          {value}{unit ? <Text style={styles.pomoUnit}> {unit}</Text> : null}
        </Text>
        <TouchableOpacity onPress={onInc} activeOpacity={0.6} style={styles.pomoBtn}>
          <Text style={styles.pomoBtnLabel}>+</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
});

// ── Styles ───────────────────────────────────────────────────────────────────
const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    container: { flex: 1 },
    scrollContent: { flexGrow: 1, paddingHorizontal: Spacing.lg, paddingTop: Spacing.md },

    screenTitle: {
      ...Typography.h1,
      color: colors.primaryText,
      marginBottom: sh(18),
    },

    // ── Setup view ────────────────────────────────────────────────────────

    selectorCard: {
      backgroundColor: colors.card,
      borderRadius: BorderRadius.lg,
      paddingHorizontal: Spacing.md,
      paddingVertical: Spacing.md,
      flexDirection: 'row',
      alignItems: 'center',
      gap: Spacing.smd,
      marginBottom: sh(10),
    },
    selectorIcon: {
      width: ms(28, 0.3), height: ms(28, 0.3), borderRadius: BorderRadius.sm,
      alignItems: 'center', justifyContent: 'center',
    },
    selectorText: { flex: 1, minWidth: 0 },
    selectorLabel: {
      ...Typography.overline, color: colors.secondaryText, fontSize: ms(9, 0.3),
    },
    selectorName: { ...Typography.bodyBold, color: colors.primaryText },
    selectorPlaceholder: { ...Typography.body, color: colors.gray },

    inputCard: {
      backgroundColor: colors.card2,
      borderRadius: BorderRadius.lg,
      paddingHorizontal: Spacing.md,
      marginBottom: Spacing.md,
    },
    inputField: {
      ...Typography.body,
      color: colors.primaryText,
      paddingVertical: Spacing.md,
    },

    modeToggle: {
      backgroundColor: colors.card2,
      borderRadius: BorderRadius.lg,
      padding: sw(0),
      flexDirection: 'row',
      marginBottom: Spacing.md,
    },
    modeOption: {
      flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center',
      gap: sw(8), paddingVertical: sh(10), borderRadius: BorderRadius.md,
    },
    modeOptionActive: { backgroundColor: colors.card },
    modeText: { ...Typography.body, color: colors.secondaryText },
    modeTextActive: { fontFamily: FontFamily.semiBold, color: colors.primaryText },

    pomoSettingsCard: {
      backgroundColor: colors.card,
      borderRadius: BorderRadius.lg,
      paddingHorizontal: Spacing.md,
      marginBottom: Spacing.md,
    },
    pomoSettingsDivider: {
      height: StyleSheet.hairlineWidth,
      backgroundColor: colors.border,
      marginHorizontal: Spacing.xs,
    },
    pomoRow: {
      flexDirection: 'row' as const,
      alignItems: 'center' as const,
      paddingVertical: sh(14),
      paddingHorizontal: sw(4),
    },
    pomoLabelWrap: { flex: 1, minWidth: 0 },
    pomoLabel: { ...Typography.bodyLead, color: colors.primaryText },
    pomoDescription: { ...Typography.captionSmall, color: colors.secondaryText, marginTop: sh(2) },
    pomoControls: {
      flexDirection: 'row' as const,
      alignItems: 'center' as const,
      gap: Spacing.smd,
    },
    pomoBtn: {
      width: ms(36, 0.3), height: ms(36, 0.3), borderRadius: ms(18, 0.3),
      backgroundColor: colors.card2, alignItems: 'center' as const, justifyContent: 'center' as const,
    },
    pomoBtnLabel: { ...Typography.h3, color: colors.secondaryText, marginTop: -1 },
    pomoValue: {
      ...Typography.h3, color: colors.primaryText,
      minWidth: sw(52), textAlign: 'center' as const, fontVariant: ['tabular-nums'] as any,
    },
    pomoUnit: { ...Typography.bodySmall, color: colors.secondaryText },
    scrollFlex: { flex: 1 },

    startBtn: {
      backgroundColor: colors.accent,
      borderRadius: BorderRadius.full,
      paddingVertical: Spacing.md,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: Spacing.sm,
      marginBottom: Spacing.sm,
      minHeight: ms(44),
    },
    startBtnDisabled: {
      opacity: 0.4,
    },
    startBtnText: {
      ...Typography.button, color: colors.accentText,
    },

    // ── Focus view (active timer) ─────────────────────────────────────────

    focusScreen: {
      flex: 1,
      paddingHorizontal: Spacing.lg,
      justifyContent: 'space-between',
    },
    focusHeader: {
      alignItems: 'center',
      gap: sw(6),
      paddingTop: Spacing.md,
    },
    focusPill: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: sw(6),
      paddingVertical: sh(6),
      paddingHorizontal: sw(12),
      borderRadius: ms(20, 0.2),
    },
    focusPillText: {
      ...Typography.bodySmallBold,
      maxWidth: sw(180),
    },
    focusTitle: {
      ...Typography.body, color: colors.secondaryText,
    },

    focusRingArea: {
      flex: 1,
      alignItems: 'center',
      justifyContent: 'center',
    },
    ringWrap: {
      width: RING_SIZE, height: RING_SIZE,
      alignItems: 'center', justifyContent: 'center',
    },
    timerDisplay: {
      ...StyleSheet.absoluteFillObject,
      alignItems: 'center', justifyContent: 'center',
    },
    timerTime: {
      ...Typography.display, fontVariant: ['tabular-nums'] as any,
    },
    timerLabel: {
      ...Typography.overline, color: colors.secondaryText, marginTop: sh(4),
    },

    focusDotsArea: {
      alignItems: 'center',
      marginTop: Spacing.md,
    },
    pomoDots: { flexDirection: 'row', gap: sw(8) },
    pomoDot: { width: ms(8, 0.3), height: ms(8, 0.3), borderRadius: ms(4, 0.2), backgroundColor: colors.track },
    pomoDotCompleted: { backgroundColor: colors.green },
    pomoDotCurrent: { backgroundColor: colors.primaryText },
    pomoStatus: {
      ...Typography.caption, color: colors.grayDark, marginTop: Spacing.sm,
    },

    focusControls: {
      flexDirection: 'row', alignItems: 'center', justifyContent: 'center',
      gap: sw(20), paddingBottom: sh(120), paddingTop: sh(24),
    },
    btnPlayLarge: {
      width: ms(72, 0.3), height: ms(72, 0.3), borderRadius: ms(36, 0.3),
      backgroundColor: colors.accent, alignItems: 'center', justifyContent: 'center',
    },
    btnSecondary: {
      width: ms(48, 0.3), height: ms(48, 0.3), borderRadius: ms(24, 0.3),
      backgroundColor: colors.card, alignItems: 'center', justifyContent: 'center',
    },

    // ── Recent timers section ─────────────────────────────────────────────

    recentSection: {
      marginTop: sh(28),
    },
    recentHeader: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      marginBottom: Spacing.smd,
    },
    recentTitle: {
      ...Typography.h2,
      color: colors.primaryText,
    },
    recentViewAll: {
      ...Typography.overline,
      color: colors.secondaryText,
      fontSize: ms(11, 0.3),
    },
    previewCard: {
      backgroundColor: colors.card,
      borderRadius: BorderRadius.lg,
      paddingHorizontal: Spacing.md,
      paddingVertical: sh(14),
      flexDirection: 'row',
      alignItems: 'center',
      gap: Spacing.smd,
      marginBottom: Spacing.sm,
    },
    previewIcon: {
      width: ms(36, 0.3),
      height: ms(36, 0.3),
      borderRadius: ms(18, 0.3),
      alignItems: 'center',
      justifyContent: 'center',
    },
    previewText: {
      flex: 1,
      minWidth: 0,
    },
    previewName: {
      ...Typography.body,
      fontFamily: FontFamily.semiBold,
      color: colors.primaryText,
    },
    previewMeta: {
      ...Typography.captionSmall,
      color: colors.secondaryText,
      marginTop: sh(2),
    },
    previewDuration: {
      ...Typography.bodyLead,
      color: colors.primaryText,
    },

    // ── Recent sessions (in BottomSheet) ──────────────────────────────────

    recentSearchWrap: {
      backgroundColor: colors.card2,
      borderRadius: BorderRadius.lg,
      flexDirection: 'row',
      alignItems: 'center',
      gap: Spacing.sm,
      paddingHorizontal: Spacing.md,
      marginBottom: Spacing.md,
    },
    recentSearchInput: {
      ...Typography.body,
      color: colors.primaryText,
      flex: 1,
      paddingVertical: Spacing.smd,
    },
    recentCard: {
      backgroundColor: colors.card2,
      borderRadius: BorderRadius.lg,
      paddingHorizontal: Spacing.md,
      paddingVertical: sh(14),
      flexDirection: 'row',
      alignItems: 'center',
      gap: Spacing.smd,
      marginBottom: Spacing.sm,
    },
    recentIcon: {
      width: ms(36, 0.3), height: ms(36, 0.3), borderRadius: ms(18, 0.3),
      alignItems: 'center', justifyContent: 'center',
    },
    recentInfo: { flex: 1, minWidth: 0 },
    recentName: { ...Typography.caption, fontFamily: FontFamily.semiBold, color: colors.primaryText },
    recentSub: { ...Typography.captionSmall, color: colors.gray, marginTop: sh(1) },
    recentDuration: { ...Typography.h3, color: colors.primaryText },
    recentEmpty: {
      alignItems: 'center', paddingVertical: sh(32),
    },
    recentEmptyTitle: {
      ...Typography.h3, color: colors.secondaryText,
    },
    recentEmptySub: {
      ...Typography.bodySmall, color: colors.secondaryText, marginTop: sh(4),
    },

    // ── Bottom sheet ────────────────────────────────────────────────────────

    sheetTitle: {
      ...Typography.h3, color: colors.primaryText,
      marginBottom: Spacing.smd,
    },
    sheetItem: {
      flexDirection: 'row', alignItems: 'center', gap: Spacing.smd,
      paddingVertical: Spacing.smd,
      paddingHorizontal: sw(12),
      borderRadius: BorderRadius.md,
    },
    sheetItemSelected: { backgroundColor: colors.accentDim },
    sheetItemIcon: {
      width: ms(36, 0.3), height: ms(36, 0.3), borderRadius: BorderRadius.sm,
      alignItems: 'center', justifyContent: 'center',
    },
    sheetItemName: { ...Typography.bodyBold, color: colors.primaryText, flex: 1 },

    // ── Save session dialog (centered modal) ──────────────────────────────

    saveOverlay: {
      flex: 1,
      backgroundColor: colors.overlayDim,
      justifyContent: 'center',
      alignItems: 'center',
      padding: Spacing.md,
    },
    saveDialogCard: {
      width: '100%',
      backgroundColor: colors.card,
      borderRadius: BorderRadius.xl,
      padding: Spacing.lg,
    },
    saveDialogTitle: {
      ...Typography.h3, color: colors.primaryText,
      marginBottom: Spacing.md,
    },
    saveSummary: {
      backgroundColor: colors.card2,
      borderRadius: BorderRadius.md,
      paddingVertical: Spacing.sm,
      paddingHorizontal: Spacing.md,
      marginBottom: Spacing.md,
    },
    saveSummaryRow: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      paddingVertical: Spacing.sm,
    },
    saveSummaryLabel: {
      ...Typography.bodySmall, color: colors.secondaryText,
    },
    saveSummaryValue: {
      ...Typography.bodyLead, color: colors.primaryText,
    },
    saveInputWrap: {
      backgroundColor: colors.card2,
      borderRadius: BorderRadius.lg,
      paddingHorizontal: Spacing.md,
      marginBottom: Spacing.lg,
    },
    saveInput: {
      ...Typography.body,
      color: colors.primaryText,
      paddingVertical: Spacing.md,
    },
    saveActions: {
      flexDirection: 'row',
      gap: sw(10),
    },
    saveDiscardBtn: {
      flex: 1,
      borderRadius: BorderRadius.full,
      paddingVertical: Spacing.md,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: Spacing.sm,
      minHeight: ms(44),
    },
    saveDiscardText: {
      ...Typography.button, color: colors.red,
    },
    saveSaveBtn: {
      flex: 2,
      backgroundColor: colors.accent,
      borderRadius: BorderRadius.full,
      paddingVertical: Spacing.md,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: Spacing.sm,
      minHeight: ms(44),
    },
    saveSaveText: {
      ...Typography.button, color: colors.accentText,
    },
  });
