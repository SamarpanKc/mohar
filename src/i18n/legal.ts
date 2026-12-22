// Terms and privacy text shown in Settings → About. A draft: have it checked before release.
export type LegalDoc = { title: string; updated: string; sections: { heading: string; body: string }[] };

export const terms: LegalDoc = {
  title: 'Terms and conditions',
  updated: 'Last updated 16 December 2026',
  sections: [
    { heading: 'Using Mohar', body: 'Mohar helps you keep track of your own money. By using the app you agree to these terms. If you do not agree, please stop using Mohar and delete it from your phone.' },
    { heading: 'Your account', body: 'You can use Mohar without an account. If you create one, keep your password private. You are responsible for what happens in your account. You can delete your account at any time from Profile → Account and sync.' },
    { heading: 'What Mohar is not', body: 'Mohar is not a bank, wallet or financial adviser. It does not move money. Balances and totals come from your messages and your own entries, so they can be wrong. Check important amounts with your bank.' },
    { heading: 'Reading your messages', body: 'If you allow it, Mohar reads bank SMS and payment alerts on your phone to fill in payments. Only the payment details are saved. The message text itself never leaves your phone.' },
    { heading: 'Fair use', body: 'Do not misuse Mohar, try to break it, or use it to break the law. We may suspend accounts that do.' },
    { heading: 'Changes and availability', body: 'We may change or stop features, and update these terms. If a change matters, we will tell you in the app. Mohar is provided as it is, without guarantees, as far as the law allows.' },
    { heading: 'Limits on liability', body: 'As far as the law allows, we are not liable for losses that come from relying on numbers in Mohar, from your phone being lost, or from services outside our control.' },
  ],
};

export const privacy: LegalDoc = {
  title: 'Privacy policy',
  updated: 'Last updated 22 December 2026',
  sections: [
    { heading: 'What stays on your phone', body: 'Raw SMS and notification text never leave your phone. They are not sent to our servers, logs, analytics or crash reports.' },
    { heading: 'What we store', body: 'Without an account, your payments are not sent to our servers. With an account, Mohar syncs your payments, balances, notes, accounts with their last digits, people, lending, categories, monthly limit, name and your answers to About you, so you can restore them on a new phone. We also keep your email and, if you use Google sign-in, the name and photo link Google gives us. Our database is hosted by Supabase.' },
    { heading: 'Earlier versions', body: 'When you edit or delete something that has synced, our servers keep the earlier version until you delete your account.' },
    { heading: 'How the app is used', body: 'With or without an account, Mohar sends usage data to PostHog, an analytics service: the screens you open, the features you use, counts such as how many payments an import found, your phone model, your IP address and the approximate city it points to. If you sign in, your account ID is added. It never includes amounts, names, notes or message text.' },
    { heading: 'Backups by your phone', body: 'If backup is turned on in your phone settings, Android can save a copy of Mohar, including your payments, to your own Google account. We cannot see that copy. You can turn it off in your phone settings.' },
    { heading: 'Exchange rates', body: 'If you show amounts in another currency, Mohar asks Nepal Rastra Bank for the daily rates. Nothing about you or your payments is in the request.' },
    { heading: 'What we never do', body: 'We do not sell your data and we do not show ads based on it.' },
    { heading: 'Deleting your data', body: 'Profile → Account and sync → Delete my account removes your account and everything synced to it from our servers, and clears Mohar on this phone. This cannot be undone. Usage data already sent to PostHog is not removed by this.' },
  ],
};
