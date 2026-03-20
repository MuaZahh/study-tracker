# Match Mode — Design Spec

## Goal
Add a timed grid matching game as the third study mode. Users match question tiles to answer tiles as fast as possible. Free for all users — no AI required.

## Overview
Match Mode presents a grid of tiles — half showing questions (card front), half showing answers (card back). Users tap two tiles to match a question to its answer. Timer counts UP from 0. Wrong matches add a 2-second penalty. Matched pairs disappear. Score is the total time. Personal bests are tracked locally.

## 1. Entry Point
- Study tab on subject detail page → "Match" mode card
- Currently shows "Coming soon" (disabled) — will be enabled
- Subtitle: "Match terms to answers — beat your best time"
- Enabled if subject has 3+ flashcards
- Navigates to `study-match` screen with `subjectId`

## 2. Screen Flow

### Pre-game Screen
- Clean centered layout
- "Ready to play?" heading
- "Match terms to their definitions" subtitle
- "Start game" primary CTA button (accent bg)
- X (close) button top-left to exit
- Game framing: uses "play" / "game" language, not "study"

### Game Screen
- Header: X (close) left, timer centered (bold, counting UP from 0.0s)
- Grid of tiles filling the screen below header
- Each tile: rounded card (card bg), text centered, sized to fit grid
- Tiles contain either a question (front) or answer (back), shuffled randomly

### Results Screen
- Large time display centered: "23.4s"
- Personal best comparison: "New record!" or "2.1s from your best"
- "Play again" primary CTA (accent bg)
- "Done" text link below

## 3. Grid Configuration

| Cards in Deck | Pairs Used | Grid Layout | Total Tiles |
|---------------|-----------|-------------|-------------|
| 3 | 3 | 2×3 | 6 |
| 4 | 4 | 2×4 | 8 |
| 5 | 5 | 2×5 | 10 |
| 6+ | 6 | 3×4 | 12 |

If deck has more than 6 cards, randomly select 6 for the round. Minimum 3 cards required.

## 4. Tile Interaction

### Two-tap matching:
1. Tap first tile → highlights with accent border + accentDim bg
2. Tap second tile → check if they're a matching pair
3. If match: both flash green (greenDim bg, 300ms), then fade out (opacity 0, pointerEvents none)
4. If no match: both flash red (redDim bg, 300ms), return to default, 2 seconds added to timer

### Tile States
| State | Background | Border | Duration |
|-------|-----------|--------|----------|
| Default | card | none | — |
| Selected (first tap) | accentDim | accent (2px) | Until second tap |
| Correct match | greenDim | green | 300ms then fade out |
| Wrong match | redDim | red | 300ms then default |
| Matched (gone) | — | — | opacity 0, disabled |

## 5. Timer
- Starts at 0.0 when game begins
- Counts UP continuously (setInterval at 100ms)
- Displays to one decimal place: "12.3s"
- Wrong match penalty: +2.0 seconds added instantly
- Stops when all pairs matched

## 6. Personal Best
- Stored in AsyncStorage per subject: key `match-best:{subjectId}`
- Value: best time in milliseconds
- Compared on results screen:
  - New record: "New record!" in green
  - Close: "1.2s from your best!"
  - Not close: shows "Best: 18.4s" below current time
- Updated automatically when beaten

## 7. Scoring
- No flashcard confidence updates — Match Mode is a speed game, not assessment
- No grades saved to database
- Only local personal best tracking

## 8. Navigation

### New Screens
- `app/(tabs)/(home)/study-match.tsx` — Match Mode screen
- `app/(tabs)/(subjects)/study-match.tsx` — Re-export for subjects tab

### Layout Registration
Add to both `app/(tabs)/(home)/_layout.tsx` and `app/(tabs)/(subjects)/_layout.tsx`:
```typescript
<Stack.Screen name="study-match" />
```

## 9. Files to Create/Modify

| Action | File | Purpose |
|--------|------|---------|
| Create | `src/lib/matchEngine.ts` | Grid generation, pair checking, scoring (pure functions) |
| Create | `src/components/study/MatchTile.tsx` | Single tile component with tap + animated state changes |
| Create | `app/(tabs)/(home)/study-match.tsx` | Match Mode screen (pre-game → game → results) |
| Create | `app/(tabs)/(subjects)/study-match.tsx` | Re-export for subjects tab |
| Modify | `app/(tabs)/(home)/_layout.tsx` | Register study-match screen |
| Modify | `app/(tabs)/(subjects)/_layout.tsx` | Register study-match screen |
| Modify | `src/components/study/StudyTab.tsx` | Enable Match card, remove "coming soon" |

## 10. Data Model
No database changes. Uses existing Flashcard type (front/back). Personal best stored in AsyncStorage.

### Match Engine Types
```typescript
interface MatchTile {
  id: string;
  cardId: string;
  text: string;
  type: 'front' | 'back';
}

interface MatchPair {
  cardId: string;
  front: string;
  back: string;
}

function generateGrid(cards: Flashcard[], maxPairs?: number): MatchTile[]
function checkMatch(tile1: MatchTile, tile2: MatchTile): boolean
function getPersonalBest(subjectId: string): Promise<number | null>
function savePersonalBest(subjectId: string, timeMs: number): Promise<void>
```

## 11. Design Tokens
- Tile background: `colors.card`
- Tile text: `colors.primaryText`, centered, Typography.body
- Selected state: `colors.accentDim` bg + `colors.accent` border
- Correct: `colors.greenDim` bg
- Wrong: `colors.redDim` bg
- Timer: Typography.h1, `colors.primaryText`
- Results time: Typography.display or h1
- Grid gap: Spacing.sm (8px)
- Tile border radius: BorderRadius.lg (16px)

## 12. Out of Scope (v1)
- Social features (challenge a friend, leaderboards)
- Chapter-specific match (always uses all subject cards)
- Sound effects
- Haptic feedback
- Complex animations beyond tile state changes
- Match Mode grading (doesn't affect flashcard confidence)
