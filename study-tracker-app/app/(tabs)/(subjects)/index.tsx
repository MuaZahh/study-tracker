import React, { useState, useCallback, useMemo, useRef, useEffect } from 'react';
import { View, Text, FlatList, TouchableOpacity, StyleSheet, NativeSyntheticEvent, NativeScrollEvent } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { useFocusEffect } from '@react-navigation/native';
import {Plus, PencilSimple, Trash, Books} from 'phosphor-react-native';
import { ScreenBackground } from '@/src/components/common/ScreenBackground';
import { SubjectCard } from '@/src/components/subjects/SubjectCard';
import { AddSubjectModal } from '@/src/components/home/AddSubjectModal';
import { EditSubjectModal } from '@/src/components/home/ManageSubjectModal';
import type { EditSubjectUpdates } from '@/src/components/home/ManageSubjectModal';
import { useSubjects } from '@/src/components/common/SubjectsContext';
import { useTheme } from '@/src/components/common/ThemeContext';
import { useAlert } from '@/src/components/common/AlertContext';
import { useBoot } from '@/src/lib/BootContext';
import { Typography, FontFamily, ThemeColors, BorderRadius, Spacing } from '@/src/constants/theme';
import { sw, sh, ms } from '@/src/constants/responsive';
import type { Subject, Chapter } from '@/src/types/database';
import { cacheGet, cacheHas, onCacheUpdate } from '@/src/lib/dataCache';
import * as db from '@/src/services/supabaseService';
import { useDebouncePress } from '@/src/lib/useDebouncePress';
import { useFAB } from '@/src/components/common/FABContext';
import type { HomeData } from '@/src/lib/bootPreloader';

const ItemSeparator = () => <View style={{ height: sh(10) }} />;

export default function SubjectsScreen() {
  const { subjects, addSubject, deleteSubject, refreshSubjects } = useSubjects();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const { alert } = useAlert();
  const { bootData, reboot } = useBoot();
  const router = useRouter();
  const styles = useMemo(() => createStyles(colors), [colors]);

  const [modalVisible, setModalVisible] = useState(false);
  const [editingSubject, setEditingSubject] = useState<Subject | null>(null);
  const [isFocused, setIsFocused] = useState(false);

  // Initialize chapter progress + hours from cache (has optimistic updates), fallback to boot data
  const [chapterData, setChapterData] = useState<Map<string, { completed: number; total: number }>>(
    () => {
      const cached = cacheGet<HomeData>('homeData');
      if (cached) return new Map(cached.data.progressMap);
      return bootData ? new Map(bootData.homeData.progressMap) : new Map();
    }
  );
  const [hoursData, setHoursData] = useState<Map<string, number>>(() => {
    if (!bootData) return new Map();
    const map = new Map<string, number>();
    for (const s of subjects) {
      const cached = cacheGet<number>(`timerHours:${s.id}`);
      if (cached) map.set(s.id, cached.data);
    }
    return map;
  });
  const listRef = useRef<FlatList>(null);
  const { setTabBarHidden } = useFAB();

  const handleScroll = useCallback((e: NativeSyntheticEvent<NativeScrollEvent>) => {
    setTabBarHidden(e.nativeEvent.contentOffset.y > 10);
  }, [setTabBarHidden]);

  // Hydrate from boot data when it arrives — prefer cache (may have optimistic updates)
  useEffect(() => {
    if (!bootData) return;
    const cached = cacheGet<HomeData>('homeData');
    const pm = new Map(cached ? cached.data.progressMap : bootData.homeData.progressMap);
    setChapterData(pm);
    const map = new Map<string, number>();
    for (const s of subjects) {
      const cached = cacheGet<number>(`timerHours:${s.id}`);
      if (cached) map.set(s.id, cached.data);
    }
    setHoursData(map);
  }, [bootData]);

  // Listen for optimistic homeData updates (from subject detail screen) and timerHours updates
  useEffect(() => {
    return onCacheUpdate((key) => {
      if (key === 'homeData') {
        const updated = cacheGet<HomeData>('homeData');
        if (updated) {
          const pm = new Map(updated.data.progressMap);
          setChapterData(pm);
        }
      }
      if (key.startsWith('timerHours:')) {
        const subjectId = key.replace('timerHours:', '');
        const cached = cacheGet<number>(key);
        if (cached) {
          setHoursData(prev => {
            const next = new Map(prev);
            next.set(subjectId, cached.data);
            return next;
          });
        }
      }
    });
  }, []);

  const subjectsRef = useRef(subjects);
  useEffect(() => { subjectsRef.current = subjects; }, [subjects]);

  // Scroll to top on focus; refetch only if any chapter cache was invalidated
  useFocusEffect(
    useCallback(() => {
      listRef.current?.scrollToOffset({ offset: 0, animated: false });
      setIsFocused(true);
      const needsRefetch = subjectsRef.current.some(
        (s) => !cacheHas(`chapters:${s.id}`) || !cacheHas(`timerHours:${s.id}`)
      );
      if (needsRefetch) {
        reboot();
      }
      return () => {
        setIsFocused(false);
        setTabBarHidden(false);
      };
    }, [reboot])
  );

  const handleAddSubject = async (name: string, iconName: string, _code?: string, colorIndex?: number, customColor?: string) => {
    try {
      await addSubject(name, iconName, colorIndex, customColor);
      setModalVisible(false);
      reboot();
    } catch (error) {
      if (__DEV__) console.error('Failed to add subject:', error);
    }
  };

  const handleManageSubject = useCallback((subject: Subject) => {
    alert('Manage Subject', undefined, [
      { text: 'Edit Subject', icon: PencilSimple, onPress: () => setEditingSubject(subject) },
      {
        text: 'Delete Subject',
        icon: Trash,
        style: 'destructive',
        onPress: () => {
          alert(
            'Delete Subject',
            `Are you sure you want to delete "${subject.name}"? This will also delete all its chapters and past papers.`,
            [
              { text: 'Cancel', style: 'cancel' },
              {
                text: 'Delete',
                style: 'destructive',
                onPress: async () => {
                  try { await deleteSubject(subject.id); reboot(); } catch (e) { if (__DEV__) console.error(e); }
                },
              },
            ]
          );
        },
      },
      { text: 'Cancel', style: 'cancel' },
    ]);
  }, [deleteSubject, alert]);

  const handleEditSubject = async (id: string, updates: EditSubjectUpdates) => {
    try {
      await db.updateSubject(id, {
        name: updates.name,
        icon_name: updates.icon_name,
        color_index: updates.color_index ?? null,
        custom_color: updates.custom_color ?? null,
      });
      await refreshSubjects();
      reboot();
    } catch (error) {
      if (__DEV__) console.error('Failed to update subject:', error);
    }
    setEditingSubject(null);
  };

  const handleSelectSubject = useDebouncePress((subject: Subject) => {
    router.push(`/(tabs)/(subjects)/subject/${subject.id}`);
  }, 500);

  const renderItem = useCallback(({ item }: { item: Subject }) => {
    const progress = chapterData.get(item.id) ?? { completed: 0, total: 0 };
    return (
      <SubjectCard
        subject={item}
        chaptersCompleted={progress.completed}
        chaptersTotal={progress.total}
        hoursLogged={hoursData.get(item.id) ?? 0}
        onPress={() => handleSelectSubject(item)}
        onLongPress={() => handleManageSubject(item)}
        isVisible={isFocused}
      />
    );
  }, [chapterData, hoursData, handleSelectSubject, handleManageSubject, isFocused]);

  return (
    <ScreenBackground>
      <View style={[styles.container, { paddingTop: insets.top }]}>
        {/* Sticky header — stays visible while scrolling */}
        <View style={styles.header}>
          <Text style={styles.title}>Subjects</Text>
          <TouchableOpacity
            style={styles.addButton}
            onPress={() => setModalVisible(true)}
            activeOpacity={0.7}
            testID="subjects.button.add"
          >
            <Plus size={20} color={colors.primaryText} />
          </TouchableOpacity>
        </View>

        <FlatList
          ref={listRef}
          data={subjects}
          keyExtractor={(item) => item.id}
          contentContainerStyle={[styles.listContent, subjects.length === 0 && styles.listContentEmpty]}
          showsVerticalScrollIndicator={false}
          bounces={false}
          overScrollMode="never"
          onScroll={handleScroll}
          scrollEventThrottle={16}
          ListEmptyComponent={
            <View style={styles.emptyContainer}>
              <View style={styles.emptyIconCircle}>
                <Books size={ms(32)} color={colors.accent} weight="duotone" />
              </View>
              <Text style={styles.emptyText}>No subjects yet</Text>
              <Text style={styles.emptySubtext}>Tap + to add your first subject</Text>
            </View>
          }
          ItemSeparatorComponent={ItemSeparator}
          ListFooterComponent={<View style={styles.listFooter} />}
          renderItem={renderItem}
        />

        <AddSubjectModal
          visible={modalVisible}
          onSubmit={handleAddSubject}
          onClose={() => setModalVisible(false)}
        />
        <EditSubjectModal
          visible={editingSubject !== null}
          subject={editingSubject}
          onSave={handleEditSubject}
          onClose={() => setEditingSubject(null)}
        />
      </View>
    </ScreenBackground>
  );
}

const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    container: {
      flex: 1,
    },
    listContent: {
      paddingHorizontal: sw(22),
    },
    listContentEmpty: {
      flexGrow: 1,
    },
    header: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      paddingHorizontal: sw(22),
      paddingTop: sh(16),
      paddingBottom: sh(12),
    },
    title: {
      ...Typography.h1,
      color: colors.primaryText,
    },
    addButton: {
      width: 40,
      height: 40,
      borderRadius: BorderRadius.full,
      backgroundColor: colors.card2,
      alignItems: 'center',
      justifyContent: 'center',
      borderWidth: 1,
      borderColor: colors.border,
      shadowColor: colors.shadow,
      shadowOffset: { width: 0, height: 4 },
      shadowOpacity: 0.15,
      shadowRadius: 12,
      elevation: 6,
    },
    emptyContainer: {
      flex: 1,
      alignItems: 'center',
      justifyContent: 'center',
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
    emptyText: {
      ...Typography.h3,
      color: colors.primaryText,
    },
    emptySubtext: {
      ...Typography.bodySmall,
      color: colors.secondaryText,
      marginTop: 4,
    },
    listFooter: {
      height: 80,
    },
  });
