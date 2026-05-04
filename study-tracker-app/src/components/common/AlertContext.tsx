import React, { createContext, useContext, useState, useMemo, useCallback, ReactNode, useEffect, useRef } from 'react';
import {
  Modal,
  View,
  Text,
  TouchableOpacity,
  Pressable,
  Platform,
  Alert,
  StyleSheet,
  Animated,
  Dimensions,
  ScrollView,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from './ThemeContext';
import { useBottomObstructionInset } from '@/src/lib/useBottomObstructionInset';
import { Typography, BorderRadius, Spacing, ThemeColors, FontFamily } from '@/src/constants/theme';
import { sw, ms, sh, SCREEN_HEIGHT } from '@/src/constants/responsive';
import type { IconProps } from 'phosphor-react-native';

const SCREEN_WIDTH = Dimensions.get('window').width;

interface AlertButton {
  text: string;
  style?: 'default' | 'cancel' | 'destructive';
  onPress?: () => void;
  icon?: React.ComponentType<IconProps>;
  color?: string;
}

interface AlertState {
  visible: boolean;
  generation: number;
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
  const bottomInset = useBottomObstructionInset();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const scaleAnim = useRef(new Animated.Value(0)).current;
  const opacityAnim = useRef(new Animated.Value(0)).current;
  const generationRef = useRef(0);

  const [state, setState] = useState<AlertState>({
    visible: false,
    generation: 0,
    title: '',
    message: undefined,
    buttons: [],
  });

  const alert = useCallback((title: string, message?: string, buttons?: AlertButton[]) => {
    if (Platform.OS === 'ios') {
      const iosButtons = buttons?.map(({ icon, ...rest }) => rest);
      Alert.alert(title, message, iosButtons);
      return;
    }
    generationRef.current += 1;
    setState({
      visible: true,
      generation: generationRef.current,
      title,
      message,
      buttons: buttons ?? [{ text: 'OK' }],
    });
  }, []);

  useEffect(() => {
    if (state.visible) {
      scaleAnim.setValue(0.95);
      opacityAnim.setValue(0);
      Animated.parallel([
        Animated.spring(scaleAnim, {
          toValue: 1,
          damping: 20,
          stiffness: 300,
          useNativeDriver: true,
        }),
        Animated.timing(opacityAnim, {
          toValue: 1,
          duration: 160,
          useNativeDriver: true,
        }),
      ]).start();
    }
  }, [state.visible, state.generation, scaleAnim, opacityAnim]);

  const dismiss = useCallback(() => {
    const gen = generationRef.current;
    Animated.parallel([
      Animated.spring(scaleAnim, {
        toValue: 0.95,
        damping: 20,
        stiffness: 300,
        useNativeDriver: true,
      }),
      Animated.timing(opacityAnim, {
        toValue: 0,
        duration: 100,
        useNativeDriver: true,
      }),
    ]).start(() => {
      // Only hide if no new alert was shown during the animation
      if (generationRef.current === gen) {
        setState((prev) => ({ ...prev, visible: false }));
      }
    });
  }, [scaleAnim, opacityAnim]);

  const handleButtonPress = useCallback((button: AlertButton) => {
    dismiss();
    setTimeout(() => button.onPress?.(), 200);
  }, [dismiss]);

  const handleOverlayPress = useCallback(() => {
    const cancelButton = state.buttons.find((b) => b.style === 'cancel');
    dismiss();
    if (cancelButton?.onPress) {
      setTimeout(() => cancelButton.onPress?.(), 200);
    }
  }, [state.buttons, dismiss]);

  const isActionSheet = state.buttons.length >= 3;
  const value = useMemo(() => ({ alert }), [alert]);

  // Filter out cancel and default OK buttons — dismiss is via overlay tap
  const visibleButtons = state.buttons.filter(
    (b) => b.style !== 'cancel' && !(b.text === 'OK' && !b.onPress),
  );

  return (
    <AlertContext.Provider value={value}>
      {children}
      {Platform.OS === 'android' && (
        <Modal
          visible={state.visible}
          transparent
          animationType="none"
          statusBarTranslucent
          navigationBarTranslucent
          onRequestClose={handleOverlayPress}
        >
          <View style={[styles.centeredContainer, { paddingBottom: bottomInset }]}>
            <Animated.View
              style={[styles.overlay, { opacity: opacityAnim }]}
              pointerEvents="box-none"
            >
              <Pressable style={StyleSheet.absoluteFill} onPress={handleOverlayPress} />
            </Animated.View>

            <Animated.View
              style={[
                styles.card,
                { transform: [{ scale: scaleAnim }], opacity: opacityAnim },
              ]}
            >
              <ScrollView
                bounces={false}
                overScrollMode="never"
                showsVerticalScrollIndicator={false}
                style={styles.cardScroll}
              >
                {/* Title */}
                {state.title ? (
                  <Text style={[
                    isActionSheet ? styles.actionSheetTitle : styles.dialogTitle,
                    !state.message && !isActionSheet && { marginBottom: Spacing.sm },
                  ]}>
                    {state.title}
                  </Text>
                ) : null}

                {/* Message */}
                {state.message ? (
                  <Text style={styles.dialogMessage}>{state.message}</Text>
                ) : null}

                {isActionSheet ? (
                  /* ── Action sheet: icon + text rows ─────────────── */
                  <View style={styles.actionArea}>
                    {visibleButtons.map((button, index) => {
                      const isDestructive = button.style === 'destructive';
                      const IconComponent = button.icon;
                      const iconColor = isDestructive ? colors.red : (button.color ?? colors.secondaryText);
                      const textColor = isDestructive ? colors.red : (button.color ?? colors.primaryText);

                      return (
                        <TouchableOpacity
                          key={index}
                          style={[
                            styles.actionRow,
                            isDestructive && styles.actionRowDestructive,
                          ]}
                          onPress={() => handleButtonPress(button)}
                          activeOpacity={0.5}
                        >
                          {IconComponent && (
                            <IconComponent size={ms(20, 0.2)} color={iconColor} weight="regular" />
                          )}
                          <Text
                            style={[styles.actionRowText, { color: textColor }]}
                            maxFontSizeMultiplier={1.2}
                          >
                            {button.text}
                          </Text>
                        </TouchableOpacity>
                      );
                    })}
                    <View style={styles.bottomPad} />
                  </View>
                ) : (
                  /* ── Dialog: centered text buttons ─────────────── */
                  <View style={styles.dialogButtonArea}>
                    {visibleButtons.map((button, index) => {
                      const isDestructive = button.style === 'destructive';
                      return (
                        <React.Fragment key={index}>
                          <TouchableOpacity
                            style={[
                              styles.dialogButton,
                              isDestructive && styles.dialogButtonDestructive,
                            ]}
                            onPress={() => handleButtonPress(button)}
                            activeOpacity={0.5}
                          >
                            <Text
                              style={[
                                styles.dialogButtonText,
                                isDestructive
                                  ? styles.dialogButtonTextDestructive
                                  : { color: colors.accent },
                              ]}
                              maxFontSizeMultiplier={1.2}
                            >
                              {button.text}
                            </Text>
                          </TouchableOpacity>
                        </React.Fragment>
                      );
                    })}
                  </View>
                )}
              </ScrollView>
            </Animated.View>
          </View>
        </Modal>
      )}
    </AlertContext.Provider>
  );
}

const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    centeredContainer: {
      flex: 1,
      justifyContent: 'center',
      alignItems: 'center',
    },
    overlay: {
      ...StyleSheet.absoluteFillObject,
      backgroundColor: colors.overlayDim,
    },
    card: {
      backgroundColor: colors.card,
      borderRadius: BorderRadius.lg,
      borderWidth: 1,
      borderColor: colors.border,
      overflow: 'hidden',
      width: '88%',
      maxWidth: sw(320),
      maxHeight: SCREEN_HEIGHT * 0.55,
      shadowColor: colors.shadow,
      shadowOffset: { width: 0, height: 12 },
      shadowOpacity: 0.4,
      shadowRadius: 24,
      elevation: 20,
    },
    cardScroll: {
      flexGrow: 0,
    },
    handle: {
      width: 40,
      height: 4,
      borderRadius: BorderRadius.full,
      backgroundColor: colors.border,
      alignSelf: 'center',
      marginTop: Spacing.smd,
    },

    // ── Dialog ──────────────────────────────────────────────────────────────
    dialogTitle: {
      ...Typography.h3,
      color: colors.primaryText,
      textAlign: 'center',
      paddingTop: Spacing.lg,
      paddingHorizontal: Spacing.lg,
      marginBottom: Spacing.smd,
    },
    dialogMessage: {
      ...Typography.bodySmall,
      color: colors.secondaryText,
      textAlign: 'center',
      paddingHorizontal: Spacing.lg,
      marginBottom: Spacing.smd,
      lineHeight: ms(20, 0.3),
    },
    dialogButtonArea: {
    },
    dialogDivider: {
      height: StyleSheet.hairlineWidth,
      backgroundColor: colors.border,
    },
    dialogButton: {
      paddingVertical: sh(14),
      alignItems: 'center',
    },
    dialogButtonDestructive: {
      // No background fill — red text only, matching iOS destructive button pattern
    },
    dialogButtonText: {
      ...Typography.button,
    },
    dialogButtonTextDestructive: {
      color: colors.red,
      fontFamily: FontFamily.bold,
    },

    // ── Action sheet ────────────────────────────────────────────────────────
    actionSheetTitle: {
      ...Typography.caption,
      color: colors.gray,
      textAlign: 'center',
      paddingTop: Spacing.md,
      paddingHorizontal: Spacing.lg,
      marginBottom: Spacing.xs,
      textTransform: 'uppercase',
      letterSpacing: 0.5,
    },
    actionArea: {
      paddingTop: Spacing.xs,
    },
    actionRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: Spacing.smd,
      paddingVertical: sh(13),
      paddingHorizontal: Spacing.lg,
    },
    actionRowDestructive: {
      // No background — just red text + icon (handled inline)
    },
    actionRowText: {
      ...Typography.body,
      fontFamily: FontFamily.medium,
    },
    bottomPad: {
      height: Spacing.sm,
    },
  });
