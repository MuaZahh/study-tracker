import React, { useMemo, useState, useEffect, useRef, useCallback } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, ScrollView } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { useFocusEffect } from '@react-navigation/native';
import { CaretLeft, CaretRight, Check, Minus, Plus, Globe, Lock } from 'phosphor-react-native';
import { useTheme } from '@/src/components/common/ThemeContext';
import { useAuth } from '@/src/components/common/AuthContext';
import { useSubscription } from '@/src/components/common/SubscriptionContext';
import { useBottomObstructionInset } from '@/src/lib/useBottomObstructionInset';
import { supabase } from '@/src/lib/supabase';
import { cacheSet } from '@/src/lib/dataCache';
import { Typography, Spacing, BorderRadius, FontFamily, ThemeColors, ThemeMode, PREMIUM_THEMES, THEME_REGISTRY, DarkColors, LightColors } from '@/src/constants/theme';
import { ms, sw, sh } from '@/src/constants/responsive';
import { useHideTabBarOnScroll } from '@/src/lib/useHideTabBarOnScroll';

const MIN_GOAL = 1;
const MAX_GOAL = 40;

// Preview card dimensions
const PREVIEW_WIDTH = sw(100);
const PREVIEW_HEIGHT = sh(140);

interface ThemePreviewOption {
  readonly mode: ThemeMode;
  readonly label: string;
  readonly previewColors: ThemeColors;
}

const THEME_PREVIEW_OPTIONS: readonly ThemePreviewOption[] = [
  { mode: 'light', label: 'Light', previewColors: LightColors },
  { mode: 'dark', label: 'Dark', previewColors: DarkColors },
  { mode: 'system', label: 'System', previewColors: DarkColors },
  { mode: 'amoled', label: 'AMOLED', previewColors: THEME_REGISTRY.amoled.colors },
  { mode: 'midnight', label: 'Midnight', previewColors: THEME_REGISTRY.midnight.colors },
  { mode: 'forest', label: 'Forest', previewColors: THEME_REGISTRY.forest.colors },
  { mode: 'rose', label: 'Rosé', previewColors: THEME_REGISTRY.rose.colors },
  { mode: 'sunset', label: 'Sunset', previewColors: THEME_REGISTRY.sunset.colors },
] as const;

/** Mini phone preview showing the theme's actual colors */
function ThemePreview({ previewColors, isSystem }: { previewColors: ThemeColors; isSystem?: boolean }) {
  const p = previewColors;
  return (
    <View style={[previewStyles.phone, { backgroundColor: p.offWhite }]}>
      {/* Status bar area */}
      <View style={previewStyles.statusBar}>
        <View style={[previewStyles.statusDot, { backgroundColor: p.secondaryText }]} />
        <View style={[previewStyles.statusDot, { backgroundColor: p.secondaryText }]} />
      </View>
      {/* Card mock */}
      <View style={[previewStyles.mockCard, { backgroundColor: p.card }]}>
        <View style={[previewStyles.mockLine, { backgroundColor: p.primaryText, width: '70%' }]} />
        <View style={[previewStyles.mockLine, { backgroundColor: p.secondaryText, width: '50%' }]} />
      </View>
      {/* Small colored accents */}
      <View style={previewStyles.accentRow}>
        <View style={[previewStyles.accentDot, { backgroundColor: p.green }]} />
        <View style={[previewStyles.accentDot, { backgroundColor: p.purple }]} />
        <View style={[previewStyles.accentDot, { backgroundColor: p.orange }]} />
      </View>
      {/* Button mock */}
      <View style={[previewStyles.mockButton, { backgroundColor: p.accent }]} />
      {/* System overlay */}
      {isSystem && (
        <View style={previewStyles.systemOverlay}>
          <Text style={previewStyles.systemText}>Auto</Text>
        </View>
      )}
    </View>
  );
}

const previewStyles = StyleSheet.create({
  phone: {
    width: PREVIEW_WIDTH - sw(16),
    height: PREVIEW_HEIGHT - sh(8),
    borderRadius: ms(10),
    padding: sw(6),
    gap: sh(4),
    overflow: 'hidden',
  },
  statusBar: {
    flexDirection: 'row',
    gap: sw(3),
    marginBottom: sh(2),
  },
  statusDot: {
    width: sw(8),
    height: sh(3),
    borderRadius: 2,
  },
  mockCard: {
    borderRadius: ms(5),
    padding: sw(5),
    gap: sh(3),
  },
  mockLine: {
    height: sh(3),
    borderRadius: 2,
  },
  accentRow: {
    flexDirection: 'row',
    gap: sw(4),
    marginTop: sh(2),
  },
  accentDot: {
    width: sw(8),
    height: sw(8),
    borderRadius: sw(4),
  },
  mockButton: {
    height: sh(10),
    borderRadius: ms(4),
    marginTop: 'auto',
  },
  systemOverlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(0,0,0,0.4)',
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: ms(10),
  },
  systemText: {
    color: '#FFFFFF',
    fontSize: ms(11),
    fontWeight: '700',
    letterSpacing: 1,
    textTransform: 'uppercase',
  },
});

export default function CustomizationScreen() {
  const insets = useSafeAreaInsets();
  const bottomInset = useBottomObstructionInset();
  const router = useRouter();
  const { colors, theme, setTheme } = useTheme();
  const { session } = useAuth();
  const { isPro } = useSubscription();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const handleScroll = useHideTabBarOnScroll();

  // ── Timezone state ────────────────────────────────────────────────────
  const [timezone, setTimezone] = useState<string>('');

  const loadTimezone = useCallback(async () => {
    if (!session?.user?.id) return;
    try {
      const { data } = await supabase
        .from('profiles')
        .select('timezone_offset')
        .eq('id', session.user.id)
        .single();
      if (data?.timezone_offset) setTimezone(data.timezone_offset);
    } catch {
      // silent — timezone display is non-critical
    }
  }, [session?.user?.id]);

  useFocusEffect(
    useCallback(() => {
      loadTimezone();
    }, [loadTimezone])
  );

  // ── Weekly goal state ─────────────────────────────────────────────────
  const [goalHours, setGoalHours] = useState<number | null>(null);
  const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (!session?.user?.id) return;
    (async () => {
      try {
        const { data } = await supabase
          .from('profiles')
          .select('weekly_goal_hours')
          .eq('id', session.user.id)
          .single();
        setGoalHours(data?.weekly_goal_hours ?? 10);
      } catch {
        setGoalHours(10);
      }
    })();
  }, [session?.user?.id]);

  useEffect(() => {
    return () => { if (saveTimerRef.current) clearTimeout(saveTimerRef.current); };
  }, []);

  const handleGoalChange = useCallback((delta: number) => {
    setGoalHours((prev) => {
      const current = prev ?? 10;
      const next = Math.max(MIN_GOAL, Math.min(MAX_GOAL, current + delta));
      // Update cache + notify so home screen picks it up immediately
      cacheSet('weeklyGoalHours', next, { notify: true });
      // Debounced save to Supabase
      if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
      saveTimerRef.current = setTimeout(async () => {
        try {
          const { data: { user } } = await supabase.auth.getUser();
          if (user) {
            await supabase.from('profiles').update({ weekly_goal_hours: next }).eq('id', user.id);
          }
        } catch (err) {
          if (__DEV__) console.warn('[Customization] weekly goal save failed:', err);
        }
      }, 500);
      return next;
    });
  }, []);

  return (
    <View style={[styles.container, { paddingTop: insets.top }]}>
      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.back()} style={styles.backButton}>
          <CaretLeft size={24} color={colors.primaryText} weight="bold" />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Customization</Text>
        <View style={styles.backButton} />
      </View>

      <ScrollView
        style={styles.content}
        contentContainerStyle={[styles.contentScroll, { paddingBottom: Spacing.xxl + bottomInset }]}
        showsVerticalScrollIndicator={false}
        bounces={false}
        overScrollMode="never"
        onScroll={handleScroll}
        scrollEventThrottle={16}
      >
        {/* ── Appearance — horizontal theme picker ── */}
        <Text style={styles.sectionLabel}>APPEARANCE</Text>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.themeScroll}
          bounces={false}
          overScrollMode="never"
        >
          {THEME_PREVIEW_OPTIONS.map((option) => {
            const isActive = theme === option.mode;
            const isLocked = PREMIUM_THEMES.has(option.mode) && !isPro;
            return (
              <React.Fragment key={option.mode}>
                {option.mode === 'amoled' && (
                  <View style={styles.themeDivider}>
                    <View style={styles.themeDividerLine} />
                  </View>
                )}
                <TouchableOpacity
                  style={[
                    styles.themeCard,
                    isActive && styles.themeCardActive,
                  ]}
                  onPress={() => {
                    if (isLocked) {
                      router.push('/(tabs)/settings/credits');
                    } else {
                      setTheme(option.mode);
                    }
                  }}
                  activeOpacity={0.7}
                  testID={`customization.theme.${option.mode}`}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: isActive }}
                  accessibilityLabel={`${option.label} theme${isLocked ? ', requires Recall+' : ''}`}
                >
                  {/* Preview */}
                  <ThemePreview
                    previewColors={option.previewColors}
                    isSystem={option.mode === 'system'}
                  />

                  {/* Label row */}
                  <View style={styles.themeLabelRow}>
                    <Text
                      style={[
                        styles.themeLabel,
                        isActive && styles.themeLabelActive,
                      ]}
                      numberOfLines={1}
                    >
                      {option.label}
                    </Text>
                  </View>

                  {/* Active check badge */}
                  {isActive && (
                    <View style={styles.themeCheck}>
                      <Check size={ms(12)} color={colors.accentText} weight="bold" />
                    </View>
                  )}

                  {/* Lock badge for premium */}
                  {isLocked && (
                    <View style={styles.themeLockBadge}>
                      <Lock size={ms(10)} color="#FFFFFF" weight="bold" />
                    </View>
                  )}
                </TouchableOpacity>
              </React.Fragment>
            );
          })}
        </ScrollView>

        {/* ── Timezone ── */}
        <Text style={styles.sectionLabel}>TIMEZONE</Text>
        <View style={styles.card}>
          <TouchableOpacity
            style={styles.row}
            onPress={() => router.push('/(tabs)/settings/timezone')}
            activeOpacity={0.6}
            testID="customization.row.timezone"
          >
            <View style={styles.rowLeft}>
              <Globe size={22} color={colors.secondaryText} />
              <Text style={styles.rowLabel} numberOfLines={1}>
                {timezone || 'Select timezone'}
              </Text>
            </View>
            <CaretRight size={16} color={colors.secondaryText} weight="bold" />
          </TouchableOpacity>
        </View>

        {/* ── Weekly Study Goal ── */}
        <Text style={styles.sectionLabel}>WEEKLY STUDY GOAL</Text>
        {goalHours !== null ? (
          <View style={styles.goalCard}>
            <Text style={styles.goalQuestion}>
              How many hours a week can you study?
            </Text>

            <View style={styles.stepperRow}>
              <TouchableOpacity
                style={[styles.stepperButton, goalHours <= MIN_GOAL && styles.stepperButtonDisabled]}
                onPress={() => handleGoalChange(-1)}
                disabled={goalHours <= MIN_GOAL}
                activeOpacity={0.6}
                accessibilityRole="button"
                accessibilityLabel="Decrease weekly study goal"
              >
                <Minus size={ms(20)} color={colors.secondaryText} weight="bold" />
              </TouchableOpacity>

              <View style={styles.goalValueContainer}>
                <Text style={styles.goalValue}>{goalHours}</Text>
                <Text style={styles.goalUnit}>hrs / week</Text>
              </View>

              <TouchableOpacity
                style={[styles.stepperButton, goalHours >= MAX_GOAL && styles.stepperButtonDisabled]}
                onPress={() => handleGoalChange(1)}
                disabled={goalHours >= MAX_GOAL}
                activeOpacity={0.6}
                accessibilityRole="button"
                accessibilityLabel="Increase weekly study goal"
              >
                <Plus size={ms(20)} color={colors.secondaryText} weight="bold" />
              </TouchableOpacity>
            </View>

            <Text style={styles.goalHint}>You can always change this later</Text>
          </View>
        ) : (
          <View style={[styles.goalCard, { justifyContent: 'center' }]}>
            <Text style={[styles.goalUnit, { color: colors.secondaryText }]}>Loading...</Text>
          </View>
        )}
      </ScrollView>

    </View>
  );
}

const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    container: {
      flex: 1,
      backgroundColor: colors.offWhite,
    },
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: Spacing.md,
      paddingVertical: Spacing.sm,
    },
    backButton: {
      width: ms(44),
      height: ms(44),
      alignItems: 'center',
      justifyContent: 'center',
    },
    headerTitle: {
      ...Typography.h3,
      color: colors.primaryText,
      textAlign: 'center',
      flex: 1,
    },
    content: {
      paddingHorizontal: Spacing.md,
    },
    contentScroll: {
      paddingBottom: Spacing.xxl,
    },
    sectionLabel: {
      ...Typography.overline,
      color: colors.secondaryText,
      marginTop: Spacing.lg,
      marginBottom: Spacing.sm,
    },

    // ── Horizontal theme picker ──
    themeScroll: {
      gap: Spacing.sm,
      paddingRight: Spacing.sm,
    },
    themeCard: {
      width: PREVIEW_WIDTH,
      alignItems: 'center',
      backgroundColor: colors.card,
      borderRadius: BorderRadius.lg,
      paddingTop: Spacing.sm,
      paddingBottom: Spacing.smd,
      borderWidth: 2,
      borderColor: 'transparent',
    },
    themeCardActive: {
      borderColor: colors.accent,
    },
    themeLabelRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: Spacing.xs,
      marginTop: Spacing.sm,
    },
    themeLabel: {
      ...Typography.caption,
      color: colors.secondaryText,
    },
    themeLabelActive: {
      color: colors.primaryText,
    },
    themeCheck: {
      position: 'absolute',
      top: Spacing.xs,
      right: Spacing.xs,
      width: ms(20),
      height: ms(20),
      borderRadius: ms(10),
      backgroundColor: colors.accent,
      alignItems: 'center',
      justifyContent: 'center',
    },
    themeLockBadge: {
      position: 'absolute',
      top: Spacing.xs,
      right: Spacing.xs,
      width: ms(20),
      height: ms(20),
      borderRadius: ms(10),
      backgroundColor: colors.purple,
      alignItems: 'center',
      justifyContent: 'center',
    },

    // ── Grouped card (timezone, etc.) ──
    card: {
      backgroundColor: colors.card,
      borderRadius: BorderRadius.md,
    },
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: Spacing.md,
      paddingVertical: Spacing.md,
      minHeight: ms(48),
    },
    rowLeft: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: Spacing.smd,
      flex: 1,
    },
    rowLabel: {
      ...Typography.body,
      color: colors.primaryText,
    },

    // ── Weekly goal (matches onboarding stepper) ──
    goalCard: {
      backgroundColor: colors.card,
      borderRadius: BorderRadius.lg,
      padding: Spacing.lg,
      alignItems: 'center',
    },
    goalQuestion: {
      ...Typography.body,
      color: colors.secondaryText,
      textAlign: 'center',
      marginBottom: Spacing.lg,
    },
    stepperRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: Spacing.xl,
    },
    stepperButton: {
      width: ms(44),
      height: ms(44),
      borderRadius: ms(22),
      borderWidth: 1,
      borderColor: colors.border,
      alignItems: 'center',
      justifyContent: 'center',
    },
    stepperButtonDisabled: {
      opacity: 0.3,
    },
    goalValueContainer: {
      alignItems: 'center',
      minWidth: sw(80),
    },
    goalValue: {
      fontSize: ms(40, 0.3),
      fontFamily: FontFamily.extraBold,
      color: colors.primaryText,
    },
    goalUnit: {
      ...Typography.captionSmall,
      color: colors.secondaryText,
      marginTop: Spacing.xs,
    },
    goalHint: {
      ...Typography.captionSmall,
      color: colors.secondaryText,
      textAlign: 'center',
      marginTop: Spacing.lg,
    },

    // ── Theme divider ──
    themeDivider: {
      width: sw(1),
      justifyContent: 'center',
      alignItems: 'center',
      paddingHorizontal: Spacing.xs,
    },
    themeDividerLine: {
      width: 1,
      height: '40%' as unknown as number,
      backgroundColor: colors.border,
    },
  });
