import * as Notifications from 'expo-notifications';
import { usePathname } from 'expo-router';
import { useEffect, useState } from 'react';
import { AppState, Linking, Platform } from 'react-native';
import BuildomPush, { type FirebaseValues } from '../../modules/buildom-push';
import { api } from './api';
import { openTarget, targetPath, type NotificationTarget } from './notificationTarget';
import { storage } from './storage';

/** Android only for now: iOS also needs an Apple push key and an iOS build. */
const supported = Platform.OS === 'android' && BuildomPush !== null;
const ASKED = 'buildom.pushAsked';

let currentToken: string | undefined;
let currentPath = '';

/** Sent along with logout, so this phone stops getting the person's notifications. */
export const pushTokenForLogout = () => currentToken;

const targetOf = (n: Notifications.Notification): NotificationTarget => {
  const data = (n.request.content.data ?? {}) as Partial<NotificationTarget>;
  return { entityType: data.entityType ?? null, entityId: data.entityId ?? null };
};

if (supported) {
  Notifications.setNotificationHandler({
    handleNotification: async (n) => {
      // No banner for the chat the person is already looking at.
      const show = targetPath(targetOf(n)) !== currentPath;
      return { shouldShowBanner: show, shouldShowList: show, shouldPlaySound: show, shouldSetBadge: false };
    },
  });
}

/** Tells the server how to reach this phone. Asks for permission once; later it is up to the person. */
async function register(firebase: FirebaseValues, channelName: string) {
  if (!(await BuildomPush!.configure(firebase))) return;
  // Android 13 only shows its permission question once a channel exists.
  await Notifications.setNotificationChannelAsync('default', { name: channelName, importance: Notifications.AndroidImportance.HIGH });
  let { granted } = await Notifications.getPermissionsAsync();
  if (!granted && !(await storage.get(ASKED))) {
    await storage.set(ASKED, '1');
    ({ granted } = await Notifications.requestPermissionsAsync());
  }
  if (!granted) return;
  const { data } = await Notifications.getDevicePushTokenAsync();
  await api('POST', '/me/push-token', { body: { token: data } });
  currentToken = data;
}

/**
 * Runs once in the root layout. `session` changes on login and whenever the session is
 * renewed, which also keeps the server's record of this phone fresh.
 */
export function usePush(session: string | null, firebase: FirebaseValues | null | undefined, channelName: string) {
  const path = usePathname();
  useEffect(() => {
    currentPath = path;
  }, [path]);

  useEffect(() => {
    if (!supported || !session || !firebase) return;
    // Phones without Google services cannot get a token. The app works the same without it.
    register(firebase, channelName).catch((e) => console.warn('Push notifications are not available:', e));
  }, [session, firebase, channelName]);

  const loggedIn = session !== null;
  useEffect(() => {
    if (!supported || !loggedIn) return;
    const open = (r: Notifications.NotificationResponse) => {
      Notifications.clearLastNotificationResponse();
      openTarget(targetOf(r.notification));
    };
    const first = Notifications.getLastNotificationResponse();
    // When the tap started the app, let the home screen load first so "back" leads there.
    const timer = first ? setTimeout(() => open(first), 400) : undefined;
    const sub = Notifications.addNotificationResponseReceivedListener(open);
    return () => {
      clearTimeout(timer);
      sub.remove();
    };
  }, [loggedIn]);
}

/** True when the server can send notifications but the person has not allowed them on this phone. */
export function usePushBlocked(firebase: FirebaseValues | null | undefined) {
  const [blocked, setBlocked] = useState(false);
  useEffect(() => {
    if (!supported || !firebase) return;
    const check = () => void Notifications.getPermissionsAsync().then((p) => setBlocked(!p.granted));
    check();
    const sub = AppState.addEventListener('change', (s) => s === 'active' && check());
    return () => sub.remove();
  }, [firebase]);

  const allow = async (channelName: string) => {
    if (!firebase) return;
    const p = await Notifications.getPermissionsAsync();
    const now = p.canAskAgain ? await Notifications.requestPermissionsAsync() : p;
    if (!now.granted) return void Linking.openSettings();
    setBlocked(false);
    await register(firebase, channelName).catch(() => {});
  };
  return { blocked, allow };
}
