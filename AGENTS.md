# Mohar rules for coding agents

Money tracker for everyone, launching in Nepal first. Runs on Android and iOS
from one codebase. Captures transactions from bank SMS and wallet notifications
where the platform allows it (Android), and from paste/share everywhere.
One timeline for money and the people it moves between.

## Hard rules
- Money is integer minor units of the user's currency (paisa, cents; number in TS,
  bigint in Postgres). Never floats. Format only at the edge, through src/lib/money.ts.
- Currency, digit grouping, separators, calendar and timezone come from the phone
  (src/lib/locale.ts) and Settings (src/lib/settings.ts). Never hard-code "Rs",
  lakh grouping or Nepal time. Dates go through src/lib/calendar.ts (Gregorian by
  default, Bikram Sambat as an option).
- No platform-only APIs in screens. Anything Android- or iOS-only lives behind a
  module with a fallback for the other platform.
- Raw SMS and notification text never leave the device: not to Supabase,
  logs, analytics or crash reports.
- Payments, balances, bank accounts, people, notes, categories and the monthly limit never go
  to Supabase, signed in or not (the person asked for this on 2026-12-22). The account keeps only
  email, name, goal and money kinds. src/sync only reads back what older versions saved there.
- Screens read from local SQLite (Drizzle + useLiveQuery). Screens never call
  Supabase. Only src/sync talks to Supabase.
- IDs are UUIDs generated on the device. Deletes are soft (deleted_at).
- TypeScript strict, no `any`. No new dependency without asking me first.
- Never edit android/ by hand; it is regenerated. Native settings go in app.json or plugins/.

## Design rules
- Exact UI values (colors, type, spacing, component specs, screen layouts, copy) are in
  docs/design/spec.md, taken from the Mohar design system (published as "TrackFlow")
  (https://claude.ai/artifact/J7C5k18jtMB1kBLFMkZcrD). Read the spec before any UI work; don't guess values.
  The old Figma file "TrackFlow — App UI" is superseded; never build from it.
- Colors, spacing, radii, shadows and type come only from src/ui/theme.ts. No hex in components.
- Fonts: Inter Tight for titles and amounts, Manrope for text, one fontFamily per weight, never fontWeight.
- The brand gradient (brand → deep) is for the month summary card. Account cards on the Accounts tab each
  wear their own gradient from `accountGradients` in theme.ts (the person asked for this on 2026-12-19).
  No other gradients. No blur or glass effects on Android, except the timeline's top bar
  (src/ui/Blur.tsx, Android 12+, plain fade on Android 10 and 11); the tab bar uses the surfaceGlass color.
- Shadows only from theme, and only on things that float over content (shadowFloat; shadowSm on the pull-to-search field)
  or stack (shadowStack). Cards, pills and buttons sit flat. Borders only where they carry meaning: text fields,
  unticked checkboxes, switches that are off, dividers between rows. No emoji as icons.
- People are round avatars, merchants are square. Category colors come from the hue tokens.
- Amounts render through <Money>, tabular figures. Debits are not red;
  red means an error or overspending. Money in is moneyIn with a "+".
- One primary action per screen. Every list has a real empty state and loading state.
- Copy is plain and specific: "Paid Ram Rs 500", never "Transaction successful!".
  No exclamation marks, no "Welcome back".
- Things that move or scale use the tab bar's spring (`springs` in src/ui/theme.ts): `fluid` lands with a slight
  overshoot, `settle` has none (sheets, edges). Fades and presses are timed, 150–250 ms. Run it all on the UI thread
  and respect reduce-motion. No other springs, and no added motion on scrolling lists. Touch targets ≥ 48 dp.
  Layouts must hold at system font scale 1.3.

## Workflow
- Show me a plan before changing more than 3 files.
- After any Kotlin, manifest or app.json plugin change, tell me to rebuild
  with `npx expo run:android`. JS changes only need a reload.