# Subscriptions & Credits — Design Spec

## Overview

Add a credit-based system for AI flashcard generation and a one-time purchase to unlock advanced insights. No monthly subscriptions — students buy credit packs when they need more AI generations.

## Pricing

| Product | Type | Price | What you get |
|---------|------|-------|-------------|
| **Free tier** | — | $0 | 5 AI generations/month |
| **50 AI Credits** | Consumable IAP | $2.99 | 50 additional AI generations (never expire) |
| **100 AI Credits** | Consumable IAP | $4.99 | 100 additional AI generations (never expire) |
| **Unlock Insights** | Non-consumable IAP | $1.99 | Permanent access to advanced cross-subject insights |

## Architecture

### RevenueCat (Payment Provider)
- Handles App Store + Google Play billing via `react-native-purchases`
- Consumable products for credit packs
- Non-consumable product for insights unlock
- Server-side receipt validation
- Already had partial integration (was deleted, reinstating)

### Data Model

**Existing table change:**
```sql
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS ai_credits integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS has_insights boolean NOT NULL DEFAULT false;
```

The `is_ad_free` column is orphaned — remove it in the same migration.

### Generation Flow (Updated)

When user generates flashcards:
1. Edge Function checks free generations this month (existing `ai_generations` table)
2. If under 5 → use free generation (no credit deducted)
3. If over 5 → check `profiles.ai_credits`
4. If credits > 0 → deduct 1 credit, proceed
5. If credits = 0 → return 402 with "No credits remaining" message

### Credit Purchase Flow

1. User taps "Buy Credits" in settings or in the generation modal (when out of free generations)
2. RevenueCat presents the native App Store / Google Play purchase sheet
3. On successful purchase, RevenueCat webhook or client-side listener fires
4. App updates `profiles.ai_credits += 50` (or 100) via Supabase
5. UI updates immediately

### Insights Unlock Flow

1. InsightsTab shows a locked state with a preview + "Unlock Insights ($1.99)" button
2. On purchase, `profiles.has_insights` set to `true`
3. InsightsTab renders full content

## New Files

| File | Purpose |
|------|---------|
| `src/components/common/SubscriptionContext.tsx` | RevenueCat init, purchase functions, credit/insights state |
| `app/(tabs)/settings/credits.tsx` | Credits & purchases settings page |
| `supabase/migrations/20260317_add_credits_and_insights.sql` | Schema changes |

## Modified Files

| File | Change |
|------|--------|
| `supabase/functions/generate-flashcards/index.ts` | Check credits after free tier exhausted |
| `src/components/subject/GenerateFlashcardsModal.tsx` | Show "Buy Credits" CTA when out of free + credits |
| `src/components/subject/InsightsTab.tsx` | Gate behind `has_insights` with unlock UI |
| `app/(tabs)/settings/index.tsx` | Add "Credits & Purchases" row |
| `app/_layout.tsx` | Add SubscriptionProvider to provider stack |
| `src/types/database.ts` | Add `ai_credits`, `has_insights` to Profile |

## UI Design

### Credits Settings Page
- Current balance: "X AI credits remaining"
- Free generations: "X of 5 free this month"
- Buy buttons: two cards for 50 credits ($2.99) and 100 credits ($4.99)
- Insights unlock: card showing "Unlock Advanced Insights — $1.99" (or "Unlocked ✓")
- Restore purchases button at bottom

### Generation Modal (when out of credits)
- Replace disabled generate button with "Buy AI Credits" CTA
- Show "0 free generations remaining · 0 credits"

### Insights Tab (locked state)
- Blurred/dimmed preview of insights content
- Overlay: lock icon + "Unlock Advanced Insights" button + $1.99 price

## Out of Scope
- Monthly subscriptions
- Server-side webhook validation (use client-side for MVP)
- Refund handling
- Family sharing
