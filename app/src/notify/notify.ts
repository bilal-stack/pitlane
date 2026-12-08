// Phone notifications, on Android and iOS. The web build uses notify.web.ts, which does nothing:
// expo-notifications cannot schedule there.
import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';

export const NOTIFY_SUPPORTED = true;
const CHANNEL = 'service';
let ready: Promise<void> | null = null;

/** Shows notifications while the app is open too, and makes the Android channel once. */
function setUp(): Promise<void> {
  if (!ready) {
    Notifications.setNotificationHandler({
      handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: false, shouldSetBadge: false }),
    });
    ready = Platform.OS === 'android'
      // eslint-disable-next-line import/namespace -- re-exported by the package; the types have it.
      ? Notifications.setNotificationChannelAsync(CHANNEL, { name: 'Service reminders', importance: Notifications.AndroidImportance.DEFAULT }).then(() => undefined)
      : Promise.resolve();
  }
  return ready;
}

/** Asks for permission if it has not been answered; true when notifications may be shown. */
export async function askToNotify(): Promise<boolean> {
  await setUp();
  const now = await Notifications.getPermissionsAsync();
  if (now.granted) return true;
  if (!now.canAskAgain) return false;
  return (await Notifications.requestPermissionsAsync()).granted;
}

export async function mayNotify(): Promise<boolean> {
  return (await Notifications.getPermissionsAsync()).granted;
}

export interface Note { id: string; title: string; body: string; url: string; at?: number }

/** Shows it now, or at `at`. The same id replaces an earlier one. */
export async function notify(n: Note): Promise<void> {
  await setUp();
  await Notifications.scheduleNotificationAsync({
    identifier: n.id,
    content: { title: n.title, body: n.body, data: { url: n.url } },
    trigger: n.at != null && n.at > Date.now()
      ? { type: Notifications.SchedulableTriggerInputTypes.DATE, date: n.at, channelId: CHANNEL }
      : { channelId: CHANNEL },
  });
}

/** Cancels every scheduled notification whose id starts with `prefix`. */
export async function cancelScheduled(prefix: string): Promise<void> {
  const all = await Notifications.getAllScheduledNotificationsAsync();
  await Promise.all(all.filter((r) => r.identifier.startsWith(prefix)).map((r) => Notifications.cancelScheduledNotificationAsync(r.identifier)));
}

/** Calls `open` with the screen of a tapped notification, including the one that opened the app. */
export function onNotificationTap(open: (url: string) => void): () => void {
  const go = (r: Notifications.NotificationResponse | null) => {
    const url = r?.notification.request.content.data?.url;
    if (typeof url === 'string') open(url);
  };
  Notifications.getLastNotificationResponseAsync().then(go).catch(() => undefined);
  const sub = Notifications.addNotificationResponseReceivedListener(go);
  return () => sub.remove();
}
