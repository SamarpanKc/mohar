// What makes a new password harder to guess. Only the length is required; the rest are
// suggestions shown while typing. Pure, so it can be tested.

export const PASSWORD_MIN = 8;
export type PasswordTip = 'length' | 'capital' | 'number' | 'symbol';

export function passwordTips(password: string): { tip: PasswordTip; met: boolean }[] {
  return [
    { tip: 'length', met: password.length >= PASSWORD_MIN },
    { tip: 'capital', met: /[A-Z]/.test(password) },
    { tip: 'number', met: /[0-9]/.test(password) },
    { tip: 'symbol', met: /[^A-Za-z0-9\s]/.test(password) },
  ];
}
