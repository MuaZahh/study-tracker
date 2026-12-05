# Study Tracker

A mobile app for students to track study progress, manage subjects, review past papers, and build flashcard decks with spaced repetition.

This repository contains the active mobile app and a clearly separated legacy web client. The mobile app is the primary product.

The project is under active development. Integrations require accounts and secrets that are intentionally not included here. Do not commit credentials, local agent configuration, generated build output, or user data.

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

### Backend configuration

The app expects Supabase credentials at runtime. Create `study-tracker-app/.env.local` from the variables used by the app and configure Supabase Edge Function secrets separately with the Supabase CLI. Keep all secret values out of Git. Firebase configuration in the legacy web/MCP packages must be replaced with your own project configuration before deployment.

### Legacy web client

`study-tracker-web/` is retained for reference and maintenance only. See its README for local setup. It is not the primary app.

Each package has its own `package.json`; install dependencies and run its scripts from that package directory.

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

## Security

Please report suspected vulnerabilities privately rather than opening a public issue. See `SECURITY.md` for the reporting process.

## Contributing

See `CONTRIBUTING.md` before opening a pull request.

## License

No open-source license has been selected yet. Until a license is added, the repository remains available for review but does not grant permission to reuse, modify, or redistribute the code.
