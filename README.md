# Mohar

**See where every rupee flows.**

Mohar is a money tracker for everyone, launching in Nepal first. It reads your bank and wallet
messages on the phone, sorts every payment into one timeline with real names, and keeps track of
the people your money moves between. One codebase runs on Android and iOS.

> Messages never leave this phone. Raw SMS and notification text are read on the device and are
> never stored, logged, synced or sent anywhere.

- **App name:** Mohar (the design system is published as "TrackFlow")
- **Package / bundle ID:** `com.samarpan.mohar`
- **Version:** 1.0.2 (Android versionCode 3)
- **Platforms:** Android (full capture), iOS (paste and manual entry)

---

## Contents

1. [What Mohar does](#what-mohar-does)
2. [Screens](#screens)
3. [How capture works](#how-capture-works)
4. [Money, balances and totals](#money-balances-and-totals)
5. [People, lending and settling](#people-lending-and-settling)
6. [Accounts, sign-in and sync](#accounts-sign-in-and-sync)
7. [Privacy](#privacy)
8. [Tech stack](#tech-stack)
9. [Architecture](#architecture)
10. [Data model](#data-model)
11. [Project structure](#project-structure)
12. [Design system](#design-system)
13. [Getting started](#getting-started)
14. [Building for Android](#building-for-android)
15. [Checks and testing](#checks-and-testing)
16. [Roadmap to the full version](#roadmap-to-the-full-version)
17. [Rules for contributors](#rules-for-contributors)

---

## What Mohar does

| Area | What you get |
| --- | --- |
| **Automatic capture** (Android) | Reads bank and wallet SMS from the last 90 days, then new ones as they arrive, even with the app closed. Can also read payment alerts from wallet and bank apps. |
| **Paste a message** (everywhere) | Paste any bank or wallet message and Mohar reads the amount, bank, payee and date. Works on iOS, where SMS can't be read. |
| **Quick add** | Add cash spends with a keypad: Paid / Received, who, which account, category. |
| **Timeline** | Every payment grouped by day, with names, categories and accounts, plus a month summary card. |
| **Sort payments** | Known payees, transfers and trusted rules are filed for you. The rest wait in groups you sort with one tap or swipe, with Undo. |
| **People** | Who owes you and who you owe, with Remind and Settle. |
| **Month** | Spending by category and week, compared with the previous month. |
| **Accounts** | One card per bank, wallet, card and Cash, with balances taken from bank SMS or set by you. |
| **Search** | Find payments by shop, person, category, bank, note or amount. |
| **Evening reminder** | One line a day about your spending, skipped if you already opened Mohar that evening. |
| **Cloud account** (optional) | Email or Google sign-in, offline-first sync of your entries across reinstalls and phones. |
| **Local formats** | Currency, separators and calendar follow your phone; Bikram Sambat dates as an option (default on in Nepal). |

---

## Screens

Built with Expo Router (file-based routes under `src/app`).

### Tabs

| Tab | Route | Contents |
| --- | --- | --- |
| Timeline | `(tabs)/index` | Top bar (you, month picker, search, bell), month summary card, review banner, day cards, nudges |
| People | `(tabs)/people` | Everyone you lend to, borrow from or pay back, with totals |
| Add | `add` | Quick add sheet (centre button of the tab bar) |
| Month | `(tabs)/month` | Month picker, week chart, category list, month-over-month changes |
| Accounts | `(tabs)/accounts` | Stacked account cards, Set balance, Merge, "doesn't add up" warnings |

### Other screens

| Route | Purpose |
| --- | --- |
| `review` | Needs a look queue, likely duplicates first |
| `payment/[id]` | Payment detail: category, name, note, transfer, lent / paid back, "This is a person" |
| `person/[id]` | A person's history and balance, Remind and Settle |
| `search` | Payment search with All / Money out / Money in / Needs a look chips |
| `paste` | Paste a bank or wallet message |
| `capture` | Settings → SMS and alerts (permissions, rescan, reminder time) |
| `capture-check` | "See what was skipped": redacted formats Mohar couldn't read, shareable |
| `settings` | Capture, currency, dates (Gregorian / Bikram Sambat), theme, hide amounts, about |
| `profile` | Photo, name, profession, About you, account and sync, sign out |
| `cloud` | Account and sync status, conflicts (keep phone or account version) |
| `auth/callback`, `auth/new-password` | Email confirmation and password reset links (`mohar://auth/callback`) |

### First run (`(onboarding)`)

Welcome → Account (create, sign in, or continue without one) → Name → Bank SMS → Import last 90 days →
Check your balances → Timeline. Without SMS: wallet and bank app alerts, or payments by hand. A 5-step progress bar shows the way.
Returning users can restore from their account.

---

## How capture works

All parsing runs on the phone in TypeScript (`src/features/onboarding/parseSms.ts`), fed by a small
native module generated from `plugins/`.

### Sources

1. **90-day import:** reads the inbox once in 200-message batches.
2. **Catch-up:** every time Mohar opens or returns to the front, it reads from 6 hours before the last scan.
3. **New-SMS task:** a manifest receiver (`MoharSmsReceiver`) starts a headless JS task when an SMS
   arrives, even with the app closed, and posts one "Paid Daraz Rs 799" style alert that opens Review.
   No message text is passed from the receiver to JS.
4. **App alerts** (no SMS permission needed): a notification listener (`MoharAlerts.kt`) watches
   only a fixed list of wallet and bank apps (eSewa, Khalti, Nabil, Global IME,
   Machhapuchchhre). Alerts without an amount are dropped in Kotlin, unread. It never watches messages apps:
   Google Play bans getting SMS any other way than the SMS permission.
5. **Paste a message:** the same parser with no sender check; the date is read from the text.

All paths share one scan, one at a time, so a payment is never saved twice.

### What is read

- About 30 Nepali banks and wallets by sender ID (NABIL, GIBL, SBL_ALERT, ESEWA…), short codes by the
  bank named in the text, and unknown senders only when the message has an account number, balance or reference.
- Formats: NPR, NRs, Rs, रू with Nepali digits; debited / credited, Dr / Cr, withdrawn, deposited,
  paid / sent / transferred to, received from, and Nepali डेबिट / क्रेडिट / जम्मा.
- The printed balance is kept as `balance_after`. ATM withdrawals and wallet loads are transfers.
- Payee and payer come from "at / to / A/C of / from / by". Known merchants get a fixed name and category.

### What is skipped

OTPs, personal senders, phone-network senders (NTC, Ncell), failed / reversed / pending payments,
"will be debited", due reminders, payment requests, promos, foreign-currency card spends and messages
with two different amounts.

### Deduplication

Each SMS payment gets a hashed `source_key` (never the message). On a reinstall or new phone, a payment
with the same bank, amount and printed balance within a minute is skipped. An alert and the inbox copy
of the same SMS become one payment.

### Smart sorting

- **Shop or person:** shop words (pasal, kirana, mart, traders, pvt, hotel, cafe…), QR / Fonepay / card
  payments are shops; plain 2–3 word names on transfers are people.
- **Same payee, many spellings:** names compare without case, spaces or punctuation, and against saved aliases.
- **Learning from you:** picking a category for a payee files their other unsorted payments the same way.
- **Transfer detector:** payments to your own name, bank debits to eSewa / Khalti / IME Pay / Prabhu Pay,
  and matching amounts leaving one account and arriving in another within 30 minutes become transfers.
- **Likely duplicates:** same account, direction and amount within 3 minutes are flagged, never deleted.

Missing a bank format? Import → "See what was skipped" shows redacted samples (digits as `#`, names as
`[name]`) that can be shared so new formats can be added.

---

## Money, balances and totals

- **Money is integer minor units** (paisa, cents) everywhere: `number` in TypeScript, `bigint` in Postgres.
  It is formatted only at the edge through `src/lib/money.ts` and the `<Money>` component.
- **Balance** = the newest known balance + every payment after it. A known balance is the one a bank prints
  in an SMS or one you set; the newer wins. With neither, it is added up from payments and labelled so.
- When a bank's balance disagrees with Mohar's sum, Accounts shows "Rs X doesn't add up".
- **Spent** = money out, excluding transfers and categories marked as not spending (lending, savings…).
- **Money in** counts income tags (Salary, Business income, Interest, Remittance, Freelance, Rent received,
  Gifts, Refund & cashback…) and leaves out your own money coming back (savings withdrawals, IPO refunds,
  borrowed money, repayments).
- **Available** = the sum of all account balances.

---

## People, lending and settling

- On a payment, "Lent to Ram" adds a ledger entry and moves Ram to People.
- "Ram paid you back" on money in records a repayment, capped at what Ram owes.
- The person screen shows the running balance, **Remind** (a ready-to-send, polite message) and
  **Settle** ("Ram paid back Rs 2,000" or "Paid Ram Rs 2,000").
- Ledger amounts: positive means they owe you, negative means you owe them.

---

## Accounts, sign-in and sync

- **No account needed.** Everything works offline on the phone. Signing in is optional.
- **Sign-in:** email and password (with confirmation and reset links that open the app) or Google
  (name, email and photo only).
- **Offline-first sync** (`src/sync`): rows are written to SQLite and marked `dirty`; the sync engine pushes
  them to Supabase when online and pulls changes back. Conflicts are saved locally so you can keep either
  the phone or the account version.
- **About you** answers (age band, status, goal, money used, income band, field of work) personalise
  nudges and sync to your profile. Only aggregated, anonymous counts are visible to the team.
- **Signing out** keeps your payments on the phone.

---

## Privacy

| Data | Where it lives |
| --- | --- |
| Raw SMS and notification text | Read in memory on the phone only. Never stored, logged, synced, sent to analytics or crash reports. |
| Parsed payments, accounts, people, categories | Local SQLite; synced to your Supabase account only if you sign in |
| Earlier versions of synced records | Kept in `sync_history` until the account is deleted |
| Usage data (screens, feature events, phone model, IP address, approximate city) | PostHog, signed in or not. Never amounts, names, notes or message text |
| Android backup | If the phone has backup on, Google can hold a copy of the local database in the user's own account |
| Profile photo | Stays on the phone |
| Settings | Local only |

Mohar never sends SMS and never reads personal messages. It asks for SMS access but never requires it:
"Continue without SMS" is always available, as Google Play expects.

---

## Tech stack

| Layer | Choice |
| --- | --- |
| App | Expo SDK 58, React Native 0.88, React 19, TypeScript (strict), React Compiler |
| Navigation | Expo Router (typed routes) |
| Local data | expo-sqlite + Drizzle ORM, `useLiveQuery` |
| Backend | Supabase (Postgres, Auth with PKCE) |
| Lists and sheets | FlashList, @gorhom/bottom-sheet |
| Animation | Reanimated 4, Gesture Handler |
| UI | lucide-react-native icons, react-native-svg, expo-linear-gradient |
| Fonts | Inter Tight (titles, amounts), Manrope (text) |
| Dates | Gregorian and Bikram Sambat (`@remotemerge/nepali-date-converter`) |
| Native Android | Kotlin SMS reader, notification listener and reminder alarm, generated by config plugins |
| Background | Headless JS tasks |

---

## Architecture

```mermaid
flowchart LR
  subgraph Phone
    SMS["Bank SMS / wallet alerts"] --> Native["Kotlin module (plugins/sms)"]
    Paste["Paste a message"] --> Parser
    Native --> Parser["parseSms.ts (on-device)"]
    Parser --> DB[("SQLite via Drizzle")]
    QuickAdd["Quick add"] --> DB
    DB --> Screens["Screens (useLiveQuery)"]
    DB <--> Sync["src/sync engine"]
  end
  Sync <--> Supabase[("Supabase Postgres + Auth")]
```

Key rules the architecture enforces:

- **Screens read only from local SQLite.** They never call Supabase; only `src/sync` does.
- **IDs are UUIDs made on the device.** Deletes are soft (`deleted_at`).
- **Platform-only code lives behind modules** with a fallback for the other platform
  (`src/lib/smsReader.ts`, `src/lib/captureAccess.ts`).
- **Locale comes from the phone and Settings** (`src/lib/locale.ts`, `src/lib/settings.ts`); dates go through
  `src/lib/calendar.ts`. Nothing hard-codes "Rs", lakh grouping or Nepal time.

---

## Data model

Local SQLite (`src/db/schema.ts`) mirrors the Supabase tables. Every synced table has `id` (UUID),
`updated_at`, `deleted_at` and a local-only `dirty` flag.

```mermaid
erDiagram
  accounts ||--o{ transactions : "account_id / to_account_id"
  counterparties ||--o{ transactions : "counterparty_id"
  categories ||--o{ transactions : "category_id"
  counterparties ||--o{ ledger_entries : "counterparty_id"
  transactions ||--o{ ledger_entries : "transaction_id"
  categories ||--o{ category_rules : "category_id"

  accounts {
    text name
    text kind "bank, wallet, cash, card"
    text institution
    text last4
    json aliases
    int opening_balance
    text balance_as_of
  }
  counterparties {
    text name
    text kind "person, merchant, employer, other"
    json aliases
    text hue
    text default_category_id
  }
  categories {
    text name
    text icon
    text hue
    text direction
    bool excluded_from_spending
  }
  transactions {
    text direction "in, out, transfer"
    int amount "minor units, > 0"
    text occurred_at
    text source "manual, sms, notification, import"
    text source_key "hash, never the message"
    int balance_after
    bool needs_review
    text note
  }
  ledger_entries {
    int amount "+ they owe you, - you owe them"
    text kind "lent, borrowed, repayment, split, adjustment"
    text occurred_at
    text due_on
  }
  category_rules {
    text key "QR merchant, or account + method + amount band"
    int hits "files on its own from 3"
    int overrides "each one resets hits"
    text last_used
  }
```

Local-only tables: `settings` (key/value JSON) and `sync_conflicts` (recovery snapshots).
Local-only transaction columns: `payment_method`, `merchant_code`, `review_key`, `auto_sorted`, `unsorted`.
`category_rules` needs `supabase/migrations/20261215120000_category_rules.sql` on the server before it syncs.
Server migrations are in `supabase/migrations/`; local migrations in `src/db/migrations/`.

---

## Project structure

```
src/
  app/            Expo Router screens: (tabs), (onboarding), auth, payment, person, settings…
  features/       Feature logic and components
    about/          About you answers and rules
    accounts/       Account cards, balance maths, sheets
    capture/        Live capture, transfer detector, import nudge, SMS check
    month/          Month selectors, week chart, category list
    onboarding/     SMS parser, scan, import, first-run flow
    payment/        Payment detail logic
    people/         People list and balances
    quick-add/      Quick add sheet pieces
    reminder/       Evening reminder text and stats
    search/         Payment search
    timeline/       Timeline, day cards, top bar, bell sheet
  db/             Drizzle schema, client, mutations, migrations, seeds
  sync/           The only code that talks to Supabase
  lib/            money, locale, calendar, BS dates, currencies, settings, SMS reader bridge
  ui/             Design-system primitives: Money, Avatar, Button, Sheet, Keypad, theme…
  i18n/en.ts      Every string in the app
plugins/          Expo config plugins and Kotlin sources (SMS reader, alerts, reminder, build tweaks)
supabase/         Supabase config and SQL migrations
docs/             Design spec, screen references, flow notes
tests/            Node tests for the SMS parser and capture rules
```

---

## Design system

The source of truth for UI is [docs/design/spec.md](docs/design/spec.md), taken from the Mohar design
system (published as "TrackFlow"). Screen references live in `docs/design/screens/`.

- Colours, spacing, radii, shadows and type come only from `src/ui/theme.ts`; no hex in components.
- Light and dark mode follow the system (or Settings).
- One gradient (brand → deep), used only on the month summary card and the primary account card.
- Amounts render through `<Money>` with tabular figures. **Debits are not red**; red means an error or
  overspending. Money in is green with a "+".
- People are round avatars, merchants are square. Lucide icons only, never emoji.
- Motion 150–250 ms, no bounce, respects reduce-motion. Touch targets at least 48 dp.
  Layouts hold at system font scale 1.3.
- Copy is plain and specific: "Paid Ram Rs 500", never "Transaction successful!".

---

## Getting started

### Requirements

- Node.js (LTS) and npm
- Android Studio with an emulator or a physical Android phone (USB debugging on)
- For iOS: macOS with Xcode
- A Supabase project (only needed for sign-in and sync)

SMS capture needs a development build. Expo Go cannot read SMS.

### Setup

```sh
git clone https://github.com/SamarpanKc/mohar.git
cd mohar
npm install
```

Create `.env` in the project root (it is git-ignored):

```sh
EXPO_PUBLIC_SUPABASE_URL=https://<your-project>.supabase.co
EXPO_PUBLIC_SUPABASE_KEY=<your-anon-key>
# Optional: seed demo data in dev builds
# EXPO_PUBLIC_DEMO_DATA=true
```

Apply the database migrations to your Supabase project:

```sh
npx supabase link --project-ref <your-project-ref>
npx supabase db push
```

In the Supabase dashboard, set by hand:

- Auth → URL Configuration → Redirect URLs: add `mohar://auth/callback`
- Auth → Providers → Email: Confirm email on
- Auth → SMTP: a custom SMTP sender (the built-in one only reaches team members)

### Run

```sh
npx expo run:android     # build and install the dev client on Android
npx expo start           # start Metro for later JS-only changes
npx expo run:ios         # iOS (macOS only)
```

JS changes only need a reload. After any Kotlin, manifest or `app.json` plugin change, rebuild with
`npx expo run:android`.

---

## Building for Android

`android/` is generated; never edit it by hand. Native settings go in `app.json` or `plugins/`.

```sh
npx expo prebuild --platform android --no-install
npx expo run:android
```

### Release APK

Release builds are signed with the upload key named in `~/.gradle/gradle.properties`:

```properties
MOHAR_UPLOAD_STORE_FILE=...
MOHAR_UPLOAD_STORE_PASSWORD=...
MOHAR_UPLOAD_KEY_ALIAS=...
MOHAR_UPLOAD_KEY_PASSWORD=...
```

Without them, builds fall back to the debug key. The key and passwords never go in this repo; losing
the key means the app can't be updated.

```sh
cd android
./gradlew assembleRelease -PreactNativeArchitectures=arm64-v8a,armeabi-v7a
```

Output: `android/app/build/outputs/apk/release/app-release.apk` (runs on 64- and 32-bit phones).

> Sideloaded APKs: Android greys out the notification-access switch until
> App info → ⋮ → Allow restricted settings.

---

## Checks and testing

```sh
npx tsc --noEmit
node --test tests/capture.test.cjs
node --test tests/budgetWeek.test.cjs
node --test tests/ledger.test.cjs
```

Device acceptance checklist:

- Sign-up with confirmation email; Forgot password → reset link → new password
- Wrong password, offline sign-in, continue without an account
- Grant / deny / block SMS and notifications; revoke SMS mid-scan
- Scan an empty inbox, scan supported messages, rescan without duplicates
- Category and transfer edits update Month totals
- Evening reminder fires at the set time, is skipped after opening Mohar past 6 pm, survives a restart
- Light and dark mode, system font scale 1.3

---

## Roadmap to the full version

What is built today and what completes the full app. Screen numbers refer to the design system.

| Feature | Screen | Status |
| --- | --- | --- |
| Welcome, intro, setup, 90-day import, first look | 01–05 | Built |
| Timeline with states, month summary, nudges | 06–07 | Built |
| Needs a look review queue | 08 | Built |
| Quick add and party picker | 09–10 | Built |
| Payment detail (category, name, transfer, lent / paid back) | 11 | Built |
| Search | 13 | Built |
| Capture: SMS reading and payment alerts (Android) | 14 | Built |
| People, person history, Remind, Settle | 15–18 | Built |
| This month and categories | 19–20 | Built |
| Accounts and account detail, Set balance, Merge | 22–23 | Built |
| Settings, profile, About you | 24 | Built |
| Account sign-in and offline sync (your entries come back on a new phone) | 25 | Built |
| Backup export / import file | 25 | Planned |
| Paste a message | 27 | Built |
| Help read a bank (redacted format sharing) | 28 | Built |
| Evening reminder and bell | — | Built |
| Split a payment between people | 12 | Planned |
| Recurring payments (rent, subscriptions, EMIs) with upcoming warnings | 21 | Planned |
| App lock (PIN / biometrics) | 26 | Planned |
| Home-screen widget | 29 | Planned |
| Share to Mohar from any app (iOS and Android share sheet) | — | Planned |
| Budgets and overspending alerts | — | Planned |
| Nepali language (Devanagari) UI | — | Planned |
| More banks and countries beyond Nepal | — | Ongoing |
| Google Play and App Store release | — | Planned |

---

## Rules for contributors

The full rules for people and coding agents are in [AGENTS.md](AGENTS.md). The short version:

- Money is integer minor units. Never floats.
- No hard-coded currency, digit grouping, calendar or timezone.
- Raw SMS and notification text never leave the device.
- Screens read local SQLite; only `src/sync` talks to Supabase.
- UUIDs from the device, soft deletes.
- TypeScript strict, no `any`. Ask before adding a dependency.
- Never edit `android/` by hand.
- Read [docs/design/spec.md](docs/design/spec.md) before any UI work.

Further reading: [docs/auth-and-sms.md](docs/auth-and-sms.md) covers the sign-in flow, capture paths,
parsing rules, balances, month totals and the reminder in full detail.

---

## License

See [LICENSE](LICENSE).
