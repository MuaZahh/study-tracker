# Legacy Web Client

This directory contains the older Vite/React web client for Study Tracker. It is kept for reference and maintenance; the primary product is the Expo app in `../study-tracker-app/`.

## Run locally

```bash
npm install
cp .env.example .env.local
npm run dev
```

Fill in the Firebase values in `.env.local` using your own Firebase project. The environment file is ignored and must never be committed.

## Scripts

- `npm run dev` starts the Vite development server.
- `npm run build` creates a production build.
- `npm run lint` runs ESLint.
- `npm run preview` serves a production build locally.
