// Capture permissions for first run (Screen 03). Reading SMS and notification
// access only exist on Android; on iOS every call resolves 'unsupported' and
// the setup screen is skipped. Screens use this module, never the platform APIs.
import * as Device from 'expo-device';
import { Linking, PermissionsAndroid, Platform, type Permission } from 'react-native';

import { alertAccess, openAlertAccess } from './smsReader';

export type Access = 'granted' | 'denied' | 'blocked' | 'unsupported';

const ANDROID_13 = 33;

export const captureSupported: boolean = Platform.OS === 'android';

function needsNotificationPermission(): boolean {
  return captureSupported && typeof Platform.Version === 'number' && Platform.Version >= ANDROID_13;
}

async function check(permission: Permission): Promise<Access> {
  return (await PermissionsAndroid.check(permission)) ? 'granted' : 'denied';
}


// RECEIVE_SMS lets Android wake Mohar when a new SMS arrives; one dialog covers both.
const SMS: Permission[] = [PermissionsAndroid.PERMISSIONS.READ_SMS, PermissionsAndroid.PERMISSIONS.RECEIVE_SMS];

/**
 * Phones that allowed reading before new-SMS alerts existed only granted READ_SMS.
 * Android grants RECEIVE_SMS from the same group without asking again.
 */
export async function ensureNewSmsAccess(): Promise<void> {
  if (!captureSupported) return;
  try {
    if (await check(PermissionsAndroid.PERMISSIONS.RECEIVE_SMS) === 'granted') return;
    if (await check(PermissionsAndroid.PERMISSIONS.READ_SMS) !== 'granted') return;
    await PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.RECEIVE_SMS);
  } catch {
    // Catch-up on every open still finds new payments.
  }
}

export async function checkSms(): Promise<Access> {
  if (!captureSupported) return 'unsupported';
  try { return await check(PermissionsAndroid.PERMISSIONS.READ_SMS); } catch { return 'denied'; }
}

export async function requestSms(): Promise<Access> {
  if (!captureSupported) return 'unsupported';
  try {
    const result = await PermissionsAndroid.requestMultiple(SMS);
    const read = result[PermissionsAndroid.PERMISSIONS.READ_SMS];

    if (read === PermissionsAndroid.RESULTS.GRANTED) {
      return 'granted';
    }
    if (read === PermissionsAndroid.RESULTS.NEVER_ASK_AGAIN) {
      return 'blocked';
    }
    return 'denied';
  } catch (e) {
    return 'denied';
  }
}

export async function checkNotifications(): Promise<Access> {
  if (!captureSupported) return 'unsupported';
  if (!needsNotificationPermission()) return 'granted';
  try {
    return (await PermissionsAndroid.check(PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS))
      ? 'granted'
      : 'denied';
  } catch {
    return 'denied';
  }
}

export async function requestNotifications(): Promise<Access> {
  if (!captureSupported) return 'unsupported';
  if (!needsNotificationPermission()) return 'granted';
  try {
    const result = await PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS);
    if (result === PermissionsAndroid.RESULTS.GRANTED) return 'granted';
    if (result === PermissionsAndroid.RESULTS.NEVER_ASK_AGAIN) return 'blocked';
    return 'denied';
  } catch {
    return 'denied';
  }
}

async function openIntent(action: string): Promise<void> {
  try {
    await Linking.sendIntent(action);
  } catch {
    await Linking.openSettings();
  }
}

/**
 * Payment alerts: notification access, a switch in Android settings rather than a
 * dialog. 'unsupported' off Android and in builds without the alert reader.
 */
export async function checkAlerts(): Promise<Access> {
  if (!captureSupported) return 'unsupported';
  const on = await alertAccess();
  return on === null ? 'unsupported' : on ? 'granted' : 'denied';
}

/** Android's notification access screen, at Mohar's switch where the phone has one. */
export async function openAlertSettings(): Promise<void> {
  if (!captureSupported) return;
  if (!(await openAlertAccess())) await openIntent('android.settings.ACTION_NOTIFICATION_LISTENER_SETTINGS');
}

/** Battery optimisation list, so capture keeps running. */
export function openBatterySettings(): Promise<void> {
  if (!captureSupported) return Promise.resolve();
  return openIntent('android.settings.IGNORE_BATTERY_OPTIMIZATION_SETTINGS');
}

/** App settings, for a permission that was blocked. */
export function openAppSettings(): Promise<void> {
  return Linking.openSettings();
}

/** "OnePlus", "Samsung"; null when the phone doesn't say. */
export function deviceMaker(): string | null {
  const maker = Device.manufacturer?.trim();
  if (!maker) return null;
  return maker.charAt(0).toUpperCase() + maker.slice(1);
}
