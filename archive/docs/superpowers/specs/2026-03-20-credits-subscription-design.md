# Recall+ Credits & Subscription System Design

**Date**: 2026-03-20
**Status**: Design spec
**Author**: AI-assisted

---

## 1. Overview

This spec unifies the existing credit-based AI feature gating with a new "Recall+" subscription tier. The goal is a clean two-tier model:

- **Free tier**: 5 AI credits per month (reset monthly), purchasable credit packs
- **Recall+ subscriber**: Unlimited AI usage, cross-subject insights, premium themes, no ads

The current system has separate tracking for free generations (`ai_generations` table count), purchased credits (`profiles.ai_credits`), and a one-time insights unlock (`profiles.has_insights`). This redesign collapses all of that into a single credit pool plus a subscription flag.

---

## 2. Tier Definitions

### 2.1 Free Tier (No Subscription)

| Aspect | Behavior |
|--------|----------|
| Monthly credits | 5 free credits, reset on 1st of each month |
| Credit consumption | 1 credit per AI flashcard generation (regardless of card count) |
| Credit consumption | 1 credit per AI insights generation |
| Purchased credits | Stack on top of monthly free credits, never reset |
| Cross-subject insights | Locked (single-subject only) |
| Themes | Light, Dark, System only |
| Ads | Shown (when ads are implemented) |

**When credits = 0:**
- "Generate with AI" button shows "No credits remaining" (disabled, opacity 0.4)
- AI Insights refresh shows "No credits remaining" (disabled)
- Both surfaces show a "Get Recall+" upsell button below

**Credit display format:**
- In GenerateFlashcardsModal: `"3 / 5 credits remaining this month"` (or `"3 credits remaining"` if purchased credits supplement)
- In AI Insights screen: same format near the generate/refresh button
- In Credits screen: large number hero + progress indicator

### 2.2 Recall+ Subscription

| Aspect | Behavior |
|--------|----------|
| Pricing | $3.99/month or $29.99/year |
| AI flashcard generation | Unlimited (no credit cost) |
| AI insights generation | Unlimited (no credit cost) |
| AI insights auto-generate | On boot when cache expired (>7 days or data changed) |
| Cross-subject analysis | Unlocked (replaces `has_insights` one-time purchase) |
| Premium themes | "Midnight Blue", "Forest", "Sunset Warm" |
| Ads | Hidden |
| Priority support | Email badge / faster response |

**When subscribed:**
- Credit counter replaced with "Unlimited" badge (sparkle icon) in generate modals
- No credit deduction on any AI generation
- AI insights auto-generate on boot via `useAIInsights` hook
- Premium themes visible in Customization screen
- `has_insights` implicitly true

---

## 3. Database Schema Changes

### 3.1 `profiles` Table Modifications

```sql
-- New columns
ALTER TABLE profiles ADD COLUMN is_pro BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE profiles ADD COLUMN pro_expires_at TIMESTAMPTZ;
ALTER TABLE profiles ADD COLUMN credits_reset_at TIMESTAMPTZ NOT NULL DEFAULT now();
ALTER TABLE profiles ADD COLUMN purchased_credits INTEGER NOT NULL DEFAULT 0;

-- Existing columns retained
-- ai_credits: INTEGER (repurposed as monthly free credits, resets to 5)
-- has_insights: BOOLEAN (kept for backward compat, but overridden by is_pro)
```

### 3.2 Column Semantics

| Column | Type | Description |
|--------|------|-------------|
| `is_pro` | `boolean` | Whether user has active Recall+ subscription |
| `pro_expires_at` | `timestamptz` | Subscription expiry (null if never subscribed) |
| `credits_reset_at` | `timestamptz` | Last time monthly credits were reset |
| `ai_credits` | `integer` | Monthly free credits (resets to 5 on 1st of month) |
| `purchased_credits` | `integer` | Purchased credits (never reset, decrements on use) |
| `has_insights` | `boolean` | Legacy; `is_pro` overrides this to `true` |

### 3.3 Credit Pool Logic

Total available credits = `ai_credits` + `purchased_credits`

On consumption:
1. Deduct from `ai_credits` first (use free credits before purchased)
2. When `ai_credits` reaches 0, deduct from `purchased_credits`
3. If both are 0, block generation (402 response)

On monthly reset:
1. Check `credits_reset_at` -- if the month has changed (current month != reset month)
2. Set `ai_credits = 5`
3. Set `credits_reset_at = now()`
4. `purchased_credits` remains untouched

### 3.4 Monthly Reset Migration

```sql
CREATE OR REPLACE FUNCTION reset_monthly_credits()
RETURNS void AS $$
BEGIN
  UPDATE profiles
  SET ai_credits = 5,
      credits_reset_at = now()
  WHERE date_trunc('month', credits_reset_at) < date_trunc('month', now());
END;
$$ LANGUAGE plpgsql;
```

This function can be called at the start of each Edge Function invocation for the requesting user, or via a Supabase cron job.

### 3.5 Remove `ai_generations` Table Dependency

The current system counts rows in `ai_generations` to determine free generation usage. With the new credit pool model:

- `ai_generations` table remains for audit/analytics purposes
- Free tier usage is tracked by `ai_credits` column (starts at 5, decrements)
- No more counting rows per month to determine remaining generations

---

## 4. Edge Function Changes

### 4.1 `generate-flashcards` Changes

**Current flow:**
1. Count `ai_generations` rows this month
2. If < 5: free generation
3. If >= 5: deduct 1 from `ai_credits`

**New flow:**
1. Fetch `is_pro`, `ai_credits`, `purchased_credits`, `credits_reset_at` from `profiles`
2. If `is_pro` and `pro_expires_at > now()`: skip credit check, proceed to generation
3. If `is_pro` but expired: set `is_pro = false`, fall through to credit check
4. Check monthly reset: if `date_trunc('month', credits_reset_at) < date_trunc('month', now())`, reset `ai_credits = 5` and update `credits_reset_at`
5. If `ai_credits > 0`: deduct 1 from `ai_credits` atomically
6. Else if `purchased_credits > 0`: deduct 1 from `purchased_credits` atomically
7. Else: return 402 "No credits remaining"

**Credit cost:** 1 credit per generation (unchanged for flashcards, simplified from variable)

**Refund on failure:** Same pattern -- refund to whichever pool was deducted from. Track `refund_target: 'monthly' | 'purchased'` in the handler.

### 4.2 `generate-ai-insights` Changes

**Current flow:**
1. Check for free weekly generation (via `credits_spent = 0` rows)
2. If no free this week: deduct 3 credits
3. Cache result for 7 days

**New flow:**
1. Fetch profile (same as flashcards)
2. If `is_pro`: skip credit check, generate
3. Monthly reset check (same as flashcards)
4. Cache hit check (same as current -- return cached if data hash matches)
5. If `ai_credits > 0`: deduct 1 from `ai_credits`
6. Else if `purchased_credits > 0`: deduct 1 from `purchased_credits`
7. Else: return 402
8. Cache result

**Credit cost:** 1 credit per generation (reduced from 3 -- simplified to match flashcards)

**Free weekly generation:** Removed. The 5 monthly credits cover both flashcards and insights. Users decide how to allocate their credits.

### 4.3 Atomic Deduction SQL Pattern

```sql
-- Prefer monthly credits first
UPDATE profiles
SET ai_credits = ai_credits - 1
WHERE id = $user_id AND ai_credits > 0
RETURNING ai_credits;

-- If no rows returned (ai_credits was 0), try purchased
UPDATE profiles
SET purchased_credits = purchased_credits - 1
WHERE id = $user_id AND purchased_credits > 0
RETURNING purchased_credits;
```

---

## 5. Client-Side Changes

### 5.1 `SubscriptionContext` Redesign

**New interface:**
```typescript
interface SubscriptionContextType {
  // Subscription status
  isPro: boolean;

  // Credit pool
  monthlyCredits: number;         // ai_credits (0-5, resets monthly)
  purchasedCredits: number;       // purchased_credits (never resets)
  totalCredits: number;           // monthlyCredits + purchasedCredits

  // Legacy compat
  hasInsights: boolean;           // is_pro || profiles.has_insights

  // Actions
  purchaseCredits: (pack: CreditPack) => Promise<void>;
  subscribe: (plan: 'monthly' | 'yearly') => Promise<void>;
  restorePurchases: () => Promise<void>;
  refreshCredits: () => Promise<void>;
}
```

**Removed:**
- `freeGenerationsUsed` / `freeGenerationsRemaining` (replaced by `monthlyCredits`)
- `purchaseInsights()` (replaced by `subscribe()`)
- `aiCredits` (replaced by `totalCredits`)

**New field:** `isPro` -- derived from `profiles.is_pro && pro_expires_at > now()`

### 5.2 `GenerateFlashcardsModal` Changes

```
IF isPro:
  - Show "Unlimited" badge with sparkle icon near Generate button
  - No credit check, generate button always enabled (if content provided)
  - limitText: "Recall+ -- Unlimited generations"

ELSE IF totalCredits > 0:
  - Show "X credits remaining" near Generate button
  - Generate button enabled when content provided
  - limitText: "X / 5 credits remaining this month" (or "X credits remaining" if only purchased)

ELSE (totalCredits === 0):
  - Generate button disabled (opacity 0.4)
  - Show "No credits remaining" text
  - Show "Get Recall+" button (purple, navigates to credits/subscription screen)
```

### 5.3 `useAIInsights` Hook Changes

```
IF isPro:
  - On mount: check cache, if expired/missing -> auto-generate (no manual trigger needed)
  - No credit display on screen
  - Cross-subject filtering available

ELSE IF totalCredits > 0:
  - On mount: check cache only
  - Manual generate button with "1 credit" cost indicator
  - Show "X credits remaining"
  - Cross-subject filtering locked (show Recall+ upsell)

ELSE (totalCredits === 0):
  - Cache only (if available)
  - Generate button disabled
  - Show "No credits -- Get Recall+" upsell
```

### 5.4 AI Insights Screen Changes

- If `isPro`: hide credit badge, show "Recall+" badge
- If not pro but has credits: show "1 credit" cost on refresh button
- If not pro and 0 credits: disable refresh, show upsell
- Cross-subject tab/filter: gated behind `isPro` (replaces `has_insights`)

### 5.5 Customization Screen Changes

Add a "Themes" section:
- Light, Dark, System: always available
- "Midnight Blue", "Forest", "Sunset Warm": show with lock icon if not pro, unlocked if pro
- Tapping a locked theme shows inline "Unlock with Recall+" prompt

---

## 6. Credits & Purchases Screen Redesign

**Route:** `/(tabs)/settings/credits` (rename screen title to "Recall+")

### 6.1 Layout Structure

```
SafeAreaView
  Header: "Recall+" (center), back button (left)

  ScrollView
    [1] Recall+ Subscription Banner (card)
        - Purple gradient border or purpleDim background
        - "Recall+" title with Sparkle icon
        - Benefit list (4 items with checkmarks):
          - Unlimited AI flashcard generation
          - Unlimited AI insights
          - Cross-subject analysis
          - Premium themes
        - Price text: "$3.99/mo or $29.99/yr"
        - Subscribe button (purple, full-width)
        - OR "Active" badge (green) if subscribed

    [2] Credit Balance Section
        - Section label: "YOUR CREDITS"
        - Large credit number (Typography.display or h1)
        - Progress bar: monthly credits used (0-5)
        - Text: "X / 5 free credits this month"
        - If purchased > 0: "Plus X purchased credits"
        - If is_pro: show "Unlimited" with sparkle, hide progress bar

    [3] Buy Credits Section
        - Section label: "BUY MORE CREDITS"
        - Two cards side by side:
          - 50 Credits -- $2.99 -- "Best for light use"
          - 100 Credits -- $4.99 -- "POPULAR" badge -- "Best value"
        - If is_pro: section hidden (no need to buy credits)

    [4] Footer
        - "Restore Purchases" link
        - "Terms of Service" and "Privacy Policy" links
```

### 6.2 Subscribed State

When `isPro`:
- Banner shows "Active until [date]" badge with green background
- Credit balance section shows "Unlimited" with sparkle
- Buy Credits section hidden
- "Manage Subscription" link replaces Subscribe button

### 6.3 Visual Design

- Banner card: `backgroundColor: colors.purpleDim`, `borderColor: colors.purple + '40'`, `borderWidth: 1`
- Benefit items: green checkmark icon (`colors.green`), `Typography.bodySmall` text
- Subscribe button: `backgroundColor: colors.purple`, `borderRadius: BorderRadius.full`
- Credit number: `Typography.display` (48px), `color: colors.primaryText`
- Progress bar: `colors.track` background, `colors.purple` fill, `borderRadius: BorderRadius.full`
- Pack cards: same styling as current (`colors.card` bg, purple border)

---

## 7. RevenueCat Integration Plan

RevenueCat remains disabled until production keys are available. The design accommodates this:

### 7.1 Product Configuration (Future)

| Product ID | Type | Price | Description |
|------------|------|-------|-------------|
| `recall_plus_monthly` | Auto-renewable subscription | $3.99/mo | Recall+ monthly |
| `recall_plus_yearly` | Auto-renewable subscription | $29.99/yr | Recall+ yearly |
| `ai_credits_50` | Consumable | $2.99 | 50 AI credits |
| `ai_credits_100` | Consumable | $4.99 | 100 AI credits |

**Removed products:**
- `unlock_insights` ($1.99 one-time) -- replaced by Recall+ subscription

### 7.2 Entitlement Mapping

| Entitlement | Source | Effect |
|-------------|--------|--------|
| `recall_plus` | `recall_plus_monthly` or `recall_plus_yearly` | `is_pro = true`, `pro_expires_at = expiry` |
| Credit packs | `ai_credits_50`, `ai_credits_100` | Increment `purchased_credits` |

### 7.3 Subscription Verification

Edge Functions verify subscription status from the `profiles` table (source of truth). The client syncs RevenueCat entitlements to Supabase on:
- App boot (in `SubscriptionProvider`)
- After purchase
- After restore

A webhook from RevenueCat to a Supabase Edge Function will handle:
- Subscription renewal (extend `pro_expires_at`)
- Subscription cancellation/expiry (set `is_pro = false` when expired)
- Grace period handling

---

## 8. Migration Plan

### 8.1 Database Migration

```sql
-- Step 1: Add new columns
ALTER TABLE profiles ADD COLUMN is_pro BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE profiles ADD COLUMN pro_expires_at TIMESTAMPTZ;
ALTER TABLE profiles ADD COLUMN credits_reset_at TIMESTAMPTZ NOT NULL DEFAULT now();
ALTER TABLE profiles ADD COLUMN purchased_credits INTEGER NOT NULL DEFAULT 0;

-- Step 2: Migrate existing purchased credits
-- Users who bought credits have ai_credits > 0 but may also have used free gens
-- Safest: treat all existing ai_credits as purchased credits
UPDATE profiles SET purchased_credits = ai_credits WHERE ai_credits > 0;

-- Step 3: Reset monthly credits for all users
UPDATE profiles SET ai_credits = 5;

-- Step 4: Migrate has_insights users
-- Users who purchased insights unlock get 1 month of Recall+ as a thank-you
UPDATE profiles
SET is_pro = true,
    pro_expires_at = now() + interval '30 days'
WHERE has_insights = true;
```

### 8.2 Rollout Phases

**Phase 1: Database + Edge Functions** (no client changes)
- Apply migration
- Deploy updated Edge Functions with dual credit pool + `is_pro` bypass
- Existing clients continue working (they read `ai_credits` which still works)

**Phase 2: Client Update**
- Ship new `SubscriptionContext` with `isPro`, `monthlyCredits`, `purchasedCredits`
- Ship redesigned Credits screen (now "Recall+")
- Update `GenerateFlashcardsModal` and `useAIInsights` for pro checks
- Update Customization screen with premium themes (locked)

**Phase 3: RevenueCat Activation** (after App Store listing)
- Configure RevenueCat products
- Enable `getRevenueCat()` in `SubscriptionContext`
- Set up RevenueCat webhook for subscription lifecycle
- Deploy webhook Edge Function

---

## 9. Premium Themes

### 9.1 Theme Definitions

| Theme | Key | Background | Card | Card2 | Accent |
|-------|-----|-----------|------|-------|--------|
| Midnight Blue | `midnight` | `#0A1628` | `#111D33` | `#18253D` | `#60A5FA` |
| Forest | `forest` | `#0A1410` | `#112018` | `#172B1F` | `#34D399` |
| Sunset Warm | `sunset` | `#1A0E0A` | `#251610` | `#2F1D16` | `#FB923C` |

These inherit the full `DarkColors` structure but override the key surface colors and accent. Text colors remain white/gray for readability. Each theme is a complete `ThemeColors` object.

### 9.2 Implementation

- Add to `ThemeMode` type: `'light' | 'dark' | 'system' | 'midnight' | 'forest' | 'sunset'`
- `ThemeContext` resolves premium themes to their color set
- Locked themes show a lock icon overlay in Customization screen
- Attempting to select a locked theme shows an inline Recall+ upsell toast

---

## 10. Pricing Rationale

| Plan | Price | Value Proposition |
|------|-------|-------------------|
| Monthly | $3.99/mo | Comparable to Quizlet Plus ($7.99/mo) but half the price; positioned as affordable for students |
| Yearly | $29.99/yr | ~$2.50/mo, 37% savings vs monthly; encourages long-term commitment |
| 50 credits | $2.99 | For users who want occasional AI use without commitment |
| 100 credits | $4.99 | Better per-credit value; "POPULAR" badge drives conversion |

The $3.99/mo price point is competitive for a study app targeting students (high school/university). The yearly plan at $29.99 provides a meaningful discount that justifies annual commitment.

---

## 11. Analytics Events

Track the following for conversion optimization:

| Event | Properties |
|-------|-----------|
| `credits_screen_viewed` | `is_pro`, `total_credits` |
| `subscribe_tapped` | `plan: 'monthly' | 'yearly'` |
| `subscribe_completed` | `plan`, `price` |
| `subscribe_cancelled` | `plan` |
| `credits_purchased` | `pack: '50' | '100'`, `price` |
| `generation_blocked_no_credits` | `feature: 'flashcards' | 'insights'` |
| `upsell_shown` | `location: 'flashcards_modal' | 'insights' | 'themes'` |
| `upsell_tapped` | `location` |

---

## 12. Edge Cases

1. **Subscription expires mid-session**: Edge Function checks `pro_expires_at` on every call. If expired, treats as free user. Client refreshes on next `refreshCredits()` call.

2. **Monthly reset during active session**: Edge Function handles reset inline before credit check. User sees updated balance on next `refreshCredits()`.

3. **Race condition on credit deduction**: Atomic `WHERE > 0` guards prevent negative balances. Two simultaneous calls might both succeed if credits > 1, which is acceptable.

4. **Existing `has_insights` purchasers**: Get 30 days of Recall+ as migration courtesy. After expiry, they retain basic insights but lose cross-subject analysis unless they subscribe.

5. **Offline usage**: Credit checks happen server-side in Edge Functions. If offline, generation fails with network error (existing behavior). No client-side credit enforcement needed.

6. **Credit refund for failed generation**: Track which pool (monthly vs purchased) was deducted. Refund to the same pool. If monthly credits were at 0 when deducted from purchased, refund to purchased.

---

## 13. Files to Modify

| File | Change |
|------|--------|
| `src/components/common/SubscriptionContext.tsx` | New interface with `isPro`, dual credit pools, `subscribe()` |
| `app/(tabs)/settings/credits.tsx` | Complete redesign per Section 6 |
| `src/components/subject/GenerateFlashcardsModal.tsx` | Pro check, credit display, upsell |
| `src/lib/useAIInsights.ts` | Auto-generate for pro, credit cost display |
| `app/(tabs)/(home)/ai-insights.tsx` | Pro badge, credit display, upsell |
| `supabase/functions/generate-flashcards/index.ts` | `is_pro` bypass, dual credit pool, monthly reset |
| `supabase/functions/generate-ai-insights/index.ts` | Same as flashcards; reduce cost to 1 credit |
| `src/constants/theme.ts` | Add 3 premium theme color sets |
| `src/components/common/ThemeContext.tsx` | Support premium `ThemeMode` values |
| `app/(tabs)/settings/customization.tsx` | Premium theme picker with lock icons |
| `src/types/database.ts` | Update `Profile` type with new columns |
| `CLAUDE.md` | Update Credits & Subscription section |

### New files:
| File | Purpose |
|------|---------|
| `supabase/functions/revenuecat-webhook/index.ts` | Handle subscription lifecycle events (Phase 3) |
| `supabase/migrations/YYYYMMDD_add_subscription_columns.sql` | Database migration |
