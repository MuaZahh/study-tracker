import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
    View, Text, TouchableOpacity, StyleSheet, FlatList, Alert, Share,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import {CaretLeft, Trash, Copy, Clock, Lightning} from 'phosphor-react-native';
import { perf, PerfEntry } from '@/src/lib/perf';
import { useTheme } from '@/src/components/common/ThemeContext';
import { Typography, FontFamily, Spacing, BorderRadius, ThemeColors } from '@/src/constants/theme';
import { ms } from '@/src/constants/responsive';

const CATEGORY_COLORS: Record<string, string> = {
    nav: '#2F7CF6',
    cache: '#FF9500',
    network: '#AF52DE',
    auth: '#FF3B30',
    render: '#28CD41',
    data: '#5AC8FA',
    misc: '#999999',
};

export default function PerformanceScreen() {
    const insets = useSafeAreaInsets();
    const router = useRouter();
    const { colors } = useTheme();
    const [entries, setEntries] = useState<PerfEntry[]>(perf.getEntries());
    const [filter, setFilter] = useState<string | null>(null);
    const styles = useMemo(() => createStyles(colors), [colors]);

    // Subscribe to live updates
    useEffect(() => {
        const unsub = perf.subscribe(() => {
            setEntries(perf.getEntries());
        });
        return unsub;
    }, []);

    const filteredEntries = useMemo(
        () => (filter ? entries.filter((e) => e.category === filter) : entries),
        [entries, filter],
    );

    // Unique categories present in the log
    const categories = useMemo(() => {
        const set = new Set(entries.map((e) => e.category));
        return Array.from(set).sort();
    }, [entries]);

    const handleCopy = useCallback(async () => {
        await Share.share({ message: perf.toText() });
    }, []);

    const handleClear = useCallback(() => {
        Alert.alert('Clear logs?', 'This will remove all performance entries.', [
            { text: 'Cancel', style: 'cancel' },
            {
                text: 'Clear',
                style: 'destructive',
                onPress: () => {
                    perf.clear();
                    setEntries([]);
                },
            },
        ]);
    }, []);

    const formatTs = (ts: number) => new Date(ts).toISOString().slice(11, 23);

    const renderEntry = useCallback(
        ({ item }: { item: PerfEntry }) => {
            const catColor = CATEGORY_COLORS[item.category] ?? colors.secondaryText;
            return (
                <View style={styles.entry}>
                    <View style={styles.entryHeader}>
                        <Text style={[styles.entryCat, { color: catColor }]}>
                            {item.category.toUpperCase()}
                        </Text>
                        <Text style={styles.entryTs}>{formatTs(item.timestamp)}</Text>
                    </View>
                    <Text style={styles.entryLabel}>{item.label}</Text>
                    {item.durationMs != null && (
                        <View style={styles.durationBadge}>
                            <Clock size={12} color={colors.secondaryText} />
                            <Text style={styles.durationText}>{item.durationMs}ms</Text>
                        </View>
                    )}
                    {item.detail ? (
                        <Text style={styles.entryDetail}>{item.detail}</Text>
                    ) : null}
                </View>
            );
        },
        [colors, styles],
    );

    return (
        <View style={[styles.container, { paddingTop: insets.top }]}>
            {/* Header */}
            <View style={styles.header}>
                <TouchableOpacity onPress={() => router.back()} style={styles.backBtn}>
                    <CaretLeft size={24} color={colors.primaryText} />
                </TouchableOpacity>
                <Text style={styles.title}>Performance</Text>
                <View style={styles.headerActions}>
                    <TouchableOpacity onPress={handleCopy} style={styles.headerBtn}>
                        <Copy size={20} color={colors.accent} />
                    </TouchableOpacity>
                    <TouchableOpacity onPress={handleClear} style={styles.headerBtn}>
                        <Trash size={20} color={colors.destructiveRed} />
                    </TouchableOpacity>
                </View>
            </View>

            {/* Summary bar */}
            <View style={styles.summary}>
                <View style={styles.summaryItem}>
                    <Lightning size={14} color={colors.secondaryText} />
                    <Text style={styles.summaryVal}>{entries.length} events</Text>
                </View>
                <View style={styles.summaryItem}>
                    <Clock size={14} color={colors.secondaryText} />
                    <Text style={styles.summaryVal}>Uptime {perf.uptime()}s</Text>
                </View>
            </View>

            {/* Category filter chips */}
            <FlatList
                horizontal
                data={[null, ...categories]}
                keyExtractor={(item) => item ?? 'all'}
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.chipRow}
                renderItem={({ item: cat }) => {
                    const isActive = cat === filter;
                    const chipColor = cat ? CATEGORY_COLORS[cat] : colors.accent;
                    return (
                        <TouchableOpacity
                            style={[
                                styles.chip,
                                isActive && { backgroundColor: chipColor, borderColor: chipColor },
                            ]}
                            onPress={() => setFilter(isActive ? null : cat)}
                        >
                            <Text
                                style={[
                                    styles.chipText,
                                    isActive && { color: '#fff' },
                                ]}
                            >
                                {cat ? cat.toUpperCase() : 'ALL'}
                            </Text>
                        </TouchableOpacity>
                    );
                }}
            />

            {/* Entries list */}
            <FlatList
                data={filteredEntries}
                keyExtractor={(item) => String(item.id)}
                renderItem={renderEntry}
                contentContainerStyle={styles.listContent}
                ListEmptyComponent={
                    <View style={styles.emptyContainer}>
                        <Text style={styles.emptyText}>No log entries yet</Text>
                        <Text style={styles.emptySubtext}>
                            Navigate around the app and events will appear here
                        </Text>
                    </View>
                }
            />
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
            paddingHorizontal: Spacing.sm,
            paddingVertical: Spacing.sm,
        },
        backBtn: {
            width: 40,
            height: 40,
            alignItems: 'center',
            justifyContent: 'center',
        },
        title: {
            ...Typography.h2,
            color: colors.primaryText,
            flex: 1,
        },
        headerActions: {
            flexDirection: 'row',
            gap: 4,
        },
        headerBtn: {
            width: 40,
            height: 40,
            alignItems: 'center',
            justifyContent: 'center',
        },
        summary: {
            flexDirection: 'row',
            paddingHorizontal: Spacing.md,
            paddingBottom: Spacing.sm,
            gap: Spacing.lg,
        },
        summaryItem: {
            flexDirection: 'row',
            alignItems: 'center',
            gap: 4,
        },
        summaryVal: {
            ...Typography.caption,
            color: colors.secondaryText,
        },
        chipRow: {
            paddingHorizontal: Spacing.md,
            paddingBottom: Spacing.sm,
            gap: 6,
        },
        chip: {
            paddingHorizontal: 12,
            paddingVertical: 6,
            borderRadius: BorderRadius.full,
            borderWidth: 1,
            borderColor: colors.border,
            backgroundColor: colors.card,
        },
        chipText: {
            ...Typography.captionSmall,
            color: colors.secondaryText,
        },
        listContent: {
            paddingHorizontal: Spacing.md,
            paddingBottom: 120,
        },
        entry: {
            backgroundColor: colors.card,
            borderRadius: BorderRadius.sm,
            padding: Spacing.sm + 2,
            marginBottom: 6,
        },
        entryHeader: {
            flexDirection: 'row',
            justifyContent: 'space-between',
            marginBottom: 2,
        },
        entryCat: {
            ...Typography.overline,
        },
        entryTs: {
            ...Typography.captionSmall,
            color: colors.secondaryText,
        },
        entryLabel: {
            ...Typography.bodySmall,
            color: colors.primaryText,
        },
        durationBadge: {
            flexDirection: 'row',
            alignItems: 'center',
            gap: 4,
            marginTop: 2,
        },
        durationText: {
            ...Typography.captionSmall,
            color: colors.secondaryText,
        },
        entryDetail: {
            ...Typography.caption,
            color: colors.secondaryText,
            marginTop: 2,
        },
        emptyContainer: {
            alignItems: 'center',
            justifyContent: 'center',
            paddingTop: 60,
        },
        emptyText: {
            ...Typography.body,
            color: colors.secondaryText,
        },
        emptySubtext: {
            ...Typography.caption,
            color: colors.secondaryText,
            marginTop: 4,
        },
    });
