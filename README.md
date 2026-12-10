# DoodleDungeon

CST438 Project 3. React Native with Expo and TypeScript for web and Android,
with a Spring Boot backend under development.

## Structure

- `app-frontend/`: Expo client.
- `api-backend/`: Spring controllers, schema migrations, and backend tests.
- `docs/`: Requirements, architecture, API contract, and team documents.
- `docs/runbook.md`: Deploy, rollback, logs, health, secret rotation, and database recovery.
- `.github/workflows/`: Build checks and container image publishing.
- `docker-compose.yml`: Local API/PostgreSQL services and build checks.

## Requirements

- Node.js 24 and npm.
- JDK 21 for the backend.
- Android development: JDK 17, Android SDK tools, and an emulator or USB device.
- Docker Desktop for container builds.

## Web

From the repository root in PowerShell:

```powershell
cd app-frontend
npm.cmd ci
npm.cmd run web
```

Open [localhost:8081](http://localhost:8081). Changes to `App.tsx` refresh the
screen. Press Ctrl+C to stop the server. On macOS/Linux use `npm` instead of
`npm.cmd`.

## Backend

From the repository root on Windows, run the local setup script once in
PowerShell:

```powershell
.\scripts\setup-local.ps1
```

On macOS or Linux, run the equivalent script from a terminal:

```sh
bash ./scripts/setup-local.sh
```

The scripts create `api-backend/.env` and `app-frontend/.env` from their tracked
example files when they are missing. It also generates the backend's local
`APP_JWT_SECRET` using 32 cryptographically random bytes. Existing environment
files and existing JWT secrets are preserved, so rerunning either script does not
replace anyone's local settings or invalidate their current sessions.

After setup, add the provider client IDs and secrets to `api-backend/.env` and
the matching `EXPO_PUBLIC_*` client IDs to `app-frontend/.env`.
For Supabase, set `SUPABASE_DB_URL`, `SUPABASE_DB_USERNAME`, and `SUPABASE_DB_PASSWORD`.
Keep real credentials in the ignored `.env` files.

To start the containerized API and its local PostgreSQL database in the
background, run:

```powershell
docker compose up -d api
```

Confirm that the API is ready with:

```powershell
curl.exe http://localhost:8080/actuator/health
```

A healthy response contains `"status":"UP"`. Use `docker compose logs -f api`
to view the API logs and `docker compose down` to stop the local services.

Swagger UI is available at [localhost:8080/swagger-ui.html](http://localhost:8080/swagger-ui.html)
after the API starts. It shows the routes currently exposed by Spring; the
hand-maintained API contract is in `docs/openapi.yaml`. Use Swagger's
**Authorize** button with an app JWT to try protected routes.

For a host-run API using the local database, start PostgreSQL from the repository
root first:

```sh
docker compose up -d dev-db
```

If you already have `api-backend/.env`, set `SPRING_DATASOURCE_URL` to
`jdbc:postgresql://localhost:5433/doodledungeon` for this local database.

Then from `api-backend/`:

```powershell
./gradlew.bat bootRun
```

On macOS/Linux, run `./gradlew bootRun` instead.
The shared Supabase demo uses `SPRING_FLYWAY_ENABLED=false` because it still has
the older dungeon schema; the `art_strokes` guardian column has been added separately.
Set `FEATURES_ROSTERS=false` when using a database without the roster migrations.
Fresh local databases use Flyway migrations. Without Supabase settings,
`docker compose up -d dev-db api` starts a local API and PostgreSQL database.
A host-run API connects to that local database at `localhost:5433`; the API
container connects over Compose networking at `dev-db:5432`.

## Guardian creation demo

Start the backend, run `npm.cmd run web` from `app-frontend/`, and open
http://localhost:8081. Sign in, then select **+** on the home page.

Enter a name, choose Warrior/Brawler/Ranger/Mage, draw in the white art area,
and select **Create guardian**. Color, Undo, and Clear art work like the card
editor in CardBattle. The completed card shows the name, artwork, and class.
**Create another guardian** starts an empty draft. Guardians are saved to your
account in the database and remain available after returning home or refreshing.
The bottom bar has **Home**, **+**, and **My rosters**. Select up to three
guardians to create a saved roster, then use **Manage guardians** to update its
selection. Roster changes are stored with your account and remain after a refresh.
**Log out** is in the top-right corner.

Edit TypeScript/TSX files in IntelliJ or VS Code. Use the editor's terminal at
`app-frontend/` to run the app; saving a file refreshes the browser. The relevant
files are:

- `src/guardians/CreateGuardianScreen.tsx`: the form and completed card.
- `src/guardians/GuardianDrawing.tsx`: mouse/touch drawing and artwork rendering.
- `src/guardians/guardian.ts`: guardian data and validation.
- `src/HomeScreen.tsx`: saved guardians and home/roster navigation.
- `src/guardians/guardianApi.ts`: guardian API requests.
- `src/rosters/RostersScreen.tsx`: saved-roster list, guardian selection, and delete confirmation.
- `src/rosters/roster.ts`: authenticated roster API client and response validation.
- `App.tsx`: sign-in and session handling.

Run `npm.cmd test -- --runInBand` and `npm.cmd run typecheck` before committing.
For a quick manual check, verify that blank fields are rejected, all four classes
can be selected, Undo/Clear change the drawing, and the completed card matches
what you entered. Existing login tests remain part of the test suite.

For Android, use `npm.cmd run android` with an emulator/device. Rebuild an existing
development client after installing the new `react-native-svg` dependency.
Android Studio supplies SDK/emulator tools; it is not required for browser testing.

## Battles, coins, and shop

The **Shop** tab shows the signed-in account's balance and offers Moss, Ember, and
Arcane guardian portrait frames. A winning practice battle grants 10 coins; losses
and draws do not. Purchase a frame with coins and select **Equip** to apply it to
guardian cards and your team in battle. The balance, purchases, and equipped frame
are saved to the account.

The practice battle currently runs in the client. Reward claims use a fixed
server-side amount and a unique battle ID to prevent duplicate payouts for normal
retries, but the server does not independently simulate or verify the battle result.
Treat these coins as demo progression rather than tamper-proof or redeemable
currency.

The shop UI lives in `app-frontend/src/shop/ShopScreen.tsx`; its API client is
`app-frontend/src/shop/shopApi.ts`. The backend catalog, purchase validation, and
wallet persistence are in `api-backend/src/main/java/com/cst438/doodledungeon/api/shop/`.

## GitHub configuration

The client exchanges the authorization code with the backend and displays the
signed-in user. The backend must expose the endpoints in `docs/openapi.yaml`.

The Android callback is `doodledungeon://login`. Web development uses
`http://localhost:8081`. Add the Android callback to your GitHub OAuth app or register an Android-specific app.
Client IDs are configured through the environment variables below.

To configure the API and public client IDs, copy `app-frontend/.env.example` to
`app-frontend/.env` and set:

- `EXPO_PUBLIC_API_BASE_URL`
- `EXPO_PUBLIC_GITHUB_WEB_CLIENT_ID`
- `EXPO_PUBLIC_GITHUB_WEB_REDIRECT_URI`
- `EXPO_PUBLIC_GITHUB_ANDROID_CLIENT_ID`
- `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID`
- `EXPO_PUBLIC_GOOGLE_WEB_REDIRECT_URI`

Google client IDs are intentionally not bundled as defaults. Configure the
appropriate client IDs in `.env`; do not commit credentials.

Use matching web client IDs in the frontend and backend. Register
`http://localhost:8081` as the web callback for GitHub and Google. Google testing
mode also requires your account to be listed as a test user.

Restart Expo after changing `.env` and the backend after changing its settings.
Never put provider secrets in the frontend; `EXPO_PUBLIC_*` values are included
in the application bundle.

## Android

Set `JAVA_HOME` to JDK 17 and `ANDROID_HOME` to the Android SDK location. Install
the SDK/build tools required by the Expo SDK, then start an emulator or connect
a device with USB debugging enabled. From `app-frontend/`:

```powershell
npm.cmd run android
```

For the live API, set `EXPO_PUBLIC_API_BASE_URL=https://doodledungeon.onrender.com/api`
and `EXPO_PUBLIC_GITHUB_ANDROID_CLIENT_ID` in `app-frontend/.env`. Add
`doodledungeon://login` to the Render backend's comma-separated
`OAUTH_ALLOWED_REDIRECT_URIS` alongside your web callback. If you registered
a separate Android GitHub OAuth app, set `GITHUB_ANDROID_CLIENT_ID` and
`GITHUB_ANDROID_CLIENT_SECRET` on the backend as well. Keep the existing web
OAuth credentials in place. Android currently signs in with GitHub.

This creates and installs a development build. Use `npm.cmd start` for subsequent
sessions. Rebuild after changing native dependencies, plugins, or the URL scheme.
OAuth requires a development build rather than Expo Go.

See [Expo's Android setup guide](https://docs.expo.dev/get-started/set-up-your-environment/?buildEnv=local&device=simulated&mode=development-build&platform=android).

## Build checks

From `app-frontend/`:

```powershell
npm.cmd run test -- --runInBand
npm.cmd run typecheck
npm.cmd run export:web
```

The web export is written to `app-frontend/dist/`.

### Browser tests with Playwright

Playwright checks user behavior in a real Chromium browser. Its tests live in
`app-frontend/e2e/`, separate from the Jest unit and component tests. On the
first local setup, install its browser from `app-frontend/`:

```powershell
npx.cmd playwright install chromium
```

Run the browser tests with:

```powershell
npm.cmd run test:e2e
```

Playwright starts the Expo web server on port 8081 and stops it after the test
run. If an Expo server is already running locally, Playwright reuses it. For an
interactive runner that lets you inspect each step, use
`npm.cmd run test:e2e:ui`.

The roster browser tests do not call Google OAuth. They create a temporary saved
session and mock the API responses needed to reach the authenticated home screen.
This makes them repeatable while login and roster persistence are developed by
separate slices. The GitHub Actions Playwright workflow installs Chromium and
runs the same tests for every branch push and for pull requests targeting
`main`. This lets each vertical slice catch browser regressions before merging.

From the repository root, with Docker Desktop running:

```powershell
docker compose config
docker compose --profile checks up --build --exit-code-from frontend-checks frontend-checks
```

The Docker build checks TypeScript and exports the web client. It produces a
verification image, not a running API or web server. CI builds on pull requests
and publishes the image to GHCR on pushes to `main`.

For backend tests and Java coverage, start the test database with
`docker compose --profile checks up -d db`, then run this from `api-backend/`
with Docker Desktop running:

```powershell
.\gradlew.bat coverage
```

Open `api-backend/build/reports/jacoco/test/html/index.html` to browse coverage
by package, class, method, line, and branch. The XML version in the same report
directory is intended for CI tools. JaCoCo measures only the Java backend;
Jest and Playwright cover the TypeScript frontend separately.

The backend CI job runs the same coverage task and uploads the report as the
`backend-jacoco-report` workflow artifact. A report shows what ran; it does not
prove the tests cover every meaningful behavior. Review uncovered branches and
add tests for expected outcomes rather than writing tests solely to raise the
percentage. Lint the API contract with
`npx @redocly/cli lint docs/openapi.yaml`.

## Current scope

The browser frontend supports GitHub/Google sign-in, guardian creation, and
saved rosters backed by PostgreSQL. The roster API only returns rosters owned by
the signed-in user and only accepts guardians owned by that same user.
