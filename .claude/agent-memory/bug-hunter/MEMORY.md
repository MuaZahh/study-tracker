# Bug Hunter Memory - Study Tracker App

## Project Structure
- React Native Expo app with TypeScript
- Located at: `/Users/zaheemnazoordeen/study-tracker/study-tracker-app`
- Uses: react-native, expo-router, react-native-svg, react-native-async-storage
- Theme system: Custom ThemeContext with colors/fonts
- Home screen uses vertical scroll: Greeting -> CalendarStrip -> Weekly Analytics -> Revisions -> AI Insights

## Common Bug Patterns Found

### Supabase Schema/Code Drift
- **Missing column migrations**: TypeScript types and service code can reference columns with no migration. Found: `distractors`, `front_image_url`, `back_image_url` on flashcards table had no migration until 20260413 fix.
- **Rule**: When adding fields to TypeScript interfaces, always verify a corresponding migration exists.
- **Stale comments**: Comments in supabaseService.ts claimed flashcards had no `user_id` column, but the schema clearly defines one.

### Data Transfer / Export-Import
- **Missing fields in ExportFlashcard**: When new columns are added to Flashcard DB type, ExportFlashcard interface + export map + import map must ALL be updated. `front_image_url`/`back_image_url` were missing from export/import (fixed 2026-04-13).
- **Rule**: Any new Flashcard column -> check dataTransferService.ts ExportFlashcard type + export map + import map.

### Type Safety in Bulk Updates
- **Widened types in service functions**: `updateFlashcardsBulk` had `confidence: number` instead of `Flashcard['confidence']` (0|1|2). Always use source-of-truth type from database.ts. Fixed 2026-04-13.

### SVG Rendering Issues
- **String vs Number Props**: SVG stroke properties (strokeDasharray, strokeDashoffset) must be numbers, not strings. Template literals cause rendering failures.
- **Transform Attributes Format**: SVG Path `translate` and `scale` attributes must use array format [x, y], not string templates like `"${x}, ${y}"`. String templates are treated as invalid transform strings by react-native-svg.
- **ViewBox Coordinate Mismatch**: SVG paths must have coordinates within the declared viewBox. Out-of-bounds coordinates render off-screen.

### Style Array Patterns
- **Conditional Spread Anti-pattern**: Using `condition && { style }` in style arrays can cause false values in array. Use `...(condition ? [{ style }] : [])` instead.
- **React Native Style Arrays**: Must spread arrays or use ternary operator, not logical AND operators.

### FlatList Patterns
- **Pagination Page Clamping**: When calculating page from scroll offset, clamp result to valid range to prevent invalid indices.
- **PageWidth Calculation**: Must account for container padding in calculation (screenWidth - 2*paddingHorizontal).

## App Architecture Notes
- Home screen uses optimized data loading with caching (dataCache module)
- Theme switching via ThemeContext provider
- Subject/Chapter/StudySession data from Supabase
- Tab routing structure: (home) at index 0, (subjects) at index 1, (timer) at index 2, settings at index 3
  - When adding routes to tab navigation, must update hardcoded route name arrays in TabBar

### Hook Declaration Order (TDZ Bugs)
- **const/let Temporal Dead Zone**: Variables declared with const/let cannot be accessed before their declaration in the function body. When hooks like `useFocusEffect` reference state variables in their dependency arrays, those variables MUST be declared earlier in the component body. This caused a critical bug in home/index.tsx where `currentPage` was used in `useFocusEffect` deps before its `useState` declaration.
- **Rule**: All state/ref declarations used by early hooks must be hoisted to before those hooks.

### Theme Color Contrast
- **accentText on card2 backgrounds**: `colors.accentText` is designed for use ON `colors.accent` backgrounds (e.g. white text on blue). Using it on `card2` (light gray) backgrounds makes icons invisible in light themes. Use `colors.accent` for icon colors on neutral backgrounds.

### Modal Lifecycle Race Conditions
- **Parent closing modal before async work completes**: When a modal's `onSubmit` callback triggers parent state that unmounts the modal (e.g. `setShowModal(false)`), any async continuation inside the modal (image uploads, secondary DB updates) is abandoned. Fixed in AddFlashcardModal 2026-04-13.
- **Pattern**: `onSubmit` = DB create/update only (returns data). `onSaved` = parent state update with final data (including images). `onClose` = modal dismissal. Modal calls `onSaved` then `handleClose` after all work done.

### AI Service Patterns
- **Missing HTTP status handlers**: Edge functions may return status codes (e.g. 429 rate limit) that the client aiService doesn't explicitly handle, causing expected errors to be reported to Sentry as unexpected failures.
- **Client-side response validation**: Always validate response shapes at the client boundary even when the server validates -- defense-in-depth against malformed/tampered responses.
- **useCallback dependency arrays**: When callbacks reference props like `onClose`, those props MUST be in the dependency array. Linters may not always catch this in nested `useCallback(useDebouncePress(...))` patterns.

### Study Mode State Management
- **Deck ref vs allCards divergence**: `deckRef.current` can be filtered (e.g. weak-only after review), so restart/reshuffle operations must use `allCards` state (the full original set) to avoid permanently losing cards.
- **Grade data loss on restart**: When resetting `gradesRef.current = []`, any unsaved grades are lost. Always fire-and-forget save before clearing.
- **UI toggle without effect**: Options sheet toggles (like shuffle) can be purely cosmetic if the state change doesn't trigger actual deck reordering. Always trace toggle state to its consumer.

## Tab Navigation Pattern
- When array indices change due to new routes, performance timing labels and resetStackToRoot indices must track actual state.routes array positions
- Always map tabIndex to actual state.routes[tabIndex].name to avoid index mismatch bugs
