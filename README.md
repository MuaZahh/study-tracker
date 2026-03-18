# Study Tracker

A mobile app for students to track study progress, manage subjects, review past papers, and build flashcard decks with spaced repetition.

## Stack

- **Framework:** Expo 54 / React Native 0.81
- **Language:** TypeScript 5.9
- **Backend:** Supabase (Postgres, Auth, Row-Level Security)
- **Animation:** React Native Reanimated 4.1
- **Routing:** Expo Router (file-based)

## Getting Started

```bash
cd study-tracker-app
npm install
npm run start          # Expo dev server
```

<!-- AUTO-GENERATED: scripts -->
## Scripts

| Command | Description |
|---------|-------------|
| `npm run start` | Start Expo dev server |
| `npm run android` | Run on Android device/emulator |
| `npm run ios` | Run on iOS simulator |
| `npm run web` | Start web version |
| `npx tsc --noEmit` | Type-check without emitting |
<!-- /AUTO-GENERATED: scripts -->

## Project Structure

```
study-tracker-app/
├── app/                    # Expo Router screens
│   ├── (auth)/             # Auth + onboarding flow
│   ├── (tabs)/             # Main tab navigation
│   │   ├── (home)/         # Home feed, subject detail, flashcard study
│   │   ├── (subjects)/     # Subjects list
│   │   ├── (timer)/        # Study timer
│   │   └── settings/       # App settings
├── src/
│   ├── components/         # UI components (common, home, subject, onboarding)
│   ├── constants/          # Theme, responsive, colors, icons
│   ├── lib/                # Business logic, boot, cache, utilities
│   ├── services/           # Supabase queries (single service layer)
│   └── types/              # TypeScript interfaces
├── supabase/
│   └── migrations/         # SQL migrations with RLS
└── docs/
    ├── CODEMAPS/            # Architecture documentation (AI-optimized)
    └── plans/               # Feature implementation plans
```

## Features

- Subject management with curriculum metadata
- Chapter tracking with topical completion
- Past paper logging with scores and difficult chapters
- Flashcard decks with CSV import and 3D flip study mode
- Spaced repetition revision scheduling (Day 3/7/14/30 + Maintenance)
- Study timer (stopwatch + countdown)
- Cross-subject AI insights with rotation
- Dark theme throughout
