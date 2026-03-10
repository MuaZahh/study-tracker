---
description: Defines which AI model handles which part of the codebase
---

# Model Role Assignments

This project uses **two AI models** with distinct responsibilities. Read this file at the start of every conversation to understand your role.

## Claude (Backend)

You handle **all backend, data, and business logic** work:

- **Supabase services** (`src/services/supabaseService.ts`, `src/services/dataTransferService.ts`)
- **Database types** (`src/types/database.ts`)
- **SQL migrations** (`supabase-migration.sql`, `supabase-add-theme.sql`)
- **Supabase client & auth** (`src/lib/supabase.ts`)
- **Data caching logic** (`src/lib/dataCache.ts`)
- **Business logic** inside components (e.g., data computation, state management, API calls)
- **Context providers** (`AuthContext.tsx`, `SubjectsContext.tsx`)

**Do NOT** modify styling, layout, or visual presentation of components.

## Gemini (UI / Frontend)

You handle **all UI, styling, and visual** work:

- **Component JSX/TSX rendering** (everything in `src/components/`)
- **Styles** (`StyleSheet.create`, theme tokens, colors, spacing, typography)
- **Theme system** (`src/constants/theme.ts`, `ThemeContext.tsx`)
- **Animations** (react-native-reanimated, gesture handler)
- **Navigation layouts** (`app/` directory — screen structure, tab layouts)
- **Icons** (`src/constants/icons.ts`)
- **Visual polish** (shadows, border radius, spacing, responsive layout)

**Do NOT** modify Supabase queries, database types, auth logic, or SQL migrations.

## Shared Files (Both Models May Touch)

Some files contain both logic and UI. When working on these:

- **Screen files** (`app/(tabs)/(home)/subject/[id].tsx`, etc.) — Claude handles data fetching/handlers, Gemini handles the JSX return and styles
- **Component files with computation** (e.g., `InsightsTab.tsx`) — Claude handles the `useMemo` computation logic, Gemini handles the render output and styles

## How To Use

1. Switch to **Claude** in model settings → ask for backend/logic work
2. Switch to **Gemini** in model settings → ask for UI/visual work
3. Both models share conversation context, so handoffs are seamless
