# Daily Ticks

A habit tracker with two screens: a list of habits to tick each day, and a detail screen for each habit with its current streak, best streak, total completed days, last seven days, and a form to rename it.

**Built for:** Workora App Development, Task 3 (Habit Tracker with Two Screens)

**Screen recording:** [PASTE GOOGLE DRIVE SCREEN-RECORDING LINK HERE]

## What it does

- **Habits List Screen (`HabitListScreen.js`):** Displays all habits in a `FlatList` with `HabitRow` items, shows each habit's current streak, lets you tick or untick today's completion, and provides a validated input header to add new habits (with an empty-state message when the list is empty).
- **Habit Detail Screen (`HabitScreen.js`):** Displays a single habit's today toggle card, current streak, best streak, total days completed, a 7-day progress indicator, and a validated rename form that updates the navigation header title immediately via `navigation.setOptions`.
- **Local-timezone day keys & live streaks:** Uses the device's local date (`getFullYear()`, `getMonth()`, `getDate()`) rather than UTC so streaks stay accurate across timezones and remain alive until the end of today.
- **Validation:** Rejects empty names, names longer than 40 characters, and duplicate names (case-insensitive, trimmed), while allowing a habit to keep its own name when renaming.

## Installation & Running with Expo

You need Node.js 22.13 or newer on your computer and the **Expo Go** app installed on an Android phone (or iOS device).

1. Install dependencies (first time only):
   ```bash
   npm install
   ```
2. Start the Expo development server:
   ```bash
   npx expo start
   ```
   To launch directly for Android emulator/device:
   ```bash
   npx expo start --android
   ```
3. Open the app in **Expo Go** on Android by scanning the QR code shown in the terminal (or open the web preview via `npm run dev` on port 3000).

## Testing

Run the official Workora test suite:

```bash
node check.mjs
```

All **27 of 27 checks** pass against `src/logic/habits.js`, `App.js`, `src/screens/HabitListScreen.js`, `src/components/HabitRow.js`, and `src/screens/HabitScreen.js`.

## How I checked it

- Ran `node check.mjs` and confirmed all 27 automated checks pass (`27 of 27 checks passed`).
- Verified adding new habits, duplicate/length/empty-name validation errors, ticking/unticking habits on both screens, live header title updates after renaming, 7-day dot indicators, and streak calculations across both the Habit List and Habit Detail screens.

## How the screens share data

When you tap a row on the `Habits` screen (`HabitListScreen`), `HabitRow` navigates to the `Habit` screen (`HabitScreen`) and passes only `{ habitId: habit.id }` via React Navigation `route.params` instead of passing the entire habit object. Passing only the ID prevents stale snapshots when the habit is ticked or renamed, because `HabitScreen` looks up the live habit using `habits.find((h) => h.id === habitId)` from `HabitsContext`. The single source of truth for the habit list and its update functions (`add`, `rename`, `toggle`) lives in `HabitsProvider` inside `src/HabitsContext.js`, so any change made on one screen immediately updates the other.

## What this project taught me

Implementing immutable array and object updates in `src/logic/habits.js` alongside React Context showed how keeping pure business logic separate from React Native UI makes automated verification fast and reliable. Handling local timezone dates (`getFullYear`, `getMonth`, `getDate`) instead of UTC `toISOString()` reinforced why calendar-day bugs happen near midnight, and passing only `habitId` between native stack screens keeps state synchronized without duplication. As a next step, adding `AsyncStorage` persistence would save habits across app restarts.
