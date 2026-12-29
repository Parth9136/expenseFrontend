import {Linking, NativeModules, PermissionsAndroid, Platform, Share} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {getDueSplits, markReminderSent, SplitParticipant} from '../api/financeApi';
import {getUserId} from '../api/session';
import {formatINR} from './format';

const SmsNative = NativeModules.SmsListenerModule;

export const buildReminderText = (p: SplitParticipant, ownerFallback?: string): string => {
  const owner = (p.owner_name && p.owner_name !== 'your friend' ? p.owner_name : ownerFallback) || 'me';
  const ownerLabel = owner === 'me' ? 'me' : owner;
  const name = p.friend_name || 'there';
  const amountNum = Math.round((p.remaining_amount ?? 0) * 100) / 100;
  const amountStr = amountNum % 1 === 0 ? String(amountNum) : amountNum.toFixed(2);
  const titlePart = p.bill_title ? ` for ${p.bill_title}` : '';
  if (ownerLabel === 'me') {
    return `Hi ${name}, u still need to pay me Rs.${amountStr}${titlePart}. Please pay via UPI when you get a chance. - ExpenseTracker`;
  }
  return `Hi ${name}, u still need to pay ${ownerLabel} Rs.${amountStr}${titlePart}. Please pay via UPI when you get a chance. - ExpenseTracker`;
};

export const requestSmsPermissions = async (): Promise<Record<string, boolean>> => {
  if (Platform.OS !== 'android') return {receive: true, read: true, send: true};
  try {
    const result = await PermissionsAndroid.requestMultiple([
      PermissionsAndroid.PERMISSIONS.RECEIVE_SMS,
      PermissionsAndroid.PERMISSIONS.READ_SMS,
      PermissionsAndroid.PERMISSIONS.SEND_SMS,
    ]);
    return {
      receive: result[PermissionsAndroid.PERMISSIONS.RECEIVE_SMS] === PermissionsAndroid.RESULTS.GRANTED,
      read: result[PermissionsAndroid.PERMISSIONS.READ_SMS] === PermissionsAndroid.RESULTS.GRANTED,
      send: result[PermissionsAndroid.PERMISSIONS.SEND_SMS] === PermissionsAndroid.RESULTS.GRANTED,
    };
  } catch {
    return {receive: false, read: false, send: false};
  }
};

export const sendReminderSms = async (p: SplitParticipant, ownerName?: string): Promise<void> => {
  if (!p.friend_phone || !p.friend_phone.trim()) {
    throw new Error(`Add ${p.friend_name}'s phone number to send an SMS reminder, or use WhatsApp / Share instead.`);
  }
  if (!SmsNative || !SmsNative.sendSms) {
    throw new Error('Native SMS module not available. Rebuild the app APK and try again.');
  }
  const perms = await requestSmsPermissions();
  if (!perms.send) {
    throw new Error('SMS sending permission is denied. Allow "Send and view SMS" in Android Settings, or use WhatsApp.');
  }
  const message = buildReminderText(p, ownerName);
  await SmsNative.sendSms(p.friend_phone.trim(), message);
  await markReminderSent(p.id);
};

export const shareReminder = async (p: SplitParticipant, ownerName?: string): Promise<void> => {
  await Share.share({message: buildReminderText(p, ownerName)});
};

export const openWhatsAppReminder = async (p: SplitParticipant, ownerName?: string): Promise<void> => {
  const rawDigits = (p.friend_phone || '').replace(/\D/g, '');
  const phone = rawDigits.length === 10 ? `91${rawDigits}` : rawDigits;
  const text = encodeURIComponent(buildReminderText(p, ownerName));
  const url = phone ? `https://wa.me/${phone}?text=${text}` : `https://wa.me/?text=${text}`;
  const supported = await Linking.canOpenURL(url);
  if (supported || url.startsWith('https://')) {
    await Linking.openURL(url);
  } else {
    await shareReminder(p, ownerName);
  }
};

export interface AutoRemindResult {
  enabled: boolean;
  sentCount: number;
  sentNames: string[];
  dueCount: number;
  needsAttention: SplitParticipant[];
}

/** Runs the automatic 1-week reminder sweep once per 24h per friend so friends are never spammed. */
export const runAutoReminders = async (ownerName?: string): Promise<AutoRemindResult> => {
  const enabledVal = await AsyncStorage.getItem('autoRemindEnabled');
  const enabled = enabledVal === null ? true : enabledVal === 'true';
  const due = await getDueSplits();
  const result: AutoRemindResult = {
    enabled,
    sentCount: 0,
    sentNames: [],
    dueCount: due.length,
    needsAttention: due,
  };

  if (!enabled || due.length === 0) {
    return result;
  }

  const uid = (await getUserId()) || 'anon';
  const logKey = `autoReminderLog_${uid}`;
  let log: Record<string, number> = {};
  try {
    log = JSON.parse((await AsyncStorage.getItem(logKey)) || '{}');
  } catch {
    log = {};
  }

  const now = Date.now();
  const DAY_MS = 24 * 60 * 60 * 1000;
  let changed = false;

  for (const p of due) {
    if (!p.friend_phone || !p.friend_phone.trim()) continue;
    const lastSent = log[String(p.id)] || 0;
    if (now - lastSent < DAY_MS) continue;

    try {
      const msg = buildReminderText(p, ownerName);
      await requestSmsPermissions();
      await SmsNative.sendSms(p.friend_phone.trim(), msg);
      await markReminderSent(p.id);
      log[String(p.id)] = now;
      changed = true;
      result.sentCount += 1;
      result.sentNames.push(p.friend_name);
    } catch {
      // Permission denied or emulator SMS failure -> leave in needsAttention for manual one-tap send
      break;
    }
  }

  if (changed) {
    await AsyncStorage.setItem(logKey, JSON.stringify(log));
    result.needsAttention = due.filter(d => !result.sentNames.includes(d.friend_name));
  }

  return result;
};
