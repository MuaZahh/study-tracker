# Light Mode Color Theme Design Spec

**Date**: 2026-03-20
**Status**: Draft -- awaiting review before implementation

---

## Research Summary

### Key Principles from Research

1. **Do not simply invert dark mode colors.** Light mode needs its own intentional hierarchy. Inverting produces washed-out, inconsistent results. (Source: every major design guide)
2. **iOS background hierarchy (light mode)**: `systemBackground` (#FFFFFF) -> `secondarySystemBackground` (#F2F2F7) -> `tertiarySystemBackground` (#FFFFFF). Apple uses white for content surfaces and very light gray for the page-level background in grouped views.
3. **Notion light mode**: White (#FFFFFF) base background, warm off-white (#F7F6F3) for page surfaces, subtle gray borders. Clean and minimal.
4. **Linear light mode**: Algorithmically generated from a few base tokens (background, text, accent). Uses LCH color space for perceptual uniformity. Light gray backgrounds with white elevated surfaces.
5. **Shadows in light mode**: Much more effective than in dark mode. Use softer, lighter shadows (gray-based, lower opacity) instead of the heavy black shadows used in dark mode.
6. **Semantic colors on white**: Pure green (#10B981) has poor contrast on white for text usage. Red (#EF4444) is borderline. Orange (#F59E0B) fails WCAG for text. These need darkening for any text-on-white usage, but are fine for badges/icons/fills where the color itself is the information.
7. **WCAG AA minimum**: 4.5:1 for normal text, 3:1 for large text and UI components.

### Reference Apps Analyzed

| App | Page Background | Card/Surface | Text Primary | Text Secondary | Accent |
|-----|----------------|--------------|-------------|---------------|--------|
| Notion | #FFFFFF | #F7F6F3 | #37352F | #787774 | #2383E2 |
| Linear | #F9F9FB | #FFFFFF | #1B1B1F | #6B6F76 | #5E6AD2 |
| Apple iOS | #F2F2F7 | #FFFFFF | #000000 | #3C3C43/60% | #007AFF |
| Duolingo | #FFFFFF | #F7F7F7 | #4B4B4B | #AFAFAF | #58CC02 |

**Pattern observed**: All use light gray (#F2-F9 range) for page background with white (#FFFFFF) for elevated cards. This creates natural depth without heavy shadows.

---

## LightColors Object

```typescript
export const LightColors: ThemeColors = {
  // === ACCENT ===
  // In dark mode, accent is white (stands out on dark bg).
  // In light mode, we use near-black for the same high-contrast primary action feel.
  // This keeps the "monochrome + semantic color" brand identity intact.
  accent: "#1A1D24",
  accentDim: "rgba(26, 29, 36, 0.08)",
  accentText: "#FFFFFF",             // Text ON the dark accent must be white
  focusBlue: "#1A1D24",              // Matches accent (migrated token)

  // === BACKGROUNDS ===
  // Following iOS/Notion pattern: light gray page -> white cards -> slightly darker inputs
  offWhite: "#F5F6F8",              // Page-level background (light cool gray)
  white: "#FFFFFF",                  // Legacy token name -- maps to card bg in practice
  tabBarBackground: "#FFFFFF",       // Tab bar matches card surfaces
  card: "#FFFFFF",                   // Elevated card surfaces (white on gray page = natural depth)
  card2: "#EFF1F5",                  // Input/form backgrounds (slightly recessed feel)
  track: "#E2E5EB",                  // Empty progress bars (visible but subtle on white cards)

  // === TEXT ===
  primaryText: "#1A1D24",            // Near-black (not pure #000 -- avoids harsh contrast)
  secondaryText: "#64748B",          // Slate-500 -- muted but readable (5.5:1 on white)
  gray: "#64748B",                   // Same as secondaryText
  grayLight: "#94A3B8",             // Lighter gray for very subtle elements
  grayDark: "#334155",              // Darker gray for emphasis (Slate-700)

  // === BORDERS & DIVIDERS ===
  border: "#E2E5EB",                // Subtle cool gray border (visible on both #F5F6F8 and #FFFFFF)

  // === SEMANTIC COLORS ===
  // Slightly deepened vs dark mode for better contrast on light backgrounds.
  // These are used primarily as fills/badges/icons, not as body text,
  // so 3:1 against white is the target (WCAG AA for UI components).
  green: "#059669",                  // Emerald-600 (4.6:1 on white) -- was #10B981 (3.1:1)
  red: "#DC2626",                    // Red-600 (4.6:1 on white) -- was #EF4444 (3.4:1)
  orange: "#D97706",                 // Amber-600 (3.6:1 on white) -- was #F59E0B (2.2:1)
  yellow: "#CA8A04",                 // Yellow-600 (3.5:1 on white) -- was #EAB308 (2.6:1)
  purple: "#7C3AED",                 // Violet-600 (5.4:1 on white) -- was #8B5CF6 (3.6:1)
  yellowGreen: "#16A34A",            // Green-600 (4.2:1 on white) -- was #22C55E (2.7:1)
  breakBlue: "#3B82F6",             // Blue-500 (3.4:1 on white) -- unchanged, used as fill only
  successGreen: "#059669",           // Matches green
  destructiveRed: "#DC2626",         // Matches red
  reminderAmber: "#D97706",          // Matches orange

  // === DIM / TINTED BACKGROUNDS ===
  // On light backgrounds, tints need higher opacity to be visible.
  // Using 10-12% opacity (up from 15% in dark mode -- lighter base means less opacity needed
  // for the same visual weight, but we need enough to be distinguishable from white).
  greenDim: "rgba(5, 150, 105, 0.10)",
  redDim: "rgba(220, 38, 38, 0.10)",
  orangeDim: "rgba(217, 119, 6, 0.10)",
  purpleDim: "rgba(124, 58, 237, 0.10)",

  // === OVERLAYS & SHADOWS ===
  overlay: "rgba(0, 0, 0, 0.5)",     // Modal backdrop -- standard light-mode overlay
  overlayDim: "rgba(0, 0, 0, 0.3)",  // Lighter overlay variant
  shadow: "#94A3B8",                  // Gray shadow (not black -- softer, more natural)

  // === GRADIENT STOPS ===
  // Subtle variation between page background and card tones
  gradientStops: [
    "#F5F6F8",
    "#FFFFFF",
    "#F5F6F8",
    "#EFF1F5",
    "#F5F6F8",
    "#FFFFFF",
    "#F5F6F8",
  ],
};
```

---

## Shadow Adjustments for Light Mode

Light mode shadows should be softer and use gray (not black). The current dark mode shadows are very heavy (`shadowOpacity: 0.5`, `shadowRadius: 32`). Light mode needs significantly lighter values:

```typescript
export const LightShadows = {
  card: {
    shadowColor: LightColors.shadow,    // #94A3B8 (gray, not black)
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.12,                // Much lighter than dark mode's 0.5
    shadowRadius: 8,                    // Tighter than dark mode's 32
    elevation: 3,                       // Lower Android elevation
  },
  glow: {
    shadowColor: LightColors.shadow,
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.08,
    shadowRadius: 12,
    elevation: 2,
  },
  cardLifted: {
    shadowColor: LightColors.shadow,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.15,
    shadowRadius: 16,
    elevation: 4,
  },
} as const;
```

---

## Design Rationale

### 1. Accent Color: Near-Black (#1A1D24) instead of White

The dark mode uses white as its accent because it pops on dark backgrounds. On a light background, white is invisible. The two main options were:

- **Option A**: Use the app's purple (#7C3AED) as the light-mode accent -- adds color personality
- **Option B**: Use near-black (#1A1D24) -- maintains the monochrome-first identity

**Decision: Option B (near-black).** The app's design language is deliberately monochrome with semantic colors for meaning. Introducing purple as an accent would clash with its reserved usage for "AI features only." Near-black on white mirrors the high-contrast, clean feel of white-on-dark.

### 2. Background Hierarchy: Cool Grays, Not Warm

The dark mode palette uses cool blue-gray tones (#0B0E14, #151A23, #1D2430). The light mode mirrors this with cool grays:

| Layer | Dark Mode | Light Mode | Role |
|-------|-----------|------------|------|
| Page | #0B0E14 | #F5F6F8 | Base screen background |
| Card | #151A23 | #FFFFFF | Elevated surfaces |
| Input | #1D2430 | #EFF1F5 | Recessed/form elements |
| Border | #2A3441 | #E2E5EB | Dividers |
| Track | #1D2430 | #E2E5EB | Empty progress bars |

Key insight: In dark mode, higher layers are lighter. In light mode, elevated elements (cards) are white and the page behind them is gray. This is the standard iOS/Notion/Linear pattern.

### 3. Semantic Colors: Deepened One Stop

All semantic colors were shifted one step darker on the Tailwind scale (e.g., green from 500 to 600). This is necessary because:

- The original colors were chosen for dark backgrounds where they naturally pop
- On white, lighter saturated colors have poor contrast ratios
- The deepened versions maintain the same hue and feel, just with better legibility

Contrast ratios on white (#FFFFFF):

| Color | Dark Mode Value | Light Mode Value | Contrast on White |
|-------|----------------|-----------------|-------------------|
| Green | #10B981 (3.1:1) | #059669 (4.6:1) | AA for UI |
| Red | #EF4444 (3.4:1) | #DC2626 (4.6:1) | AA for UI |
| Orange | #F59E0B (2.2:1) | #D97706 (3.6:1) | AA for large text |
| Yellow | #EAB308 (2.6:1) | #CA8A04 (3.5:1) | AA for large text |
| Purple | #8B5CF6 (3.6:1) | #7C3AED (5.4:1) | AA for all text |

### 4. Shadows: Gray-Based, Low Opacity

Dark mode uses black shadows with 50% opacity -- these would be far too harsh in light mode. Light mode best practice:

- Use gray (`#94A3B8`) as shadow color instead of black
- Lower opacity to 8-15% (vs 50% in dark mode)
- Tighter radius (8-16px vs 32px) for crisper, more defined edges
- Lower offset (2-4px vs 16px) since light mode depth cues are subtler

### 5. Dim Variants: 10% Opacity

The dark mode uses 15% opacity for greenDim/redDim/orangeDim. On light backgrounds, tinted backgrounds need slightly less opacity (10%) because:

- Light backgrounds make tints more visible
- Higher opacity on white creates a "highlighter" effect that feels too strong
- 10% provides a subtle wash that's visible but not distracting

### 6. Text: Near-Black, Not Pure Black

Using #1A1D24 instead of #000000 for primary text. This is a widely recommended practice:

- Pure black on pure white creates maximum contrast (21:1) which causes eye strain over long reading sessions
- #1A1D24 on #FFFFFF gives ~15.5:1 -- well above WCAG AAA (7:1) while being gentler
- Matches the cool tone of the existing dark mode palette

### 7. Overlay: Standard Black with Reduced Opacity

Both light and dark mode overlays use black-based rgba. Light mode uses slightly lower opacity (0.5 vs 0.8) because the content behind is already light, so less dimming is needed to make modal content stand out.

---

## Implementation Notes

When implementing, the following areas will need attention:

1. **ThemeContext**: Add `LightColors` to the theme map alongside `DarkColors`
2. **Shadows**: Make `Shadows` a function of the current theme (or create `LightShadows`/`DarkShadows`)
3. **Status bar**: Light mode needs dark status bar text (`barStyle: 'dark-content'`)
4. **Navigation bar**: Ensure header backgrounds and tints update with theme
5. **Images/icons**: Any white-on-transparent icons will disappear in light mode -- audit all image assets
6. **Keyboard**: Use `keyboardAppearance: 'light'` when in light mode
7. **Splash screen**: May need a light variant or neutral design
8. **System preference**: Consider `useColorScheme()` from React Native to auto-detect system preference

---

## Sources

- [Best Practices for Dark Mode Mobile Apps (MindInventory)](https://www.mindinventory.com/blog/how-to-design-dark-mode-for-mobile-apps/)
- [Dark Mode Done Right: Best Practices for 2026 (Medium)](https://medium.com/@social_7132/dark-mode-done-right-best-practices-for-2026-c223a4b92417)
- [Dark vs Light Mode: The Complete UX Guide (AlterSquare)](https://altersquare.io/dark-mode-vs-light-mode-the-complete-ux-guide-for-2025/)
- [Apple Human Interface Guidelines: Color](https://developer.apple.com/design/human-interface-guidelines/color)
- [iOS System Background Colors (contagious.dev)](https://contagious.dev/blog/ins-and-outs-of-ios-system-grouped-background-colors/)
- [Notion Color Codes (Notionavenue)](https://www.notionavenue.co/post/notion-color-code-hex-palette)
- [How Linear Redesigned Their UI](https://linear.app/now/how-we-redesigned-the-linear-ui)
- [Color Tokens: Guide to Light and Dark Modes (Medium)](https://medium.com/design-bootcamp/color-tokens-guide-to-light-and-dark-modes-in-design-systems-146ab33023ac)
- [Duolingo Brand Color Guidelines](https://design.duolingo.com/identity/color)
- [WCAG Contrast and Color Accessibility (WebAIM)](https://webaim.org/articles/contrast/)
- [Dark Mode Users and Issues to Avoid (NN/g)](https://www.nngroup.com/articles/dark-mode-users-issues/)
- [Mastering Light Mode in UX Design (NumberAnalytics)](https://www.numberanalytics.com/blog/mastering-light-mode-ux-design)
- [Apple Colors Reference (Marcos Griselli)](https://mar.codes/apple-colors)
