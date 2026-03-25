import React, { createContext, useContext, useEffect, useMemo, useRef, useCallback } from 'react';
import { Text, StyleSheet, Platform } from 'react-native';
import NetInfo from '@react-native-community/netinfo';
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withTiming,
  Easing,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { WifiSlash } from 'phosphor-react-native';
import { useTheme } from './ThemeContext';
import { Typography, Spacing, ThemeColors } from '@/src/constants/theme';
import { ms } from '@/src/constants/responsive';

// ── Constants ────────────────────────────────────────────────────────────────

/** How often to poll connectivity as a fallback (ms). */
const POLL_INTERVAL_MS = 30_000;

/** Debounce before confirming disconnection via ping (ms). */
const DISCONNECT_DEBOUNCE_MS = 2_000;

/** Timeout for the reachability ping (ms). */
const PING_TIMEOUT_MS = 5_000;

/** Banner slide animation duration (ms). */
const BANNER_ANIM_DURATION = 300;

/** Height of the banner content area (excluding safe area inset). */
const BANNER_CONTENT_HEIGHT = 36;

// ── Context ──────────────────────────────────────────────────────────────────

interface NetworkContextValue {
  readonly isConnected: boolean;
}

const NetworkContext = createContext<NetworkContextValue>({ isConnected: true });

export const useNetwork = () => useContext(NetworkContext);

// ── Reachability ping ────────────────────────────────────────────────────────

/** Lightweight ping -- the only source of truth for connectivity. */
async function pingInternet(): Promise<boolean> {
  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), PING_TIMEOUT_MS);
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

// ── Provider ─────────────────────────────────────────────────────────────────

export function NetworkProvider({ children }: { children: React.ReactNode }) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const styles = useMemo(() => createStyles(colors), [colors]);

  // Track connectivity with a ref (avoids re-renders on every NetInfo event)
  // and a shared value to drive the banner animation.
  const connectedRef = useRef(true);
  const isConnectedShared = useSharedValue(1); // 1 = connected, 0 = disconnected
  const debounceTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pollTimer = useRef<ReturnType<typeof setInterval> | null>(null);

  // We still expose a React state for consumers that need to read isConnected.
  const [isConnected, setIsConnected] = React.useState(true);

  const markConnected = useCallback(() => {
    if (!connectedRef.current) {
      connectedRef.current = true;
      setIsConnected(true);
      isConnectedShared.value = withTiming(1, {
        duration: BANNER_ANIM_DURATION,
        easing: Easing.bezier(0.23, 1, 0.32, 1),
      });
    }
  }, [isConnectedShared]);

  const markDisconnected = useCallback(() => {
    if (connectedRef.current) {
      connectedRef.current = false;
      setIsConnected(false);
      isConnectedShared.value = withTiming(0, {
        duration: BANNER_ANIM_DURATION,
        easing: Easing.bezier(0.23, 1, 0.32, 1),
      });
    }
  }, [isConnectedShared]);

  // 1) NetInfo event listener -- fires on connectivity changes
  useEffect(() => {
    const unsubscribe = NetInfo.addEventListener((state) => {
      const netInfoSaysConnected = state.isConnected !== false;

      if (netInfoSaysConnected) {
        // NetInfo says connected -- trust it, dismiss banner immediately
        if (debounceTimer.current) clearTimeout(debounceTimer.current);
        markConnected();
      } else {
        // NetInfo says disconnected -- debounce + verify with a real ping
        if (debounceTimer.current) clearTimeout(debounceTimer.current);
        debounceTimer.current = setTimeout(async () => {
          const reachable = await pingInternet();
          if (reachable) {
            markConnected();
          } else {
            markDisconnected();
          }
        }, DISCONNECT_DEBOUNCE_MS);
      }
    });

    return () => {
      unsubscribe();
      if (debounceTimer.current) clearTimeout(debounceTimer.current);
    };
  }, [markConnected, markDisconnected]);

  // 2) Periodic reachability check every 30s (fallback for unreliable Android events)
  useEffect(() => {
    pollTimer.current = setInterval(async () => {
      const state = await NetInfo.fetch();
      const netInfoSaysConnected = state.isConnected !== false;

      if (!netInfoSaysConnected) {
        // NetInfo already says disconnected -- verify with ping
        const reachable = await pingInternet();
        if (reachable) {
          markConnected();
        } else {
          markDisconnected();
        }
      } else if (!connectedRef.current) {
        // NetInfo says connected but we think we're offline -- verify
        const reachable = await pingInternet();
        if (reachable) {
          markConnected();
        }
      }
    }, POLL_INTERVAL_MS);

    return () => {
      if (pollTimer.current) clearInterval(pollTimer.current);
    };
  }, [markConnected, markDisconnected]);

  // Banner total height includes safe area top inset
  const bannerTotalHeight = insets.top + BANNER_CONTENT_HEIGHT;

  const bannerAnimStyle = useAnimatedStyle(() => ({
    transform: [
      {
        translateY:
          isConnectedShared.value === 1
            ? -bannerTotalHeight
            : -bannerTotalHeight * isConnectedShared.value,
      },
    ],
    opacity: 1 - isConnectedShared.value,
  }));

  const value = useMemo(() => ({ isConnected }), [isConnected]);

  return (
    <NetworkContext.Provider value={value}>
      {children}
      <Animated.View
        style={[
          styles.banner,
          { paddingTop: insets.top, height: bannerTotalHeight },
          bannerAnimStyle,
        ]}
        pointerEvents="none"
      >
        {/* WifiSlash: always white on orange bg */}
        <WifiSlash size={ms(14, 0.3)} color="#FFFFFF" weight="bold" />
        <Text style={styles.bannerText}>No Internet Connection</Text>
      </Animated.View>
    </NetworkContext.Provider>
  );
}

// ── Styles ───────────────────────────────────────────────────────────────────

const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    banner: {
      position: 'absolute',
      top: 0,
      left: 0,
      right: 0,
      backgroundColor: colors.orange,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: Spacing.sm,
      zIndex: 9999,
    },
    bannerText: {
      ...Typography.caption,
      color: '#FFFFFF',
      letterSpacing: 0.3,
    },
  });
