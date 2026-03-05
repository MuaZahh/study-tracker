import React, { useMemo, useEffect } from 'react';
import {
  Modal,
  View,
  Text,
  TouchableOpacity,
  FlatList,
  StyleSheet,
} from 'react-native';
import { X, Trash2 } from 'lucide-react-native';
import { useTheme } from '@/src/components/common/ThemeContext';
import { useAlert } from '@/src/components/common/AlertContext';
import { Typography, BorderRadius, Spacing, Shadows, ThemeColors } from '@/src/constants/theme';
import { StudySession } from '@/src/types/database';

interface ManageSessionsModalProps {
  visible: boolean;
  studySessions: StudySession[];
  onDelete: (id: string) => void;
  onClose: () => void;
}

function formatDate(dateStr: string): string {
  const d = new Date(dateStr + 'T00:00:00');
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  return `${months[d.getMonth()]} ${d.getDate()}, ${d.getFullYear()}`;
}

export function ManageSessionsModal({
  visible,
  studySessions,
  onDelete,
  onClose,
}: ManageSessionsModalProps) {
  const { colors } = useTheme();
  const { alert } = useAlert();
  const styles = useMemo(() => createStyles(colors), [colors]);

  // Auto-close when all sessions are deleted
  useEffect(() => {
    if (visible && studySessions.length === 0) {
      onClose();
    }
  }, [visible, studySessions.length, onClose]);

  const confirmDelete = (session: StudySession) => {
    alert(
      'Delete Study Session',
      `Delete "${session.chapter_name}" session from ${formatDate(session.study_date)}? This will remove all its revisions.`,
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Delete', style: 'destructive', onPress: () => onDelete(session.id) },
      ]
    );
  };

  return (
    <Modal visible={visible} transparent animationType="fade">
      <View style={styles.overlay}>
        <View style={styles.sheet}>
          {/* Header */}
          <View style={styles.header}>
            <Text style={styles.title}>Manage Sessions</Text>
            <TouchableOpacity onPress={onClose} hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}>
              <X size={22} color={colors.primaryText} />
            </TouchableOpacity>
          </View>

          {studySessions.length === 0 ? (
            <View style={styles.emptyContainer}>
              <Text style={styles.emptyText}>No study sessions yet</Text>
            </View>
          ) : (
            <FlatList
              data={studySessions}
              keyExtractor={(item) => item.id}
              renderItem={({ item }) => (
                <View style={styles.sessionRow}>
                  <View style={styles.sessionInfo}>
                    <Text style={styles.chapterName}>{item.chapter_name}</Text>
                    <Text style={styles.dateText}>{formatDate(item.study_date)}</Text>
                  </View>
                  <TouchableOpacity
                    onPress={() => confirmDelete(item)}
                    hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                  >
                    <Trash2 size={20} color={colors.destructiveRed} />
                  </TouchableOpacity>
                </View>
              )}
              showsVerticalScrollIndicator={false}
            />
          )}
        </View>
      </View>
    </Modal>
  );
}

const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    overlay: {
      flex: 1,
      justifyContent: 'flex-end',
      backgroundColor: colors.overlay,
    },
    sheet: {
      backgroundColor: colors.white,
      borderTopLeftRadius: BorderRadius.lg,
      borderTopRightRadius: BorderRadius.lg,
      padding: Spacing.lg,
      paddingBottom: Spacing.xxl,
      maxHeight: '70%',
    },
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      marginBottom: Spacing.lg,
    },
    title: {
      ...Typography.h3,
      color: colors.primaryText,
    },
    sessionRow: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: colors.offWhite,
      borderRadius: BorderRadius.sm,
      padding: Spacing.md,
      marginBottom: Spacing.sm,
    },
    sessionInfo: {
      flex: 1,
    },
    chapterName: {
      ...Typography.bodyBold,
      color: colors.primaryText,
    },
    dateText: {
      ...Typography.bodySmall,
      color: colors.secondaryText,
      marginTop: 2,
    },
    emptyContainer: {
      paddingVertical: Spacing.xxl,
      alignItems: 'center',
    },
    emptyText: {
      ...Typography.body,
      color: colors.secondaryText,
    },
  });
