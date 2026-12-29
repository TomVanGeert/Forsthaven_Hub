# Frosthaven War Room

A second-screen tabletop companion for **Frosthaven** combining a dramatic living-room **TV War Room** display with synced **phone controllers** for every player.

## Features

- **4 Visual Themes**: Glacial Frost (`glacial`), Outpost Hearth (`hearth`), Aged Cartography (`cartography`), and OLED Nightfall (`nightfall`). Phone surfaces automatically remain high-contrast dark while adopting the active TV theme's accent.
- **TV Modes**: Combat tracker, Boss/Enemy board, Outpost ledger, Cinema ambience, and Showdown reveals.
- **Initiative & Reveals**: Tactile jumbo-thumb range slider with hidden picks, countdown, and 3D card-flip reveal.
- **Real-time Sync**: Optional Firebase Firestore room sync via room codes and QR join links, with graceful local demo fallback when unconfigured.
- **Synthesized Audio**: Built-in Web Audio API soundboard and layered ambient soundscapes (blizzard, hearth, cavern, war drums, meadow) with no external audio files.

## Local Development

Prerequisites: Node.js 22+ and npm.

```bash
npm ci
npm run dev
```

Build and verify:

```bash
npm run typecheck
npm run build
npm run preview
```

## GitHub Pages Deployment

The repository includes [`.github/workflows/deploy.yml`](.github/workflows/deploy.yml) which builds `./dist` with relative asset paths (`base: './'`) and deploys to GitHub Pages on every push to `main` (or manually via `workflow_dispatch`).

1. In your GitHub repository, open **Settings → Pages** and set **Source** to **GitHub Actions**.
2. Optionally add repository secrets under **Settings → Secrets and variables → Actions** for Firebase sync (see below).
3. Push to `main` to publish to `https://tomvangeert.github.io/Forsthaven_Hub/`.

## Firebase Setup

Firebase configuration is optional — without it, the app runs locally in browser storage. To enable multi-device real-time rooms, configure **either**:

1. **Environment variables** (`.env.local` for local dev, or GitHub Actions repository secrets for Pages):
   ```env
   VITE_FIREBASE_API_KEY=...
   VITE_FIREBASE_AUTH_DOMAIN=...
   VITE_FIREBASE_PROJECT_ID=...
   VITE_FIREBASE_STORAGE_BUCKET=...
   VITE_FIREBASE_MESSAGING_SENDER_ID=...
   VITE_FIREBASE_APP_ID=...
   VITE_FIREBASE_DATABASE_ID=(default)
   ```
2. **Local config file**: Place `firebase-applet-config.json` in the project root (git-ignored) matching the Firebase Web App SDK fields (`apiKey`, `authDomain`, `projectId`, `storageBucket`, `messagingSenderId`, `appId`, and optional `firestoreDatabaseId`).

Note: `firebase-applet-config.json` and `.env*` files are ignored by `.gitignore` so credentials are never committed.

## Scripts

- `npm run dev` — Start Vite dev server (bound to host for easy phone testing on LAN)
- `npm run build` — Type-check and build production bundle into `dist/`
- `npm run typecheck` — Run TypeScript project reference checks
- `npm run preview` — Preview the production build locally
