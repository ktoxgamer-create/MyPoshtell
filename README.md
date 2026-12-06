# MyPoshtell Gate Pass

Gate passes for a gated community. Residents request a pass, the office approves it, and the guard
scans the resident's QR code at the gate on the way out and back in.

- **Web app:** https://ktoxgamer-create.github.io/MyPoshtell/ (GitHub Pages)
- **Android app:** download the APK from the repo's [Releases](https://github.com/ktoxgamer-create/MyPoshtell/releases)
- **Backend:** Supabase. All data and rules live in Postgres ([supabase/schema.sql](supabase/schema.sql)).

Accounts: residents, the office (admin) and the gate. The office adds people under **People** and
gives them a temporary password, which they change on first sign-in.

## How it fits together

The app is static files (React + Vite). Every request is a call to one database function,
`public.api(path, method, body, query, token)`, through Supabase's REST endpoint. The tables sit in a
private `app` schema that the public API cannot read. `api()` checks the session token and role,
applies the pass rules, and returns JSON. The publishable key in `.env.production` is meant to be
public.

Pass QR codes change every 30 seconds (an HMAC signed in the database), with a 6-digit code under them
for when the camera can't read the screen.

## Set up Supabase (once)

Open the project's **SQL Editor**, paste all of `supabase/schema.sql` and run it. The result shows the
`office` username and a one-time password. Sign in with it and choose a new password.

Running the file again later is safe. It updates the functions and keeps the data.

## Work on it

```sh
npm install
npm run dev        # http://localhost:3000 with a local database (data/pglite) and demo accounts
npm test           # backend tests, against the same schema.sql
npm run typecheck
```

`npm run dev` uses PGlite, a local Postgres, so no Supabase project is needed. Demo sign-ins are
`demo / demo1234`, `gate / gate1234` and `office / office1234`.

Add `?ui=android` or `?ui=classic` to the address to switch between the Android and the iOS/web look,
or use the switch button in the app.

## Publish

- **Web:** `npm run deploy` builds the app and publishes it to the `gh-pages` branch (GitHub Pages).
- **Android:** `npm run apk` builds the signed release APK, `dist-apk/MyPoshtell-v<version>.apk`
  (`npm run apk -- --debug` for a debug build). It needs Java 17+ and the Android SDK. The first
  release build creates a private signing key in `~/.myposhtell/` and records it in
  `~/.gradle/gradle.properties`. Back both up: updates must be signed with the same key.
- **Versions:** `version` in `package.json` is the one place to change. It sets the Android
  versionName and versionCode (1.2.3 becomes 10203) and the version shown in the app.
- **Release:** raise the version, commit, then run `npm run release`. It builds the APK, tags
  `v<version>` and creates a GitHub Release with the APK attached.
- **Icons:** `npm run icons` renders `web/public/icon.svg` into every web and Android size.
