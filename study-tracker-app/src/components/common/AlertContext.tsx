import React, { createContext, useContext, useState, useMemo, useCallback, ReactNode } from 'react';
import {
  Modal,
  View,
  Text,
  TouchableOpacity,
  Pressable,
  Platform,
  Alert,
  StyleSheet,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from './ThemeContext';
import { Typography, BorderRadius, Spacing, ThemeColors } from '@/src/constants/theme';
import { sw } from '@/src/constants/responsive';

interface AlertButton {
  text: string;
  style?: 'default' | 'cancel' | 'destructive';
  onPress?: () => void;
}

interface AlertState {
  visible: boolean;
  title: string;
  message?: string;
  buttons: AlertButton[];
}

interface AlertContextType {
  alert: (title: string, message?: string, buttons?: AlertButton[]) => void;
}

const AlertContext = createContext<AlertContextType>({
  alert: () => {},
});

export const useAlert = () => useContext(AlertContext);

export function AlertProvider({ children }: { children: ReactNode }) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const styles = useMemo(() => createStyles(colors), [colors]);

  const [state, setState] = useState<AlertState>({
    visible: false,
    title: '',
    message: undefined,
    buttons: [],
  });

  const alert = useCallback((title: string, message?: string, buttons?: AlertButton[]) => {
    // On iOS, use native Alert.alert which looks great
    if (Platform.OS === 'ios') {
      Alert.alert(title, message, buttons);
      return;
    }
    // On Android, use custom themed modal
    setState({
      visible: true,
      title,
      message,
      buttons: buttons ?? [{ text: 'OK' }],
    });
  }, []);

  const dismiss = useCallback(() => {
    setState((prev) => ({ ...prev, visible: false }));
  }, []);

  const handleButtonPress = useCallback((button: AlertButton) => {
    dismiss();
    // Call onPress after dismissing so nested alerts work
    button.onPress?.();
  }, [dismiss]);

  const handleOverlayPress = useCallback(() => {
    // Find cancel button and call its onPress, or just dismiss
    const cancelButton = state.buttons.find((b) => b.style === 'cancel');
    if (cancelButton?.onPress) {
      dismiss();
      cancelButton.onPress();
    } else {
      dismiss();
    }
  }, [state.buttons, dismiss]);

  const isActionSheet = state.buttons.length >= 3;

  const value = useMemo(() => ({ alert }), [alert]);

  return (
    <AlertContext.Provider value={value}>
      {children}
      {Platform.OS === 'android' && (
        <Modal
          visible={state.visible}
          transparent
          animationType="fade"
          onRequestClose={handleOverlayPress}
        >
          {isActionSheet ? (
            // Action Sheet — centered floating
            <Pressable style={styles.dialogOverlay} onPress={handleOverlayPress}>
              <Pressable
                style={[styles.actionSheet, styles.actionSheetFloating]}
                onPress={() => {}}
              >
                {state.title ? (
                  <Text style={styles.actionSheetTitle}>{state.title}</Text>
                ) : null}
                {state.buttons
                  .filter((b) => b.style !== 'cancel')
                  .map((button, index) => (
                    <TouchableOpacity
                      key={index}
                      style={styles.actionSheetOption}
                      onPress={() => handleButtonPress(button)}
                      activeOpacity={0.7}
                    >
                      <Text
                        style={[
                          styles.actionSheetOptionText,
                          button.style === 'destructive' && { color: colors.destructiveRed },
                        ]}
                      >
                        {button.text}
                      </Text>
                    </TouchableOpacity>
                  ))}
                {/* Cancel button separated with gap */}
                {state.buttons
                  .filter((b) => b.style === 'cancel')
                  .map((button, index) => (
                    <TouchableOpacity
                      key={`cancel-${index}`}
                      style={styles.actionSheetCancel}
                      onPress={() => handleButtonPress(button)}
                      activeOpacity={0.7}
                    >
                      <Text style={styles.actionSheetCancelText}>{button.text}</Text>
                    </TouchableOpacity>
                  ))}
              </Pressable>
            </Pressable>
          ) : (
            // Dialog — centered fade
            <Pressable style={styles.dialogOverlay} onPress={handleOverlayPress}>
              <Pressable style={styles.dialogSheet} onPress={() => {}}>
                <Text style={styles.dialogTitle}>{state.title}</Text>
                {state.message ? (
                  <Text style={styles.dialogMessage}>{state.message}</Text>
                ) : null}
                <View style={styles.dialogButtonRow}>
                  {state.buttons.map((button, index) => {
                    const isCancel = button.style === 'cancel';
                    const isDestructive = button.style === 'destructive';
                    return (
                      <TouchableOpacity
                        key={index}
                        style={[
                          styles.dialogButton,
                          isCancel && { backgroundColor: colors.offWhite },
                          isDestructive && { backgroundColor: colors.destructiveRed },
                          !isCancel && !isDestructive && { backgroundColor: colors.focusBlue },
                        ]}
                        onPress={() => handleButtonPress(button)}
                        activeOpacity={0.8}
                      >
                        <Text
                          style={[
                            styles.dialogButtonText,
                            isCancel && { color: colors.secondaryText },
                          ]}
                        >
                          {button.text}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              </Pressable>
            </Pressable>
          )}
        </Modal>
      )}
    </AlertContext.Provider>
  );
}

const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    // ── Action Sheet ──────────────────────────────────────
    overlay: {
      flex: 1,
      backgroundColor: colors.overlay,
      justifyContent: 'flex-end',
    },
    actionSheet: {
      backgroundColor: colors.white,
      padding: Spacing.xl,
      width: '85%',
      maxWidth: sw(360),
    },
    actionSheetFloating: {
      borderRadius: BorderRadius.lg,
    },
    actionSheetTitle: {
      ...Typography.h3,
      color: colors.primaryText,
      marginBottom: Spacing.lg,
      textAlign: 'center',
    },
    actionSheetOption: {
      paddingVertical: Spacing.md,
      paddingHorizontal: Spacing.md,
      alignItems: 'center',
      backgroundColor: colors.offWhite,
      borderRadius: BorderRadius.md,
      marginBottom: Spacing.sm,
    },
    actionSheetOptionText: {
      ...Typography.body,
      fontWeight: '600',
      color: colors.focusBlue,
    },
    actionSheetCancel: {
      paddingVertical: Spacing.md,
      paddingHorizontal: Spacing.md,
      alignItems: 'center',
      marginTop: Spacing.xs,
      backgroundColor: colors.border,
      borderRadius: BorderRadius.md,
    },
    actionSheetCancelText: {
      ...Typography.body,
      fontWeight: '600',
      color: colors.secondaryText,
    },

    // ── Dialog ────────────────────────────────────────────
    dialogOverlay: {
      flex: 1,
      backgroundColor: colors.overlay,
      justifyContent: 'center',
      alignItems: 'center',
    },
    dialogSheet: {
      backgroundColor: colors.white,
      borderRadius: BorderRadius.lg,
      padding: Spacing.lg,
      width: '80%',
      maxWidth: sw(320),
    },
    dialogTitle: {
      ...Typography.h3,
      color: colors.primaryText,
    },
    dialogMessage: {
      ...Typography.body,
      color: colors.secondaryText,
      marginTop: Spacing.sm,
    },
    dialogButtonRow: {
      flexDirection: 'row',
      gap: Spacing.sm,
      marginTop: Spacing.lg,
    },
    dialogButton: {
      flex: 1,
      paddingVertical: Spacing.md,
      borderRadius: BorderRadius.md,
      alignItems: 'center',
    },
    dialogButtonText: {
      ...Typography.body,
      fontWeight: '600',
      color: '#FFFFFF',
    },
  });
