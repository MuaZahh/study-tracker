import { Platform } from 'react-native';

// All react-native-google-mobile-ads imports are lazy because the native module
// is only available in production builds (not Expo Go).
let mobileAdsModule: any = null;
let InterstitialAdClass: any = null;
let AdEventTypeEnum: any = null;
let TestIdsObj: any = null;
let nativeAdsAvailable = false;

try {
  const mod = require('react-native-google-mobile-ads');
  mobileAdsModule = mod.default;
  InterstitialAdClass = mod.InterstitialAd;
  AdEventTypeEnum = mod.AdEventType;
  TestIdsObj = mod.TestIds;
  nativeAdsAvailable = true;
} catch {
  console.log('[ads] native ads module not available (Expo Go)');
}

// TODO: Replace with real ad unit IDs from your AdMob account
const ANDROID_AD_UNIT_ID = 'ca-app-pub-7282683754614932/1064490294';
const IOS_AD_UNIT_ID = 'ca-app-pub-XXXXX/XXXXX';

const AD_UNIT_ID = nativeAdsAvailable ? TestIdsObj.INTERSTITIAL : '';
// const AD_UNIT_ID = __DEV__
//   ? TestIdsObj?.INTERSTITIAL
//   : Platform.OS === 'ios' ? IOS_AD_UNIT_ID : ANDROID_AD_UNIT_ID;

let interstitial: any = null;
let adLoaded = false;
let navigationCount = 0;
let initialized = false;

const AD_SHOW_TIMEOUT_MS = 30_000;

function createAndLoad() {
  if (!nativeAdsAvailable) return;

  if (interstitial) {
    interstitial.removeAllListeners();
  }

  adLoaded = false;
  interstitial = InterstitialAdClass.createForAdRequest(AD_UNIT_ID);

  interstitial.addAdEventListener(AdEventTypeEnum.LOADED, () => {
    adLoaded = true;
    console.log('[ads] interstitial loaded');
  });

  interstitial.addAdEventListener(AdEventTypeEnum.ERROR, (error: any) => {
    adLoaded = false;
    console.warn('[ads] interstitial error:', error);
  });

  interstitial.addAdEventListener(AdEventTypeEnum.CLOSED, () => {
    adLoaded = false;
    createAndLoad();
  });

  interstitial.load();
}

export async function initAds() {
  if (!nativeAdsAvailable || initialized) return;
  initialized = true;
  try {
    await mobileAdsModule().initialize();
    console.log('[ads] SDK initialized');
    createAndLoad();
  } catch (e) {
    console.warn('[ads] SDK init failed:', e);
  }
}

export function cleanupAds() {
  if (interstitial) {
    interstitial.removeAllListeners();
    interstitial = null;
  }
  adLoaded = false;
  initialized = false;
}

export function maybeShowAd(isAdFree: boolean): Promise<void> {
  if (!nativeAdsAvailable) return Promise.resolve();

  navigationCount++;
  console.log(`[ads] nav count: ${navigationCount}, adLoaded: ${adLoaded}, isAdFree: ${isAdFree}`);

  if (isAdFree || navigationCount % 5 !== 0 || !adLoaded || !interstitial) {
    return Promise.resolve();
  }

  console.log('[ads] showing interstitial');

  return new Promise<void>((resolve) => {
    let settled = false;

    const settle = () => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      unsubClose();
      unsubError();
    };

    const unsubClose = interstitial!.addAdEventListener(AdEventTypeEnum.CLOSED, () => {
      settle();
      resolve();
    });

    const unsubError = interstitial!.addAdEventListener(AdEventTypeEnum.ERROR, () => {
      settle();
      resolve();
    });

    const timer = setTimeout(() => {
      settle();
      resolve();
    }, AD_SHOW_TIMEOUT_MS);

    interstitial!.show().catch(() => {
      settle();
      resolve();
    });
  });
}
