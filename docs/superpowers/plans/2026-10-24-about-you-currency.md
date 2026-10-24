# Currency by Location and "About you" Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Show the local currency from the phone's time zone and region, and ask five onboarding questions (date of birth, status, goal, money used, income band) saved locally and to Supabase.

**Architecture:** Pure rules (`regionCurrency`, `autoCurrency`, `birthDateFrom`, `incomeBands`, `skipsSms`) are unit-tested in Node; screens call them. Answers live in Settings (SQLite) and are pushed best effort to `profiles` from `src/sync/profile.ts`, the only module that talks to Supabase for them.

**Tech Stack:** Expo SDK 58, React Native 0.88, expo-router, TypeScript strict, Drizzle + expo-sqlite, Supabase, Node test runner (`tests/capture.test.cjs`, `load()` transpiles TS in a vm with stubbed imports).

**Spec:** `docs/superpowers/specs/2026-10-24-about-you-currency-design.md`

## Global Constraints

- No new dependency. No `any`. TypeScript strict.
- No platform-only APIs in screens; colors, spacing and type only from `src/ui/theme.ts`; one fontFamily per weight.
- Copy is plain, no exclamation marks; every About you page footer is exactly "Stays on your phone. Synced only to your account. Never sold."
- Touch targets ≥ 48 dp; layouts hold at font scale 1.3.
- Only `src/sync` talks to Supabase. Raw SMS text is never read or sent by this work.
- Date of birth stored as AD `YYYY-MM-DD`; age floor 13; age ≥ 120 rejected.
- Show a plan before changing more than 3 files (already approved via this plan); JS-only changes need a reload, no rebuild.

## Review Focus

1. A user who typed Settings → Currency must never have it replaced by the region rule on launch.
2. BS 2081-02-33 or AD 2026-02-30 must be rejected as invalid, not rolled into the next month.
3. A user in Nepal whose phone language is English (US) still gets NPR (time zone wins).
4. Finishing About you offline keeps the answers and pushes them on the next signed-in launch.
5. An existing onboarded user sees About you once, and finishing returns to the timeline, not to SMS setup.

---

### Task 1: Currency by location

**Files:**
- Modify: `src/lib/locale.ts` (add `regionCurrency`)
- Modify: `src/lib/settings.ts` (`currencySource`, `autoCurrency`, default currency)
- Modify: `src/db/settings.ts` (KEYS)
- Modify: `src/app/_layout.tsx` (apply on launch)
- Modify: `src/app/settings.tsx` (currency pick sets `currencySource: 'you'`)
- Test: `tests/capture.test.cjs`

**Interfaces:**
- Produces: `regionCurrency(locale?: Pick<DeviceLocale, 'timeZone' | 'regionCode' | 'currencyCode'>): string` (defaults to `deviceLocale()`).
- Produces: `Settings.currencySource: 'auto' | 'you'` (default `'auto'`); `autoCurrency(settings: Pick<Settings, 'currency' | 'currencySource'>, hasPayments: boolean, region: string): string | null` returns the new code or null when nothing changes.

- [ ] **Step 1: Write failing tests**

```js
test('region currency: Kathmandu time zone or NP region is NPR, else the locale', () => {
  const { regionCurrency } = load('src/lib/locale.ts', { 'expo-localization': { getLocales: () => [], getCalendars: () => [] } });
  assert.equal(regionCurrency({ timeZone: 'Asia/Kathmandu', regionCode: 'US', currencyCode: 'USD' }), 'NPR');
  assert.equal(regionCurrency({ timeZone: null, regionCode: 'NP', currencyCode: 'USD' }), 'NPR');
  assert.equal(regionCurrency({ timeZone: 'Asia/Kolkata', regionCode: 'IN', currencyCode: 'INR' }), 'INR');
});
test('auto currency changes only while automatic and empty', () => {
  const { autoCurrency } = load('src/lib/settings.ts', { react: {}, './locale': { deviceLocale: () => ({}), regionCurrency: () => 'NPR' } });
  assert.equal(autoCurrency({ currency: 'USD', currencySource: 'auto' }, false, 'NPR'), 'NPR');
  assert.equal(autoCurrency({ currency: 'USD', currencySource: 'you' }, false, 'NPR'), null);
  assert.equal(autoCurrency({ currency: 'USD', currencySource: 'auto' }, true, 'NPR'), null);
  assert.equal(autoCurrency({ currency: 'NPR', currencySource: 'auto' }, false, 'NPR'), null);
});
```

- [ ] **Step 2: Run** `node --test tests/capture.test.cjs` — Expected: the two tests FAIL (`regionCurrency is not a function`).
- [ ] **Step 3: Implement** `regionCurrency`, `autoCurrency`, `currencySource` (default `'auto'`, add to KEYS), `defaultSettings().currency = regionCurrency()`. In `_layout.tsx`, after `database.ready`, call `autoCurrency(getSettings(), hasPayments(), regionCurrency())` and `updateSettings({ currency })` when non-null. In `settings.tsx` `pick('currency', …)` also patch `currencySource: 'you'`.
- [ ] **Step 4: Run** `node --test tests/capture.test.cjs` and `npx tsc --noEmit` — Expected: all pass, no type errors.
- [ ] **Step 5: Commit** `git add src/lib/locale.ts src/lib/settings.ts src/db/settings.ts src/app/_layout.tsx src/app/settings.tsx tests/capture.test.cjs && git commit -m "Currency from time zone and region until you pick one"`

### Task 2: Answer rules

**Files:**
- Create: `src/features/about/answers.ts`
- Modify: `src/lib/settings.ts`, `src/db/settings.ts` (answer keys)
- Test: `tests/capture.test.cjs`

**Interfaces:**
- Produces types: `LifeStage = 'student' | 'working' | 'self_employed' | 'other'`, `Goal = 'track' | 'save' | 'split' | 'shop'`, `MoneyKind = 'bank' | 'wallet' | 'cash' | 'card'`, `IncomeBand = 'b1' | 'b2' | 'b3' | 'b4' | 'none'`.
- Produces: `birthDateFrom(input: { calendar: 'bs' | 'ad'; year: number; month: number; day: number }, today: Date): { ok: true; iso: string } | { ok: false; reason: 'invalid' | 'future' | 'tooYoung' | 'tooOld' }`. BS converts with `bsToLocal` and is valid only if `toBS(result)` round-trips to the input.
- Produces: `incomeBands(currency: string): { id: Exclude<IncomeBand, 'none'>; label: string }[] | null` — NPR/INR thresholds 25K, 75K, 2L; USD/EUR/GBP/AUD/CAD 1K, 3K, 6K; else null. Labels use `currencyInfo(code).symbol`.
- Produces: `skipsSms(kinds: readonly MoneyKind[]): boolean` — true when neither `'bank'` nor `'wallet'`.
- Produces Settings keys: `birthDate: string`, `lifeStage: LifeStage | ''`, `goal: Goal | ''`, `moneyKinds: MoneyKind[]`, `incomeBand: IncomeBand | ''`, `aboutAnsweredAt: string`, `aboutSyncedAt: string` (all default empty / `[]`).

- [ ] **Step 1: Write failing tests**

```js
const about = load('src/features/about/answers.ts', {
  '@/lib/bs': load('src/lib/bs.ts', { '@remotemerge/nepali-date-converter': require('@remotemerge/nepali-date-converter') }),
  '@/lib/currencies': { currencyInfo: (c) => ({ symbol: c === 'NPR' ? 'Rs' : c === 'USD' ? '$' : c }) },
});
const today = new Date(2026, 9, 24);
test('date of birth: real date, not future, 13 to 119', () => {
  assert.deepEqual(plain(about.birthDateFrom({ calendar: 'ad', year: 2000, month: 5, day: 14 }, today)), { ok: true, iso: '2000-05-14' });
  assert.equal(about.birthDateFrom({ calendar: 'ad', year: 2026, month: 2, day: 30 }, today).reason, 'invalid');
  assert.equal(about.birthDateFrom({ calendar: 'ad', year: 2027, month: 1, day: 1 }, today).reason, 'future');
  assert.equal(about.birthDateFrom({ calendar: 'ad', year: 2013, month: 10, day: 25 }, today).reason, 'tooYoung');
  assert.equal(about.birthDateFrom({ calendar: 'ad', year: 2013, month: 10, day: 24 }, today).ok, true);
  assert.equal(about.birthDateFrom({ calendar: 'ad', year: 1906, month: 1, day: 1 }, today).reason, 'tooOld');
});
test('date of birth in BS is stored in AD; impossible BS days are rejected', () => {
  const r = about.birthDateFrom({ calendar: 'bs', year: 2057, month: 1, day: 1 }, today);
  assert.equal(r.ok, true);
  assert.equal(r.iso, '2000-04-13');
  assert.equal(about.birthDateFrom({ calendar: 'bs', year: 2081, month: 2, day: 33 }, today).reason, 'invalid');
});
test('income bands by currency', () => {
  assert.deepEqual(about.incomeBands('NPR').map((b) => b.label), ['Under Rs 25K', 'Rs 25K–75K', 'Rs 75K–2L', 'Rs 2L+']);
  assert.deepEqual(about.incomeBands('USD').map((b) => b.label), ['Under $1K', '$1K–3K', '$3K–6K', '$6K+']);
  assert.equal(about.incomeBands('JPY'), null);
});
test('no bank or wallet skips the SMS step', () => {
  assert.equal(about.skipsSms(['cash', 'card']), true);
  assert.equal(about.skipsSms(['cash', 'wallet']), false);
});
```

- [ ] **Step 2: Run** `node --test tests/capture.test.cjs` — Expected: FAIL (`Cannot find answers.ts`). If BS 2057-01-01 does not map to 2000-04-13 with the real converter, use the converter's value and keep the round-trip check.
- [ ] **Step 3: Implement** `answers.ts` and the Settings keys.
- [ ] **Step 4: Run** tests and `npx tsc --noEmit` — Expected: pass.
- [ ] **Step 5: Commit** `git commit -m "About you answer rules: date of birth, income bands, SMS skip"`

### Task 3: About you screen and flow

**Files:**
- Create: `src/app/(onboarding)/about.tsx`
- Modify: `src/app/(onboarding)/_layout.tsx` (register `about`)
- Modify: `src/features/onboarding/afterSignIn.ts`, `src/app/(onboarding)/intro.tsx` (go to About you first when `aboutAnsweredAt` is empty)
- Modify: `src/app/_layout.tsx` (onboarded users with empty `aboutAnsweredAt` → `/(onboarding)/about?from=existing`)
- Modify: `src/i18n/en.ts` (`about` strings)

**Interfaces:**
- Consumes: Task 2 types, `birthDateFrom`, `incomeBands`, `skipsSms`; `pushAboutYou()` from Task 4 (call guarded; until Task 4 lands, call nothing).
- Produces: route `/(onboarding)/about` with param `from?: 'existing'`. Finishing saves `updateSettings({ birthDate, lifeStage, goal, moneyKinds, incomeBand, aboutAnsweredAt: new Date().toISOString() })`, then:
  - `from === 'existing'` → `router.replace('/(tabs)')`;
  - `skipsSms(moneyKinds)` → `updateSettings({ onboarded: true })` and `router.replace('/(onboarding)/balances')`;
  - otherwise → `continueAfterSignIn()` (it now sees `aboutAnsweredAt` set and routes to SMS setup or import as today).

- [ ] **Step 1: Build the 5 pages** per the spec table: page state in one component, progress "N of 5" (4 when `incomeBands(currency)` is null), Back on pages 2+, Continue disabled until valid. Date page: `SegmentedControl` BS/AD (BS default when currency is NPR), three number-pad `TextInput`s Day/Month/Year, error line from `birthDateFrom` reason: invalid "Check the date.", future "That date hasn't come yet.", tooYoung "Mohar is for people 13 and older.", tooOld "Check the year.". Status, goal and income use `PickerRow` rows; money uses multi-select rows. Each page: one "Why we ask" line; footer copy from Global Constraints.
- [ ] **Step 2: Wire the flow** in `afterSignIn.ts`, `intro.tsx` and the root layout as in Interfaces.
- [ ] **Step 3: Verify** `npx tsc --noEmit` passes and `node --test tests/capture.test.cjs` still passes.
- [ ] **Step 4: Commit** `git commit -m "About you onboarding screen and flow"`

### Task 4: Supabase profile fields and insights

**Files:**
- Create: `supabase/migrations/20261024120000_about_you.sql`
- Modify: `src/sync/profile.ts` (`pushAboutYou`, call from `refreshAccountProfile`)
- Modify: `src/types/supabase.ts` (profiles Row/Update)
- Modify: `src/app/(onboarding)/about.tsx` (call `pushAboutYou()` after saving)
- Test: `tests/capture.test.cjs`

**Interfaces:**
- Produces: `pushAboutYou(): Promise<boolean>` — no-op false when signed out, anonymous, `aboutAnsweredAt` empty, or `aboutSyncedAt >= aboutAnsweredAt`; on success updates `birth_date, life_stage, goal, money_kinds, income_band, about_answered_at` and sets `aboutSyncedAt`.
- SQL: columns and checks exactly as the spec §4; view `public.profile_insights(age_group, life_stage, goal, income_band, users)` grouped on age buckets 13–17, 18–24, 25–34, 35–44, 45+ computed from `birth_date`; `revoke all on public.profile_insights from anon, authenticated`.

- [ ] **Step 1: Write failing test**

```js
test('about you pushes once per change and only when signed in', async () => {
  const updates = []; let session = { user: { id: 'u1', is_anonymous: false } };
  const current = { aboutAnsweredAt: '2026-10-24T10:00:00Z', aboutSyncedAt: '', birthDate: '2000-05-14', lifeStage: 'student', goal: 'save', moneyKinds: ['bank'], incomeBand: 'none' };
  const api = load('src/sync/profile.ts', {
    '@/lib/settings': { getSettings: () => current, updateSettings: async (p) => Object.assign(current, p) },
    './auth': { signOut: async () => {} }, './identity': { identityOf: () => null, profilePatch: () => ({}) },
    './client': { supabase: { auth: { getSession: async () => ({ data: { session } }) },
      from: () => ({ update: (row) => ({ eq: async () => { updates.push(row); return { error: null }; } }) }) } },
  });
  assert.equal(await api.pushAboutYou(), true);
  assert.equal(updates[0].birth_date, '2000-05-14');
  assert.equal(await api.pushAboutYou(), false);
  session = null; current.aboutAnsweredAt = '2026-10-25T10:00:00Z';
  assert.equal(await api.pushAboutYou(), false);
  // Offline or a failed write leaves it pending for the next signed-in launch.
  assert.ok(current.aboutSyncedAt < current.aboutAnsweredAt);
});
```

- [ ] **Step 2: Run** — Expected: FAIL (`pushAboutYou is not a function`).
- [ ] **Step 3: Implement** the migration, `pushAboutYou`, the type additions and the two call sites.
- [ ] **Step 4: Run** tests and `npx tsc --noEmit` — Expected: pass.
- [ ] **Step 5: Commit** `git commit -m "Sync About you answers to profiles, add insights view"`

### Task 5: Goal picks the first nudge

**Files:**
- Modify: `src/app/(tabs)/index.tsx`
- Modify: `src/i18n/en.ts`

**Interfaces:**
- Consumes: `Settings.goal`, `monthSummary` (`spent`, `received`), `possibleDuplicates`.
- Order stays: duplicates → review → capture off. Only when none of those show: `save` → "Spent Rs X this month" nudge to `/(tabs)/month`; `split` → "Track who owes who" nudge to `/(tabs)/people`; `shop` → "Rs X came in this month" nudge to `/(tabs)/month`; `track` → nothing new.

- [ ] **Step 1: Implement** the branch in the header nudge.
- [ ] **Step 2: Verify** `npx tsc --noEmit` passes.
- [ ] **Step 3: Commit** `git commit -m "Timeline nudge follows your goal"`

### Task 6: Docs

**Files:**
- Modify: `docs/auth-and-sms.md` (Currency and About you sections, Supabase migration step)

- [ ] **Step 1: Document** the region rule, `currencySource`, the five questions, the flow, the push timing and `profile_insights`, and that `supabase db push` (or `npx supabase db push`) must run before signed-in use.
- [ ] **Step 2: Commit** `git commit -m "Docs: currency by location and About you"`
