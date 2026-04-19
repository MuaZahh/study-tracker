import { useCallback } from 'react';
import { NativeSyntheticEvent, NativeScrollEvent } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { useFAB } from '@/src/components/common/FABContext';

/**
 * Auto-hides the bottom tab bar when the user scrolls past 10px on any full-page
 * ScrollView/FlatList, and shows it again when near the top. Visibility resets on
 * screen blur so tabs always start with the bar visible.
 */
export function useHideTabBarOnScroll() {
  const { setTabBarHidden } = useFAB();

  useFocusEffect(
    useCallback(() => {
      return () => { setTabBarHidden(false); };
    }, [setTabBarHidden])
  );

  return useCallback((e: NativeSyntheticEvent<NativeScrollEvent>) => {
    setTabBarHidden(e.nativeEvent.contentOffset.y > 10);
  }, [setTabBarHidden]);
}
