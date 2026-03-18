import React, { useState, useCallback, useMemo, useRef, useEffect } from 'react';
import {
  View, Text, TextInput, TouchableOpacity, StyleSheet,
  FlatList, AppState,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { BottomSheet } from '@/src/components/common/BottomSheet';
import { useFocusEffect } from '@react-navigation/native';
import Svg, { Circle as SvgCircle, Path } from 'react-native-svg';
import {Play, Pause, Square, SkipForward, CaretRight, BookOpen, Clock, MagnifyingGlass} from 'phosphor-react-native';
import { ScreenBackground } from '@/src/components/common/ScreenBackground';
import { useSubjects } from '@/src/components/common/SubjectsContext';
import { useTheme } from '@/src/components/common/ThemeContext';
import { FontFamily, ThemeColors, Shadows, BorderRadius, Typography, Spacing } from '@/src/constants/theme';
import { sw, sh, ms } from '@/src/constants/responsive';
import { resolveSubjectAccent } from '@/src/constants/subjectColors';
import { resolveIcon } from '@/src/constants/icons';
import { cacheSet, cacheGet } from '@/src/lib/dataCache';
import * as Haptics from 'expo-haptics';
import { Audio } from 'expo-av';
import * as db from '@/src/services/supabaseService';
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
  const insets = useSafeAreaInsets();
  // useBoot removed — no longer calling reboot() after timer save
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

  // Recent sessions
  const [recentSessions, setRecentSessions] = useState<(TimerSession & { subjectName: string; iconName: string; iconColor: string; iconBg: string })[]>([]);
  const [recentModalVisible, setRecentModalVisible] = useState(false);
  const [recentSearch, setRecentSearch] = useState('');

  const loadRecentSessions = useCallback(async () => {
    if (subjects.length === 0) return;

    // Check cache first
    const cached = cacheGet<any>('recentTimerSessions', 60000); // 60s TTL
    if (cached && !cached.isStale) {
      setRecentSessions(cached.data);
      return;
    }

    try {
      const results = await Promise.all(
        subjects.map(async (s) => {
          const sessions = await db.fetchTimerSessions(s.id);
          const colorEntry = resolveSubjectAccent(s);
          return sessions.slice(0, 5).map((ts) => ({
            ...ts,
            subjectName: s.name,
            iconName: s.icon_name,
            iconColor: colorEntry.accent,
            iconBg: colorEntry.accent + '1A',
          }));
        })
      );
      const allSessions = results.flat();
      allSessions.sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
      const top10 = allSessions.slice(0, 10);
      setRecentSessions(top10);
      cacheSet('recentTimerSessions', top10);
    } catch (e) {
      console.error('Failed to load recent sessions:', e);
    }
  }, [subjects]);

  useEffect(() => {
    loadRecentSessions();
  }, [subjects]);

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
            handlePhaseComplete();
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
    console.log('[TIMER] resetTimer called');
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

  const saveSession = useCallback(async () => {
    const wallDuration = startedAtRef.current
      ? Math.floor((Date.now() - new Date(startedAtRef.current).getTime()) / 1000)
      : 0;
    if (!selectedSubject || !startedAtRef.current) {
      resetTimer();
      return;
    }
    // Capture values before resetting
    const subjectId = selectedSubject.id;
    const subjectName = selectedSubject.name;
    const iconName = selectedSubject.icon_name;
    const colorEntry = resolveSubjectAccent(selectedSubject);
    const title = sessionTitle;
    const timerMode = mode;
    const startedAt = startedAtRef.current;
    const duration = timerMode === 'stopwatch'
      ? Math.max(elapsed, wallDuration)
      : Math.max(totalFocusTime, wallDuration);

    // Optimistically add to recent list so it shows immediately
    const optimisticSession = {
      id: `temp-${Date.now()}`,
      subject_id: subjectId,
      name: title,
      duration_seconds: duration,
      mode: (timerMode === 'pomodoro' ? 'countdown' : 'stopwatch') as TimerSession['mode'],
      started_at: startedAt,
      created_at: new Date().toISOString(),
      subjectName,
      iconName,
      iconColor: colorEntry.accent,
      iconBg: colorEntry.accent + '1A',
    };
    setRecentSessions((prev) => {
      const next = [optimisticSession, ...prev].slice(0, 3);
      // Also update cache so useFocusEffect (which fires when phase → idle)
      // reads the optimistic data instead of overwriting with stale cache
      cacheSet('recentTimerSessions', next);
      return next;
    });

    // Reset UI immediately so user isn't blocked
    resetTimer();

    // Save to DB and refresh in background
    try {
      await db.createTimerSession(subjectId, title, duration, timerMode === 'pomodoro' ? 'countdown' : 'stopwatch', startedAt);
      // Update timerHours cache (total all-time hours for subject cards)
      const cached = cacheGet<number>(`timerHours:${subjectId}`);
      const currentHours = cached ? cached.data : 0;
      cacheSet(`timerHours:${subjectId}`, currentHours + duration / 3600, { notify: true });
      // Update timerSessions cache so weekly study time recomputes on reboot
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
      // Notify home screen to rebuild weekly stats immediately
      cacheSet('homeDirty', true, { notify: true });
    } catch (e) {
      console.error('[TIMER] saveSession ERROR:', e);
    }
  }, [selectedSubject, sessionTitle, mode, elapsed, totalFocusTime, resetTimer]);

  const handlePhaseComplete = useCallback(() => {
    setRunning(false);
    notifyPhaseComplete();
    if (phase === 'focus') {
      if (currentSession >= totalSessions) {
        saveSession();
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
  }, [phase, currentSession, totalSessions, focusMinutes, breakMinutes, saveSession]);

  const handleStart = useCallback(() => {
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
  }, [selectedSubject, mode, focusMinutes]);

  const handlePauseResume = useCallback(() => {
    setRunning((prev) => !prev);
  }, []);

  const handleStop = useCallback(() => {
    console.log('[TIMER] handleStop called');
    setRunning(false);
    notifyPhaseComplete();
    console.log('[TIMER] calling saveSession...');
    saveSession();
  }, [saveSession]);

  const handleSkipBreak = useCallback(() => {
    setCurrentSession((p) => p + 1);
    setPhase('focus');
    setTimeLeft(focusMinutes * 60);
    setRunning(true);
  }, [focusMinutes]);

  const filteredRecentSessions = useMemo(() => {
    if (!recentSearch.trim()) return recentSessions;
    const query = recentSearch.trim().toLowerCase();
    return recentSessions.filter(
      (s) =>
        s.subjectName.toLowerCase().includes(query) ||
        (s.name && s.name.toLowerCase().includes(query))
    );
  }, [recentSessions, recentSearch]);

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
    ringColor = '#60A5FA'; // break stays blue to differentiate
  } else if (mode === 'stopwatch') {
    ringProgress = (elapsed % 3600) / 3600;
  }
  const ringOffset = CIRCUMFERENCE * (1 - ringProgress);

  // Display time
  const displaySeconds = mode === 'stopwatch' ? elapsed : timeLeft;
  const { mm, ss } = formatTime(mode === 'pomodoro' && phase === 'idle' ? focusMinutes * 60 : displaySeconds);

  // ── ACTIVE / FOCUS VIEW ─────────────────────────────────────────────────
  if (isActive) {
    return (
      <ScreenBackground>
        <SafeAreaView style={styles.container} edges={['top']}>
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
                  <Text style={[styles.timerTime, { color: ringColor }]}>
                    {mm}<Text style={{ color: ringColor, opacity: 0.5 }}>:{ss}</Text>
                  </Text>
                  <Text style={[styles.timerLabel, phase === 'break' && { color: '#60A5FA' }]}>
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
              >
                {phase === 'break' ? (
                  <SkipForward size={18} color={colors.gray} />
                ) : (
                  <Square size={18} color={colors.gray} weight="fill" />
                )}
              </TouchableOpacity>
              <TouchableOpacity
                style={[
                  styles.btnPlayLarge,
                  running && { backgroundColor: phase === 'break' ? '#60A5FA' : colors.red },
                ]}
                onPress={handlePauseResume}
                activeOpacity={0.8}
              >
                {running ? (
                  <Pause size={28} color="#FFFFFF" weight="fill" />
                ) : (
                  <Play size={28} color={colors.accentText} weight="fill" />
                )}
              </TouchableOpacity>
            </View>
          </View>
        </SafeAreaView>
      </ScreenBackground>
    );
  }

  // ── SETUP VIEW ──────────────────────────────────────────────────────────
  return (
    <ScreenBackground>
      <SafeAreaView style={styles.container} edges={['top']}>
        <View style={styles.scrollContent}>
          <Text style={styles.screenTitle}>Timer</Text>

          {/* Subject selector */}
          <TouchableOpacity
            style={styles.selectorCard}
            onPress={() => setPickerVisible(true)}
            activeOpacity={0.7}
          >
            <View style={[
              styles.selectorIcon,
              { backgroundColor: subjectAccent ? subjectAccent.accent + '1A' : colors.card2 },
            ]}>
              {SubjectIcon ? (
                <SubjectIcon size={18} color={subjectAccent!.accent} />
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
            <CaretRight size={16} color={colors.grayDark} />
          </TouchableOpacity>

          {/* Title input */}
          <View style={styles.inputCard}>
            <TextInput
              style={styles.inputField}
              placeholder="What are you studying? (optional)"
              placeholderTextColor={colors.gray}
              value={sessionTitle}
              onChangeText={setSessionTitle}
            />
          </View>

          {/* Mode toggle */}
          <View style={styles.modeToggle}>
            <TouchableOpacity
              style={[styles.modeOption, mode === 'pomodoro' && styles.modeOptionActive]}
              onPress={() => setMode('pomodoro')}
              activeOpacity={0.7}
            >
              <Clock size={15} color={mode === 'pomodoro' ? colors.primaryText : colors.gray} />
              <Text style={[styles.modeText, mode === 'pomodoro' && styles.modeTextActive]}>Pomodoro</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.modeOption, mode === 'stopwatch' && styles.modeOptionActive]}
              onPress={() => setMode('stopwatch')}
              activeOpacity={0.7}
            >
              <Clock size={15} color={mode === 'stopwatch' ? colors.primaryText : colors.gray} />
              <Text style={[styles.modeText, mode === 'stopwatch' && styles.modeTextActive]}>Stopwatch</Text>
            </TouchableOpacity>
          </View>

          {/* Pomodoro settings */}
          {mode === 'pomodoro' && (
            <View style={styles.pomoSettings}>
              <PomoSettingCard
                label="FOCUS" value={focusMinutes} unit="m"
                onInc={() => setFocusMinutes((p) => Math.min(60, p + 5))}
                onDec={() => setFocusMinutes((p) => Math.max(5, p - 5))}
                colors={colors}
              />
              <PomoSettingCard
                label="BREAK" value={breakMinutes} unit="m"
                onInc={() => setBreakMinutes((p) => Math.min(30, p + 1))}
                onDec={() => setBreakMinutes((p) => Math.max(1, p - 1))}
                colors={colors}
              />
              <PomoSettingCard
                label="SESSIONS" value={totalSessions}
                onInc={() => setTotalSessions((p) => Math.min(8, p + 1))}
                onDec={() => setTotalSessions((p) => Math.max(1, p - 1))}
                colors={colors}
              />
            </View>
          )}

          {/* Start button */}
          <TouchableOpacity
            style={[styles.startBtn, !selectedSubject && styles.startBtnDisabled]}
            onPress={handleStart}
            activeOpacity={0.8}
            disabled={!selectedSubject}
          >
            <Play size={20} color={selectedSubject ? colors.accentText : colors.gray} weight="fill" />
            <Text style={[styles.startBtnText, !selectedSubject && styles.startBtnTextDisabled]}>
              Start {mode === 'pomodoro' ? 'Focus' : 'Timer'}
            </Text>
          </TouchableOpacity>

          {/* Recent sessions row — opens modal */}
          {recentSessions.length > 0 && (
            <TouchableOpacity
              style={styles.recentRow}
              onPress={() => { setRecentSearch(''); setRecentModalVisible(true); }}
              activeOpacity={0.7}
            >
              <Clock size={18} color={colors.offWhite} />
              <Text style={styles.recentRowText}>Recent Sessions</Text>
              <View style={styles.recentRowRight}>
                <View style={styles.recentBadge}>
                  <Text style={styles.recentBadgeText}>{recentSessions.length}</Text>
                </View>
                <CaretRight size={16} color={colors.offWhite} />
              </View>
            </TouchableOpacity>
          )}

        </View>

        {/* Recent Sessions Modal */}
        <BottomSheet
          visible={recentModalVisible}
          onClose={() => setRecentModalVisible(false)}
          paddingBottom={0}
        >
          <Text style={styles.sheetTitle}>Recent Sessions</Text>

          {/* Search bar */}
          <View style={styles.recentSearchWrap}>
            <MagnifyingGlass size={16} color={colors.gray} />
            <TextInput
              style={styles.recentSearchInput}
              placeholder="Search sessions..."
              placeholderTextColor={colors.gray}
              value={recentSearch}
              onChangeText={setRecentSearch}
              autoCorrect={false}
            />
          </View>

          <FlatList
            data={filteredRecentSessions}
            keyExtractor={(item) => item.id}
            bounces={false}
            overScrollMode="never"
            showsVerticalScrollIndicator={false}
            style={styles.recentModalList}
            contentContainerStyle={styles.recentModalListContent}
            keyboardShouldPersistTaps="handled"
            renderItem={({ item: session }) => {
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
                    <Text style={styles.recentName} numberOfLines={1}>
                      {session.subjectName}
                    </Text>
                    {session.name && session.name !== session.subjectName ? (
                      <Text style={styles.recentSub} numberOfLines={1}>
                        {session.name} {'\u00B7'} {formatRelativeDate(session.created_at)}
                      </Text>
                    ) : (
                      <Text style={styles.recentSub} numberOfLines={1}>
                        {formatRelativeDate(session.created_at)}
                      </Text>
                    )}
                  </View>
                  <Text style={styles.recentDuration}>
                    {formatDuration(session.duration_seconds)}
                  </Text>
                </View>
              );
            }}
            ListEmptyComponent={
              <View style={styles.recentEmpty}>
                <Text style={styles.recentEmptyTitle}>No sessions found</Text>
                <Text style={styles.recentEmptySub}>Try a different search term</Text>
              </View>
            }
          />
        </BottomSheet>

        {/* Subject Picker Modal */}
        <BottomSheet
          visible={pickerVisible}
          onClose={() => setPickerVisible(false)}
          paddingBottom={Math.max(sh(40), insets.bottom + sh(16))}
        >
          <Text style={styles.sheetTitle}>Select Subject</Text>
          <FlatList
            data={subjects}
            keyExtractor={(item) => item.id}
            style={{ maxHeight: 350 }}
            bounces={false}
            overScrollMode="never"
            renderItem={({ item }) => {
              const colorEntry = resolveSubjectAccent(item);
              const Icon = resolveIcon(item.icon_name);
              const isSelected = selectedSubject?.id === item.id;
              return (
                <TouchableOpacity
                  style={[styles.sheetItem, isSelected && styles.sheetItemSelected]}
                  onPress={() => {
                    setSelectedSubject(item);
                    setPickerVisible(false);
                  }}
                  activeOpacity={0.7}
                >
                  <View style={[styles.sheetItemIcon, { backgroundColor: colorEntry.accent + '1A' }]}>
                    {Icon && <Icon size={18} color={colorEntry.accent} />}
                  </View>
                  <Text style={styles.sheetItemName}>{item.name}</Text>
                  {isSelected && (
                    <Svg width={18} height={18} viewBox="0 0 24 24" fill="none">
                      <Path d="M20 6L9 17L4 12" stroke={colors.green} strokeLinecap="round" strokeLinejoin="round" />
                    </Svg>
                  )}
                </TouchableOpacity>
              );
            }}
          />
        </BottomSheet>
      </SafeAreaView>
    </ScreenBackground>
  );
}

// ── Pomodoro Setting Card ───────────────────────────────────────────────────
function PomoSettingCard({ label, value, unit, onInc, onDec, colors }: {
  label: string; value: number; unit?: string;
  onInc: () => void; onDec: () => void; colors: ThemeColors;
}) {
  return (
    <View style={{
      flex: 1, backgroundColor: colors.card, borderRadius: BorderRadius.md,
      padding: sw(10), alignItems: 'center', ...Shadows.card,
    }}>
      <Text style={{
        ...Typography.overline, color: colors.grayDark,
      }}>{label}</Text>
      <Text style={{ ...Typography.h3, color: colors.primaryText, marginTop: 2 }}>
        {value}{unit && <Text style={{ ...Typography.bodySmall, color: colors.gray }}>{unit}</Text>}
      </Text>
      <View style={{ flexDirection: 'row', gap: sw(14), marginTop: sh(6) }}>
        <TouchableOpacity
          onPress={onDec}
          style={{
            width: ms(24, 0.3), height: ms(24, 0.3), borderRadius: ms(12, 0.3), backgroundColor: colors.card2,
            alignItems: 'center', justifyContent: 'center',
          }}
        >
          <Text style={{ ...Typography.bodyLead, color: colors.gray }}>-</Text>
        </TouchableOpacity>
        <TouchableOpacity
          onPress={onInc}
          style={{
            width: ms(24, 0.3), height: ms(24, 0.3), borderRadius: ms(12, 0.3), backgroundColor: colors.card2,
            alignItems: 'center', justifyContent: 'center',
          }}
        >
          <Text style={{ ...Typography.bodyLead, color: colors.gray }}>+</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

// ── Styles ───────────────────────────────────────────────────────────────────
const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    container: { flex: 1 },
    scrollContent: { flex: 1, paddingHorizontal: sw(22), paddingTop: sh(16) },

    screenTitle: {
      ...Typography.h1,
      color: colors.primaryText,
      marginBottom: sh(18),
    },

    // ── Setup view ────────────────────────────────────────────────────────

    selectorCard: {
      backgroundColor: colors.card2,
      borderRadius: BorderRadius.md,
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
      ...Typography.overline, color: colors.grayDark, fontSize: ms(9, 0.3),
    },
    selectorName: { ...Typography.bodyBold, color: colors.primaryText },
    selectorPlaceholder: { ...Typography.body, color: colors.gray },

    inputCard: {
      backgroundColor: colors.card2,
      borderRadius: BorderRadius.md,
      paddingHorizontal: Spacing.md,
      marginBottom: sh(16),
    },
    inputField: {
      ...Typography.body,
      color: colors.primaryText,
      paddingVertical: Spacing.md,
    },

    modeToggle: {
      backgroundColor: colors.card,
      borderRadius: BorderRadius.lg,
      padding: sw(5),
      flexDirection: 'row',
      marginBottom: sh(16),
      ...Shadows.card,
    },
    modeOption: {
      flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center',
      gap: sw(8), paddingVertical: sh(10), borderRadius: BorderRadius.md,
    },
    modeOptionActive: { backgroundColor: colors.card2 },
    modeText: { ...Typography.bodySmallBold, color: colors.gray },
    modeTextActive: { color: colors.primaryText },

    pomoSettings: { flexDirection: 'row', gap: sw(8), marginBottom: sh(16) },

    startBtn: {
      backgroundColor: colors.accent,
      borderRadius: BorderRadius.lg,
      paddingVertical: sh(16),
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: sw(10),
      marginBottom: sh(8),
    },
    startBtnDisabled: {
      backgroundColor: colors.card2,
    },
    startBtnText: {
      ...Typography.button, color: colors.accentText,
    },
    startBtnTextDisabled: {
      color: colors.gray,
    },

    // ── Focus view (active timer) ─────────────────────────────────────────

    focusScreen: {
      flex: 1,
      paddingHorizontal: sw(22),
      justifyContent: 'space-between',
    },
    focusHeader: {
      alignItems: 'center',
      gap: sw(6),
      paddingTop: sh(16),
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
      maxWidth: 180,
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
      ...Typography.overline, color: colors.grayDark, marginTop: sh(4),
    },

    focusDotsArea: {
      alignItems: 'center',
      marginTop: sh(16),
    },
    pomoDots: { flexDirection: 'row', gap: sw(8) },
    pomoDot: { width: ms(8, 0.3), height: ms(8, 0.3), borderRadius: ms(4, 0.2), backgroundColor: colors.track },
    pomoDotCompleted: { backgroundColor: colors.green },
    pomoDotCurrent: { backgroundColor: colors.primaryText },
    pomoStatus: {
      ...Typography.caption, color: colors.grayDark, marginTop: sh(8),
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
      backgroundColor: colors.card2, alignItems: 'center', justifyContent: 'center',
    },

    // ── Recent row (opens modal) ──────────────────────────────────────────

    recentRow: {
      backgroundColor: colors.accent,
      borderRadius: BorderRadius.lg,
      padding: sw(14),
      flexDirection: 'row',
      alignItems: 'center',
      gap: sw(12),
      marginTop: sh(8),
    },
    recentRowText: {
      ...Typography.bodyBold, color: colors.offWhite, flex: 1,
    },
    recentRowRight: {
      flexDirection: 'row', alignItems: 'center', gap: sw(8),
    },
    recentBadge: {
      backgroundColor: 'rgba(0,0,0,0.1)',
      borderRadius: BorderRadius.full,
      paddingHorizontal: sw(8),
      paddingVertical: sh(2),
    },
    recentBadgeText: {
      ...Typography.captionSmall,
      fontFamily: FontFamily.medium,
      color: 'rgba(0,0,0,0.5)',
    },

    // ── Recent modal items ──────────────────────────────────────────────────

    recentSearchWrap: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: colors.card2,
      borderRadius: BorderRadius.md,
      paddingHorizontal: sw(12),
      paddingVertical: sh(10),
      marginBottom: sh(12),
      gap: sw(8),
    },
    recentSearchInput: {
      ...Typography.bodySmall, color: colors.primaryText, flex: 1, padding: 0,
    },
    recentModalList: {
      maxHeight: sh(500),
    },
    recentModalListContent: {
      paddingBottom: sh(40),
    },
    recentCard: {
      backgroundColor: colors.card2, borderRadius: BorderRadius.lg,
      padding: sw(14), flexDirection: 'row', alignItems: 'center', gap: sw(12),
      marginBottom: sh(8),
    },
    recentIcon: {
      width: ms(36, 0.3), height: ms(36, 0.3), borderRadius: BorderRadius.sm,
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
      marginBottom: sh(12),
    },
    sheetItem: {
      flexDirection: 'row', alignItems: 'center', gap: sw(12),
      paddingVertical: sh(12),
    },
    sheetItemSelected: { backgroundColor: 'rgba(255,255,255,0.05)' },
    sheetItemIcon: {
      width: ms(36, 0.3), height: ms(36, 0.3), borderRadius: BorderRadius.sm,
      alignItems: 'center', justifyContent: 'center',
    },
    sheetItemName: { ...Typography.bodyBold, color: colors.primaryText, flex: 1 },
  });
