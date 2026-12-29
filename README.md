# MyPoshtell Gate Pass

Gate passes for a hostel. Residents request a pass, the office approves it, and a QR scan at the gate
records the way out and back in.

A student project that recreates the My Poshtell app's design with its own code and database. It is not
affiliated with My Poshtell; the logo and pictures in `web/src/assets/orig` belong to their owners.

- **Web app:** https://ktoxgamer-create.github.io/MyPoshtell/ (GitHub Pages)
- **Android apps:** download the APK from the repo's [Releases](https://github.com/ktoxgamer-create/MyPoshtell/releases):
  **MyPoshtell** for residents and the gate, and **MyPoshtell Admin** for the office (wardens and admins)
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

## Push notifications (MyPoshtell Admin only)

When a resident requests a pass, every phone where an office account is signed in to the admin app gets a
notification. Tapping it opens the request. The database hands it to a small Supabase Edge Function
([supabase/functions/notify](supabase/functions/notify/index.ts)), which sends it through Firebase Cloud Messaging.
Until this is set up, everything else works and nothing is sent.

1. **Firebase:** at https://console.firebase.google.com create a project (Analytics isn't needed). Add an Android app
   with the package name `com.myposhtell.admin` and download `google-services.json` to `android/app/src/admin/`.
   Then under **Project settings → Service accounts**, choose **Generate new private key**. Keep that file private.
2. **Supabase, SQL Editor:** run `supabase/schema.sql` again.
3. **Supabase, Edge Functions:** deploy a new function named `notify` with the contents of
   `supabase/functions/notify/index.ts`, and turn off JWT verification in its settings (the database calls it without a
   sign-in; it only accepts ids of waiting notifications).
4. **Supabase, Edge Functions → Secrets:** add `FIREBASE_SERVICE_ACCOUNT` with the whole contents of the private key file.
5. Build the admin app again (`npm run apk`), install it and sign in with an office account.

Both Firebase files are in `.gitignore`. For another Supabase project, also change the function's address:
`update app.settings set value = 'https://<project>.supabase.co/functions/v1/notify' where key = 'push_url';`
If nothing arrives, look at the function's logs, then at `select * from net._http_response order by id desc limit 5;`.

## Mess menu (copied from the original app)

"Today's Mess" and the **Mess Menu** page (Android look) show the menu from the original app. When someone opens the
app and the last copy is more than 20 hours old, the database calls the Edge Function
[supabase/functions/menu](supabase/functions/menu/index.ts), which signs in to My Poshtell and saves the month's menu.

1. **SQL Editor:** run `supabase/schema.sql` again.
2. **Edge Functions:** deploy a function named `menu` with the contents of `supabase/functions/menu/index.ts`, and turn
   off JWT verification in its settings (it only works with a one-time ticket from the database).
3. **Edge Functions → Secrets:** add `MYPOSHTELL_ID` and `MYPOSHTELL_PASSWORD`, the login of a real My Poshtell account.
   They are sent only to My Poshtell's server.
4. Sign in as the office, open **Mess Menu** and press **Update now**. The line there says when the menu was copied, or
   what went wrong. If a copy fails, the last one stays.

To stop copying: `update app.settings set value = '' where key = 'menu_url';`, then delete the two secrets.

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
- **Android:** `npm run apk` builds the two signed release APKs, `dist-apk/MyPoshtell-v<version>.apk` and `dist-apk/MyPoshtell-Admin-v<version>.apk`
  (`npm run apk -- --debug` for a debug build). It needs Java 17+ and the Android SDK. The first
  release build creates a private signing key in `~/.myposhtell/` and records it in
  `~/.gradle/gradle.properties`. Back both up: updates must be signed with the same key.
- **Versions:** `version` in `package.json` is the one place to change. It sets the Android
  versionName and versionCode (1.2.3 becomes 10203) and the version shown in the app.
- **Release:** raise the version, commit, then run `npm run release`. It builds the APKs, tags
  `v<version>` and creates a GitHub Release with both attached.
- **Icons:** the Android launcher icons are the original app's files. `npm run icons` draws the web, iPhone and admin app ones from the same logo.
