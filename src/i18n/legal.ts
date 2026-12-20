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
  updated: 'Last updated 20 December 2026',
  sections: [
    { heading: 'What stays on your phone', body: 'Raw SMS and notification text never leave your phone. They are not sent to our servers, logs, analytics or crash reports.' },
    { heading: 'What we store', body: 'Without an account, everything stays on your phone. With an account, Mohar syncs your payments, accounts, people, categories, name and your answers to About you, so you can restore them on a new phone.' },
    { heading: 'Usage stats', body: 'Mohar sends anonymous usage stats to PostHog, a product analytics service: which features you open and use (for example, that a payment was added), the app version, your phone model and system, language and rough country. Never amounts, names of people or shops, notes, or message text. Stats are not linked to your account. Turn them off in Settings → About → Share usage stats; nothing is sent while it is off.' },
    { heading: 'What we never do', body: 'We do not sell your data and we do not show ads based on it.' },
    { heading: 'Deleting your data', body: 'Profile → Account and sync → Delete my account removes your account and everything synced to it from our servers, and clears Mohar on this phone. This cannot be undone.' },
  ],
};
