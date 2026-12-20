# Mohar design spec

Source of truth for UI code. Every value here matches the **TrackFlow design system**:
https://claude.ai/artifact/J7C5k18jtMB1kBLFMkZcrD

If code and this file disagree, this file wins. If this file and the design system disagree, ask.

The design system has a card per screen (light and dark side by side) and a card per component.
Screens are numbered; refer to them as "Screen 06 Timeline", "Screen 09 Quick add".

The earlier Figma file *TrackFlow — App UI* (warm paper, teal, Noto Sans) is **superseded**. Don't build from it.

Design canvas is 412 × 917 dp (Android). All numbers below are dp.

---

## 1. Colors

Semantic tokens. Components use these names only, never hex. Light and Dark follow the
system setting (`useColorScheme`). 8-digit hex is `#RRGGBBAA`.

| Token | Light | Dark | Design-system name |
| --- | --- | --- | --- |
| `surface` | #EEF2F6 | #05080C | `surface` |
| `surfaceRaised` | #FFFFFF | #0F161E | `surface-raised` |
| `surfaceSunken` | #E3E9EF | #18212B | `surface-sunken` |
| `surfaceGlass` | #FFFFFFDB | #151E28E0 | `surface-glass` |
| `line` | #DCE3EA | #212C38 | `line` |
| `ink` | #0A1A2A | #EEF3F8 | `ink` |
| `inkMuted` | #4B5C6D | #A3B2C2 | `ink-muted` |
| `inkSubtle` | #55677A | #8394A7 | `ink-subtle` |
| `brand` | #0070B8 | #0975BE | `brand` |
| `onBrand` | #FFFFFF | #FFFFFF | `on-brand` |
| `brandText` | #0068AB | #5DB6F2 | `brand-text` |
| `brandSoft` | #E0EFFA | #0C2538 | `brand-soft` |
| `flow` | #007ECD | #007ECD | `flow` |
| `deep` | #003F67 | #003F67 | `deep` |
| `mist` | #F9FDFF | #F9FDFF | `mist` |
| `spark` | #C6F432 | #C6F432 | `spark` |
| `tileInk` | #0A1A2A | #0A1A2A | `tile-ink` |
| `hueSky` | #4AA3E2 | #4AA3E2 | `hue-sky` |
| `hueCoral` | #FF7155 | #FF7155 | `hue-coral` |
| `hueAmber` | #F7B53E | #F7B53E | `hue-amber` |
| `hueMint` | #2DBE93 | #2DBE93 | `hue-mint` |
| `moneyIn` | #0B7752 | #45D3A2 | `money-in` / `done` |
| `moneyInSoft` | #DCF4EA | #0C2B21 | `done-soft` |
| `attention` | #8A5300 | #F5B547 | `attention` / `medium` |
| `attentionSoft` | #FDF1DA | #33240B | `medium-soft` |
| `danger` | #C2381C | #FF8466 | `danger` / `urgent` |
| `dangerSoft` | #FCE8E3 | #3A1810 | `urgent-soft` |
| `scrimLight` | #FFFFFF2E | #FFFFFF2E | `scrim-light` |
| `scrimInk` | #0A1A2A1A | #0A1A2A1A | `scrim-ink` |
| `overlay` | #0A1A2A66 | #000000B3 | `overlay` |

What each is for:
- `surface` is the screen background. Content sits on `surfaceRaised` cards. `surfaceSunken` is for wells:
  keypad keys, search, segmented track, merchant avatars, skeletons.
- Text: `ink` names and amounts; `inkMuted` meta lines and descriptions; `inkSubtle` placeholders,
  the day total, trailing chevrons. All meet 4.5:1 on the three surfaces in both modes.
- `brand` fills the one primary button, the add button, checked boxes, the selected chart bar, with
  `onBrand` text. `brandText` is brand as text (links, ghost buttons, active tab). `brandSoft` is the
  active tab pill and the just-added row highlight.
- **The brand gradient:** `brand` → `deep`, light at the top right (expo-linear-gradient
  `start={{x:1,y:0}} end={{x:0,y:1}}`). Used on exactly two things: the month summary card and the
  primary account card. Text on it is `mist`; its bar fill and the "+ in" amount are `spark`.
- Category hues: Food & drinks `hueCoral`, Groceries `hueMint`, Transport `hueSky`,
  Mobile & internet `hueAmber`, Rent `spark`. Text and icons on a hue are always `tileInk`.
- Money out is plain `ink`. Money in is `moneyIn` with `+ `. **Never red for debits.**
  `danger` is only for errors and overspending; `attention` is for "needs a look", mismatches
  and upcoming recurring payments.

## 2. Type

Two families from `@expo-google-fonts/inter-tight` and `@expo-google-fonts/manrope`.
Inter Tight for titles and every amount; Manrope for everything people read.

On Android, custom fonts do not synthesize weights: set `fontFamily` per weight and never use `fontWeight`.

| Weight | fontFamily |
| --- | --- |
| Inter Tight Medium | `InterTight_500Medium` |
| Inter Tight SemiBold | `InterTight_600SemiBold` |
| Manrope Medium | `Manrope_500Medium` |
| Manrope SemiBold | `Manrope_600SemiBold` |
| Manrope Bold | `Manrope_700Bold` |

| Style | fontFamily | Size | Line height | Letter spacing | Used for |
| --- | --- | --- | --- | --- | --- |
| `amountXl` | InterTight_600SemiBold | 56 | 60 | -2.8 | Quick add and Settle amount |
| `amountHero` | InterTight_600SemiBold | 44 | 48 | -2 | The one hero amount on a screen |
| `amountCard` | InterTight_600SemiBold | 26 | 30 | -0.8 | Account card peeks, tiles, People totals |
| `amountRow` | InterTight_600SemiBold | 16 | 22 | -0.3 | Amounts in rows, right aligned |
| `amountSm` | InterTight_600SemiBold | 14 | 18 | -0.15 | Amounts inside sentences and summary rows |
| `titleScreen` | InterTight_600SemiBold | 32 | 36 | -0.96 | Tab screen titles ("People", "Accounts") |
| `titleSheet` | InterTight_600SemiBold | 20 | 26 | -0.4 | Sheet titles |
| `titleSection` | InterTight_600SemiBold | 18 | 24 | -0.27 | Card headings, centred top-bar titles, names on detail screens, empty-state titles |
| `keypadDigit` | InterTight_500Medium | 26 | 30 | 0 | Keypad keys |
| `bodyLg` | Manrope_500Medium | 16 | 24 | 0 | Onboarding copy |
| `bodyRead` | Manrope_500Medium | 15 | 22 | 0 | Descriptions, empty-state text |
| `body` | Manrope_600SemiBold | 15 | 21 | 0 | Party names, row titles, field values |
| `meta` | Manrope_500Medium | 13 | 18 | 0 | "{category} · {account}", row details |
| `label` | Manrope_700Bold | 14 | 18 | 0 | Buttons (md), month picker (15) |
| `chip` | Manrope_700Bold | 13 | 16 | 0 | Chips, segmented options, small buttons, day header label |
| `caption` | Manrope_700Bold | 12 | 16 | 0.12 | Tags, "Owes you" labels (11, uppercase, 0.33) |
| `eyebrow` | Manrope_700Bold | 12 | 16 | 0.72 | Uppercase line above a title, list section labels |
| `micro` | Manrope_700Bold | 11 | 14 | 0.22 | Tab bar labels, chart day labels |

- Every amount style also gets `fontVariant: ['tabular-nums']`.
- Set `includeFontPadding: false` on Android text.
- Layouts must still work at system font scale 1.3: text wraps, nothing is clipped.
- Nepali text later: Android falls back to the system Noto Sans Devanagari for Devanagari glyphs.
  No extra font is needed in Phase 1.

## 3. Spacing, radius, elevation

- Spacing: 4, 8, 12, 14, 16, 20, 24, 32, 40. Screen side margin 16 (24 on onboarding).
  Gap between top-level blocks on a screen: 14. Card padding: 20 (rows 18 horizontal).
- Radius: `sm` 8 (tags), `md` 12 (icon tiles), `avatarSquare` 14, `field` 16 (keypad keys, text fields),
  `lg` 22 (nudges, tiles), `xl` 28 (cards, sheets' top corners), `full` 999 (buttons, chips, tab bar).
- Shadows (React Native `boxShadow` strings; new architecture):

| Token | Light | Dark | Used on |
| --- | --- | --- | --- |
| `shadowSm` | `0 1px 2px #0A1A2A0F, 0 2px 6px #0A1A2A0D` | `0 1px 2px #00000080` | The pull-to-search field only |
| `shadowFloat` | `0 10px 30px -8px #0A1A2A33, 0 2px 8px #0A1A2A14` | `0 12px 32px -6px #000000CC` | Things that float over content: tab bar, undo bar |
| `shadowStack` | `0 -10px 24px -14px #0A1A2A66` | `0 -10px 24px -10px #000000CC` | Account cards over the one behind |

- Everything else is flat: cards, pills, buttons, chips and notices have no shadow and no outline. The step from `surface` to
  `surfaceRaised` (or `surfaceSunken`) is what separates them.
- Outlines only where they say something: text fields, unticked checkboxes, switches that are off. 1 dp `line` dividers
  go between rows, never around a group.
- No blur on Android, except the timeline's top bar on Android 12+ (see Top bar).
- Touch targets at least 48 × 48, even when the visible control is 44 or 36 (use `hitSlop`).

### Motion

- One spring for everything that moves or scales, the tab bar's (`springs` in `src/ui/theme.ts`):
  - `fluid`: damping 20, mass 0.9, stiffness 260. Lands with a slight overshoot.
  - `settle`: the same with damping 31 and overshoot clamped. For sheets and edges that must not pass their stop.
- Fades and the press-in are timed (120–250 ms). Scrolling lists and full-screen slides get no extra motion.
- Runs on the UI thread. Nothing is mounted midway, and reduce-motion switches at once.

## 4. Icons

Lucide icons (`lucide-react-native`, needs `react-native-svg`), size 24, `strokeWidth={1.8}`,
color from a token. At 14–18 dp use strokeWidth 2–2.2 so they keep their weight.

| Use | Lucide name |
| --- | --- |
| Tabs: Timeline · People · Month · Accounts | `List` · `Users` · `ChartColumn` · `Wallet` |
| Add (right of the tabs) | `Plus` (26, stroke 2.2) |
| Search · Notifications · Hide amounts | `Search` · `Bell` · `Eye` / `EyeOff` |
| Back · row chevron · month picker | `ChevronLeft` · `ChevronRight` · `ChevronDown` |
| More | `EllipsisVertical` |
| Needs a look · alert · sync error | `Tag` · `TriangleAlert` · `CloudOff` |
| Money in on the summary | `ArrowDownLeft` |
| Keypad delete | `Delete` |
| Paste a message · captured from SMS | `ClipboardPaste` · `MessageSquareText` |
| Accounts: bank · wallet · cash | `Landmark` · `Wallet` · `Banknote` |
| Categories: Food & drinks · Groceries · Transport · Mobile & internet · Rent · Shopping · Health · Salary | `Coffee` · `ShoppingBasket` · `Bus` · `Smartphone` · `House` · `ShoppingBag` · `Heart` · `BriefcaseBusiness` |
| Transfer · Split · Lent / paid back | `ArrowLeftRight` · `Split` · `ArrowUpRight` / `ArrowDownLeft` |
| Privacy | `ShieldCheck`, `Lock` |

Never use emoji as icons.

## 5. Components

Each has a card in the design system with its states. Sizes are exact.

### Money (`src/ui/Money.tsx`)
- Renders an amount from **integer paisa** through `formatRs`. Parts on one baseline, all `amount*` styles:
  - sign (`+ ` or `− `) at 85% of the size,
  - `Rs` at 58% of the size (50% for `amountHero`, 42% for `amountXl`), then a gap of 0.12 em,
  - the integer at full size,
  - paisa (only when non-zero) at 58%.
- Props: `paisa`, `direction` (`out` default, `in`, `reduce`), `size` (`sm` | `row` | `card` | `hero` | `xl`),
  `tone` (`moneyIn` | `danger` | `inkSubtle` override), `masked` (shows `Rs ••,•••`).
- Colours: out `ink`, no sign. In `moneyIn` with `+ `. Reduce `ink` with `− ` (U+2212).
- `accessibilityLabel`: the full string plus "paid" / "received", e.g. "Rs 450 paid".

### Avatar
- 44 × 44 by default (40 in pickers and splits, 64–72 on detail screens).
- **Person: round**, background = the person's hue, initials (2 letters) in `InterTight_600SemiBold`
  at 0.36 × size, colour `tileInk`. You (the signed-in person) are always `spark`.
- **Merchant: square**, radius 14, background `surfaceSunken`, the category icon at 0.5 × size
  in `inkMuted`, stroke 2. Unknown merchant: `CircleHelp` icon.

### Transaction row
- Full width, min height 68. Padding 10 vertical, 18 horizontal. Gap 14.
- Left: Avatar.
- Middle (flex 1, gap 3):
  - Party: `body`, `ink`, 1 line, ellipsis.
  - Meta: `meta`, `inkMuted`: `"{category} · {account}"`, e.g. `Food & drinks · Nabil ••4821`.
  - Needs review: an 8 × 8 `attention` dot, gap 5, `Needs a look` in `chip` style `attention`,
    then ` · {account}` in `meta` `inkMuted`.
  - No payee or category yet: party is `Paid` / `Received`, meta is `{time} · {account}`, and
    `Add a name` in `metaSm` `brandText` sits under the amount. It opens the name field.
- Right (aligned end, gap 3): `<Money size="row">`; optional second line in `Manrope_600SemiBold` 12/16 `inkSubtle`
  (for example `Balance Rs 2,000` on a person's history).
- Divider: 1 dp `line`, from x = 76 to 18 from the right edge, between rows only.
- Pressed: background `surfaceSunken`, Android ripple `surfaceSunken`.
- A just-saved row: background `brandSoft`, fading to transparent over 1.2 s.

### Day card
- Rows for one day sit in a card: `surfaceRaised`, radius 28, padding 4 vertical, overflow hidden.
- Day header above the card: padding 16 top, 6 bottom, 4 horizontal, space between.
  Left `chip` style `inkMuted`: `Today`, `Yesterday`, else BS date with weekday (`Kartik 4, Tuesday`).
  Right `Manrope_600SemiBold` 13 `inkSubtle`, tabular: `Rs 680 spent`. Hidden when 0.

### Month summary card
- Radius 28, padding 20 top, 20 horizontal, 18 bottom, gap 6. Background: the brand gradient (§1).
- Row 1 (min height 36, space between): `Spent so far in {BS month}` in `chip` style 13/18 `mist`;
  the hide-amounts IconButton (`glass`, 36).
- `<Money size="hero">` in `mist`.
- Bar: height 8, radius full, track `scrimLight`, fill `spark` at `spent / in` (max 100%). Margin 10 top, 6 bottom.
- Row 3 (space between, `Manrope_600SemiBold` 13 `mist`): `ArrowDownLeft` 16 + `+ Rs 85,000` (`amountSm`, `spark`) + ` in`;
  right `Rs 42,650 left` (`amountSm` + text). If spent > in: `TriangleAlert` 16 + `Rs 1,200 over` in `spark`.
- When nothing has happened yet this month, row 3 is `No payments yet this month`.
- Tap anywhere but a button: a soft `mist` light (radial, 140 radius, 38% at the centre) spreads from the finger
  and fades within 400 ms, with a selection haptic. It never pulses on its own; reduce motion turns it off.
- Each tap also switches the big amount: spent, `Average per day`, `Less than {month} by this day` (only when
  payments go back past last month's start). `ChevronsUpDown` 16 after the heading shows it can switch.
- Day line under the amount: 48 tall, 2 px `mist` line, `scrimLight` baseline, `spark` dot on today. Sliding along
  it shows that day's amount and date in the card. Hidden with the amounts, and when nothing is spent.
- Hide amounts: every Money in the app shows `Rs ••,•••`, on every screen, until the app restarts. While hidden, the
  other tabs show an `Eye` IconButton in the top bar that shows them again.
- The bell opens a sheet titled `Today`. It counts today's payments and the whole backlog apart:
  `2 payments today. 40 in total need a name.`

### Safe to spend today
- Under the month summary, current month only. `surfaceRaised`, radius `lg`, padding 12 / 16.
  Left: `Safe to spend today` (`body`) over `Rs 12,750 left for 15 days` (`meta` `inkMuted`). Right: `<Money size="card">`, `ChevronRight` 18.
- Today's share = (monthly limit − spent before today) ÷ days left, in whole major units, fixed for the day,
  and never above a normal day (limit ÷ days in the month). When ahead: `On track, Rs 4,000 to spare`. Shown minus what
  was spent today, and never more than confirmed balances hold.
- Share gone: `Today's share is spent` / `Rs 790 a day from tomorrow keeps you on track`. Limit gone: `Monthly limit reached`.
  Both in `ink`, no red and no amount.
- Tap opens a sheet with the sum line by line, then `Change limit`. Setting a limit shows what it means per day as you type,
  with up to two suggestions from your own spending.
- No limit yet: one offer card with `Set a monthly limit` and `Not now`. After `Not now` it lives in Settings › Spending.
- Week goal, inside the same card under a gap of 12: seven 8 × 8 dots (gap 5, Sunday first), then `meta` `inkMuted`
  `3 of 5 good days this week · Rs 1,240 kept this month`. A good day spends no more than that day's share: `moneyIn` dot.
  Over the share: `inkSubtle` dot, never red. Today: 1 px `brand` ring, judged tomorrow once late SMS are in. Days to come:
  1 px `line` ring. Before any spending: `surfaceSunken`. At 5 good days the line reads `Good week reached`, and from two
  weeks in a row `3 good weeks in a row`. A missed day or week never shows a message. Rupees kept hide with amounts.
  The sheet adds: `A good day is one where you spend no more than that day's share. 5 good days make a good week.`

### Nudge (review banner and notices)
- Radius 22, padding 14 vertical, 14 left, 16 right, gap 14. Icon tile 42 × 42, radius 12.
- `attention` tone (the review banner): background `attentionSoft`, icon tile `attention` with icon in `surfaceRaised`.
  Title `Manrope_700Bold` 15/20 `ink`: `{n} payment needs a look` / `{n} payments need a look`.
  Trailing `ChevronRight` 20 `inkMuted`. Only shown when n > 0. Whole banner is one pressable.
- `danger` tone (sync and save errors): `dangerSoft`, icon tile `danger`. Title plus one line of
  `meta` `inkMuted`. Not dismissible while the error lasts.
- `brand` tone (information): `surfaceRaised`, icon tile `brand` with `onBrand` icon.

### Top bar
- Min height 52, gap 8, below the status-bar inset + 6.
- Tab screens: your Avatar (48, `spark`) · month picker pill · spacer · action pill.
  - Month picker: height 48, padding 18 left / 14 right, radius full, `surfaceRaised`,
    `Manrope_700Bold` 15 `ink` (`Kartik 2083`), then `ChevronDown` 18 `inkSubtle`.
  - Action pill: height 48, radius full, `surfaceRaised`, padding 0 4, holding two
    44 IconButtons (Search, Bell with an 8 dp `danger` dot when unread).
- On the timeline the bar floats over the list. At the top it has no background. Over the first 48 of scrolling a
  `surface` fade comes in: solid behind the status bar, easing to transparent 24 below the bar, so rows melt
  under it with no edge. This is a fade like the one behind the tab bar, not the brand gradient.
  - Android 12+: the list is also blurred (`SoftBlur`, strongest at the top, three blurs that each fade out smoothly, no bands or grain, reaching 32 below the bar) and the
    `surface` fade is lighter, so each item's own colour glows through. No tint of its own.
  - iOS, Android 10 and 11: the fade only. On older Android, blur is slow enough to make scrolling stutter.
- Detail screens: Back IconButton (`surface`, 44) · centred title `titleSection` · one action or a 44 spacer.

### Tab bar
- Floats: 16 from each side, 22 above the bottom inset. Two parts, 12 apart: the tabs (height 64, radius full, padding 0 6)
  and the Add button (64 × 64 circle). Tabs background `surfaceGlass` at full opacity (rows showed through the labels),
  `shadowFloat` on both.
- Tabs in order: Timeline, People, Month, Accounts. Flex 1, height 52, radius full, icon 22 then `micro` label, gap 3.
  Inactive `inkMuted`. Active: background `brandSoft`, icon and label `brandText`, icon stroke 2.1.
  - Switching: the `brandSoft` highlight slides to the tapped tab on the bar's spring, and each tab it passes crossfades between
    its two colours while its icon grows from 0.9 to 1. Light tick. Reduce-motion switches at once.
  - Ripple: a tap sends a wave through the tabs (12 dp, 15 rad/s, decay 8, 1200 dp/s, gone in 0.8 s). Each tab is pulled toward
    the tap and back as it passes, the tapped one is squeezed, and a soft `brandText` light runs along the bar. None with reduce-motion.
- Add: `brand`, `Plus` 26 stroke 2.2 in `onBrand`. `accessibilityLabel` "Add a payment".
  - Tap: the bar expands. The tabs shrink into a 64 circle showing the current tab's icon, and a pill with Paid, Received
    and Paste grows out of the button into the space between. The plus turns into a cross.
  - The circle, the cross, a tap outside or Back reverses it. Choosing an action opens it, and the bar is back to tabs on return.
  - Motion: one spring (damping 20, mass 0.9, stiffness 260) drives every part, the app's `fluid` spring (§3 Motion).
    No blur. Reduce-motion switches at once. A light tick on opening, choosing and closing.
  - Hold (300 ms): straight to Quick add, with the phone's long-press haptic.
- Behind it a fade: 140 tall at the bottom of the screen, gradient from transparent to `surface` (at 70%).
- Scroll content gets 130 bottom padding so the last row clears the bar.

### Button
- Heights: `sm` 36 (padding 14, `chip` 13), `md` 48 (padding 20, `label` 14), `lg` 56 (padding 26, `label` 16).
  Radius full. Icon 16 (sm) or 20, gap 8.
- `primary`: `brand`, label `onBrand`. `secondary`: `surfaceSunken`, label `ink`.
  `ghost`: transparent, label `brandText`. `danger`: `dangerSoft`, label `danger`. `glass` (on the gradient only): `scrimLight`, label `mist`.
- Pressed: scale 0.97 over 120 ms, back on the `fluid` spring. Disabled: opacity 0.45. One primary per screen.

### IconButton
- 44 × 44 (`sm` 36, `lg` 52), radius full, icon 22 (20 on `sm`). `hitSlop` up to 48.
- `surface`: `surfaceRaised`. `brand`: `brand` with `onBrand` icon. `glass`: `scrimLight` with `mist` icon. `ghost`: transparent.
- Pressed: scale 0.94. Always an `accessibilityLabel`.

### Chip
- Height 36, padding 14, radius full, `chip` text, icon 16 with gap 6.
- Default: `surfaceSunken`, text `ink`.
- Selected: background `ink`, text `surfaceRaised`.
- Suggested (the first pick in the Needs a look queue): `brandSoft`, text `brandText`, a 16 `Check` before the label.
- Rows of chips scroll sideways with 8 between; in the review queue they wrap.

### Segmented control
- Track `surfaceSunken`, radius full, padding 4, gap 2. Options flex 1, height 36, `chip` text `inkMuted`.
- Selected: `surfaceRaised`, text `ink`, sliding on the `fluid` spring. Used for Paid / Received.

### Keypad
- 3 columns, gap 8 both ways. Rows `1 2 3` / `4 5 6` / `7 8 9` / `. 0 ⌫`.
- Key: height 54, radius 16, `surfaceSunken`, `keypadDigit` `ink`. `⌫` is `Delete` 24.
- Pressed: scale 0.96, background `line`, light haptic.

### Sheet
- `@gorhom/bottom-sheet`. Background `surfaceRaised`, top corners 28, never higher than 56 below the top.
- Handle 38 × 5, radius full, `line`, 8 from the top.
- Body padding 10 top, 20 horizontal, 24 bottom; 16 between blocks. Optional title row: `titleSheet` + close IconButton `sm`.
- Footer pinned: no line above, padding 12 top, 20 horizontal, 30 + bottom inset; one `lg` button full width.
- Scrim `overlay`. Swipe down and Android back close it.

### Field rows (Quick add)
- 1 dp `line` between rows, none around them. Row min height 52, gap 10.
- Label `Manrope_500Medium` 15 `inkMuted`, width 52 (`To` / `From`, `With`).
- Value `body` `ink`, flex 1 (placeholder `Who did you pay?` in `inkSubtle`). Trailing `ChevronRight` 20 `inkSubtle`.

### Empty state
- Centered, padding 36 vertical, 24 horizontal, gap 8. Icon tile 60 × 60, radius 20, `brandSoft` with a 26 icon in `brandText`.
- Title `titleSection` `ink`; text `bodyRead` `inkMuted`, max width 280; optional `secondary` button 10 below.
- Shown inside a day-card-style container (`surfaceRaised`, radius 28).

### Skeleton row
- Same box as a transaction row: a 44 square (radius 14) and bars in `surfaceSunken`, radius full:
  12 high at 58% width, 10 high at 40% width (4 below), 12 × 64 on the right. No shimmer.

---

## 6. Screens in Phase 1

### Timeline (`src/app/(tabs)/index.tsx`) — Screen 06, states in Screen 07

Edge to edge on `surface`. Padding: top = status-bar inset + 6, sides 16, bottom 130. Gap 14 between blocks.

1. Top bar (tab variant). Month picker shows the current BS month and year: `Kartik 2083`.
2. Month summary card. Spent and in leave out transfers and categories with `excluded_from_spending`.
3. Review banner (`attention` Nudge), only when needs-review rows exist. Opens `src/app/review.tsx`.
4. Feed: FlashList of day headers and day cards, newest first.
5. Tab bar floating over the fade.

Month = the current **Bikram Sambat** month, computed in `Asia/Kathmandu` (UTC+05:45).

States (Screen 07):
- **Loading:** the summary shows masked amounts; one day header bar (70 × 12) and a day card of 5 skeleton rows. No spinner.
- **Empty** (no transactions at all): the summary with `No payments yet this month`, then an empty state
  card: icon `MessageSquareText`, `Nothing here yet`, `Payments from your bank SMS will appear on their own. Add cash spends with +.`,
  secondary button `Paste a message` (route stub in Phase 1).
- **Sync error** (from Phase 2): a `danger` Nudge above the summary: `Couldn't sync` /
  `Your entries are safe on this phone. Mohar retries when you're online.`

### Quick add (`src/app/add.tsx`, a bottom sheet over the timeline) — Screen 09

In order, inside one Sheet with no title:
1. Handle.
2. Segmented control: `Paid` (default) | `Received`.
3. Amount, centred, padding 6 top 2 bottom: `<Money size="xl">` of what is typed; empty is `Rs 0` in `inkSubtle`;
   a 2 × 46 `brandText` caret after it, blinking at 1 s (static when reduce-motion is on). Received shows `+ Rs` in `moneyIn`.
4. Field rows: `To` (`From` when Received) → party; `With` → account (default: last used, else Cash).
5. Category chips in one sideways-scrolling row: 4 most used with this party (else overall top 4), then `More`. The first is selected (Chip selected style).
6. Keypad.
7. Footer: primary `lg` button `Save · Rs 350` (`Save · + Rs 350` when Received). Disabled until amount > 0 and a party is set.

Save: write to SQLite, light haptic, close the sheet; the new row appears at the top of Today with the
`brandSoft` highlight. No toast.

### People, Month and Accounts tabs in Phase 1

Placeholder screens with the tab top bar, the title in `titleScreen`, the tab bar, and an empty state card:
- People: icon `Users`, `No one here yet` / `When you lend, borrow or split, the people show up here.`
- Month: icon `ChartColumn`, `Not enough yet` / `Your first month summary appears after a few days of payments.`
  With older payments: `Nothing in Poush yet` / `It fills in with your first payment of the month.` and a secondary `See Mangsir`.

### Lend or borrow (added 2026-12-20)
- One sheet, like Quick add: `You gave` | `You got` segmented, the amount, a line with the new balance
  (`Santrosh will owe you Rs 770`, `You will owe Santrosh Rs 200`, `All settled with Santrosh`; `moneyIn` when they owe you),
  `Who` and `From`/`Into` rows, then chips: day, `Add note`, `Pay back by` (a week, two weeks, a month), then the keypad.
  Save: `Save Rs 500`.
- `Who` opens the party picker with people only, each with their balance, and `Add “Sant” as a new person`.
- `From`/`Into` lists the accounts and `Just keep a note` (no payment, no account moves).
- Money first pays off what is owed the other way; anything over that is a new loan (two history rows).
- Opened from the + button (`Lend`), from `You gave` / `You got` pinned at the bottom of a person's page (secondary, lg),
  and from `Settle`, which fills in the full amount with a `Full Rs 270` chip and saves as `Santrosh paid back Rs 100`.
- A person's history row opens a sheet: `Open the payment` (or `Change amount, day or note` for a note) and a danger
  `Delete this Rs 500 entry`.

### Payment detail edits
- `Amount` and `Date` rows open sheets. Amount: the quick add keypad; the first digit replaces the old amount. Date: a month
  grid in the chosen calendar, future days off, time of day kept. Save is disabled until something changes.
- Delete happens at once, with `Deleted {name}` and `Undo` for 5 seconds over whichever screen is open. No confirm.
- Accounts: icon `Landmark`, `No accounts yet` / `Banks and wallets appear when their first message is read. Cash is always here.`

### Welcome (`src/app/(onboarding)/welcome.tsx`, Phase 4) — Screen 01

The first screen a new user sees, after the Android 12+ system splash (the app icon on `surface`;
set in app.json, not designed as a screen). Reference: `docs/design/screens/01-welcome.png`.

1. Hero, full width, 520 tall, background `deep` in both modes, bottom corners radius 36.
   Status bar icons light. It holds:
   - Brand, 62 from the top and 24 from the left: the mist logo tile (40) and `Mohar` in
     InterTight_600SemiBold 22, letterSpacing -0.66, `mist`, gap 12.
   - Art box: full width, 340 tall, 140 from the hero top. Inside it (coordinates in the box):
     - Three dashed guides (1 dp, `scrimLight`, dash 2 gap 7) at y 52, 170 and 288, full width.
     - The pulse: `M-12 170 H72 L122 52 L222 288 L272 170 H424`, stroke `mist` 12, round caps and joins.
       It keeps the logo's proportions: flat, up, down twice as far, back up, flat.
     - Nodes, r 8 with a 4 dp `deep` ring: peak (122, 52) `spark` (money in), valley (222, 288) `mist`
       (money out), now (352, 170) `flow` with a `mist` ring.
     - Axis labels on the right, 20 from the edge: `MONEY IN` at y 26 and `MONEY OUT` at y 300,
       Manrope_700Bold 11, letterSpacing 0.66, `mist` at 70% opacity.
     - Three chips (`surfaceRaised`, radius 18, padding 8 / 14 / 8 / 8, gap 10, shadow `0 10px 28px -10px #000000A6`),
       each a 32 avatar and two lines (Manrope_600SemiBold 12 `inkMuted` label over `<Money size="sm">`):
       Salary `+ Rs 85,000` at (142, 30); Bhatbhateni `Rs 3,240` at (30, 236); Ram owes you `Rs 2,000` in `moneyIn` at (262, 200).
   - Motion: the pulse draws in over 1.1 s, then the chips rise in (0.5 s, starting at 0.7 s). Off with reduce-motion.
2. Body, padding 28 top, 24 sides, gap 10: `titleScreen` `See where every rupee flows.`;
   `bodyRead` `inkMuted` `Mohar reads your bank and wallet messages and sorts every payment into one timeline, with names.`;
   privacy line: `ShieldCheck` 18 + `Messages never leave this phone.` in Manrope_600SemiBold 13 `moneyIn`.
3. Bottom, 24 from the sides and 22 above the bottom inset, stacked with 8 between: primary `lg` `Get started` with `ArrowRight`
   (goes to First run, step 1); ghost `md` `I already use Mohar` (goes to Backup sign-in, Screen 25).

The amounts are illustrations, not the user's data.

### First run (2026-12-17)

Welcome, then three steps in Welcome's look (grainy gradient, dark in both themes), then the timeline:

1. Sign in (`restore.tsx`): Google first, email one tap away, `Continue without an account` always there.
2. Name (`name.tsx`): your name, then how Mohar addresses you (first name, `ji` in Nepal, `Boss`). The evening
   reminder shows it as you type. The nickname is `callName`; `name` stays your full name, because it also finds
   transfers to yourself.
3. Payment alerts (`setup.tsx`): what is read, what is skipped, where it stays, and Android's own warning, before
   the switch. Once on, Android 13 and later ask about Mohar's notifications; older phones go straight in.

SMS is never asked for in first run. Every path to Android's SMS prompt goes through `sms-access.tsx`, Google Play's
prominent disclosure. Examples show only amount, bank, time and category, never a payee.

### Later phases

Every other screen (02–05 first run, 08 Needs a look, 10–14, 15–18 People, 19–21 Month,
22–23 Accounts, 24–29 Settings and safety) is in the design system with its route in the
brand book's screen inventory. They get their own spec section when their phase starts.

---

## 7. Copy rules

- Sentence case everywhere. No exclamation marks, no emoji, no "Welcome back".
- Say what happened with names and amounts: `Paid Momo Hut Rs 350`, not `Transaction added`.
- `Paid` / `Received`, never `Debit` / `Credit`.
- Errors say what is safe and what happens next: `Couldn't save. Nothing was lost; try again.`
- Never assume someone's gender in copy: "Ram paid back", not "He paid back".
- All strings in one file (`src/i18n/en.ts`) from day one.

## 8. Formatting

> Global note (Oct 2026): the rules below are the **Nepal (NPR, Bikram Sambat)** case.
> The app formats for the phone's own country: currency symbol and decimals from
> `src/lib/currencies.ts`, separators and language from the phone, Gregorian dates by
> default with Bikram Sambat as a Settings option (default on when the region is Nepal).

- Amounts: `Rs` + space + lakh grouping: `Rs 450`, `Rs 42,350`, `Rs 2,61,400`.
  Paisa only when non-zero: `Rs 1,250.50`.
- In: `+ Rs 85,000`. Out: `Rs 450` (no sign). Ledger reductions: `− Rs 500` (U+2212).
- Hidden: `Rs ••,•••`.
- Accounts: `{short bank name} ••{last4}` (`Nabil ••4821`); wallets and cash by name (`eSewa`, `Cash`).
- Dates: BS by default. Day headers: `Today`, `Yesterday`, then `Kartik 4, Tuesday`.
  Older than this BS year: `Kartik 4, 2082`. Weeks start on Sunday.
- BS month names: Baisakh, Jestha, Asar, Shrawan, Bhadra, Asoj, Kartik, Mangsir, Poush, Magh, Falgun, Chaitra.
- Times: `6:42 pm`.

## 9. Demo data (dev builds only)

Used to compare the app against Screen 06 side by side. Load only when `__DEV__` and the
DB has no transactions. Dates are relative to today (BS).

Accounts: Nabil Bank ••4821 (bank), NIC Asia ••0193 (bank), eSewa (wallet), Cash (cash).
You: Samarpan KC (avatar `spark`).

| Day | Party (kind) | Category | Account | Direction | Amount (Rs) | Review |
| --- | --- | --- | --- | --- | --- | --- |
| Today | Himalayan Java (merchant) | Food & drinks | Nabil ••4821 | out | 450 | |
| Today | Pathao (merchant) | Transport | eSewa | out | 230 | |
| Today | Ram Shrestha (person, `hueSky`) | Lending | eSewa | out | 2,000 | |
| Yesterday | Bhatbhateni Supermarket (merchant) | Groceries | NIC Asia ••0193 | out | 3,240 | |
| Yesterday | Sagarmatha Digital (employer) | Salary | Nabil ••4821 | in | 85,000 | |
| Yesterday | NTC (merchant) | none | eSewa | out | 500 | yes |
| Yesterday | Momo Hut (merchant) | Food & drinks | Cash | out | 175 | |
| 2 days ago | WorldLink (merchant) | Mobile & internet | Nabil ••4821 | out | 1,120 | |

Expected: Today `Rs 680 spent` (lending excluded), Yesterday `Rs 3,915 spent`.
The month summary will not match Screen 06's `Rs 42,350`, because the design assumes a full month of data;
rows, day headers, colours and spacing should match exactly.
