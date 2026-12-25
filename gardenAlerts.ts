import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Notifications from 'expo-notifications';
import { AndroidImportance } from 'expo-notifications';
import { Platform } from 'react-native';

import { planGardenAlerts, type GardenAlert } from './gardenAlertRules';
import { useGameStore } from './gameStore';

const ALERTS_PREFERENCE_KEY = 'capybaras-garden-alerts-enabled';
const CHANNEL_ID = 'garden';
const isNativeAlertPlatform = Platform.OS === 'ios' || Platform.OS === 'android';

export const getGardenAlertsPreference = async () => {
  if (!isNativeAlertPlatform) return false;
  return (await AsyncStorage.getItem(ALERTS_PREFERENCE_KEY)) === 'true';
};

// Asks for notification permission and stores the preference. Returns the saved value.
export const setGardenAlertsPreference = async (enabled: boolean): Promise<boolean> => {
  if (!isNativeAlertPlatform) return false;
  if (!enabled) {
    await AsyncStorage.setItem(ALERTS_PREFERENCE_KEY, 'false');
    await cancelGardenAlerts();
    return false;
  }
  const current = await Notifications.getPermissionsAsync();
  const granted = current.granted || (await Notifications.requestPermissionsAsync()).granted;
  if (!granted) {
    await AsyncStorage.setItem(ALERTS_PREFERENCE_KEY, 'false');
    return false;
  }
  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync(CHANNEL_ID, {
      name: 'Garden alerts',
      importance: AndroidImportance.DEFAULT,
    });
  }
  await AsyncStorage.setItem(ALERTS_PREFERENCE_KEY, 'true');
  return true;
};

export const cancelGardenAlerts = async () => {
  if (!isNativeAlertPlatform) return;
  await Notifications.cancelAllScheduledNotificationsAsync();
};

const scheduleAlerts = async (alerts: GardenAlert[]) => {
  for (const alert of alerts) {
    await Notifications.scheduleNotificationAsync({
      identifier: alert.id,
      content: { title: alert.title, body: alert.body },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.DATE,
        date: new Date(alert.at),
        channelId: CHANNEL_ID,
      },
    });
  }
};

// Call when the app goes to the background. Schedules alerts from the current garden state.
export const scheduleGardenAlertsForBackground = async () => {
  if (!isNativeAlertPlatform || !(await getGardenAlertsPreference())) return;
  const { plots, petCare } = useGameStore.getState();
  await cancelGardenAlerts();
  await scheduleAlerts(planGardenAlerts({ plots, petCare, now: Date.now() }));
};
