# Smart Subscription Upsell Design Spec

## Overview
Show Recall+ subscription prompts at high-value moments — never at sign up. Multiple triggers based on engagement, each shown at most once. Anti-pushy: always dismissable, never blocking.

## Recall+ pricing
- $1.99/month or $14.99/year
- Benefits: Unlimited AI flashcards, Unlimited AI insights, Cross-subject analysis, Premium themes

## Trigger 1: Credit Exhaustion (enhance existing)

**When**: User tries to generate flashcards or insights with 0 credits.
**Current**: "Get Recall+" text link.
**Enhanced**: Inline card within the modal/screen:
- Purple-tinted card (purpleDim bg)
- Sparkle icon + "Unlock unlimited AI"
- 2 bullet points: "Unlimited flashcard generation" + "Unlimited AI insights"
- "Try Recall+" button (purple bg, full width)
- Replaces the current plain text link

## Trigger 2: 7-Day Milestone Modal (new)

**When**: User has opened the app on 7 unique calendar days (not consecutive).
**Where**: Home screen, on mount.
**What**: Bottom sheet modal (`RecallPlusModal` component).
**Content**: 
- "You've been studying for a week!" heading
- User stats: subjects count, flashcards created, hours studied
- Recall+ benefits list
- Subscribe buttons + "Maybe Later"
**Tracking**: `upsell_7day_shown` in AsyncStorage. Once shown, never again.
**Counting days**: Increment `app_open_days` in AsyncStorage on each unique calendar day.

## Trigger 3: 10th Study Session Banner (new)

**When**: User completes their 10th flashcard/learn/match study session.
**Where**: StudySummary screen, banner at top.
**What**: Small purple-tinted card:
- "Power up your study sessions"
- "Unlimited AI flashcards with Recall+"
- "Learn More" link → navigates to credits screen
**Tracking**: `study_sessions_completed` counter in AsyncStorage. Show banner once at count >= 10, set `upsell_10session_shown = true`.

## Trigger 4: Home Screen Soft Banner (new)

**When**: User has 14+ unique app open days AND is not Pro.
**Where**: Home screen, between Weekly Analytics and AI Insights card.
**What**: Subtle card:
- purpleDim background, rounded
- Sparkle icon + "Unlock unlimited AI with Recall+" text
- X dismiss button (top right)
- Tap card → navigates to credits screen
**Dismissal**: Sets `upsell_banner_dismissed_at` timestamp in AsyncStorage. Don't show again for 30 days after dismissal.

## Trigger 5: RecallPlusModal (shared component)

### `src/components/common/RecallPlusModal.tsx`
Reusable bottom sheet modal used by trigger #2 and any future triggers.

**Layout**:
- BottomSheet component
- Sparkle icon (56px, purple, fill)
- "Recall+" title (h2)
- Benefits list: 4 rows with green CheckCircle + benefit text
- Pricing: "$1.99/mo or $14.99/yr"
- "Subscribe Monthly" button (purple bg, full width, BorderRadius.full)
- "Subscribe Yearly — Save 37%" button (outlined, purple border)
- "Maybe Later" text link (secondaryText, centered)

**Props**: `visible: boolean`, `onClose: () => void`, `onSubscribe: (plan: 'monthly' | 'yearly') => void`

## Implementation

### `src/lib/useUpsellTriggers.ts`
Hook that manages all trigger states:
```typescript
interface UpsellTriggers {
  shouldShowMilestoneModal: boolean;
  shouldShowStudySummaryBanner: boolean;
  shouldShowHomeBanner: boolean;
  dismissMilestoneModal: () => void;
  dismissStudySummaryBanner: () => void;
  dismissHomeBanner: () => void;
  recordAppOpen: () => void;
  recordStudySessionComplete: () => void;
}
```

Uses AsyncStorage for persistence:
- `upsell_app_open_days: string[]` (array of YYYY-MM-DD dates)
- `upsell_7day_shown: boolean`
- `upsell_10session_shown: boolean`
- `upsell_study_sessions: number`
- `upsell_banner_dismissed_at: string | null`

### `src/components/home/RecallPlusBanner.tsx`
The dismissable home screen banner card.

### Anti-patterns
- Never show at sign up or during onboarding
- Max 1 upsell per session (hook tracks `shownThisSession`)
- Always provide clear dismiss
- Never show to Pro subscribers (`isPro` check)
- Never block app functionality
