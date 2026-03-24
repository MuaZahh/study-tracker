import React, { useState, useMemo, useCallback, useEffect } from 'react';
import { View, Text, TouchableOpacity, TextInput, FlatList, StyleSheet, Keyboard } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { CaretLeft, MagnifyingGlass, Check } from 'phosphor-react-native';
import { useTheme } from '@/src/components/common/ThemeContext';
import { useAuth } from '@/src/components/common/AuthContext';
import { supabase } from '@/src/lib/supabase';
import { TIMEZONES, getDeviceTimezone, getGMTOffset } from '@/src/constants/timezones';
import { Typography, FontFamily, Spacing, BorderRadius, ThemeColors } from '@/src/constants/theme';
import { ms, sh, sw } from '@/src/constants/responsive';

const DETECT_LABEL = 'Detect automatically';

export default function TimezoneScreen() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { colors } = useTheme();
  const { session } = useAuth();
  const styles = useMemo(() => createStyles(colors), [colors]);

  const [selected, setSelected] = useState(() => getDeviceTimezone());
  const [search, setSearch] = useState('');

  // Load current timezone from profile
  useEffect(() => {
    if (!session?.user?.id) return;
    (async () => {
      try {
        const { data } = await supabase
          .from('profiles')
          .select('timezone_offset')
          .eq('id', session.user.id)
          .single();
        if (data?.timezone_offset) setSelected(data.timezone_offset);
      } catch (err) {
        if (__DEV__) console.warn('[Timezone] load failed:', err);
      }
    })();
  }, [session?.user?.id]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return TIMEZONES;
    return TIMEZONES.filter((tz) => {
      const offset = getGMTOffset(tz).toLowerCase();
      return tz.toLowerCase().includes(q) || offset.includes(q);
    });
  }, [search]);

  const handleSelect = useCallback(async (tz: string) => {
    const resolved = tz === DETECT_LABEL ? getDeviceTimezone() : tz;
    setSelected(resolved);
    Keyboard.dismiss();
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (user) {
        await supabase
          .from('profiles')
          .update({ timezone_offset: resolved, updated_at: new Date().toISOString() })
          .eq('id', user.id);
      }
    } catch (err) {
      if (__DEV__) console.warn('[Timezone] save failed:', err);
    }
  }, []);

  const renderItem = useCallback(({ item }: { item: string }) => {
    const isSelected = item === selected;
    const offset = getGMTOffset(item);
    return (
      <TouchableOpacity
        style={styles.tzRow}
        onPress={() => handleSelect(item)}
        activeOpacity={0.6}
      >
        <View style={[styles.radio, isSelected && styles.radioSelected]}>
          {isSelected && <View style={styles.radioDot} />}
        </View>
        <Text style={[styles.tzName, isSelected && { color: colors.accent }]} numberOfLines={1}>
          {item.replace(/_/g, ' ')}
        </Text>
        <Text style={[styles.tzOffset, isSelected && { color: colors.accent }]}>{offset}</Text>
      </TouchableOpacity>
    );
  }, [selected, colors, styles, handleSelect]);

  return (
    <View style={[styles.container, { paddingTop: insets.top }]}>
      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.back()} style={styles.backBtn}>
          <CaretLeft size={ms(24)} color={colors.primaryText} weight="bold" />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Timezone</Text>
        <View style={styles.backBtn} />
      </View>

      {/* Search */}
      <View style={styles.searchContainer}>
        <MagnifyingGlass size={16} color={colors.secondaryText} />
        <TextInput
          style={styles.searchInput}
          value={search}
          onChangeText={setSearch}
          placeholder="Search timezones"
          placeholderTextColor={colors.secondaryText}
          autoCorrect={false}
          autoCapitalize="none"
          returnKeyType="search"
        />
      </View>

      {/* Detect automatically */}
      <TouchableOpacity
        style={styles.detectRow}
        onPress={() => handleSelect(DETECT_LABEL)}
        activeOpacity={0.6}
      >
        <View style={[styles.radio, selected === getDeviceTimezone() && styles.radioSelected]}>
          {selected === getDeviceTimezone() && <View style={styles.radioDot} />}
        </View>
        <Text style={styles.detectText}>Detect automatically</Text>
        <Text style={styles.detectHint}>{getDeviceTimezone()}</Text>
      </TouchableOpacity>

      {/* Timezone list */}
      <FlatList
        data={filtered}
        keyExtractor={(item) => item}
        renderItem={renderItem}
        keyboardShouldPersistTaps="handled"
        initialNumToRender={20}
        maxToRenderPerBatch={30}
        removeClippedSubviews
        style={styles.list}
        contentContainerStyle={styles.listContent}
      />
    </View>
  );
}

const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    container: { flex: 1, backgroundColor: colors.offWhite },
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: Spacing.md,
      paddingVertical: Spacing.sm,
    },
    backBtn: { width: ms(44), height: ms(44), alignItems: 'center', justifyContent: 'center' },
    headerTitle: { ...Typography.h3, color: colors.primaryText },

    searchContainer: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: colors.card2,
      borderRadius: BorderRadius.lg,
      marginHorizontal: Spacing.md,
      paddingHorizontal: Spacing.md,
      paddingVertical: Spacing.sm,
      gap: Spacing.sm,
      marginBottom: Spacing.sm,
    },
    searchInput: {
      flex: 1,
      ...Typography.body,
      color: colors.primaryText,
      padding: 0,
    },

    detectRow: {
      flexDirection: 'row',
      alignItems: 'center',
      paddingHorizontal: Spacing.md,
      paddingVertical: Spacing.md,
      gap: Spacing.smd,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: colors.border,
    },
    detectText: {
      ...Typography.body,
      fontFamily: FontFamily.semiBold,
      color: colors.primaryText,
      flex: 1,
    },
    detectHint: {
      ...Typography.captionSmall,
      color: colors.secondaryText,
    },

    list: { flex: 1 },
    listContent: { paddingBottom: sh(80) },

    tzRow: {
      flexDirection: 'row',
      alignItems: 'center',
      paddingHorizontal: Spacing.md,
      paddingVertical: Spacing.smd,
      gap: Spacing.smd,
    },
    tzName: {
      ...Typography.body,
      color: colors.primaryText,
      flex: 1,
    },
    tzOffset: {
      ...Typography.captionSmall,
      color: colors.secondaryText,
    },

    radio: {
      width: ms(20),
      height: ms(20),
      borderRadius: ms(10),
      borderWidth: 2,
      borderColor: colors.border,
      alignItems: 'center',
      justifyContent: 'center',
    },
    radioSelected: {
      borderColor: colors.accent,
    },
    radioDot: {
      width: ms(10),
      height: ms(10),
      borderRadius: ms(5),
      backgroundColor: colors.accent,
    },
  });
