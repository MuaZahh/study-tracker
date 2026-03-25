import React, { useMemo, useState, useEffect, useRef, useCallback } from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { useFocusEffect } from '@react-navigation/native';
import { CaretLeft, CaretRight, Sun, Moon, DeviceMobile, Check, Minus, Plus, Globe, Tree, Drop, Flower, CloudSun, Lock } from 'phosphor-react-native';
import { useTheme } from '@/src/components/common/ThemeContext';
import { useAuth } from '@/src/components/common/AuthContext';
import { useSubscription } from '@/src/components/common/SubscriptionContext';
import { supabase } from '@/src/lib/supabase';
import { cacheSet } from '@/src/lib/dataCache';
import { Typography, Spacing, BorderRadius, ThemeColors, ThemeMode, PREMIUM_THEMES } from '@/src/constants/theme';
import { ms } from '@/src/constants/responsive';

const MIN_GOAL = 1;
const MAX_GOAL = 40;

interface ThemeOption {
  readonly mode: ThemeMode;
  readonly label: string;
  readonly Icon: typeof Sun;
}

const THEME_OPTIONS: readonly ThemeOption[] = [
  { mode: 'light', label: 'Light', Icon: Sun },
  { mode: 'dark', label: 'Dark', Icon: Moon },
  { mode: 'amoled', label: 'AMOLED', Icon: Moon },
  { mode: 'midnight', label: 'Midnight', Icon: Drop },
  { mode: 'forest', label: 'Forest', Icon: Tree },
  { mode: 'rose', label: 'Rosé', Icon: Flower },
  { mode: 'sunset', label: 'Sunset', Icon: CloudSun },
  { mode: 'system', label: 'System', Icon: DeviceMobile },
] as const;

export default function CustomizationScreen() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { colors, theme, setTheme } = useTheme();
  const { session } = useAuth();
  const { isPro } = useSubscription();
  const styles = useMemo(() => createStyles(colors), [colors]);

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

      <View style={styles.content}>
        {/* ── Appearance ── */}
        <Text style={styles.sectionLabel}>APPEARANCE</Text>
        <View style={styles.card}>
          {THEME_OPTIONS.map((option, index) => {
            const isActive = theme === option.mode;
            const isLast = index === THEME_OPTIONS.length - 1;
            const isLocked = PREMIUM_THEMES.has(option.mode) && !isPro;
            return (
              <React.Fragment key={option.mode}>
                <TouchableOpacity
                  style={styles.row}
                  onPress={() => {
                    if (isLocked) {
                      router.push('/(tabs)/settings/credits');
                    } else {
                      setTheme(option.mode);
                    }
                  }}
                  activeOpacity={0.6}
                  testID={`customization.row.${option.mode}`}
                >
                  <View style={styles.rowLeft}>
                    <option.Icon size={22} color={isLocked ? colors.secondaryText : colors.secondaryText} />
                    <Text style={[styles.rowLabel, isLocked && { color: colors.secondaryText }]}>{option.label}</Text>
                    {isLocked && (
                      <View style={styles.recallPlusBadge}>
                        <Text style={styles.recallPlusBadgeText}>Recall+</Text>
                      </View>
                    )}
                  </View>
                  {isLocked ? (
                    <Lock size={18} color={colors.secondaryText} weight="regular" />
                  ) : (
                    <View
                      style={{
                        width: ms(22),
                        height: ms(22),
                        borderRadius: 6,
                        borderWidth: 2,
                        borderColor: isActive ? colors.accent : colors.border,
                        backgroundColor: isActive ? colors.accent : 'transparent',
                        alignItems: 'center',
                        justifyContent: 'center',
                      }}
                    >
                      {isActive && (
                        <Check size={14} color={colors.accentText} weight="bold" />
                      )}
                    </View>
                  )}
                </TouchableOpacity>
                {!isLast && <View style={styles.divider} />}
              </React.Fragment>
            );
          })}
        </View>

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
            <TouchableOpacity
              style={[styles.goalBtn, goalHours <= MIN_GOAL && { opacity: 0.4 }]}
              onPress={() => handleGoalChange(-1)}
              disabled={goalHours <= MIN_GOAL}
              activeOpacity={0.6}
            >
              <Minus size={ms(18)} color={colors.primaryText} />
            </TouchableOpacity>
            <View style={styles.goalCenter}>
              <Text style={styles.goalValue}>{goalHours}</Text>
              <Text style={styles.goalUnit}>hours / week</Text>
            </View>
            <TouchableOpacity
              style={[styles.goalBtn, goalHours >= MAX_GOAL && { opacity: 0.4 }]}
              onPress={() => handleGoalChange(1)}
              disabled={goalHours >= MAX_GOAL}
              activeOpacity={0.6}
            >
              <Plus size={ms(18)} color={colors.primaryText} />
            </TouchableOpacity>
          </View>
        ) : (
          <View style={[styles.goalCard, { justifyContent: 'center' }]}>
            <Text style={[styles.goalUnit, { color: colors.secondaryText }]}>Loading...</Text>
          </View>
        )}
      </View>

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
    sectionLabel: {
      ...Typography.overline,
      color: colors.secondaryText,
      marginTop: Spacing.lg,
      marginBottom: Spacing.xs,
    },
    card: {
      backgroundColor: colors.card,
      borderRadius: BorderRadius.md,
    },
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: Spacing.md,
      paddingVertical: Spacing.smd,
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
    divider: {
      height: StyleSheet.hairlineWidth,
      backgroundColor: colors.border,
      marginHorizontal: Spacing.md,
    },
    recallPlusBadge: {
      borderWidth: 1,
      borderColor: colors.purple,
      borderRadius: BorderRadius.full,
      paddingHorizontal: Spacing.sm,
      paddingVertical: 2,
    },
    recallPlusBadgeText: {
      ...Typography.captionSmall,
      color: colors.purple,
    },

    // ── Weekly goal ──
    goalCard: {
      backgroundColor: colors.card,
      borderRadius: BorderRadius.md,
      flexDirection: 'row',
      alignItems: 'center',
      paddingVertical: Spacing.md,
      paddingHorizontal: Spacing.md,
    },
    goalBtn: {
      width: ms(40),
      height: ms(40),
      borderRadius: ms(20),
      backgroundColor: colors.card2,
      alignItems: 'center',
      justifyContent: 'center',
    },
    goalCenter: {
      flex: 1,
      alignItems: 'center',
    },
    goalValue: {
      ...Typography.h2,
      color: colors.primaryText,
    },
    goalUnit: {
      ...Typography.captionSmall,
      color: colors.secondaryText,
      marginTop: 2,
    },
  });
