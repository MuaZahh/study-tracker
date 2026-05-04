import { Dimensions, Platform, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Spacing } from '@/src/constants/theme';

const DEFAULT_ANDROID_BOTTOM_FALLBACK = Spacing.xl;

export function useBottomObstructionInset(
  minAndroidInset: number = DEFAULT_ANDROID_BOTTOM_FALLBACK,
): number {
  const insets = useSafeAreaInsets();
  const { height: windowHeight } = useWindowDimensions();

  if (Platform.OS !== 'android') {
    return insets.bottom;
  }

  const screenHeight = Dimensions.get('screen').height;
  const systemHeightDelta = Math.max(0, screenHeight - windowHeight);
  const inferredBottomInset = Math.max(0, systemHeightDelta - insets.top);

  if (insets.bottom > 0) {
    return Math.max(insets.bottom, inferredBottomInset);
  }

  // Older Android devices with 3-button nav can report a zero bottom inset
  // while still drawing the app edge-to-edge behind the system bar.
  return Math.max(inferredBottomInset, minAndroidInset);
}
