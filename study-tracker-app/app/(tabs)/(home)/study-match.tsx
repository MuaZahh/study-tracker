import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
} from 'react-native';
import { useLocalSearchParams, useRouter, useSegments } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { X } from 'phosphor-react-native';
import { useTheme } from '@/src/components/common/ThemeContext';
import { Typography, FontFamily, Spacing, BorderRadius, ThemeColors } from '@/src/constants/theme';
import { ms, sh, sw, SCREEN_WIDTH } from '@/src/constants/responsive';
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

  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const startTimeRef = useRef(0);
  const penaltyRef = useRef(0);
  const lockRef = useRef(false); // prevent taps during animation

  // ── Load flashcards ─────────────────────────────────────────────────────
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const cards = await db.fetchFlashcardsBySubject(subjectId!);
        if (!cancelled) setAllCards(cards);
      } catch (err) {
        console.warn('[study-match] fetch failed:', err);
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
    const pairCount = Math.min(allCards.length, 6);
    const grid = generateGrid(allCards, pairCount);
    setTiles(grid);
    setTileStates(new Map());
    setSelectedTile(null);
    setMatchedIds(new Set());
    setTimerMs(0);
    setIsNewRecord(false);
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
    setPhase('results');
  }, [subjectId, stopTimer]);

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
      penaltyRef.current += WRONG_MATCH_PENALTY_MS;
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
        <View style={styles.centered}>
          <Text style={styles.subtitle}>Loading...</Text>
        </View>
      </SafeAreaView>
    );
  }

  if (allCards.length < 3) {
    return (
      <SafeAreaView style={styles.container}>
        <View style={styles.header}>
          <TouchableOpacity onPress={goBack} hitSlop={12} style={styles.closeBtn}>
            <X size={ms(24)} color={colors.primaryText} />
          </TouchableOpacity>
          <View style={{ flex: 1 }} />
        </View>
        <View style={styles.centered}>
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
            <X size={ms(24)} color={colors.primaryText} />
          </TouchableOpacity>
          <View style={{ flex: 1 }} />
        </View>
        <View style={styles.centered}>
          <Text style={styles.heading}>Ready to play?</Text>
          <Text style={styles.subtitle}>Match terms to their definitions</Text>
          <TouchableOpacity style={styles.primaryBtn} onPress={startGame} activeOpacity={0.7}>
            <Text style={styles.primaryBtnText}>Start game</Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    );
  }

  // ── Results ─────────────────────────────────────────────────────────────
  if (phase === 'results') {
    return (
      <SafeAreaView style={styles.container}>
        <View style={styles.centered}>
          <Text style={styles.resultTime}>{formatTime(timerMs)}</Text>
          {isNewRecord && (
            <Text style={[styles.recordText, { color: colors.green }]}>New record!</Text>
          )}
          {bestComparisonText && (
            <Text style={styles.bestText}>{bestComparisonText}</Text>
          )}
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
          <X size={ms(24)} color={colors.primaryText} />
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
                  height: tileWidth * 0.7,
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
    recordText: {
      ...Typography.h3,
      marginTop: Spacing.sm,
      textAlign: 'center',
    },
    bestText: {
      ...Typography.body,
      color: colors.secondaryText,
      marginTop: Spacing.xs,
      textAlign: 'center',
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
      justifyContent: 'center',
    },
  });
