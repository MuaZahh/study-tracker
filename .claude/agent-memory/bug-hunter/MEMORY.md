# Bug Hunter Memory - Study Tracker App

## Project Structure
- React Native Expo app with TypeScript
- Located at: `/Users/zaheemnazoordeen/study-tracker/study-tracker-app`
- Uses: react-native, expo-router, react-native-svg, react-native-async-storage
- Theme system: Custom ThemeContext with colors/fonts
- Home screen uses horizontal FlatList pager for revisions/analytics views

## Common Bug Patterns Found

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
- Two-page horizontal pager: Revisions (with header) | Weekly Analytics
- Tab routing structure: (home) at index 0, (subjects) at index 1, settings at index 2
  - When adding routes to tab navigation, must update hardcoded route name arrays in TabBar

### Hook Declaration Order (TDZ Bugs)
- **const/let Temporal Dead Zone**: Variables declared with const/let cannot be accessed before their declaration in the function body. When hooks like `useFocusEffect` reference state variables in their dependency arrays, those variables MUST be declared earlier in the component body. This caused a critical bug in home/index.tsx where `currentPage` was used in `useFocusEffect` deps before its `useState` declaration.
- **Rule**: All state/ref declarations used by early hooks must be hoisted to before those hooks.

### Theme Color Contrast
- **accentText on card2 backgrounds**: `colors.accentText` is designed for use ON `colors.accent` backgrounds (e.g. white text on blue). Using it on `card2` (light gray) backgrounds makes icons invisible in light themes. Use `colors.accent` for icon colors on neutral backgrounds.

## Tab Navigation Pattern
- When array indices change due to new routes, performance timing labels and resetStackToRoot indices must track actual state.routes array positions
- Always map tabIndex to actual state.routes[tabIndex].name to avoid index mismatch bugs
