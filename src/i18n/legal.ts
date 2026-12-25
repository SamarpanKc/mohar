// Terms and privacy text shown in Settings → About. A draft: have it checked before release.
// The privacy policy is also a public page, which Google Play requires: site/privacy.html.
// Change both together; tests/legal.test.cjs fails when they differ.
export type LegalDoc = { title: string; updated: string; sections: { heading: string; body: string }[] };

/** Who makes Mohar and where to write, shown publicly. */
export const DEVELOPER = 'ROLQUB';
export const CONTACT_EMAIL = 'rolqub@gmail.com';
const SITE = 'https://samarpankc.github.io/mohar';
export const PRIVACY_URL = `${SITE}/privacy.html`;
export const DELETE_ACCOUNT_URL = `${SITE}/delete-account.html`;

export const terms: LegalDoc = {
  title: 'Terms and conditions',
  updated: 'Last updated 22 December 2026',
  sections: [
    { heading: 'Using Mohar', body: 'Mohar helps you keep track of your own money. By using the app you agree to these terms. If you do not agree, please stop using Mohar and delete it from your phone.' },
    { heading: 'Your account', body: 'You can use Mohar without an account. If you create one, keep your password private. You are responsible for what happens in your account. You can delete your account at any time from Profile.' },
    { heading: 'What Mohar is not', body: 'Mohar is not a bank, wallet or financial adviser. It does not move money. Balances and totals come from your messages and your own entries, so they can be wrong. Check important amounts with your bank.' },
    { heading: 'Reading your messages', body: 'If you allow it, Mohar reads bank SMS and payment alerts on your phone to fill in payments. Only the payment details are saved. The message text itself never leaves your phone.' },
    { heading: 'Fair use', body: 'Do not misuse Mohar, try to break it, or use it to break the law. We may suspend accounts that do.' },
    { heading: 'Changes and availability', body: 'We may change or stop features, and update these terms. If a change matters, we will tell you in the app. Mohar is provided as it is, without guarantees, as far as the law allows.' },
    { heading: 'Limits on liability', body: 'As far as the law allows, we are not liable for losses that come from relying on numbers in Mohar, from your phone being lost, or from services outside our control.' },
  ],
};

export const privacy: LegalDoc = {
  title: 'Privacy policy',
  updated: 'Last updated 25 December 2026',
  sections: [
    { heading: 'Who we are', body: `Mohar is made by ${DEVELOPER}. For questions about your data, write to ${CONTACT_EMAIL}.` },
    { heading: 'What Mohar reads', body: 'Only if you allow it, Mohar reads the SMS on your phone to find messages from banks and wallets, and turns them into payments. It reads the last 90 days, then new messages as they arrive, even when the app is closed. If you turn on app alerts, it also reads payment alerts from eSewa, Khalti and some bank apps. Personal messages and one-time codes are skipped and never saved. You can say no and add payments by hand.' },
    { heading: 'What stays on your phone', body: 'SMS and notification text, your payments, balances, bank accounts and their numbers, the people you pay, lending, notes, categories and your monthly limit stay on your phone. Mohar does not send them to our servers, with or without an account.' },
    { heading: 'What an account keeps', body: 'An account is optional. It keeps your email, your name, your main goal and the kinds of money you use (bank, wallet, cash or card). If you use Google sign-in, it also keeps the name and photo link Google gives us. Our database is hosted by Supabase.' },
    { heading: 'If you signed in before this change', body: 'Earlier versions of Mohar saved payments, balances, accounts, people, notes, categories, a monthly limit and other About you answers to your account. This version reads that copy back to your phone once and does not add to it. The copy stays on our servers until it is removed or you delete your account.' },
    { heading: 'If you lose your phone', body: 'Because your payments are only on your phone, we cannot bring them back for you.' },
    { heading: 'How the app is used', body: 'With or without an account, Mohar sends usage data to PostHog, an analytics service: the screens you open, the features you use, counts such as how many payments an import found, your phone model, your IP address and the approximate city it points to. If you sign in, your account ID is added. It never includes amounts, names, notes or message text.' },
    { heading: 'Backups by your phone', body: 'If backup is turned on in your phone settings, Android can save a copy of Mohar, including your payments, to your own Google account. We cannot see that copy. You can turn it off in your phone settings.' },
    { heading: 'Exchange rates', body: 'If you show amounts in another currency, Mohar asks Nepal Rastra Bank for the daily rates. Nothing about you or your payments is in the request.' },
    { heading: 'What we never do', body: 'We do not sell your data and we do not show ads based on it.' },
    { heading: 'Deleting your data', body: 'Profile → Delete my account removes your account and everything saved in it from our servers, and clears Mohar on this phone, including your payments. This cannot be undone. Usage data already sent to PostHog is not removed by this. To have that deleted too, or to delete your account without the app, write to us.' },
    { heading: 'How long we keep data', body: 'Account data is kept until you delete your account. Data on your phone stays until you delete your account in the app, clear the app or uninstall it.' },
    { heading: 'Security', body: 'Data sent between the app and our servers is encrypted on the way, and each account can read only its own data.' },
  ],
};
