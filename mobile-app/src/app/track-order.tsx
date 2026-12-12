import { useEffect, useState } from "react";
import { View, Text, Pressable, ScrollView, RefreshControl, ActivityIndicator, StyleSheet } from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import Animated, { FadeInDown } from "react-native-reanimated";
import { Ionicons } from "@expo/vector-icons";
import { colors, radius } from "../constants/theme";
import ScreenHeader from "../components/ScreenHeader";
import { useOrder } from "../hooks/useOrder";
import { formatTime, formatWhen, statusStyles, type Order, type OrderStatus } from "../data/ordersData";

// Position of every status on the timeline
const RANK: Record<OrderStatus, number> = {
  PENDING_PAYMENT: -1,
  PAID: 0,
  CONFIRMED: 1,
  READY: 2,
  COLLECTED: 3,
  CANCELLED: -1,
};

// The four steps of the timeline, with the time each one happened
function buildSteps(order: Order) {
  return [
    {
      title: "Payment received",
      note: `Rs. ${order.totalAmount} paid`,
      time: order.payment?.paidAt ?? order.orderDate,
    },
    {
      title: "Order confirmed",
      note: order.etaMinutes ? `Ready in about ${order.etaMinutes} min` : "Waiting for the canteen",
      time: order.confirmedAt,
    },
    { title: "Ready for pickup", note: "Collect it from the counter", time: order.readyAt },
    { title: "Collected", note: "Enjoy your meal", time: order.collectedAt },
  ];
}

// "About 6 min left" while the canteen is preparing the order
function etaText(order: Order) {
  if (order.status !== "CONFIRMED" || !order.confirmedAt || !order.etaMinutes) return "";
  const left = Math.ceil((new Date(order.confirmedAt).getTime() + order.etaMinutes * 60000 - Date.now()) / 60000);
  return left > 0 ? `About ${left} min left` : "It will be ready any moment";
}

export default function TrackOrder() {
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id?: string }>();
  const { order, loading, error, updatedAt, reload } = useOrder(id);
  const [refreshing, setRefreshing] = useState(false);

  // When the canteen marks the order Ready, open the pickup screen
  useEffect(() => {
    if (order?.status === "READY") {
      router.replace({ pathname: "/ready-pickup", params: { id: order.orderId } } as any);
    }
  }, [order?.status]);

  const onRefresh = async () => {
    setRefreshing(true);
    await reload();
    setRefreshing(false);
  };

  if (loading) {
    return (
      <View style={styles.screen}>
        <ScreenHeader title="Track Order" />
        <View style={styles.center}>
          <ActivityIndicator size="large" color={colors.white} />
        </View>
      </View>
    );
  }

  if (!order) {
    return (
      <View style={styles.screen}>
        <ScreenHeader title="Track Order" />
        <View style={styles.center}>
          <Ionicons name="cloud-offline-outline" size={56} color={colors.white} />
          <Text style={styles.emptyTitle}>Could not load the order</Text>
          <Text style={styles.emptyText}>{error}</Text>
          <Pressable style={styles.retryButton} onPress={onRefresh}>
            <Text style={styles.retryText}>Try again</Text>
          </Pressable>
        </View>
      </View>
    );
  }

  const badge = statusStyles[order.status];
  const current = RANK[order.status];
  const cancelled = order.status === "CANCELLED";
  const steps = buildSteps(order);
  const eta = etaText(order);

  return (
    <View style={styles.screen}>
      <ScreenHeader title="Track Order" />

      <ScrollView
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.white} />}
      >
        <View style={styles.inner}>
          {/* Order ID, status and the promised time */}
          <Animated.View entering={FadeInDown.duration(350)} style={styles.top}>
            <View style={styles.idPill}>
              <Text style={styles.orderId}>{order.orderId}</Text>
            </View>
            <View style={[styles.badge, { backgroundColor: badge.bg }]}>
              <Text style={[styles.badgeText, { color: badge.color }]}>{badge.label}</Text>
            </View>
            <Text style={styles.placed}>Placed {formatWhen(order.orderDate)}</Text>
            {eta ? <Text style={styles.eta}>{eta}</Text> : null}
          </Animated.View>

          {cancelled ? (
            <Animated.View entering={FadeInDown.delay(100).duration(350)} style={styles.card}>
              <View style={styles.cancelRow}>
                <Ionicons name="close-circle" size={28} color="#B3261E" />
                <Text style={styles.cancelText}>
                  The canteen could not prepare this order. Your payment will be returned.
                </Text>
              </View>
            </Animated.View>
          ) : (
            <Animated.View entering={FadeInDown.delay(100).duration(350)} style={styles.card}>
              {steps.map((step, index) => {
                const done = index <= current;
                const active = index === current && order.status !== "COLLECTED";
                const last = index === steps.length - 1;
                return (
                  <View key={step.title} style={styles.stepRow}>
                    <View style={styles.rail}>
                      <View style={[styles.dot, done && styles.dotDone, active && styles.dotActive]}>
                        {done && <Ionicons name="checkmark" size={14} color={colors.white} />}
                      </View>
                      {!last && <View style={[styles.line, index < current && styles.lineDone]} />}
                    </View>

                    <View style={styles.stepText}>
                      <Text style={[styles.stepTitle, !done && styles.stepPending]}>{step.title}</Text>
                      <Text style={styles.stepNote}>{step.note}</Text>
                      {step.time && done ? <Text style={styles.stepTime}>{formatTime(step.time)}</Text> : null}
                    </View>
                  </View>
                );
              })}
            </Animated.View>
          )}

          {/* The items of the order */}
          <Animated.View entering={FadeInDown.delay(200).duration(350)} style={styles.card}>
            <Text style={styles.cardTitle}>Your order</Text>
            {order.items.map((line) => (
              <View key={line.itemId} style={styles.itemRow}>
                <Text style={styles.itemName}>
                  {line.quantity} x {line.itemName}
                </Text>
                <Text style={styles.itemPrice}>Rs. {line.quantity * line.unitPrice}</Text>
              </View>
            ))}
            <View style={styles.divider} />
            <View style={styles.itemRow}>
              <Text style={styles.totalLabel}>Total</Text>
              <Text style={styles.totalValue}>Rs. {order.totalAmount}</Text>
            </View>
          </Animated.View>

          {updatedAt && <Text style={styles.live}>Live, updated {formatTime(updatedAt.toISOString())}</Text>}
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.maroon },
  center: { flex: 1, alignItems: "center", justifyContent: "center", paddingHorizontal: 32 },
  content: { padding: 16, paddingBottom: 32, alignItems: "center" },
  inner: { width: "100%", maxWidth: 520 },

  // Order ID block on the maroon background (same look as the Ready screen)
  top: { alignItems: "center", marginBottom: 18, marginTop: 4 },
  idPill: {
    paddingHorizontal: 24,
    paddingVertical: 10,
    borderRadius: 24,
    backgroundColor: colors.orange,
  },
  orderId: { fontSize: 24, fontWeight: "900", letterSpacing: 2, color: colors.white },
  badge: { paddingHorizontal: 12, paddingVertical: 4, borderRadius: 12, marginTop: 12 },
  badgeText: { fontSize: 12, fontWeight: "700" },
  placed: { fontSize: 13, color: colors.cream, marginTop: 8 },
  eta: { fontSize: 17, fontWeight: "800", color: colors.orangeLight, marginTop: 8 },

  card: {
    backgroundColor: colors.white,
    borderRadius: radius.lg,
    padding: 16,
    marginBottom: 14,
  },
  cardTitle: { fontSize: 16, fontWeight: "800", color: colors.maroon, marginBottom: 8 },

  // Timeline
  stepRow: { flexDirection: "row" },
  rail: { alignItems: "center", width: 28, marginRight: 12 },
  dot: {
    width: 26,
    height: 26,
    borderRadius: 13,
    borderWidth: 2,
    borderColor: colors.border,
    backgroundColor: colors.white,
    alignItems: "center",
    justifyContent: "center",
  },
  dotDone: { backgroundColor: colors.maroon, borderColor: colors.maroon },
  dotActive: { backgroundColor: colors.orange, borderColor: colors.orange },
  line: { flex: 1, width: 2, minHeight: 28, backgroundColor: colors.border },
  lineDone: { backgroundColor: colors.maroon },
  stepText: { flex: 1, paddingBottom: 18 },
  stepTitle: { fontSize: 15, fontWeight: "800", color: colors.maroon },
  stepPending: { color: colors.muted, fontWeight: "600" },
  stepNote: { fontSize: 13, color: colors.muted, marginTop: 2 },
  stepTime: { fontSize: 12, fontWeight: "700", color: colors.orangeDark, marginTop: 3 },

  cancelRow: { flexDirection: "row", alignItems: "center", gap: 12 },
  cancelText: { flex: 1, fontSize: 14, lineHeight: 20, color: colors.text },

  itemRow: { flexDirection: "row", justifyContent: "space-between", marginVertical: 3 },
  itemName: { flex: 1, fontSize: 14, color: colors.text, paddingRight: 8 },
  itemPrice: { fontSize: 14, fontWeight: "600", color: colors.text },
  divider: { height: 1, backgroundColor: colors.border, marginVertical: 8 },
  totalLabel: { fontSize: 15, fontWeight: "800", color: colors.maroon },
  totalValue: { fontSize: 17, fontWeight: "800", color: colors.maroon },
  live: { fontSize: 12, color: colors.cream, textAlign: "center", marginTop: 4 },

  emptyTitle: { fontSize: 18, fontWeight: "800", color: colors.white, marginTop: 12 },
  emptyText: { fontSize: 14, color: colors.cream, marginTop: 4, textAlign: "center" },
  retryButton: {
    marginTop: 16,
    paddingHorizontal: 22,
    paddingVertical: 10,
    borderRadius: radius.md,
    backgroundColor: colors.orange,
  },
  retryText: { fontSize: 14, fontWeight: "700", color: colors.white },
});