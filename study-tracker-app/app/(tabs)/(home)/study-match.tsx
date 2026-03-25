import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
} from 'react-native';
import { useLocalSearchParams, useRouter, useSegments } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { CaretLeft, Trophy, Clock, Lightning, Warning, Cards } from 'phosphor-react-native';
import * as Haptics from 'expo-haptics';
import { useTheme } from '@/src/components/common/ThemeContext';
import { Typography, FontFamily, Spacing, BorderRadius, ThemeColors } from '@/src/constants/theme';
import { ms, sh, sw, SCREEN_WIDTH, SCREEN_HEIGHT } from '@/src/constants/responsive';
import { SkeletonBox } from '@/src/components/common/Skeleton';
import { MatchTile, TileState } from '@/src/components/study/MatchTile';
import {
  generateGrid,
  checkMatch,
  getGridLayout,
  getPersonalBest,
  savePersonalBest,
  WRONG_MATCH_PENALTY_MS,
} from '@/src/lib/matchEngine';
import type { MatchTile as MatchTileType } from '@/src/lib/matchEngine';
import type { Flashcard } from '@/src/types/database';
import { useUpsellTriggers } from '@/src/lib/useUpsellTriggers';
import * as db from '@/src/services/supabaseService';

type Phase = 'pregame' | 'playing' | 'results';

function formatTime(ms: number): string {
  return (ms / 1000).toFixed(1) + 's';
}

export default function StudyMatchScreen() {
  const { subjectId } = useLocalSearchParams<{ subjectId: string }>();
  const router = useRouter();
  const segments = useSegments();
  const { colors } = useTheme();
  const upsell = useUpsellTriggers();
  const styles = useMemo(() => createStyles(colors), [colors]);

  // ── Navigation ──────────────────────────────────────────────────────────
  const goBack = useCallback(() => {
    if (router.canGoBack()) {
      router.back();
    } else {
      const tabGroup = (segments as string[]).includes('(subjects)') ? '(subjects)' : '(home)';
      router.replace({ pathname: `/(tabs)/${tabGroup}/subject/[id]`, params: { id: subjectId! } } as any);
    }
  }, [router, subjectId, segments]);

  // ── State ───────────────────────────────────────────────────────────────
  const [allCards, setAllCards] = useState<Flashcard[]>([]);
  const [loading, setLoading] = useState(true);
  const [phase, setPhase] = useState<Phase>('pregame');
  const [tiles, setTiles] = useState<MatchTileType[]>([]);
  const [tileStates, setTileStates] = useState<Map<string, TileState>>(new Map());
  const [selectedTile, setSelectedTile] = useState<MatchTileType | null>(null);
  const [matchedIds, setMatchedIds] = useState<Set<string>>(new Set());
  const [timerMs, setTimerMs] = useState(0);
  const [personalBest, setPersonalBest] = useState<number | null>(null);
  const [isNewRecord, setIsNewRecord] = useState(false);
  const [wrongCount, setWrongCount] = useState(0);
  const [totalPenaltyMs, setTotalPenaltyMs] = useState(0);

  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const startTimeRef = useRef(0);
  const penaltyRef = useRef(0);
  const lockRef = useRef(false); // prevent taps during animation

  // ── Load flashcards + personal best ────────────────────────────────────
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const [cards, best] = await Promise.all([
          db.fetchFlashcardsBySubject(subjectId!),
          getPersonalBest(subjectId!),
        ]);
        if (!cancelled) {
          setAllCards(cards);
          setPersonalBest(best);
        }
      } catch (err) {
        if (__DEV__) console.warn('[study-match] fetch failed:', err);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, [subjectId]);

  // ── Timer ───────────────────────────────────────────────────────────────
  const startTimer = useCallback(() => {
    startTimeRef.current = Date.now();
    penaltyRef.current = 0;
    timerRef.current = setInterval(() => {
      const elapsed = Date.now() - startTimeRef.current + penaltyRef.current;
      setTimerMs(elapsed);
    }, 100);
  }, []);

  const stopTimer = useCallback(() => {
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  useEffect(() => {
    return () => { stopTimer(); };
  }, [stopTimer]);

  // ── Start game ──────────────────────────────────────────────────────────
  const startGame = useCallback(() => {
    const pairCount = Math.min(allCards.length, 4);
    const grid = generateGrid(allCards, pairCount);
    setTiles(grid);
    setTileStates(new Map());
    setSelectedTile(null);
    setMatchedIds(new Set());
    setTimerMs(0);
    setIsNewRecord(false);
    setWrongCount(0);
    setTotalPenaltyMs(0);
    lockRef.current = false;
    setPhase('playing');
    startTimer();
  }, [allCards, startTimer]);

  // ── End game ────────────────────────────────────────────────────────────
  const endGame = useCallback(async (finalTime: number) => {
    stopTimer();
    const best = await getPersonalBest(subjectId!);
    setPersonalBest(best);
    if (best === null || finalTime < best) {
      await savePersonalBest(subjectId!, finalTime);
      setIsNewRecord(true);
      setPersonalBest(finalTime);
    }
    // Auto-save timer session (fire-and-forget)
    const durationSeconds = Math.round(finalTime / 1000);
    if (durationSeconds > 10) {
      db.createTimerSession(
        subjectId!,
        'Match',
        durationSeconds,
        'stopwatch',
        new Date(startTimeRef.current).toISOString(),
      ).catch((err) => { if (__DEV__) console.warn('[study-match] auto-timer save failed:', err); });
    }
    upsell.recordStudySessionComplete();
    setPhase('results');
  }, [subjectId, stopTimer, upsell.recordStudySessionComplete]);

  // ── Tile tap ────────────────────────────────────────────────────────────
  const handleTileTap = useCallback((tile: MatchTileType) => {
    if (lockRef.current) return;
    if (matchedIds.has(tile.id)) return;

    if (!selectedTile) {
      // First selection
      setSelectedTile(tile);
      setTileStates(prev => new Map(prev).set(tile.id, 'selected'));
      return;
    }

    if (selectedTile.id === tile.id) {
      // Deselect
      setSelectedTile(null);
      setTileStates(prev => {
        const next = new Map(prev);
        next.delete(tile.id);
        return next;
      });
      return;
    }

    // Second selection — check match
    lockRef.current = true;
    const isMatch = checkMatch(selectedTile, tile);

    if (isMatch) {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
      // Show correct state
      setTileStates(prev => {
        const next = new Map(prev);
        next.set(selectedTile.id, 'correct');
        next.set(tile.id, 'correct');
        return next;
      });

      setTimeout(() => {
        const newMatched = new Set(matchedIds);
        newMatched.add(selectedTile.id);
        newMatched.add(tile.id);
        setMatchedIds(newMatched);
        setTileStates(prev => {
          const next = new Map(prev);
          next.set(selectedTile.id, 'matched');
          next.set(tile.id, 'matched');
          return next;
        });
        setSelectedTile(null);
        lockRef.current = false;

        // Check win — newMatched includes both tiles we just added
        if (newMatched.size === tiles.length) {
          const finalTime = Date.now() - startTimeRef.current + penaltyRef.current;
          setTimerMs(finalTime);
          endGame(finalTime);
        }
      }, 300);
    } else {
      // Show wrong state + penalty
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error).catch(() => {});
      penaltyRef.current += WRONG_MATCH_PENALTY_MS;
      setWrongCount(prev => prev + 1);
      setTotalPenaltyMs(prev => prev + WRONG_MATCH_PENALTY_MS);
      setTileStates(prev => {
        const next = new Map(prev);
        next.set(selectedTile.id, 'wrong');
        next.set(tile.id, 'wrong');
        return next;
      });

      setTimeout(() => {
        setTileStates(prev => {
          const next = new Map(prev);
          next.delete(selectedTile.id);
          next.delete(tile.id);
          return next;
        });
        setSelectedTile(null);
        lockRef.current = false;
      }, 300);
    }
  }, [selectedTile, matchedIds, tiles.length, endGame]);

  // ── Grid layout ─────────────────────────────────────────────────────────
  const pairCount = Math.min(allCards.length, 6);
  const { cols, rows } = getGridLayout(pairCount);
  const gridGap = Spacing.sm;
  const gridPadding = Spacing.md;
  const tileWidth = (SCREEN_WIDTH - gridPadding * 2 - gridGap * (cols - 1)) / cols;
  // Compute tile height from available vertical space (screen - header - safe areas)
  const availableHeight = SCREEN_HEIGHT * 0.74; // ~74% of screen for grid area
  const tileHeight = (availableHeight - gridGap * (rows - 1)) / rows;

  // ── Personal best comparison text ───────────────────────────────────────
  const bestComparisonText = useMemo(() => {
    if (isNewRecord) return null; // handled separately
    if (personalBest === null) return null;
    const diff = timerMs - personalBest;
    if (diff <= 5000) {
      return `${formatTime(diff)} from your best!`;
    }
    return `Best: ${formatTime(personalBest)}`;
  }, [isNewRecord, personalBest, timerMs]);

  // ── Render ──────────────────────────────────────────────────────────────

  if (loading) {
    return (
      <SafeAreaView style={styles.container}>
        <View style={{ flex: 1, paddingHorizontal: sw(22), paddingTop: sh(16) }}>
          <SkeletonBox width={ms(24)} height={ms(24)} borderRadius={6} style={{ marginBottom: sh(40) }} />
          <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', paddingBottom: sh(80) }}>
            <SkeletonBox width={ms(56)} height={ms(56)} borderRadius={ms(28)} style={{ marginBottom: sh(16) }} />
            <SkeletonBox width="35%" height={ms(24)} borderRadius={8} style={{ marginBottom: sh(10) }} />
            <SkeletonBox width="70%" height={ms(14)} borderRadius={6} style={{ marginBottom: sh(24) }} />
            <SkeletonBox width="55%" height={ms(48)} borderRadius={ms(24)} />
          </View>
        </View>
      </SafeAreaView>
    );
  }

  if (allCards.length < 3) {
    return (
      <SafeAreaView style={styles.container}>
        <View style={styles.header}>
          <TouchableOpacity onPress={goBack} hitSlop={12} style={styles.closeBtn}>
            <CaretLeft size={ms(24)} color={colors.primaryText} weight="bold" />
          </TouchableOpacity>
          <View style={{ flex: 1 }} />
        </View>
        <View style={styles.centered}>
          <View style={styles.emptyIconCircle}>
            <Lightning size={ms(32)} color={colors.accent} weight="duotone" />
          </View>
          <Text style={styles.heading}>Not enough cards</Text>
          <Text style={styles.subtitle}>You need at least 3 flashcards to play Match</Text>
        </View>
      </SafeAreaView>
    );
  }

  // ── Pre-game ────────────────────────────────────────────────────────────
  if (phase === 'pregame') {
    return (
      <SafeAreaView style={styles.container}>
        <View style={styles.header}>
          <TouchableOpacity onPress={goBack} hitSlop={12} style={styles.closeBtn}>
            <CaretLeft size={ms(24)} color={colors.primaryText} weight="bold" />
          </TouchableOpacity>
          <View style={{ flex: 1 }} />
        </View>
        <View style={styles.centered}>
          <Lightning size={ms(56)} color={colors.accent} weight="fill" />
          <Text style={[styles.heading, { marginTop: Spacing.md }]}>Match</Text>
          <Text style={styles.subtitle}>Match terms to their definitions as fast as you can</Text>

          {/* Stats row */}
          <View style={styles.pregameStats}>
            <View style={styles.pregameStat}>
              <Cards size={ms(18)} color={colors.secondaryText} />
              <Text style={styles.pregameStatText}>{pairCount} pairs</Text>
            </View>
            {personalBest !== null && (
              <View style={styles.pregameStat}>
                <Trophy size={ms(18)} color={colors.orange} weight="fill" />
                <Text style={[styles.pregameStatText, { color: colors.orange }]}>
                  {(personalBest / 1000).toFixed(1)}s best
                </Text>
              </View>
            )}
            <View style={styles.pregameStat}>
              <Warning size={ms(18)} color={colors.red} />
              <Text style={styles.pregameStatText}>+{WRONG_MATCH_PENALTY_MS / 1000}s per miss</Text>
            </View>
          </View>

          <TouchableOpacity style={[styles.primaryBtn, { marginTop: Spacing.lg }]} onPress={startGame} activeOpacity={0.7}>
            <Text style={styles.primaryBtnText}>Start game</Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    );
  }

  // ── Results ─────────────────────────────────────────────────────────────
  if (phase === 'results') {
    const rawTime = timerMs - totalPenaltyMs;
    const accuracy = pairCount > 0 ? Math.round((pairCount / (pairCount + wrongCount)) * 100) : 100;

    return (
      <SafeAreaView style={styles.container}>
        <View style={styles.centered}>
          <Text style={styles.resultTime}>{formatTime(timerMs)}</Text>
          {isNewRecord && (
            <View style={styles.recordBadge}>
              <Trophy size={ms(18)} color={colors.green} weight="fill" />
              <Text style={[styles.recordText, { color: colors.green }]}>New personal best!</Text>
            </View>
          )}
          {bestComparisonText && (
            <Text style={styles.bestText}>{bestComparisonText}</Text>
          )}

          {/* Breakdown stats */}
          <View style={styles.resultStats}>
            <View style={styles.resultStatRow}>
              <Clock size={ms(16)} color={colors.secondaryText} />
              <Text style={styles.resultStatLabel}>Time</Text>
              <Text style={styles.resultStatValue}>{formatTime(rawTime)}</Text>
            </View>
            {wrongCount > 0 && (
              <View style={styles.resultStatRow}>
                <Warning size={ms(16)} color={colors.red} />
                <Text style={styles.resultStatLabel}>
                  {wrongCount} {wrongCount === 1 ? 'miss' : 'misses'}
                </Text>
                <Text style={[styles.resultStatValue, { color: colors.red }]}>
                  +{formatTime(totalPenaltyMs)}
                </Text>
              </View>
            )}
            <View style={styles.resultStatRow}>
              <Lightning size={ms(16)} color={accuracy === 100 ? colors.green : colors.orange} weight="fill" />
              <Text style={styles.resultStatLabel}>Accuracy</Text>
              <Text style={[styles.resultStatValue, { color: accuracy === 100 ? colors.green : accuracy >= 80 ? colors.orange : colors.red }]}>
                {accuracy}%
              </Text>
            </View>
          </View>

          <TouchableOpacity style={[styles.primaryBtn, { marginTop: Spacing.lg }]} onPress={startGame} activeOpacity={0.7}>
            <Text style={styles.primaryBtnText}>Play again</Text>
          </TouchableOpacity>
          <TouchableOpacity onPress={goBack} style={{ marginTop: Spacing.md }} activeOpacity={0.7}>
            <Text style={styles.doneLink}>Done</Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    );
  }

  // ── Playing ─────────────────────────────────────────────────────────────
  return (
    <SafeAreaView style={styles.container}>
      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity onPress={goBack} hitSlop={12} style={styles.closeBtn}>
          <CaretLeft size={ms(24)} color={colors.primaryText} />
        </TouchableOpacity>
        <View style={styles.headerCenter}>
          <Text style={styles.timerText}>{formatTime(timerMs)}</Text>
        </View>
        <View style={{ width: ms(24) + Spacing.xs * 2 }} />
      </View>

      {/* Grid */}
      <View style={styles.gridContainer}>
        <View style={[styles.grid, { gap: gridGap }]}>
          {tiles.map((tile) => {
            const state: TileState = tileStates.get(tile.id) ?? 'default';
            return (
              <View
                key={tile.id}
                style={{
                  width: tileWidth,
                  height: tileHeight,
                }}
              >
                <MatchTile
                  tile={tile}
                  state={state}
                  onPress={() => handleTileTap(tile)}
                />
              </View>
            );
          })}
        </View>
      </View>
    </SafeAreaView>
  );
}

// ── Styles ──────────────────────────────────────────────────────────────────

const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    container: {
      flex: 1,
      backgroundColor: colors.offWhite,
    },
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      paddingHorizontal: Spacing.md,
      paddingTop: Spacing.sm,
      paddingBottom: Spacing.sm,
    },
    closeBtn: {
      padding: Spacing.xs,
    },
    headerCenter: {
      flex: 1,
      alignItems: 'center',
    },
    timerText: {
      ...Typography.h2,
      color: colors.primaryText,
    },
    centered: {
      flex: 1,
      alignItems: 'center',
      justifyContent: 'center',
      paddingHorizontal: Spacing.xl,
    },
    emptyIconCircle: {
      width: ms(64),
      height: ms(64),
      borderRadius: 9999,
      backgroundColor: colors.accentDim,
      alignItems: 'center',
      justifyContent: 'center',
      marginBottom: Spacing.md,
    },
    heading: {
      ...Typography.h1,
      color: colors.primaryText,
      textAlign: 'center',
      marginBottom: Spacing.sm,
    },
    subtitle: {
      ...Typography.body,
      color: colors.secondaryText,
      textAlign: 'center',
      marginBottom: Spacing.lg,
    },
    pregameStats: {
      gap: Spacing.smd,
      marginTop: Spacing.md,
    },
    pregameStat: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: Spacing.sm,
    },
    pregameStatText: {
      ...Typography.body,
      color: colors.secondaryText,
    },
    primaryBtn: {
      backgroundColor: colors.accent,
      paddingHorizontal: Spacing.xl,
      paddingVertical: Spacing.smd,
      borderRadius: BorderRadius.full,
    },
    primaryBtnText: {
      ...Typography.button,
      color: colors.accentText,
    },
    resultTime: {
      ...Typography.display,
      color: colors.primaryText,
      textAlign: 'center',
    },
    recordBadge: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: Spacing.sm,
      marginTop: Spacing.sm,
    },
    recordText: {
      ...Typography.h3,
      textAlign: 'center',
    },
    bestText: {
      ...Typography.body,
      color: colors.secondaryText,
      marginTop: Spacing.xs,
      textAlign: 'center',
    },
    resultStats: {
      backgroundColor: colors.card,
      borderRadius: BorderRadius.lg,
      padding: Spacing.md,
      marginTop: Spacing.lg,
      width: '100%',
      gap: Spacing.smd,
    },
    resultStatRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: Spacing.sm,
    },
    resultStatLabel: {
      ...Typography.body,
      color: colors.secondaryText,
      flex: 1,
    },
    resultStatValue: {
      ...Typography.bodyLead,
      color: colors.primaryText,
    },
    doneLink: {
      ...Typography.bodyLead,
      color: colors.secondaryText,
    },
    gridContainer: {
      flex: 1,
      justifyContent: 'center',
      paddingHorizontal: Spacing.md,
    },
    grid: {
      flexDirection: 'row',
      flexWrap: 'wrap',
    },
  });
