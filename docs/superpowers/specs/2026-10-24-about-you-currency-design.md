# Part A: currency by location and "About you"

Status: approved design, 2026-10-24. Part B (bank SMS formats of other countries) is a separate spec.

## Goal

- Show the money of the country the user is in: NPR in Nepal, the local currency elsewhere.
- Ask a few onboarding questions that feel genuine and tell us who uses Mohar (age group, status, goal, money used, income band) and what they need.

Success: a new user in Nepal sees NPR without touching Settings; every user who finishes onboarding has a date of birth and a status; the team can count users by age group, status, goal and income band in Supabase.

## 1. Currency by location

`src/lib/locale.ts` gets `regionCurrency()`:

- Time zone `Asia/Kathmandu` or region `NP` → `NPR`.
- Otherwise the phone locale's `currencyCode`; fallback `USD` (unchanged).

No location permission, works offline. SIM country (native, rebuild) and GPS (permission) were considered and rejected.

`src/lib/settings.ts`:

- `defaultSettings().currency = regionCurrency()`.
- New `currencySource: 'auto' | 'you'`, default `'auto'`. Settings → Currency sets `'you'`.
- On launch (`src/app/_layout.tsx`, after settings load): if `currencySource === 'auto'` and there are no payments (`hasPayments()`), set `currency = regionCurrency()`.
- The existing switch to NPR when the first NPR bank SMS arrives (`scan.ts currencyFits`) stays and keeps `'auto'`.

## 2. "About you" questions

Route `src/app/(onboarding)/about.tsx`, one question per page, progress "2 of 5", Back on pages 2–5, Continue disabled until the page is valid.

| # | Question | Answers | Required |
|---|---|---|---|
| 1 | Date of birth | BS / AD segmented control (BS default when currency is NPR), then Day, Month, Year number fields | Yes |
| 2 | What do you do? | Student · Working professional · Self-employed or business · Other | Yes |
| 3 | What should Mohar help with most? | Track spending · Save more · Split with friends · Run a shop | Yes |
| 4 | Where is your money? | Bank · Wallet (eSewa, Khalti) · Cash · Card, any number | Yes, at least one |
| 5 | Monthly income | Bands below, plus "Prefer not to say" | No |

Date of birth rules (pure, `src/features/about/answers.ts`):

- BS dates convert to AD with the existing `src/lib/bs.ts`; stored as AD `YYYY-MM-DD`.
- Must be a real date, not in the future, age 13 or more (Google Play's family-policy floor). Under 13: "Mohar is for people 13 and older." and Continue stays off.
- Age 120 or more is rejected as a typo.

Income bands (`incomeBands(currency)`):

- NPR, INR: under 25K · 25K–75K · 75K–2L · 2L+
- USD, EUR, GBP, AUD, CAD: under 1K · 1K–3K · 3K–6K · 6K+
- Any other currency: page 5 is not shown.
- Stored as a band id (`b1`…`b4`, or `none`), never an amount.

Trust copy: each page has one "Why we ask" line, for example "To tell if a payment is your pocket money or your salary." The footer on every page reads "Stays on your phone. Synced only to your account. Never sold."

Uses of the answers inside the app:

- Goal picks the first timeline nudge after review items (Save more → this month vs last month; Split with friends → People; Run a shop → money in).
- Money used: no Bank and no Wallet chosen → the SMS setup step is skipped (Cash and manual entry only).

## 3. Flow

Welcome → Intro → Account → **About you** → SMS setup → Import → Check balances → Timeline.

- `continueAfterSignIn()` and the "Continue without an account" path go to About you when `aboutAnsweredAt` is empty, then continue as today.
- Users who finished onboarding before this change: on next launch, if `aboutAnsweredAt` is empty, the root layout opens About you once; finishing returns to the timeline.

## 4. Storage and insights

Local settings (`src/lib/settings.ts`, `src/db/settings.ts` KEYS): `birthDate`, `lifeStage`, `goal`, `moneyKinds` (string array), `incomeBand`, `aboutAnsweredAt`, `aboutSyncedAt`, `currencySource`.

Supabase migration `supabase/migrations/20261024120000_about_you.sql`:

- `profiles` add `birth_date date`, `life_stage text` (check: student, working, self_employed, other), `goal text` (check: track, save, split, shop), `money_kinds text[]`, `income_band text` (check: b1–b4, none), `about_answered_at timestamptz`.
- View `public.profile_insights`: counts by age group (13–17, 18–24, 25–34, 35–44, 45+), `life_stage`, `goal`, `income_band`. No grant to `anon` or `authenticated`; readable only from the dashboard (service role).
- Existing "update own profile" RLS covers the new columns.

`src/sync/profile.ts` gets `pushAboutYou()`: best effort, signed-in non-anonymous users only, updates the six columns. Called when About you finishes and from `refreshAccountProfile()` when `aboutAnsweredAt > aboutSyncedAt`; sets `aboutSyncedAt` on success. Offline keeps the answers on the phone.

Raw SMS rules are unchanged: nothing here reads or sends message text.

## 5. Testing

Node tests in `tests/capture.test.cjs`:

- `regionCurrency`: Kathmandu time zone, NP region, an Indian locale, no locale.
- Date of birth: valid AD, valid BS converted to AD, 31 Feb rejected, future rejected, age 12 rejected, age 13 accepted, age 120 rejected.
- `incomeBands`: NPR and USD band sets, unknown currency → none.
- Auto currency: re-evaluated only while `'auto'` with no payments.

Manual on device: new install in Nepal shows NPR; About you pages at font scale 1.3; finishing while signed in fills the Supabase profile row.

## Out of scope

Bank SMS formats outside Nepal (Part B), contact matching, editing answers later from Profile (follow-up).
