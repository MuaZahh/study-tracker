import React, { createContext, useContext, useEffect, useState, useCallback, useMemo, useRef } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, ActivityIndicator } from 'react-native';
import NetInfo from '@react-native-community/netinfo';
import {WifiSlash, ArrowClockwise} from 'phosphor-react-native';
import { useTheme } from './ThemeContext';
import { Typography, Spacing, BorderRadius, ThemeColors } from '@/src/constants/theme';
import { ms } from '@/src/constants/responsive';

interface NetworkContextValue {
  isConnected: boolean;
}

const NetworkContext = createContext<NetworkContextValue>({ isConnected: true });

export const useNetwork = () => useContext(NetworkContext);

/** Lightweight ping — the only source of truth for connectivity. */
async function pingInternet(): Promise<boolean> {
  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 5000);
    const res = await fetch('https://clients3.google.com/generate_204', {
      method: 'HEAD',
      signal: controller.signal,
    });
    clearTimeout(timeout);
    return res.status === 204 || res.ok;
  } catch {
    return false;
  }
}

export function NetworkProvider({ children }: { children: React.ReactNode }) {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);

  // Start as connected — only show overlay after a confirmed ping failure
  const [isConnected, setIsConnected] = useState(true);
  const [checking, setChecking] = useState(false);
  const [retryFailed, setRetryFailed] = useState(false);
  const retryFailedTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const debounceTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    const unsubscribe = NetInfo.addEventListener((state) => {
      const netInfoSaysConnected = state.isConnected !== false;

      if (netInfoSaysConnected) {
        // NetInfo says connected — trust it, dismiss overlay immediately
        if (debounceTimer.current) clearTimeout(debounceTimer.current);
        setIsConnected(true);
        setRetryFailed(false);
      } else {
        // NetInfo says disconnected — don't trust it blindly.
        // Wait 2s then verify with a real ping before showing overlay.
        if (debounceTimer.current) clearTimeout(debounceTimer.current);
        debounceTimer.current = setTimeout(async () => {
          const reachable = await pingInternet();
          if (!reachable) {
            setIsConnected(false);
          }
        }, 2000);
      }
    });

    return () => {
      unsubscribe();
      if (debounceTimer.current) clearTimeout(debounceTimer.current);
    };
  }, []);

  const handleRetry = useCallback(async () => {
    setChecking(true);
    setRetryFailed(false);

    const online = await pingInternet();
    setIsConnected(online);

    if (!online) {
      setRetryFailed(true);
      if (retryFailedTimer.current) clearTimeout(retryFailedTimer.current);
      retryFailedTimer.current = setTimeout(() => setRetryFailed(false), 4000);
    }

    setChecking(false);
  }, []);

  useEffect(() => {
    return () => {
      if (retryFailedTimer.current) clearTimeout(retryFailedTimer.current);
    };
  }, []);

  const value = useMemo(() => ({ isConnected }), [isConnected]);

  return (
    <NetworkContext.Provider value={value}>
      {children}
      {!isConnected && (
        <View style={styles.overlay}>
          <View style={styles.card}>
            <View style={styles.iconCircle}>
              <WifiSlash size={32} color={colors.destructiveRed} />
            </View>
            <Text style={styles.title}>No Internet Connection</Text>
            <Text style={styles.message}>
              Please check your connection and try again.
            </Text>
            {retryFailed && (
              <Text style={styles.retryFailedText}>
                Still no connection. Please check your wifi or mobile data.
              </Text>
            )}
            <TouchableOpacity
              style={[styles.retryButton, checking && styles.retryButtonDisabled]}
              onPress={handleRetry}
              activeOpacity={0.8}
              disabled={checking}
            >
              {checking ? (
                <ActivityIndicator size="small" color={colors.accentText} />
              ) : (
                <>
                  <ArrowClockwise size={18} color={colors.accentText} />
                  <Text style={styles.retryText}>Retry</Text>
                </>
              )}
            </TouchableOpacity>
          </View>
        </View>
      )}
    </NetworkContext.Provider>
  );
}

const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    overlay: {
      ...StyleSheet.absoluteFillObject,
      backgroundColor: colors.overlay,
      justifyContent: 'center',
      alignItems: 'center',
      zIndex: 9999,
    },
    card: {
      backgroundColor: colors.card,
      borderRadius: BorderRadius.xl,
      padding: Spacing.xl,
      marginHorizontal: Spacing.xl,
      alignItems: 'center',
      width: '85%',
      maxWidth: 340,
    },
    iconCircle: {
      width: ms(72, 0.3),
      height: ms(72, 0.3),
      borderRadius: ms(36, 0.3),
      backgroundColor: colors.redDim,
      alignItems: 'center',
      justifyContent: 'center',
      marginBottom: Spacing.lg,
    },
    title: {
      ...Typography.h2,
      color: colors.primaryText,
      textAlign: 'center',
      marginBottom: Spacing.sm,
    },
    message: {
      ...Typography.body,
      color: colors.secondaryText,
      textAlign: 'center',
      lineHeight: ms(22, 0.3),
      marginBottom: Spacing.md,
    },
    retryFailedText: {
      ...Typography.bodySmall,
      color: colors.destructiveRed,
      textAlign: 'center',
      marginBottom: Spacing.md,
    },
    retryButton: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: Spacing.sm,
      backgroundColor: colors.accent,
      borderRadius: BorderRadius.md,
      paddingVertical: Spacing.smd,
      paddingHorizontal: Spacing.xl,
      minWidth: 140,
      height: 48,
    },
    retryButtonDisabled: {
      opacity: 0.7,
    },
    retryText: {
      ...Typography.button,
      color: colors.accentText,
    },
  });
