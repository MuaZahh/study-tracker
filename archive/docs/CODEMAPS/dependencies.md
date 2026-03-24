<!-- Updated: 2026-03-20 | Files scanned: 3 | Token estimate: ~475 -->
# Dependencies

## Core

| Package | Version | Purpose |
|---------|---------|---------|
| expo | ~54.0.33 | App framework |
| react-native | 0.81.5 | UI runtime |
| react | 19.x | Component model |
| typescript | ~5.9.2 | Type checking |
| expo-router | ~6.0 | File-based routing |

## Backend

| Package | Purpose |
|---------|---------|
| @supabase/supabase-js | Database, auth, RLS |

## UI & Animation

| Package | Purpose |
|---------|---------|
| react-native-reanimated ~4.1.1 | Animations (shared values, spring/timing, 3D flip) |
| react-native-svg | SVG rendering (donut charts, progress rings) |
| phosphor-react-native | Primary icon set (100+ icons) |
| @expo-google-fonts/outfit | Typography (5 weights) |
| expo-linear-gradient | Background gradients |
| @shopify/react-native-skia | Advanced graphics |
| reanimated-color-picker | Color selection UI |
| react-native-gesture-handler | Swipes, presses |
| expo-haptics | Haptic feedback |

## Monetization & Ads

| Package | Purpose |
|---------|---------|
| react-native-purchases | RevenueCat SDK -- currently DISABLED (`getRevenueCat()` returns null); re-enable with production keys after Play Store listing |
| react-native-google-mobile-ads | Banner/interstitial ads |

## Storage & Data

| Package | Purpose |
|---------|---------|
| @react-native-async-storage/async-storage | Local key-value (insight rotation, theme, auth cache) |
| expo-secure-store | Encrypted storage (auth sessions, personal bests) |
| expo-document-picker | CSV/file import |
| expo-file-system | File read for imports |
| expo-clipboard | Copy to clipboard |
| expo-sharing | Share exported data |

## Platform & Navigation

| Package | Purpose |
|---------|---------|
| react-native-safe-area-context | Notch/safe area handling |
| react-native-screens | Native screen performance |
| @react-native-community/datetimepicker | Date/time picker |
| @react-native-community/netinfo | Network connectivity |
| react-native-keyboard-controller | Keyboard-aware input handling |
| expo-web-browser | OAuth redirect handling |

## Media

| Package | Purpose |
|---------|---------|
| expo-av | Audio playback (timer chime) |

## External Services

| Service | Usage |
|---------|-------|
| Supabase (hosted) | Postgres DB, Auth (email + Google OAuth), Row-Level Security, Edge Functions |
| Claude Sonnet API (via generate-flashcards Edge Function) | AI flashcard generation with distractors (1 credit) |
| Claude Haiku API (via generate-ai-insights Edge Function) | AI study insights generation (3 credits, 7-day cache) |
| RevenueCat | In-app purchase management, ad-free entitlement (currently DISABLED -- returns null) |
| Google AdMob | Banner and interstitial ads |
| AsyncStorage | Local-only: insight rotation state, theme, auth session cache |
| SecureStorage | Encrypted: auth tokens, match personal bests |

## Edge Functions (Supabase Deno)

| Function | Model | Cost | Cache | Deploy |
|----------|-------|------|-------|--------|
| `generate-flashcards` | Claude Sonnet | 1 credit (5 free/month) | None | `npx supabase functions deploy generate-flashcards --no-verify-jwt` |
| `generate-ai-insights` | Claude Haiku | 3 credits (1 free/week) | 7 days (SHA-256 hash) | `npx supabase functions deploy generate-ai-insights --no-verify-jwt` |
