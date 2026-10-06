## Design Context

### Users
Secondary school and sixth-form students (ages 13-18) preparing for exams. They use Recall during study sessions — at a desk, on a bus, in a library. They need to feel organised and in control of their revision without being overwhelmed. The app is a personal study companion, not a classroom tool.

### Brand Personality
**Clean, focused, smart.** Recall is a precision tool — minimal but not cold, smart but not complex. It respects the student's time and attention. Every screen should feel like opening a well-organised notebook.

### Aesthetic Direction
- **Visual tone**: Dark-first, minimal, content-forward. White accent used sparingly for primary CTAs only. Purple reserved exclusively for AI features.
- **References**: Notion (clean workspace, content-focused, breathing room) + Forest (calm encouragement, gentle progress tracking, no pressure)
- **Anti-references**: No childish/cartoon elements (no mascots, no gamification badges, no stickers). No generic Material Design defaults. No corporate dashboards. No cluttered feature-heavy screens.
- **Theme**: Dark mode primary (`#0B0E14` base), light mode secondary (`#F5F6F8` base). Both themes use the same semantic color tokens.
- **Font**: Outfit — geometric sans-serif, modern, highly legible. Weights from Regular (400) to ExtraBold (800).

### Design Principles

1. **Outline over fill** — Badges, pills, chips, and metadata indicators use borders, not filled backgrounds. Filled backgrounds are reserved for primary CTAs and active states only.
2. **Quiet until needed** — UI elements start subtle (secondary text, outline style) and become prominent only on interaction or importance. Dim backgrounds (`redDim`, `purpleDim`, `greenDim`) for secondary emphasis.
3. **Cards contain, labels float** — Section titles sit above cards, not inside them. Cards are self-contained units of content with consistent `card` background and rounded corners.
4. **One accent, one meaning** — White/dark accent = primary action. Purple = AI only. Red = destructive only. Green = success/completion only. Never mix semantic meanings.
5. **Progressive disclosure** — Show essentials first, reveal detail on interaction. Bottom sheets for options, collapsed lists with "Show all", preview cards with "View All".
6. **Confidence through clarity** — Every screen should make the student feel "I know where I am and what to do next." Clear hierarchy, obvious CTAs, no ambiguity in labels or actions.

### Component Conventions
- **Disabled state**: `opacity: 0.4` only — never change background colour
- **Destructive actions**: Buttons use `red` bg + `primaryText`. Action sheets use `redDim` bg + `red` text + red icon
- **AI features**: `purple` bg + `#FFFFFF` text (always white, not theme `primaryText`). Chips use `purpleDim` bg + `purple` border
- **Inputs**: `card2` background + `BorderRadius.lg` + left icon in `secondaryText`
- **Sheets**: `card` background + `borderTopRadius: BorderRadius.xxl` + drag handle in `border` colour
- **Animations**: Custom easing `bezier(0.23, 1, 0.32, 1)`. Open = 350ms, dismiss = 200ms. No rubber-band scroll.
- **Icons**: Phosphor icons. `fill` = active, `regular` = passive, `duotone` = empty state, `bold` = navigation arrows

### Accessibility
- Minimum touch target: 44x44px
- All interactive elements have `activeOpacity={0.7}`
- `testID` convention: `screen-name.element-type.descriptor`
- Placeholder text uses `colors.secondaryText` for sufficient contrast
- Score colours follow universal thresholds: green >= 80%, orange 50-79%, red < 50%
