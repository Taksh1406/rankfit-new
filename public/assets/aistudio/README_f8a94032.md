# RankFit

A mobile-first gym and nutrition tracker built with Expo and React Native. Track
sets and personal records, set a weekly workout schedule, log meals, optionally
view an adult maintenance estimate, and earn XP from completed workouts and
progressive weight challenges. Training analytics include external-load volume,
workout frequency, exercise progression, reconstructed PR history, and
primary-muscle-group summaries.

## Run on Android with Expo Go

1. Install Node.js LTS and extract the ZIP.
2. Open a Command Prompt in the extracted folder containing `package.json`.
3. Run `npm ci`, then `npx expo start --tunnel --clear`.
4. Scan the new QR code with Expo Go and keep the Command Prompt open.

Health Connect step syncing requires an Android development build and is not
available inside Expo Go. The fitness assistant is disabled unless an HTTPS
backend URL is configured with `EXPO_PUBLIC_RANKFIT_ASSISTANT_URL`; no backend
or API credential is included in this project.

## Local data and tests

RankFit stores profile, workout, meal, schedule, XP, and challenge data locally.
See [the storage schema and recovery guide](docs/storage.md) for the versioned
format, migration behavior, and backup/export instructions. Run storage tests
and calculation tests with `npm test`.

The six tabs are Home, Train, Fuel, Activity, Progress, and Profile. Home
summarizes today and offers quick logging; Train contains workout entry and
history; Fuel contains meal logging and nutrition analytics; Activity contains
step syncing and walking analytics; Progress focuses on longer-term training
analytics and reports; Profile holds personal settings, the weekly schedule,
permissions guidance, and backup export.

Progress includes rolling 7-day, 30-day, 90-day, and all-time training
analytics, a completed-workout calendar, schedule-aware streaks, and workout
achievements and quests. Streaks skip planned rest days; rest days do not earn
workout or quest XP. Achievement and quest rewards are added to the existing XP
event ledger without changing the storage schema.

## Application structure

`App.js` remains the application shell and coordinates shared state. The six
tab views are in `src/screens/`; reusable controls are in `src/components/`;
design tokens and shared styles are in `src/constants/`; state hydration and
AsyncStorage access are in `src/hooks/` and `src/storage/`; and calculations are
in `src/utils/`. Assistant requests use the configured HTTPS service endpoint;
provider credentials belong on that backend, not in the mobile app.
