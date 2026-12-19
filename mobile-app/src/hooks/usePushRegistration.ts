import { useEffect } from "react";
import { Platform } from "react-native";
import * as Device from "expo-device";
import * as Notifications from "expo-notifications";
import Constants, { ExecutionEnvironment } from "expo-constants";
import { useRouter } from "expo-router";
import { sendAuth } from "../config";

// Show a banner and play a sound even when the app is open
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
});

// Asks for permission and returns this phone's Expo push token (or null when push is not possible)
async function getPushToken(): Promise<string | null> {
  if (Platform.OS === "web" || !Device.isDevice) return null;
  // Expo Go cannot receive push on Android: only the installed APK can
  if (Constants.executionEnvironment === ExecutionEnvironment.StoreClient) return null;

  if (Platform.OS === "android") {
    await Notifications.setNotificationChannelAsync("orders", {
      name: "Order updates",
      importance: Notifications.AndroidImportance.MAX,
      vibrationPattern: [0, 250, 250, 250],
      lightColor: "#FF7A1A",
    });
  }

  let { status } = await Notifications.getPermissionsAsync();
  if (status !== "granted") {
    status = (await Notifications.requestPermissionsAsync()).status;
  }
  if (status !== "granted") return null;

  const projectId = Constants.expoConfig?.extra?.eas?.projectId;
  const result = await Notifications.getExpoPushTokenAsync({ projectId });
  return result.data;
}

// Registers the phone for push (Student only) and opens the right screen when a notification is tapped
export function usePushRegistration(authToken: string | null | undefined, role: string | undefined) {
  const router = useRouter();

  useEffect(() => {
    if (!authToken || role !== "student") return;
    let cancelled = false;
    (async () => {
      try {
        const pushToken = await getPushToken();
        if (!pushToken || cancelled) return;
        await sendAuth("POST", "/notifications/push-token", { token: pushToken }, authToken);
      } catch (e) {
        // Push is optional: the app must keep working without it
        console.log("Push registration skipped:", e);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [authToken, role]);

  const lastResponse = Notifications.useLastNotificationResponse();
  useEffect(() => {
    const data: any = lastResponse?.notification.request.content.data;
    if (!data?.orderId) return;
    router.push({
      pathname: data.kind === "ready" ? "/ready-pickup" : "/track-order",
      params: { id: data.orderId },
    } as any);
  }, [lastResponse]);
}
