# Contributing

Thanks for helping improve Study Tracker.

## Before you start

- Read the relevant package documentation and existing code patterns.
- Do not commit secrets, personal data, generated build output, local agent configuration, or credentials.
- Keep changes focused and explain behavior changes in the pull request.

## Development

The primary app lives in `study-tracker-app/`.

```bash
cd study-tracker-app
npm install
npm run lint
npx tsc --noEmit
```

Run package-specific checks for any other package you change. Backend behavior should be tested against a local or disposable Supabase project.

## Pull requests

Include a short summary, validation performed, screenshots for UI changes, and any migration or deployment notes.
