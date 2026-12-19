# RankFit Expo / React Native Port Kit

This folder packages every flaw fix, visual refresh token, and server-backed AI helper so you can drop them straight back into your Expo/React Native app without breaking native **Android Health Connect**, **camera**, or **AsyncStorage**.

## What to copy into your Expo project

| Port Kit File | Target in your Expo repo | What it updates |
| --- | --- | --- |
| `theme.js` | `src/ui/theme.js` | Refreshed energetic RankFit palette (`#F5F4EE` canvas, `#141916` ink, `#C8F135` volt, `#E8542F` coral, `#128F5B` emerald, `#2764DF` cobalt, `#7353E8` plum). |
| `rankfitDomain.js` | `src/domain/rankfitDomain.js` | Drop-in bug fixes: canonical Title Case exercise naming, `BW` display for `0 kg` sets, stable IDs, UTC-safe week math, weekly workout counting via `workout:YYYY-MM-DD`, bodyweight challenge guard, independent protein averages, and date-aware meal building. |
| `aiClient.js` | `src/services/aiClient.js` | Calls your deployed RankFit server (`/api/ai/parse-command` and `/api/ai/analyze-meal-photo`) so zero Gemini API keys are bundled in your APK/IPA. |

## Checklist of fixes to wire into existing screens

1. **`useRankFitState.js` / `workouts.js`**:
   - Normalize logged exercise names with `formatExerciseName` and match existing exercises using `normalizeExerciseName`.
   - Use `makeId('set')` / `makeId('meal')` instead of index/timestamp-only IDs.
   - Immediately call `refreshChallenges` after `setChallengeFrequency` changes.
   - Filter out `0 kg` bodyweight sets with `isWeightedSetForChallenge` when generating weight challenges.
2. **`TrainScreen.js`**:
   - Render loads with `formatSetLoad(set.w)` so `0 kg × 10` displays as `BW × 10`.
   - Prefill the last weight/reps immediately when tapping an exercise chip.
3. **`FuelScreen.js`**:
   - Save meals using `buildMealEntry(draft, selectedDate)` so logging on past dates does not overwrite today.
   - Sync `targetDraft` inside a `useEffect` when switching between `default`, `training`, and `rest`.
   - When a user snaps a photo via `expo-image-picker` (with `base64: true`, `quality: 0.7`), call `analyzeMealPhoto(API_BASE_URL, asset.base64, 'image/jpeg', note)` to prefill calories/macros.
4. **`HomeScreen.js`**:
   - Replace the regex-only parser in `fitnessAssistant.js` with `parseWorkoutCommand(API_BASE_URL, input, recentExercises)` to support multi-set commands (`bench 70x8, 72.5x6 and ate a banana`), step logs, and `last squat` lookups.
5. **Native Health Connect & AsyncStorage**:
   - Keep `stepHealth.android.js`, `stepHealth.ios.js`, `healthConnect.js`, and `asyncStorage.js` unchanged — only replace their date helpers with `isValidDate`, `addDaysUtc`, and `weekStartUtc` from `rankfitDomain.js` to avoid timezone/DST drift.
6. **Cloud Sync (optional for mobile)**:
   - Install `@react-native-firebase/app`, `@react-native-firebase/auth`, and `@react-native-firebase/firestore` (or the Firebase JS SDK with AsyncStorage persistence) pointing to the same Firestore database ID in `/firebase-applet-config.json`.
   - Use the same document schema & `toDocId()` rules as `/firestore.rules` so web and mobile stay 100% synced.
