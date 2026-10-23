# Phase 1 prompts for Antigravity

Phase 1 ends with a timeline that looks like Screen 06 in light and dark, and a working
Quick add sheet (Screen 09), all offline on your phone. Manual entry only.

All exact values live in `docs/design/spec.md`. The prompts point to its sections
instead of repeating numbers, so there is one place to fix a value.

Reference images (from the TrackFlow design system, light and dark side by side):
- `docs/design/screens/NN-name.png`: every screen, numbered as in the spec.
- `docs/design/components-light.png` and `components-dark.png`: every component, labelled.

The live design system is at https://claude.ai/artifact/J7C5k18jtMB1kBLFMkZcrD.
The old Figma file is superseded; don't attach its frames.

## How to run them

1. One new Agent conversation per prompt, in order. Don't run two at once.
2. Attach the images named under each prompt. The agent builds closer to a picture than to a description.
3. Read the plan it shows you before saying go. Push back if it adds libraries or files you didn't expect.
4. Check the result on the phone (`npx expo start`), in light and dark mode.
5. Commit after each prompt passes: `git add -A` then `git commit -m "Phase 1: <prompt name>"`.

## Before prompt 1 (you, not the agent)

Save the current state first:
```powershell
git add -A
```
```powershell
git commit -m "Expo project with build fixes and design spec"
```

Install the icon, gradient and font packages, and drop the old font:
```powershell
npx expo install react-native-svg lucide-react-native expo-linear-gradient @expo-google-fonts/inter-tight @expo-google-fonts/manrope
```
```powershell
npm uninstall @expo-google-fonts/noto-sans
```
```powershell
npx expo run:android
```

`react-native-svg` and `expo-linear-gradient` are native, so this one rebuild is needed.
After it, Phase 1 needs no more rebuilds.

---

## Prompt 1 · Theme and UI primitives

Attach: `docs/design/components-light.png` and `docs/design/components-dark.png`.

```text
Read AGENTS.md, then docs/design/spec.md sections 1 to 5 and 8.

Build the design foundation exactly as specified. No screens yet.

1. src/ui/theme.ts
   - colors.light and colors.dark with exactly the 30 token names and hex values in spec §1.
   - spacing (4, 8, 12, 14, 16, 20, 24, 32, 40), radius (sm 8, md 12, avatarSquare 14, field 16,
     lg 22, xl 28, full 999) and shadows (shadowSm, shadowFloat, shadowStack per scheme) from spec §3.
   - type: the 18 styles in spec §2 with fontFamily per weight (InterTight_500Medium,
     InterTight_600SemiBold, Manrope_500Medium, Manrope_600SemiBold, Manrope_700Bold),
     fontSize, lineHeight, letterSpacing. Never fontWeight.
   - gradient: { colors: [brand, deep], start: {x:1,y:0}, end: {x:0,y:1} } per scheme.
2. src/ui/useTheme.ts: returns { colors, spacing, radius, shadow, type, gradient, scheme } for the system color scheme.
3. src/app/_layout.tsx: load the five font weights with useFonts from @expo-google-fonts/inter-tight
   and @expo-google-fonts/manrope, keep the splash screen until they load, set the root
   background to colors.surface, edge-to-edge, status bar style follows the scheme.
4. src/ui/Text.tsx: <Text variant="body" color="inkMuted">. Variants = spec §2 style names.
   All amount* variants get fontVariant ['tabular-nums']. includeFontPadding false.
   Respect system font scale (do not disable it).
5. src/lib/money.ts: toPaisa(text) and formatRs(paisa, direction) where direction is 'out' | 'in' | 'reduce'.
   Lakh grouping written by hand (do not rely on Intl). Rules in spec §8.
   Examples that must hold: 45000 → "Rs 450"; 26140000 → "Rs 2,61,400"; 125050 → "Rs 1,250.50";
   in 8500000 → "+ Rs 85,000"; reduce 50000 → "− Rs 500" (U+2212). toPaisa("1,250.5") → 125050.
6. src/ui/Money.tsx exactly per spec §5 Money: sign, a smaller "Rs", the integer, smaller paisa,
   all on one baseline; sizes sm/row/card/hero/xl; colors out ink, in moneyIn, reduce ink; masked.
7. src/ui/Icon.tsx: wraps lucide-react-native, size 24, strokeWidth 1.8 (2 to 2.2 below 20),
   color from a token name. Names from spec §4.
8. src/ui/ primitives, each exactly per spec §5 including pressed and disabled states:
   Button, IconButton (48 hit area), Chip, SegmentedControl, Avatar (person round, merchant square),
   Nudge, EmptyState, Keypad.
9. src/app/dev/ui.tsx: a dev-only screen (return null unless __DEV__) showing every primitive,
   every variant, and the formatRs examples above, in the same order as the attached images.

Show me the plan and the file list first. No new dependencies.
Done means: the dev screen on my phone matches the attached images in light and dark mode,
and every formatRs example prints exactly as written.
```

---

## Prompt 2 · Local database and dates

```text
Read AGENTS.md, then docs/design/spec.md §8 and §9.

1. Set up expo-sqlite + Drizzle following Drizzle's official Expo SQLite guide:
   drizzle.config.ts, Metro sourceExts for .sql, babel-plugin-inline-import, migrations
   applied in src/app/_layout.tsx with useMigrations (show nothing until they finish,
   show a plain error message if they fail).
2. src/db/schema.ts: tables accounts, counterparties, categories, transactions, ledger_entries.
   They mirror the Supabase schema in supabase/migrations if it exists, otherwise the
   build guide: snake_case column names, text UUID ids (expo-crypto randomUUID),
   amounts as integer paisa, timestamps as ISO UTC text, deleted_at for soft delete,
   and a local-only integer column dirty (default 1). Unique index on transactions.source_key.
   Index on transactions.occurred_at.
   Also store per row what the design needs: counterparties.kind ('merchant' | 'person' | 'employer')
   and counterparties.hue ('sky' | 'coral' | 'amber' | 'mint') for people; categories.icon (a Lucide
   name from spec §4) and categories.hue; accounts.kind ('bank' | 'wallet' | 'cash') and accounts.last4.
3. src/db/client.ts: open the DB with enableChangeListener true so useLiveQuery updates.
4. Seed the starter categories on first run, with the icon and hue from spec §1 and §4:
   Food & drinks, Groceries, Transport, Rent, Mobile & internet, Shopping, Health, Family support,
   Lending (excluded_from_spending), Salary (in), Repayment received (in, excluded_from_spending).
5. src/lib/date.ts for Bikram Sambat. Propose a BS<->AD conversion library (MIT, maintained,
   covers 2070-2100 BS) and WAIT for my OK before installing it. Then implement:
   toBS(date), bsMonthName(m), currentBsMonthRange() returning UTC start and end
   for the current BS month in Asia/Kathmandu (fixed UTC+05:45, Nepal has no DST),
   formatDayHeader(date) giving "Today", "Yesterday", "Kartik 4, Tuesday", or with the year
   when it is an older BS year, and formatTime(date) giving "6:42 pm".
6. src/db/seed-demo.ts: the demo data in spec §9, loaded only when __DEV__ and the
   transactions table is empty.

Plan first. Done means: the app starts on my phone with no errors, the dev UI screen still works,
and a temporary log prints today's BS date and the current BS month's UTC range.
I will check those dates against a printed Nepali calendar.
```

---

## Prompt 3 · Timeline and tabs

Attach: `docs/design/screens/06-timeline.png` and `docs/design/screens/07-timeline-states.png`.

```text
Read AGENTS.md, then docs/design/spec.md §5 and §6 (Timeline; People, Month and Accounts tabs).

1. src/app/(tabs)/_layout.tsx with a custom floating tab bar exactly per spec §5 Tab bar:
   Timeline, People, Add (center button), Month, Accounts, over the bottom fade.
   The app is edge-to-edge: place it from the bottom safe-area inset. The Add button opens /add.
2. Components in src/features/timeline/: TopBar (tab variant with avatar, month picker, search and
   bell pill), MonthSummary (the brand gradient card with expo-linear-gradient), ReviewBanner (Nudge,
   attention tone), DayHeader, DayCard, TransactionRow, TimelineEmpty, TimelineSkeleton.
   Every size, padding, color and text style from spec §5.
3. src/app/(tabs)/index.tsx (Timeline) per spec §6: data from SQLite with useLiveQuery only.
   The feed is one FlashList of day headers and day cards, newest first, with 130 bottom padding.
   Totals follow spec §6: transfers and excluded_from_spending categories are not spending.
   Merchants get a square avatar with their category icon; people a round avatar with initials.
   Needs-review rows show the attention dot and "Needs a look · {account}".
4. The eye button in the summary hides every amount on the screen (Money masked) until tapped again.
5. Review banner only when needs_review rows exist; tapping opens src/app/review.tsx,
   a placeholder screen with the back top bar and the text "Sorting comes in Phase 4."
6. People, Month and Accounts tabs: placeholder screens with the title and the empty states in spec §6.
7. Tapping a row does nothing yet, but shows the pressed state. The month picker and search
   do nothing yet.

Plan first. No new dependencies.
Done means: with the demo data, my phone shows the same rows, day headers ("Rs 680 spent",
"Rs 3,915 spent"), spacing and colors as the attached Screen 06, in both light and dark.
The month summary numbers will differ; that is expected.
Also: clear the app data and confirm the empty state from Screen 07 shows instead of the feed,
and that a slow load shows the skeleton rows, never a spinner.
```

---

## Prompt 4 · Quick add sheet

Attach: `docs/design/screens/09-quick-add.png` and `docs/design/screens/10-party-picker.png`.

```text
Read AGENTS.md, then docs/design/spec.md §5 (Sheet, Keypad, Chip, Segmented control, Button, Field rows)
and §6 Quick add.

Build src/app/add.tsx as a bottom sheet over the timeline using @gorhom/bottom-sheet
(already installed), with the overlay scrim and everything in spec §6 Quick add:
Paid / Received, the xl amount with caret, To / With rows, category chips, keypad, pinned Save button.

Behaviour:
- Keypad builds the amount as text; max 2 decimals; max 1,00,00,000; leading zeros removed.
  Convert with toPaisa on save. Each key press gives a light haptic (expo-haptics).
- "To" opens a second sheet laid out like the attached Screen 10: a search field, matching
  counterparties (merchant square, person round, with their last category), then
  "Add “{text}” as a new merchant" and "Add “{text}” as a person".
- "With" lists accounts; default = the last account used, else Cash.
- Category chips: the 4 most used with this party, else overall top 4, then "More" which opens
  the full list. The first chip is selected by default.
- Received switches the amount to "+ Rs" in moneyIn, the categories to income ones and the button
  to "Save · + Rs {amount}".
- Save is disabled until amount > 0 and a party is chosen. On save: insert the transaction
  (source manual, dirty 1, occurred_at now), light haptic, close the sheet; the new row shows the
  brandSoft highlight at the top of Today. No toast.
- Android back and the predictive back gesture close a sub-sheet first, then the main sheet.
- The keyboard never opens for the amount; only the party search uses the keyboard.
- The caret blinks unless reduce-motion is on.

Plan first. No new dependencies.
Done means: in airplane mode I add "Rs 350, Momo Hut, Food & drinks, Cash" in under 10 seconds,
it appears at the top of Today, and Today's total goes up by Rs 350.
The sheet matches the attached Screen 09 in light and dark.
```

---

## Prompt 5 · Check against the design

```text
Read AGENTS.md and docs/design/spec.md.

Audit the Phase 1 code against the spec. Do not add features. Report a list first, then fix
only what I approve:
1. Any hex color, font size, padding, radius or shadow in src/ that does not come from src/ui/theme.ts.
2. Any text not using <Text>, any amount not using <Money>, any fontWeight on a custom font.
3. Any gradient other than the month summary card, and any blur effect.
4. Any money-out amount shown in red or with a minus sign.
5. Any touch target under 48 x 48.
6. Missing accessibilityLabel on icon-only buttons (Add: "Add a payment", Search, Notifications,
   Hide amounts, Back, Close).
7. Layout at system font scale 1.3 on Timeline and Quick add: anything clipped or overlapping.
8. Edge-to-edge: content under the status bar, or the tab bar over the gesture bar.
9. Copy that breaks spec §7 (exclamation marks, "successfully", "Oops", Debit/Credit, he/she).
```

Then check these yourself on the phone before calling Phase 1 done:

- [ ] Timeline matches `screens/06-timeline.png` in light mode
- [ ] Timeline matches it in dark mode
- [ ] Empty and loading states match `screens/07-timeline-states.png`
- [ ] Quick add matches `screens/09-quick-add.png`
- [ ] Settings → Display → Font size at the largest step: nothing clipped
- [ ] Airplane mode: add, close the app, reopen: the payment is still there
- [ ] Empty state after clearing app data
