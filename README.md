# Take One

A personal content-prompt companion. Pick where you are, get 3 prompts,
mark one used, keep a streak. Plus one daily "wildcard" prompt aimed at
Stories (low-production, reply-bait) instead of the themed prompts (aimed
at Reels/longer posts).

Single-user, no auth, no backend beyond Supabase. Built to be run as a
sideloaded Android APK, not published anywhere.

## Setup

1. **Install dependencies**
   ```
   npm install
   npx expo install --fix
   ```
   (`--fix` aligns package versions to whatever Expo SDK gets pulled in —
   the versions in package.json are a starting point, not gospel.)

2. **Supabase — run these three files in order**, in the Supabase SQL
   editor for your project:
   - `sql/01_schema.sql`
   - `sql/02_seed_prompts.sql`
   - `sql/03_wildcard_migration.sql`

3. **Environment variables**
   ```
   cp .env.example .env
   ```
   Fill in `EXPO_PUBLIC_SUPABASE_URL` and `EXPO_PUBLIC_SUPABASE_ANON_KEY`
   from Supabase → Project Settings → API. `.env` is gitignored — never
   commit it.

4. **Font**: download Newsreader (Google Fonts) and place
   `Newsreader-Regular.ttf` at `assets/fonts/Newsreader-Regular.ttf`.
   `app/_layout.tsx` loads it before rendering anything.

## Run locally (Expo Go, for quick iteration)

```
npx expo start
```
Scan the QR code with Expo Go on your Android phone.

## Build a real installable APK

```
npm install -g eas-cli
eas login
eas build --platform android --profile preview
```
This builds on Expo's servers and gives you a QR code / download link.
Open the link on your phone, install, done. No Play Store, no review,
nobody else can find it.

For JS-only changes after the first install, `eas update` can push
over-the-air instead of a full rebuild — worth setting up once you're
past the initial install since most changes here will be prompt/logic
tweaks, not native code.

## Project structure

```
app/
  _layout.tsx      -- loads Newsreader font, root stack
  index.tsx        -- the whole app: context picker, prompts, wildcard, streak
lib/
  supabase.ts       -- Supabase client (throws loudly if env vars missing)
sql/
  01_schema.sql              -- prompts, user_events, streaks tables + RLS
  02_seed_prompts.sql         -- 120 themed prompts across 6 contexts
  03_wildcard_migration.sql   -- daily wildcard pool + daily_wildcard table
```

## Notes for future you

- RLS policies are wide open (`using (true)`) since this is single-user
  with only the anon key. Tighten if this ever becomes multi-user.
- `pickThree()` in `index.tsx` is the only "intelligence" — a use-rate
  score with an exploration bonus for under-shown prompts. No ML, no
  LLM calls. Deliberately dumb, on purpose, for v0.
- The wildcard prompt is locked per calendar date via `daily_wildcard`,
  not per app-session — reopening the app the same day won't reroll it.
