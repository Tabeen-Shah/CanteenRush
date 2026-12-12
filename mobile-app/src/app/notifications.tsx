import { useCallback, useEffect, useState } from "react";
import { View, Text, Pressable, ActivityIndicator, StyleSheet } from "react-native";
import { useRouter } from "expo-router";
import Animated, { FadeInDown, LinearTransition } from "react-native-reanimated";
import { Ionicons } from "@expo/vector-icons";
import { colors, radius } from "../constants/theme";
import { getJson, postAuth } from "../config";
import { useAuth } from "../data/authStore";
import ScreenHeader from "../components/ScreenHeader";
import { formatWhen, type AppNotification, type NotificationKind } from "../data/ordersData";

// Heading, icon and colors for every kind of notification
const KIND_STYLE: Record<
  NotificationKind,
  { title: string; icon: keyof typeof Ionicons.glyphMap; color: string; bg: string }
> = {
  paid: { title: "Payment Successful", icon: "card-outline", color: "#0B5CAD", bg: "#DCEBFA" },
  confirmed: {
    title: "Order Confirmed",
    icon: "checkmark-circle-outline",
    color: "#5B2A86",
    bg: "#EBDDF7",
  },
  ready: { title: "Ready for Pickup", icon: "restaurant-outline", color: "#1B7A3A", bg: "#D8F2E0" },
  cancelled: {
    title: "Order Cancelled",
    icon: "close-circle-outline",
    color: "#B3261E",
    bg: "#F9DEDC",
  },
};

export default function Notifications() {
  const router = useRouter();
  const { token } = useAuth();

  const [items, setItems] = useState<AppNotification[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    if (!token) return;
    const result = await getJson("/notifications", token);
    setLoading(false);

    if (!result.success || !result.data) {
      setError(result.error?.message ?? "Could not load notifications.");
      return;
    }
    setError("");
    setItems(result.data.notifications as AppNotification[]);
  }, [token]);

  useEffect(() => {
    load();
  }, [load]);

  const unreadCount = items.filter((n) => !n.read).length;

  // The screen changes at once; the server is told in the background
  const markAllRead = () => {
    if (!token) return;
    setItems((current) => current.map((n) => ({ ...n, read: true })));
    postAuth("/notifications/read", { all: true }, token);
  };

  // Tapping a notification marks only that one as read
  const markRead = (id: string) => {
    if (!token) return;
    const target = items.find((n) => n.id === id);
    if (!target || target.read) return;

    setItems((current) => current.map((n) => (n.id === id ? { ...n, read: true } : n)));
    postAuth("/notifications/read", { ids: [id] }, token);
  };

  return (
    <View style={styles.screen}>
      <ScreenHeader title="Notifications" />

      <View style={styles.body}>
        {loading ? (
          <View style={styles.loadingBox}>
            <ActivityIndicator size="large" color={colors.orangeDark} />
          </View>
        ) : (
          <>
            {/* Small summary row above the list */}
            {items.length > 0 && (
              <View style={styles.summaryRow}>
                <Text style={styles.summaryText}>
                  {unreadCount > 0 ? `${unreadCount} new` : "You are all caught up"}
                </Text>
                {unreadCount > 0 && (
                  <Pressable onPress={markAllRead} hitSlop={8}>
                    <Text style={styles.markAllText}>Mark all as read</Text>
                  </Pressable>
                )}
              </View>
            )}

            <Animated.FlatList
              data={items}
              keyExtractor={(n) => n.id}
              // Cards slide to their new place smoothly when the list changes
              itemLayoutAnimation={LinearTransition}
              contentContainerStyle={styles.list}
              showsVerticalScrollIndicator={false}
              renderItem={({ item, index }) => {
                const kind = KIND_STYLE[item.kind];
                return (
                  // Cards fade in one after another
                  <Animated.View entering={FadeInDown.delay(Math.min(index, 6) * 70).duration(400)}>
                    <Pressable
                      style={[styles.card, !item.read && styles.cardUnread]}
                      onPress={() => {
                        markRead(item.id);
                        // Ready: pickup screen. Everything else: Track Order screen.
                        router.push({
                          pathname: item.kind === "ready" ? "/ready-pickup" : "/track-order",
                          params: { id: item.orderId },
                        } as any);
                      }}
                    >
                      <View style={[styles.iconCircle, { backgroundColor: kind.bg }]}>
                        <Ionicons name={kind.icon} size={22} color={kind.color} />
                      </View>

                      <View style={styles.textBox}>
                        <View style={styles.titleRow}>
                          <Text style={[styles.title, !item.read && styles.titleUnread]}>
                            {kind.title}
                          </Text>
                          {!item.read && <View style={styles.dot} />}
                        </View>
                        <Text style={styles.message}>{item.message}</Text>
                        <Text style={styles.time}>{formatWhen(item.sentAt)}</Text>
                      </View>
                    </Pressable>
                  </Animated.View>
                );
              }}
              ListEmptyComponent={
                error ? (
                  <View style={styles.empty}>
                    <Ionicons name="cloud-offline-outline" size={56} color={colors.maroon} />
                    <Text style={styles.emptyTitle}>Could not load notifications</Text>
                    <Text style={styles.emptySubtitle}>{error}</Text>
                    <Pressable style={styles.retryButton} onPress={load}>
                      <Text style={styles.retryText}>Try again</Text>
                    </Pressable>
                  </View>
                ) : (
                  <View style={styles.empty}>
                    <Ionicons name="notifications-off-outline" size={56} color={colors.maroon} />
                    <Text style={styles.emptyTitle}>No notifications</Text>
                    <Text style={styles.emptySubtitle}>Order updates will show up here.</Text>
                  </View>
                )
              }
            />
          </>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.maroon },
  body: {
    flex: 1,
    backgroundColor: colors.cream,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    paddingTop: 16,
  },
  loadingBox: { flex: 1, alignItems: "center", justifyContent: "center" },

  summaryRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: 20,
    marginBottom: 6,
  },
  summaryText: { fontSize: 14, fontWeight: "700", color: colors.maroon },
  markAllText: { fontSize: 14, fontWeight: "700", color: colors.orangeDark },

  list: { paddingHorizontal: 16, paddingTop: 8, paddingBottom: 24 },

  card: {
    flexDirection: "row",
    alignItems: "flex-start",
    backgroundColor: colors.white,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 14,
    marginBottom: 10,
  },
  // Unread notifications get an orange left edge
  cardUnread: { borderLeftWidth: 4, borderLeftColor: colors.orange },
  iconCircle: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: "center",
    justifyContent: "center",
    marginRight: 12,
  },
  textBox: { flex: 1 },
  titleRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  title: { fontSize: 15, fontWeight: "700", color: colors.text },
  titleUnread: { color: colors.maroon, fontWeight: "800" },
  dot: { width: 10, height: 10, borderRadius: 5, backgroundColor: colors.orange },
  message: { fontSize: 13, color: colors.muted, lineHeight: 19, marginTop: 3 },
  time: { fontSize: 12, color: colors.muted, marginTop: 6 },

  empty: { alignItems: "center", marginTop: 60, paddingHorizontal: 32 },
  emptyTitle: { fontSize: 18, fontWeight: "800", color: colors.maroon, marginTop: 12 },
  emptySubtitle: { fontSize: 14, color: colors.muted, marginTop: 4, textAlign: "center" },
  retryButton: {
    marginTop: 16,
    paddingHorizontal: 22,
    paddingVertical: 10,
    borderRadius: radius.md,
    backgroundColor: colors.orangeDark,
  },
  retryText: { fontSize: 14, fontWeight: "700", color: colors.white },
});