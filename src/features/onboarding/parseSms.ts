// On-device parser for bank and wallet SMS (Nepal first). Pure: the output keeps
// parsed fields only, never the message text.
export type ParsedPaymentMethod = 'qr' | 'card' | 'transfer' | 'atm' | 'wallet';

export type ParsedSms = {
  institution: string; accountKind: 'bank' | 'wallet' | 'card'; last4: string | null; amount: number;
  direction: 'in' | 'out' | 'transfer'; currency: 'NPR';
  party: string | null; partyKind: 'merchant' | 'person' | 'other'; category: string | null;
  reference?: string;
  /** Balance after the payment, when the SMS says it (minor units). */
  balance: number | null;
  /** ATM or counter cash withdrawal: money moved to Cash, not spent. */
  cash: boolean;
  /** Which way money moved for this account; a transfer "in" is a wallet load received. */
  flow: 'in' | 'out';
  /** Whether last4 came from an account number or a card number. */
  numberKind: 'account' | 'card' | null;
  /** How the payment moved (QR, card, transfer, ATM, wallet), when the SMS says so. */
  method: ParsedPaymentMethod | null;
  /** Fonepay / QR merchant ID or POS terminal code when printed in the SMS. */
  merchantCode: string | null;
  /** "From A/C ##1111 To A/C ##2222": where the money went, which may be another account of yours. */
  toLast4: string | null;
};
/** A card payment in another currency ("account ##2222 is debited by USD 20"). Rupees are worked out in cardRate.ts. */
export type ForeignCharge = {
  institution: string; last4: string; currency: string;
  /** Minor units of `currency`. */
  amount: number;
  party: string | null;
  category: string | null;
};
export type SkipReason =
  | 'personal' | 'notMoney' | 'otp' | 'failed' | 'notYet' | 'promo' | 'foreign' | 'ambiguous' | 'weakSender';
export type Classified = { parsed: ParsedSms } | { skip: SkipReason; charge?: ForeignCharge };

type Institution = { name: string; kind: 'bank' | 'wallet'; sender: RegExp; body: RegExp };
// Matched against the sender with any "AD-" prefix and punctuation removed, so
// NABIL, NABIL_ALERT and AD-NABILBANK are one bank. Wallets come before banks of the same family.
const INSTITUTIONS: readonly Institution[] = [
  { name: 'eSewa', kind: 'wallet', sender: /^ESEWA/, body: /\besewa\b/i },
  { name: 'Khalti', kind: 'wallet', sender: /^KHALTI/, body: /\bkhalti\b/i },
  { name: 'IME Pay', kind: 'wallet', sender: /^IMEPAY/, body: /\bime\s*pay\b/i },
  { name: 'Prabhu Pay', kind: 'wallet', sender: /^PRABHUPAY/, body: /\bprabhu\s*pay\b/i },
  { name: 'CellPay', kind: 'wallet', sender: /^CELLPAY/, body: /\bcell\s*pay\b/i },
  { name: 'Moru', kind: 'wallet', sender: /^MORU/, body: /\bmoru\b/i },
  { name: 'Nabil Bank', kind: 'bank', sender: /^NABIL/, body: /\bnabil\b/i },
  { name: 'NIC Asia', kind: 'bank', sender: /^NICA(?:SIA)?|^NIC(?:BANK|ALERT)?$/, body: /\bnic\s*asia\b/i },
  { name: 'NIMB', kind: 'bank', sender: /^(?:NIMB|NIBL|MEGA)/, body: /\b(?:nimb|nepal investment mega)\b/i },
  { name: 'Global IME', kind: 'bank', sender: /^(?:GIBL|GBIME|GBL|GLOBAL)/, body: /\b(?:global\s*ime|gbime)\b/i },
  { name: 'NMB Bank', kind: 'bank', sender: /^NMB/, body: /\bnmb\b/i },
  { name: 'Siddhartha Bank', kind: 'bank', sender: /^(?:SBL|SIDDHARTHA)/, body: /\bsiddhartha\b/i },
  { name: 'Himalayan Bank', kind: 'bank', sender: /^(?:HBL|HIMALAYAN|CIBL)/, body: /\bhimalayan bank\b/i },
  { name: 'Nepal SBI', kind: 'bank', sender: /^(?:NSBL|NSBI|SBI|NEPALSBI)/, body: /\bnepal sbi\b/i },
  { name: 'Standard Chartered', kind: 'bank', sender: /^(?:SCB|STANCHART|SCNP)/, body: /\bstandard chartered\b/i },
  { name: 'Everest Bank', kind: 'bank', sender: /^(?:EBL|EVEREST)/, body: /\beverest bank\b/i },
  { name: 'Kumari Bank', kind: 'bank', sender: /^(?:KBL|KUMARI|NCCB)/, body: /\bkumari bank\b/i },
  { name: 'Laxmi Sunrise', kind: 'bank', sender: /^(?:LSBL|LXBL|SRBL|LAXMI|SUNRISE)/, body: /\blaxmi sunrise\b/i },
  { name: 'Prabhu Bank', kind: 'bank', sender: /^(?:PRABHU|PRVU)/, body: /\bprabhu bank\b/i },
  { name: 'Citizens Bank', kind: 'bank', sender: /^(?:CTZN|CZBIL|CITIZEN)/, body: /\bcitizens bank\b/i },
  { name: 'Prime Bank', kind: 'bank', sender: /^(?:PCBL|PRIME)/, body: /\bprime (?:commercial )?bank\b/i },
  { name: 'Sanima Bank', kind: 'bank', sender: /^(?:SANIMA|SNBL)/, body: /\bsanima\b/i },
  { name: 'Machhapuchchhre Bank', kind: 'bank', sender: /^(?:MBL|MACHH)/, body: /\bmachhapuchchhre\b/i },
  { name: 'Nepal Bank', kind: 'bank', sender: /^(?:NBL|NEPALBANK)/, body: /\bnepal bank\b/i },
  { name: 'Rastriya Banijya Bank', kind: 'bank', sender: /^RBB/, body: /\brastriya banijya\b/i },
  { name: 'Agricultural Development Bank', kind: 'bank', sender: /^ADBL/, body: /\bagricultural development bank\b/i },
  { name: 'Muktinath Bikas Bank', kind: 'bank', sender: /^(?:MUKTINATH|MNBBL)/, body: /\bmuktinath\b/i },
  { name: 'Garima Bikas Bank', kind: 'bank', sender: /^(?:GARIMA|GBBL)/, body: /\bgarima\b/i },
  { name: 'Jyoti Bikas Bank', kind: 'bank', sender: /^(?:JYOTI|JBBL)/, body: /\bjyoti bikas\b/i },
  { name: 'Shine Resunga', kind: 'bank', sender: /^(?:SHINE|SRDBL)/, body: /\bshine resunga\b/i },
  { name: 'Lumbini Bikas Bank', kind: 'bank', sender: /^(?:LUMBINI|LBBL)/, body: /\blumbini bikas\b/i },
  { name: 'Kamana Sewa Bikas Bank', kind: 'bank', sender: /^(?:KAMANA|KSBBL)/, body: /\bkamana sewa\b/i },
  { name: 'Mahalaxmi Bikas Bank', kind: 'bank', sender: /^(?:MAHALAXMI|MLBL)/, body: /\bmahalaxmi bikas\b/i },
  { name: 'Shangrila Development Bank', kind: 'bank', sender: /^(?:SHANGRILA|SADBL)/, body: /\bshangrila\b/i },
];
// Phone networks send recharge and pack messages with "Rs" and "credited"; they are not payments.
const TELECOM = /^(?:NTC|NCELL|NT|NEPALTELECOM|NAMASTE|SMARTCELL|UTL)$/;

const MERCHANTS: readonly [RegExp, string, string | null][] = [
  [/\bhimalayan java\b/i, 'Himalayan Java', 'Food & drinks'],
  [/\bfoodmandu\b/i, 'Foodmandu', 'Food & drinks'],
  [/\bbhojdeals?\b/i, 'Bhojdeal', 'Food & drinks'],
  [/\bkfc\b/i, 'KFC', 'Food & drinks'],
  [/\bpizza hut\b/i, 'Pizza Hut', 'Food & drinks'],
  [/\bbhat-?bhateni\b/i, 'Bhatbhateni', 'Groceries'],
  [/\bbig ?mart\b/i, 'Big Mart', 'Groceries'],
  [/\bsalesberry\b/i, 'Salesberry', 'Groceries'],
  [/\bdaraz\b/i, 'Daraz', 'Shopping'],
  [/\bsastodeal\b/i, 'Sastodeal', 'Shopping'],
  [/\bpathao\b/i, 'Pathao', 'Transport'],
  [/\bin ?drive\b/i, 'inDrive', 'Transport'],
  [/\btootle\b/i, 'Tootle', 'Transport'],
  [/\bbuddha air\b/i, 'Buddha Air', 'Travel'],
  [/\byeti airlines\b/i, 'Yeti Airlines', 'Travel'],
  [/\bnetflix\b/i, 'Netflix', 'Digital subscriptions'],
  [/\bspotify\b/i, 'Spotify', 'Digital subscriptions'],
  [/\byoutube\b/i, 'YouTube Premium', 'Digital subscriptions'],
  [/\bgoogle ?(?:one|play|storage)\b/i, 'Google', 'Digital subscriptions'],
  [/\b(?:icloud|apple\.com|itunes)\b/i, 'Apple', 'Digital subscriptions'],
  [/\b(?:chatgpt|openai)\b/i, 'OpenAI ChatGPT', 'Digital subscriptions'],
  [/\b(?:anthropic|claude\.ai)\b/i, 'Claude', 'Digital subscriptions'],
  [/\bcanva\b/i, 'Canva', 'Digital subscriptions'],
  [/\b(?:amazon ?prime|prime ?video)\b/i, 'Prime Video', 'Digital subscriptions'],
  [/\bqfx\b/i, 'QFX Cinemas', 'Entertainment'],
  [/\bworld ?link\b/i, 'WorldLink', 'Mobile & internet'],
  [/\bvianet\b/i, 'Vianet', 'Mobile & internet'],
  [/\bsubisu\b/i, 'Subisu', 'Mobile & internet'],
  [/\bdish ?home\b/i, 'DishHome', 'Mobile & internet'],
  [/\bncell\b/i, 'Ncell', 'Mobile & internet'],
  [/\b(?:ntc|nepal telecom)\b/i, 'Nepal Telecom', 'Mobile & internet'],
  [/\b(?:nea|nepal electricity)\b/i, 'Nepal Electricity Authority', 'Bills & utilities'],
  [/\bkukl\b/i, 'KUKL', 'Bills & utilities'],
];
// Words in the SMS that say what the money was for, checked in order.
const CATEGORY_HINTS: readonly [RegExp, string, 'in' | 'out'][] = [
  [/\bsalary\b/i, 'Salary', 'in'],
  [/\bdividends?\b/i, 'Dividend', 'in'],
  // Before interest: a matured deposit pays back the savings with its interest.
  [/\b(?:maturity|matured|provident fund|sanchaya kosh|social security fund|ssf|citizen investment|mutual fund|redemption)\b/i, 'Savings & fund withdrawal', 'in'],
  [/\binterest\b/i, 'Interest', 'in'],
  // Before refunds: "IPO refund" is shares money coming back.
  [/\b(?:ipo|asba|share sale|sale of shares?|broker|tms)\b/i, 'Shares & IPO refund', 'in'],
  [/\b(?:remit|remittance|western union|money\s?gram|prabhu money)\b/i, 'Remittance', 'in'],
  [/\b(?:payoneer|upwork|fiverr|freelanc\w*)\b/i, 'Freelance & online work', 'in'],
  [/\b(?:pension|allowance|bhatta)\b/i, 'Pension & allowance', 'in'],
  [/\b(?:loan disburs\w*|disburse(?:d|ment))\b/i, 'Borrowed money', 'in'],
  [/\b(?:refund|refunded|cashback|cash back)\b/i, 'Refund & cashback', 'in'],
  [/\b(?:recharge|top\s*-?up|topup)\b/i, 'Mobile & internet', 'out'],
  [/\b(?:petrol|diesel|fuel|filling station|petrol pump)\b/i, 'Fuel', 'out'],
  [/\b(?:electricity|water bill|khanepani|gas refill|cable tv)\b/i, 'Bills & utilities', 'out'],
  [/\b(?:school|college|university|tuition|exam fee|admission)\b/i, 'Education', 'out'],
  [/\b(?:emi|loan|installment|instalment)\b/i, 'EMI & loans', 'out'],
  [/\b(?:hospital|pharmacy|clinic|medical|medicos?)\b/i, 'Health', 'out'],
  [/\b(?:netflix|spotify|youtube premium|icloud|google one|chatgpt|openai|canva|prime video)\b/i, 'Digital subscriptions', 'out'],
  [/\b(?:cinema|movie)\b/i, 'Entertainment', 'out'],
  // Not "hotel": in Nepal that is usually a restaurant.
  [/\b(?:flight|airlines?|air ticket|bus ticket|resort)\b/i, 'Travel', 'out'],
  [/\b(?:cafe|coffee|restaurant|resturant|momo|bakery|sweets|kitchen|hotel|tea|chiya|burger|pizza)\b/i, 'Food & drinks', 'out'],
  [/\b(?:kirana|supermarket|mart|grocery|groceries|dairy|vegetable|bhandar)\b/i, 'Groceries', 'out'],
  [/\b(?:salon|parlou?r|spa|barber)\b/i, 'Personal care', 'out'],
  [/\b(?:donation|charity|gift)\b/i, 'Gifts & donations', 'out'],
  [/\b(?:sip|mutual fund|ipo|share purchase|fixed deposit)\b/i, 'Savings & investments', 'out'],
  [/\brent\b/i, 'Rent', 'out'],
];

const NUMBER = '(\\d+(?:,\\d+)*(?:\\.\\d{1,2})?)(?![\\d,]|\\.\\d)';
// "NPR 450", "NPR.450", "NRs. 1,200", "Rs:50", "रु ५००" (digits normalised first).
const MONEY = new RegExp('(^|[^A-Za-z])(?:NPR|NRs|Rs|रु|रू)\\.?\\s*[:\\-]?\\s*' + NUMBER, 'gi');
const FOREIGN = /\b(?:USD|INR|IRs|EUR|GBP|AUD|AED|QAR|SAR|MYR|JPY|CNY|KRW)\s*\.?\s*\d/i;
// Two-decimal currencies only; "19.990000000000002" is how Global IME writes 19.99.
const FOREIGN_CHARGE = /\bdebited\s+(?:by|with|for)\s+(USD|EUR|GBP|AUD)\s*\.?\s*(\d{1,3}(?:,\d{3})+(?:\.\d+)?|\d+(?:\.\d+)?)(?![\d,])/i;
// "from:POS/Openai* Chatgpt Subscr +1": the shop is what follows POS/, up to the * or its phone number.
const POS_PARTY = /\bPOS\/\s*([A-Za-z][^*+\d]*)/i;
const CARD_MERCHANTS: readonly [RegExp, string, string | null][] = [
  [/\b(?:openai|chatgpt)\b/i, 'OpenAI ChatGPT', 'Digital subscriptions'],
  [/\b(?:anthropic|claude)\b/i, 'Claude', 'Digital subscriptions'],
  [/\bgoogle\s*\*?\s*one\b/i, 'Google One', 'Digital subscriptions'],
  [/\bfacebk\b/i, 'Facebook Ads', null],
];
// "Subscr", "subscription", "monthly plan": a repeating digital charge.
const SUBSCRIPTION = /\b(?:subscr\w*|membership|premium|monthly plan|annual plan)\b/i;
const TO_ACCOUNT = /\bfrom\s+a\/c\s*:?\s*[*xX#\d-]+\s+to\s+a\/c\s*:?\s*[*xX#\d-]*?(\d{3,})(?![\d*#-])/i;
const DEPOSITED_TWIN = /^deposited\s+[\d,.]+\s+from\s+a\/c\b[\s\S]*?\btx\s*id\s*:?\s*([A-Z0-9]{6,40})\b/i;
const BALANCE_BEFORE = /(?:bal|balance|avl|avail|available|ledger|closing)[\s.:\-]*(?:is|amt\.?|amount|of|was|now)?[\s.:\-]*$/i;
// Fees, and a card's limit or amount owed: neither is the payment nor your balance.
const IGNORED_BEFORE = /(?:charges?|fees?|commission|vat|tax|limit|lmt|outstanding|o\/s|due\s+amount)[\s.:\-]*(?:of|is|amt\.?|amount)?[\s.:\-]*$/i;

// Disclaimers ("If not done by you, call…") name no payment; dropped before any check.
const DISCLAIMER = /\b(?:if\s+(?:this\s+|the\s+|it\s+)?(?:txn|transaction|payment)?\s*(?:was|is|has)?\s*(?:been\s+)?not\s+(?:done|made|initiated|performed|authori[sz]ed|by\s+you|you)|if\s+not\s+(?:done\s+)?(?:by\s+)?you|not\s+you\b|if\s+you\s+did\s*n[o']?t|(?:never|do\s+not|don'?t|pls\s+do\s+not)\s+share|for\s+(?:any\s+)?(?:queries|query|complaints?|assistance|details|help|support|more\s+info)|(?:please\s+|pls\s+|kindly\s+)?(?:call|contact|dial)\s+(?:us\s+)?(?:immediately\s+)?(?:at\s+|on\s+)?\+?\d|helpline|hotline|customer\s+care|download\s+(?:the\s+)?(?:app|our)|https?:\/\/|www\.)/i;
const OTP = /\b(?:otp|one[\s-]*time[\s-]*pass(?:word|code)?|verification\s+code|security\s+code|auth(?:entication)?\s+code|pin\s+(?:is|code))\b/i;
const FAILED = /\b(?:failed|failure|declined|unsuccessful|rejected|insufficient|could\s*n[o']?t|cannot|can't|unable|cancell?ed|reversed|reversal|expired)\b|\b(?:not|never)\s+(?:been\s+)?(?:paid|debited|credited|received|processed|completed|successful)\b/i;
const NOT_YET = /\b(?:pending|will\s+be|to\s+be\s+(?:debited|credited|paid)|scheduled|due|overdue|reminder|payable|unpaid|please\s+pay|kindly\s+pay|pay\s+now|requested|requests?|requesting)\b/i;
// "Your request to transfer Rs 600 ... has been processed" (Khalti): the request is done.
const REQUEST_DONE = /\brequest\s+to\s+(?:transfer|send|pay|load)\b[\s\S]{0,120}?\b(?:has\s+been|was)\s+(?:processed|completed)\b/i;
const PROMO = /\b(?:offers?|discount|win|winners?|lucky|apply\s+now|pre-?approved|limited\s+time|hurry|congratulations|upto|up\s+to)\b|\d+\s*%/i;

// Strong verbs say which way the money went. "Debit card" and "credit card" are not verbs.
const OUT_VERBS = /\b(?:debited|debit(?!\s*card)|dr|withdrawn|withdrawal|withdrew|spent|deducted|purchased?|used\s+(?:for|at))\b/gi;
// "loaded to your Khalti" is money in; "loaded to eSewa ID 98…" from a bank is not a verb here.
const IN_VERBS = /\b(?:credited|credit(?!\s*card)|cr|deposited|deposit|received|recieved|refunded|refund|(?:loaded|added|topped\s+up)\s+(?:in|to|into)\s+your)\b/gi;
// paid/sent/transferred go out, unless "by Ram" or "from Ram" says someone paid you.
const MOVE_VERBS = /\b(?:paid|sent|transferred|transfer(?:ed)?)\b(\s+(?:by|from)\s+(?!npr|nrs|rs\b|\d|your\b|ur\b|a\/?c\b|acc|account))?/gi;
const WEAK_OUT = /\b(?:payment|txn|transaction)\b/i;
// Nepali-language alerts ("रु ५०० डेबिट भएको छ"); \b does not work on Devanagari.
const OUT_NE = /डेबिट|खर्च|भुक्तानी|झिकिएको/g;
const IN_NE = /क्रेडिट|जम्मा|प्राप्त/g;
// "credited to A/C of Ram" after a debit is the other side; "debited from Ram's A/C" after a credit too.
const OTHER_SIDE_IN = /\b(?:credited|deposited)\s+(?:to|in)\s+(?!your\b|ur\b)/i;
const OTHER_SIDE_OUT = /\bdebited\s+from\s+(?!your\b|ur\b|a\/?c\b|acc)/i;

// Paying your credit card bill moves money to the card; the purchases were the spending.
const CARD_BILL = /\b(?:credit\s*card\s+(?:bill\s+)?payment|card\s+bill|cc\s+(?:bill|payment))\b/i;
const TRANSFER = /\b(?:self\s+transfer|own\s+account|to\s+own\b|credit\s*card\s+(?:bill\s+)?payment|card\s+bill|cc\s+(?:bill|payment)|wallet\s+(?:load|top\s*-?up)|(?:esewa|khalti|ime\s*pay|prabhu\s*pay)\s+(?:load|top\s*-?up)|load(?:ed)?\s+(?:to|in|into)\s+(?:your\s+)?(?:esewa|khalti|ime\s*pay|prabhu\s*pay|wallet))\b/i;
const CASH = /\b(?:atm|cash\s+withdrawal|cash\s+withdrawn|withdrawn\s+in\s+cash)\b/i;
const ACCOUNT = /(?:\ba\/c\b|\bacc(?:oun)?t\b|\bac\b|खाता)\.?\s*(?:no\.?|number|#)?\s*[:#.]?\s*([*xX#\d][*xX#\d-]{2,})/i;
const CARD = /\bcard\b[^.\d]{0,20}?([*xX#\d]{2,}\d{3,})/i;
const REFERENCE = /\b(?:txn|transaction|trxn|ref(?:erence)?|rrn|trace|tid)\s*(?:id|no\.?|number|#)?\s*[:#.\-]?\s*([A-Z0-9][A-Z0-9-]{5,39})\b/gi;
// Not "TID": banks print it for the transaction ID too (see REFERENCE), which differs on every payment.
const MERCHANT_CODE = /\b(?:merchant\s*(?:id|code)|m\.?id|fonepay\s*(?:id|code)|qr\s*(?:id|code)|terminal(?:\s*(?:id|code))?|term(?:\s*id)?)\s*[:#.\-]?\s*([A-Z0-9][A-Z0-9_-]{2,24})\b/i;
const PARTY_END = '(?=\\s+(?:on|via|ref|txn|for|from|with|dated?|at|by|to|through|thru|and)\\b|[,.;:()/]|\\s+\\d|\\s*$)';
const PARTY_AT = new RegExp("\\b(?:at|@)\\s+([A-Za-z][\\w&'\\- ]{1,40}?)" + PARTY_END, 'gi');
const PARTY_TO = new RegExp("\\b(?:to|towards|merchant)\\s*:?\\s+(?:(?:the\\s+)?(?:a\\/?c|account)\\s+(?:of|holder)\\s+)?([A-Za-z][\\w&'\\- ]{1,40}?)" + PARTY_END, 'gi');
const PARTY_FROM = new RegExp("\\b(?:from|by|sender)\\s*:?\\s+([A-Za-z][\\w&'\\- ]{1,40}?)" + PARTY_END, 'gi');
// Also verbs: "request to transfer Rs 600 to Global IME Bank" names the bank, not "transfer".
const NOT_A_PARTY = /^(?:your|ur|you|a\/?c|ac|acc|account|the|wallet|mobile|number|bank|card|self|own|npr|nrs|rs|dear|customer|atm|cash|merchant|transfer|send|pay|load)\b/i;

// Shop or person, guessed from the name and how it was paid. Unsure stays 'other' for you to decide.
const SHOP_WORDS = /\b(?:pasal|kirana|bhandar|store|stores|mart|supermarket|traders?|trading|pvt|ltd|limited|hotel|cafe|restaurant|resturant|enterprises?|suppliers?|cent(?:er|re)|shop|pharmacy|medical|medicos?|hospital|clinic|school|college|academy|company|services?|solutions?|electronics|motors|fuel|petrol|station|bakery|sweets|furniture|fancy|boutique|salon|parlou?r|tours|travels?|airlines?|insurance|finance|cooperative|sahakari|udhyog|industries|organi[sz]ation|foundation|online|digital)\b/i;
const MERCHANT_CHANNEL = /\b(?:qr|fonepay|merchant|pos|purchase[d]?|used\s+(?:for|at)|card)\b/i;
const PERSON_CHANNEL = /\b(?:sent|fund\s+transfer|transferred|ips|connect\s*ips|received\s+from|deposited\s+by|credited\s+by|a\/c\s+of|account\s+of|p2p|mobile\s+banking)\b/i;
const QR_METHOD = /\b(?:qr|fonepay|nepalpay|smart\s*qr)\b/i;
const CARD_METHOD = /\b(?:pos|debit\s*card|credit\s*card|visa|mastercard|ecom|e-?commerce)\b/i;
const TRANSFER_METHOD = /\b(?:connect\s*ips|ips|fund\s+transfer|rtgs|bank\s+transfer|mobile\s+banking|e-?banking|ibft|transferred|p2p)\b/i;

/** "Shyam Kirana Pasal" or a QR payment is a shop; "Ram Bahadur Thapa" sent by fund transfer is a person. */
export function partyKindOf(name: string, text: string, via: 'at' | 'to' | 'from', known: boolean): ParsedSms['partyKind'] {
  if (known || SHOP_WORDS.test(name)) return 'merchant';
  if (via === 'at' || MERCHANT_CHANNEL.test(text)) return 'merchant';
  const words = name.trim().split(/[\s-]+/);
  const looksLikeName = words.length >= 2 && words.length <= 3 && words.every((w) => /^[A-Za-z.]{2,}$/.test(w));
  // Money in from a plain name is nearly always a person; companies carry Pvt, Ltd, Traders….
  return looksLikeName && (via === 'from' || PERSON_CHANNEL.test(text)) ? 'person' : 'other';
}

function minor(text: string): number | null {
  // Validate grouped numbers before stripping separators (western and South Asian).
  if (!/^(?:\d+|\d{1,3}(?:,\d{3})+|\d{1,2}(?:,\d{2})*,\d{3})(?:\.\d{1,2})?$/.test(text)) return null;
  const [whole, fraction = ''] = text.replaceAll(',', '').split('.');
  const value = Number(whole) * 100 + Number(fraction.padEnd(2, '0'));
  return Number.isSafeInteger(value) && value > 0 ? value : null;
}

/** Sender ID as one comparable key: "AD-NABIL_ALERT" → "NABILALERT". */
export function senderKey(sender: string): string {
  return sender.trim().toUpperCase().replace(/^[A-Z]{2}-/, '').replace(/[^A-Z0-9]/g, '');
}

/** A real phone number: a person, never a bank. Short codes (31001) are fine. */
export function isPersonalSender(sender: string): boolean {
  return /^\+?\d{8,}$/.test(sender.replace(/[\s()-]/g, ''));
}

function normalise(body: string): string {
  return body
    .replace(/[०-९]/g, (d) => String.fromCharCode(d.charCodeAt(0) - 0x0966 + 48))
    .replace(/\s+/g, ' ')
    .trim();
}

/** Removes disclaimers: to the end when they follow the payment, else just their sentence. */
function withoutDisclaimers(text: string): string {
  let out = text;
  for (let i = 0; i < 4; i++) {
    const hit = DISCLAIMER.exec(out);
    if (!hit) break;
    MONEY.lastIndex = 0;
    const money = MONEY.exec(out);
    MONEY.lastIndex = 0;
    if (money && money.index < hit.index) { out = out.slice(0, hit.index); break; }
    const end = out.indexOf('. ', hit.index);
    out = out.slice(0, hit.index) + (end < 0 ? '' : out.slice(end + 2));
  }
  return out.trim();
}

function titleCase(name: string): string {
  if (/[a-z]/.test(name)) return name;
  return name.toLowerCase().split(' ').map((word) =>
    // Short words without vowels are acronyms (KFC, NTC); RAM is a name.
    word.length <= 3 && !/[aeiou]/.test(word) ? word.toUpperCase() : word.charAt(0).toUpperCase() + word.slice(1)).join(' ');
}

function cleanParty(raw: string | undefined): string | null {
  if (!raw) return null;
  const name = raw.replace(/\s+/g, ' ').replace(/[\s'&-]+$/, '').trim();
  if (NOT_A_PARTY.test(name) || (name.match(/[A-Za-z]/g) ?? []).length < 2) return null;
  return titleCase(name).slice(0, 40);
}

function institutionFor(sender: string, text: string): Institution | null {
  const key = senderKey(sender);
  const bySender = INSTITUTIONS.find((item) => item.sender.test(key));
  if (bySender) return bySender;
  // Short codes, and pasted text with no sender, say nothing about the bank; the body usually names it.
  if (key === '' || /^\d+$/.test(key)) return INSTITUTIONS.find((item) => item.body.test(text)) ?? null;
  return null;
}

/**
 * Turns a raw sender ID saved as an account name ("Gbime", "GIBL", "AD-GBIME_ALERT",
 * "Czbil") into its clean bank name ("Global IME", "Citizens Bank"). Keeps custom
 * multi-word names ("Nabil Savings") and intentional short names ("Nabil") intact.
 */
export function normalizeInstitutionName(raw: string | null | undefined): string | null {
  const trimmed = raw?.trim();
  if (!trimmed || /\s/.test(trimmed)) return null;
  const hit = INSTITUTIONS.find((item) => item.sender.test(senderKey(trimmed)));
  if (!hit) return null;
  const lower = trimmed.toLowerCase();
  const firstWord = hit.name.split(' ')[0].toLowerCase();
  if (lower === hit.name.toLowerCase() || lower === firstWord) return null;
  return hit.name;
}

type Verb = { side: 'in' | 'out'; text: string };
function verbsOf(text: string): Verb[] {
  const verbs: Verb[] = [];
  const at = (index: number) => text.slice(index, index + 40);
  for (const m of text.matchAll(OUT_VERBS)) verbs.push({ side: 'out', text: at(m.index) });
  for (const m of text.matchAll(IN_VERBS)) verbs.push({ side: 'in', text: at(m.index) });
  for (const m of text.matchAll(MOVE_VERBS)) verbs.push({ side: m[1] ? 'in' : 'out', text: at(m.index) });
  for (const m of text.matchAll(OUT_NE)) verbs.push({ side: 'out', text: at(m.index) });
  for (const m of text.matchAll(IN_NE)) verbs.push({ side: 'in', text: at(m.index) });
  return verbs;
}

function directionOf(text: string): 'in' | 'out' | null {
  let verbs = verbsOf(text);
  if (verbs.length === 0) return WEAK_OUT.test(text) ? 'out' : null;
  if (new Set(verbs.map((v) => v.side)).size === 2) {
    // Drop the other party's side of a transfer, then decide.
    verbs = verbs.filter((v) => !(v.side === 'in' && OTHER_SIDE_IN.test(v.text)) && !(v.side === 'out' && OTHER_SIDE_OUT.test(v.text)));
  }
  const sides = new Set(verbs.map((v) => v.side));
  return sides.size === 1 ? [...sides][0] : null;
}

function senderName(sender: string): string {
  const name = sender.trim().replace(/^[A-Z]{2}-/i, '').replace(/[_-]+/g, ' ')
    .replace(/\b(?:alerts?|sms|info|notify)\b/gi, '').replace(/\s+/g, ' ').trim();
  return titleCase(name || sender.trim());
}

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];

/**
 * The day a pasted message names: 23-10-2026, 20/10/2026, 2026-10-01 or 21-OCT-26
 * (day first, as Nepal banks write it). Null when there is none, it isn't a real
 * day, or it is after `now`.
 */
export function dateFromText(text: string, now: Date): Date | null {
  const t = normalise(text);
  let y = 0; let m = 0; let d = 0;
  let hit = /\b(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})\b/.exec(t);
  if (hit) [y, m, d] = [Number(hit[1]), Number(hit[2]), Number(hit[3])];
  else if ((hit = /\b(\d{1,2})[-/.](\d{1,2})[-/.](\d{2,4})\b/.exec(t))) [d, m, y] = [Number(hit[1]), Number(hit[2]), Number(hit[3])];
  else if ((hit = /\b(\d{1,2})[-\s]?([A-Za-z]{3})[A-Za-z]*[-\s,]?(\d{2,4})\b/.exec(t)) && MONTHS.includes(hit[2].toLowerCase())) {
    [d, m, y] = [Number(hit[1]), MONTHS.indexOf(hit[2].toLowerCase()) + 1, Number(hit[3])];
  } else return null;
  if (y < 100) y += 2000;
  const date = new Date(y, m - 1, d);
  if (date.getFullYear() !== y || date.getMonth() !== m - 1 || date.getDate() !== d) return null;
  return date.getTime() > now.getTime() ? null : date;
}

/**
 * The transaction ID of "Deposited 500.00 from A/C:###1111 … TX ID: …". The bank sends it to
 * whoever received the money, so with your own "Withdrawn" SMS it proves both accounts are yours.
 */
export function depositedReference(body: string): string | null {
  return DEPOSITED_TWIN.exec(normalise(body))?.[1]?.toUpperCase() ?? null;
}

function foreignCharge(sender: string, text: string): ForeignCharge | null {
  const hit = FOREIGN_CHARGE.exec(text);
  const last4 = /(\d{3,})\D*$/.exec(ACCOUNT.exec(text)?.[1] ?? '')?.[1]?.slice(-4);
  const institution = institutionFor(sender, text);
  if (!hit || !last4 || !institution) return null;
  const amount = Math.round(Number(hit[2].replaceAll(',', '')) * 100);
  if (!Number.isSafeInteger(amount) || amount <= 0) return null;
  const known = CARD_MERCHANTS.find(([pattern]) => pattern.test(text));
  const category = known ? known[2] : SUBSCRIPTION.test(text) ? 'Digital subscriptions' : null;
  return {
    institution: institution.name, last4, currency: hit[1].toUpperCase(), amount,
    party: known?.[1] ?? cleanParty(POS_PARTY.exec(text)?.[1]), category,
  };
}

/**
 * Why a message was or wasn't read as a payment. Used by the importer and the capture check.
 * `pasted`: you said it is a bank message, so an unknown sender needs no proof; the bank is
 * read from the text when it can be, else left empty for you to pick.
 */
export function classifySms(sender: string, body: string, options: { pasted?: boolean } = {}): Classified {
  if (isPersonalSender(sender)) return { skip: 'personal' };
  if (TELECOM.test(senderKey(sender)) || body.length > 4000) return { skip: 'notMoney' };
  const full = normalise(body);
  if (OTP.test(full)) return { skip: 'otp' };
  const text = withoutDisclaimers(full);
  if (FAILED.test(text)) return { skip: 'failed' };
  if (NOT_YET.test(text) && !REQUEST_DONE.test(text)) return { skip: 'notYet' };
  if (FOREIGN.test(text)) {
    const charge = foreignCharge(sender, text);
    return charge ? { skip: 'foreign', charge } : { skip: 'foreign' };
  }

  let balance: number | null = null;
  const amounts = new Set<number>();
  let sawMoney = false;
  for (const m of text.matchAll(MONEY)) {
    sawMoney = true;
    const at = m.index + m[1].length;
    const before = text.slice(Math.max(0, at - 30), at);
    const value = minor(m[2]);
    if (IGNORED_BEFORE.test(before)) continue;
    if (BALANCE_BEFORE.test(before)) { if (balance === null) balance = value; continue; }
    if (value === null) return { skip: 'notMoney' };
    amounts.add(value);
  }
  if (!sawMoney || amounts.size === 0) return { skip: 'notMoney' };
  if (PROMO.test(text)) return { skip: 'promo' };
  if (amounts.size > 1) return { skip: 'ambiguous' };
  const side = directionOf(text);
  if (!side) return { skip: verbsOf(text).length ? 'ambiguous' : 'notMoney' };

  const institution = institutionFor(sender, text);
  const byAccount = ACCOUNT.exec(text);
  const accountMatch = byAccount ?? CARD.exec(text);
  const reference = [...text.matchAll(REFERENCE)].map((m) => m[1].toUpperCase()).find((ref) => /\d/.test(ref));
  // An unknown sender must look like a bank alert: an account, a balance or a reference.
  if (!institution && !accountMatch && balance === null && !reference && !options.pasted) return { skip: 'weakSender' };
  const raw = accountMatch?.[1] ?? '';
  const digits = raw.replace(/\D/g, '');
  // The digits after the mask are the account's own tail: "0012XXXX345" is …345, not …2345.
  const tail = /(\d+)\D*$/.exec(raw)?.[1] ?? '';
  const number = tail.length >= 3 ? tail.slice(-4) : digits.length >= 3 ? digits.slice(-4) : null;

  const cash = side === 'out' && CASH.test(text);
  const merchant = MERCHANTS.find(([pattern]) => pattern.test(text));
  // "credited by NPR 3,000 by RAM THAPA": the first "by" names no one, so try each.
  const firstParty = (pattern: RegExp) => {
    for (const m of text.matchAll(pattern)) {
      const name = cleanParty(m[1]);
      if (name) return name;
    }
    return null;
  };
  const at = side === 'out' ? firstParty(PARTY_AT) : null;
  const to = side === 'out' && !at ? firstParty(PARTY_TO) : null;
  const from = side === 'in' ? firstParty(PARTY_FROM) : null;
  const partyText = at ?? to ?? from;
  const partyVia = at ? 'at' : to ? 'to' : 'from';
  const hint = CATEGORY_HINTS.find(([pattern, , hintSide]) => hintSide === side && pattern.test(text));

  const accountKind = institution?.kind === 'wallet'
    ? 'wallet'
    : /\bcredit\s*card\b/i.test(text) && !(side === 'out' && CARD_BILL.test(text))
      ? 'card'
      : 'bank';
  const direction = cash || TRANSFER.test(text) ? 'transfer' : side;
  const numberKind = number ? (byAccount ? 'account' : 'card') : null;
  const method: ParsedPaymentMethod | null = cash
    ? 'atm'
    : QR_METHOD.test(text)
      ? 'qr'
      : accountKind === 'card' || numberKind === 'card' || CARD_METHOD.test(text)
        ? 'card'
        : direction === 'transfer' || TRANSFER_METHOD.test(text)
          ? 'transfer'
          : accountKind === 'wallet'
            ? 'wallet'
            : null;

  const rawMerchantCode = MERCHANT_CODE.exec(text)?.[1]?.toUpperCase() ?? null;
  const merchantCode = rawMerchantCode && /\d/.test(rawMerchantCode) ? rawMerchantCode : null;

  return {
    parsed: {
      institution: institution?.name ?? (sender.trim() ? senderName(sender) : ''),
      // A bank paying the card bill is still the bank account; card spends are the card.
      accountKind,
      last4: number,
      amount: [...amounts][0],
      direction,
      currency: 'NPR',
      party: cash ? null : merchant?.[1] ?? partyText,
      partyKind: merchant ? 'merchant' : partyText ? partyKindOf(partyText, text, partyVia, false) : 'other',
      category: cash ? null : (side === 'out' ? merchant?.[2] : undefined) ?? hint?.[1] ?? null,
      reference,
      balance,
      cash,
      flow: side,
      numberKind,
      method,
      merchantCode,
      toLast4: side === 'out' ? TO_ACCOUNT.exec(text)?.[1].slice(-4) ?? null : null,
    },
  };
}

export function parseSms(sender: string, body: string): ParsedSms | null {
  const result = classifySms(sender, body);
  return 'parsed' in result ? result.parsed : null;
}
