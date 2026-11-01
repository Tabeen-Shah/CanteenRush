import { useCallback, useEffect, useState } from "react";
import { View, Text, Pressable, ActivityIndicator, StyleSheet } from "react-native";
import Animated, { FadeInDown, LinearTransition } from "react-native-reanimated";
import { Ionicons } from "@expo/vector-icons";
import { colors, radius } from "../constants/theme";
import { getJson } from "../config";
import { useAuth } from "../data/authStore";
import ScreenHeader from "../components/ScreenHeader";
import { formatWhen, prettyPaymentRef, type Order } from "../data/ordersData";

export default function PaymentHistory() {
  const { token } = useAuth();

  // The payments come from the same /orders/my data (every paid order has its payment inside)
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    if (!token) return;
    const result = await getJson("/orders/my", token);
    setLoading(false);

    if (!result.success || !result.data) {
      setError(result.error?.message ?? "Could not load your payments.");
      return;
    }
    setError("");
    setOrders(result.data.orders as Order[]);
  }, [token]);

  useEffect(() => {
    load();
  }, [load]);

  const onRefresh = async () => {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  };

  // Only the orders that were paid, newest first (the server already sorts them)
  const paid = orders.filter((order) => order.payment !== null);

  // Numbers for the summary card
  const monthStart = new Date();
  monthStart.setDate(1);
  monthStart.setHours(0, 0, 0, 0);

  const totalPaid = paid.reduce((sum, order) => sum + order.totalAmount, 0);
  const thisMonthPaid = paid
    .filter((order) => new Date(order.payment!.paidAt) >= monthStart)
    .reduce((sum, order) => sum + order.totalAmount, 0);

  const summaryCard =
    paid.length > 0 ? (
      <Animated.View entering={FadeInDown.duration(450)} style={styles.summaryCard}>
        <Text style={styles.summaryLabel}>Total paid</Text>
        <Text style={styles.summaryTotal}>Rs. {totalPaid}</Text>

        <View style={styles.summaryRow}>
          <View style={styles.summaryBox}>
            <Text style={styles.summarySmallLabel}>This month</Text>
            <Text style={styles.summarySmallValue}>Rs. {thisMonthPaid}</Text>
          </View>
          <View style={styles.summaryDivider} />
          <View style={styles.summaryBox}>
            <Text style={styles.summarySmallLabel}>Payments</Text>
            <Text style={styles.summarySmallValue}>{paid.length}</Text>
          </View>
        </View>
      </Animated.View>
    ) : undefined;

  return (
    <View style={styles.screen}>
      <ScreenHeader title="Payment History" />

      <View style={styles.body}>
        {loading ? (
          <View style={styles.loadingBox}>
            <ActivityIndicator size="large" color={colors.orangeDark} />
          </View>
        ) : (
          <Animated.FlatList
            data={paid}
            keyExtractor={(order) => order.orderId}
            itemLayoutAnimation={LinearTransition}
            refreshing={refreshing}
            onRefresh={onRefresh}
            contentContainerStyle={styles.list}
            showsVerticalScrollIndicator={false}
            ListHeaderComponent={summaryCard}
            renderItem={({ item, index }) => {
              const payment = item.payment!;
              const isCard = payment.method === "card";
              return (
                // Cards fade in one after another
                <Animated.View
                  entering={FadeInDown.delay(150 + Math.min(index, 6) * 70).duration(400)}
                  style={styles.card}
                >
                  <View style={[styles.iconCircle, isCard ? styles.iconCard : styles.iconWallet]}>
                    <Ionicons
                      name={isCard ? "card-outline" : "phone-portrait-outline"}
                      size={22}
                      color={isCard ? "#0B5CAD" : "#1B7A3A"}
                    />
                  </View>

                  <View style={styles.textBox}>
                    <Text style={styles.method}>{prettyPaymentRef(payment.accountRef)}</Text>
                    <Text style={styles.time}>{formatWhen(payment.paidAt)}</Text>
                    <View style={styles.orderPill}>
                      <Text style={styles.orderPillText}>{item.orderId}</Text>
                    </View>
                  </View>

                  <View style={styles.amountBox}>
                    <Text style={styles.amount}>Rs. {item.totalAmount}</Text>
                    <Text style={styles.success}>Successful</Text>
                  </View>
                </Animated.View>
              );
            }}
            ListEmptyComponent={
              error ? (
                <View style={styles.empty}>
                  <Ionicons name="cloud-offline-outline" size={56} color={colors.maroon} />
                  <Text style={styles.emptyTitle}>Could not load payments</Text>
                  <Text style={styles.emptySubtitle}>{error}</Text>
                  <Pressable style={styles.retryButton} onPress={onRefresh}>
                    <Text style={styles.retryText}>Try again</Text>
                  </Pressable>
                </View>
              ) : (
                <View style={styles.empty}>
                  <Ionicons name="card-outline" size={56} color={colors.maroon} />
                  <Text style={styles.emptyTitle}>No payments yet</Text>
                  <Text style={styles.emptySubtitle}>Your payments will appear here.</Text>
                </View>
              )
            }
          />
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
  list: { paddingHorizontal: 16, paddingBottom: 24 },

  // Summary card
  summaryCard: {
    backgroundColor: colors.maroon,
    borderRadius: radius.lg,
    padding: 18,
    marginBottom: 16,
    borderBottomWidth: 4,
    borderBottomColor: colors.orange,
  },
  summaryLabel: { fontSize: 13, color: colors.cream },
  summaryTotal: { fontSize: 30, fontWeight: "900", color: colors.white, marginTop: 2 },
  summaryRow: { flexDirection: "row", alignItems: "center", marginTop: 14 },
  summaryBox: { flex: 1 },
  summaryDivider: { width: 1, height: 32, backgroundColor: "rgba(255,255,255,0.25)", marginHorizontal: 12 },
  summarySmallLabel: { fontSize: 12, color: colors.cream },
  summarySmallValue: { fontSize: 17, fontWeight: "800", color: colors.white, marginTop: 2 },

  // One payment
  card: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: colors.white,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 14,
    marginBottom: 10,
  },
  iconCircle: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: "center",
    justifyContent: "center",
    marginRight: 12,
  },
  iconCard: { backgroundColor: "#DCEBFA" },
  iconWallet: { backgroundColor: "#D8F2E0" },
  textBox: { flex: 1 },
  method: { fontSize: 15, fontWeight: "700", color: colors.text },
  time: { fontSize: 12, color: colors.muted, marginTop: 2 },
  orderPill: {
    alignSelf: "flex-start",
    marginTop: 6,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 8,
    backgroundColor: colors.cream,
  },
  orderPillText: { fontSize: 11, fontWeight: "700", letterSpacing: 0.5, color: colors.maroon },
  amountBox: { alignItems: "flex-end", marginLeft: 8 },
  amount: { fontSize: 16, fontWeight: "800", color: colors.maroon },
  success: { fontSize: 11, fontWeight: "700", color: "#1B7A3A", marginTop: 4 },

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