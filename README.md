# MyPoshtell Gate Pass

Gate passes for a hostel. Residents request a pass, the office approves it, and a QR scan at the gate
records the way out and back in.

A student project that recreates the My Poshtell app's design with its own code and database. It is not
affiliated with My Poshtell; the logo and pictures in `web/src/assets/orig` belong to their owners.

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

There are two looks, with a switch button in the app: the **Android** look (`web/src/pages/android`,
`android.css`) and the **web** look (`web/src/pages/resident`, `web.css`). They share the data, the rules
(`shared/`) and the sign-in.

At the gate, the resident opens their pass and scans the QR on the gate's screen (**Show Gate QR** on the security
desk in the Android look, or the gate page in the web look). That code changes by itself every 30 seconds.

In the web look the resident can also show their own QR, which changes every 30 seconds, for the guard to scan. It has
6 digits to type if it can't be read. If neither works, the office can mark a pass out or in by hand.

All codes are signed in the database (HMAC). The "Parent approval" step is a placeholder: it turns to
approved when the office approves the pass.

## Set up Supabase (once)

Open the project's **SQL Editor**, paste all of `supabase/schema.sql` and run it. The result shows the
`office` username and a one-time password. Sign in with it and choose a new password.

Running the file again later is safe. It updates the functions and keeps the data, accounts and passwords.
**Run it again after updating to 1.2.0:** until then the app works, but without tower, bed and move-in/out
details, editing your own details and deleting pass history (and, coming from before 1.1.0, without the
gate's QR, the confirm step when scanning, and the parent and payment details).

Residents and the office can both edit a resident's details. When a resident deletes a finished pass it only
leaves their own list; the office's history keeps it. The warden names and housekeeping times are fixed in
`web/src/pages/android/hostel.ts`.

The amounts under Payment Summary are samples. To change them:
`update app.settings set value = '{"hostel":109000,"deposit":10000,"mess":94500}' where key = 'fees';`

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
- **Icons:** the Android launcher icons are the original app's files. `npm run icons` draws the web and iPhone ones from the same logo.
