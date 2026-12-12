import { useCallback, useEffect, useState } from "react";
import {
  View,
  Text,
  Pressable,
  BackHandler,
  Alert,
  ActivityIndicator,
  StyleSheet,
} from "react-native";
import { useFocusEffect, useRouter } from "expo-router";
import Animated, {
  FadeIn,
  FadeInDown,
  FadeOut,
  FadeOutLeft,
  LinearTransition,
} from "react-native-reanimated";
import { Ionicons } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { colors, radius } from "../../constants/theme";
import { getJson, postAuth } from "../../config";
import { useAuth } from "../../data/authStore";
import ScreenHeader from "../../components/ScreenHeader";
import CategoryChips from "../../components/CategoryChips";
import {
  ACTIVE_STATUSES,
  formatTime,
  formatWhen,
  prettyPaymentRef,
  statusStyles,
  type Order,
} from "../../data/ordersData";

const FILTERS = [
  { id: "all", name: "All" },
  { id: "active", name: "Active" },
  { id: "done", name: "Completed" },
  { id: "cancelled", name: "Cancelled" },
];

// Only finished orders can be deleted from the history (a running order must stay visible)
const canDelete = (order: Order) => order.status === "COLLECTED" || order.status === "CANCELLED";

const showActiveMessage = () =>
  Alert.alert("Order is still running", "Active orders can be removed after they are completed.");

type CardProps = {
  order: Order;
  index: number;
  selecting: boolean; // true while at least one card is selected
  selected: boolean;
  onLongPress: () => void;
  onToggleSelect: () => void;
};

// One order card.
// Normal tap: show or hide the details. Long-press: start selecting (like WhatsApp).
function OrderCard({ order, index, selecting, selected, onLongPress, onToggleSelect }: CardProps) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const badge = statusStyles[order.status];
  const deletable = canDelete(order);

  // Counts pieces, not lines
  const pieces = order.items.reduce((sum, line) => sum + line.quantity, 0);

  const handlePress = () => {
    if (selecting) {
      onToggleSelect();
    } else {
      setOpen((current) => !current);
    }
  };

  return (
    // Cards fade in one after another; a deleted card flies out to the left
    <Animated.View
      entering={FadeInDown.delay(Math.min(index, 6) * 70).duration(400)}
      exiting={FadeOutLeft.duration(250)}
    >
      <Pressable
        style={[
          styles.card,
          // Selected cards get the orange border; others get a left stripe in the status color
          selected ? styles.cardSelected : { borderLeftWidth: 5, borderLeftColor: badge.color },
        ]}
        onPress={handlePress}
        onLongPress={onLongPress}
        delayLongPress={350}
      >
        <View style={styles.topRow}>
          <View style={styles.idRow}>
            {/* Tick circle appears while selecting */}
            {selecting && deletable && (
              <Ionicons
                name={selected ? "checkmark-circle" : "ellipse-outline"}
                size={22}
                color={selected ? colors.orangeDark : colors.border}
                style={styles.tick}
              />
            )}
            <Text style={styles.orderId}>{order.orderId}</Text>
          </View>

          <View style={[styles.badge, { backgroundColor: badge.bg }]}>
            <Text style={[styles.badgeText, { color: badge.color }]}>{badge.label}</Text>
          </View>
        </View>

        <View style={styles.timeRow}>
          <Ionicons name="time-outline" size={14} color={colors.muted} />
          <Text style={styles.time}>{formatWhen(order.orderDate)}</Text>
        </View>

        <View style={styles.bottomRow}>
          <Text style={styles.summary}>
            {pieces} {pieces === 1 ? "item" : "items"}
          </Text>
          <View style={styles.totalRow}>
            <Text style={styles.total}>Rs. {order.totalAmount}</Text>
            <Ionicons
              name={open ? "chevron-up" : "chevron-down"}
              size={18}
              color={colors.muted}
              style={styles.chevron}
            />
          </View>
        </View>

        {/* Items and all the times */}
        {open && (
          <Animated.View
            entering={FadeIn.duration(250)}
            exiting={FadeOut.duration(120)}
            style={styles.details}
          >
            {order.items.map((line) => (
              <View key={line.itemId} style={styles.itemRow}>
                <Text style={styles.itemName}>
                  {line.quantity} x {line.itemName}
                </Text>
                <Text style={styles.itemPrice}>Rs. {line.quantity * line.unitPrice}</Text>
              </View>
            ))}

            {order.payment && (
              <Text style={styles.meta}>
                Paid Rs. {order.totalAmount} via {prettyPaymentRef(order.payment.accountRef)},{" "}
                {formatTime(order.payment.paidAt)}
              </Text>
            )}
            {order.confirmedAt && (
              <Text style={styles.meta}>Confirmed: {formatTime(order.confirmedAt)}</Text>
            )}
            {order.readyAt && <Text style={styles.meta}>Ready: {formatTime(order.readyAt)}</Text>}
            {order.collectedAt && (
              <Text style={styles.meta}>Collected: {formatTime(order.collectedAt)}</Text>
            )}

            {/* Opens the Track Order screen of this order */}
            {order.status !== "CANCELLED" && (
              <Pressable
                style={styles.trackButton}
                onPress={() =>
                  router.push({ pathname: "/track-order", params: { id: order.orderId } } as any)
                }
              >
                <Ionicons name="navigate-outline" size={16} color={colors.white} />
                <Text style={styles.trackText}>Track Order</Text>
              </Pressable>
            )}
          </Animated.View>
        )}
      </Pressable>
    </Animated.View>
  );
}

export default function Orders() {
  const insets = useSafeAreaInsets();
  const { token } = useAuth();

  const [orders, setOrders] = useState<Order[]>([]); // newest first (the server sorts them)
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");
  const [filter, setFilter] = useState("all");
  const [selectedIds, setSelectedIds] = useState<string[]>([]);

  // Changing this key rebuilds the list, so the cards animate in again
  const [animKey, setAnimKey] = useState(0);

  const selecting = selectedIds.length > 0;

  const load = useCallback(async () => {
    if (!token) return;
    const result = await getJson("/orders/my", token);
    setLoading(false);

    if (!result.success || !result.data) {
      setError(result.error?.message ?? "Could not load your orders.");
      return;
    }
    setError("");
    setOrders(result.data.orders as Order[]);
  }, [token]);

  // Every time this tab is opened: reload the orders and play the card animation again
  useFocusEffect(
    useCallback(() => {
      setAnimKey((key) => key + 1);
      load();
    }, [load])
  );

  const onRefresh = async () => {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  };

  const visibleOrders = orders.filter((order) => {
    if (filter === "active") return ACTIVE_STATUSES.includes(order.status);
    if (filter === "done") return order.status === "COLLECTED";
    if (filter === "cancelled") return order.status === "CANCELLED";
    return true;
  });

  const clearSelection = () => setSelectedIds([]);

  // Android back button closes the selection first
  useEffect(() => {
    if (!selecting) return;
    const subscription = BackHandler.addEventListener("hardwareBackPress", () => {
      clearSelection();
      return true; // we handled it
    });
    return () => subscription.remove();
  }, [selecting]);

  const changeFilter = (id: string) => {
    clearSelection();
    setFilter(id);
  };

  // Long-press starts the selection with this card
  const startSelect = (order: Order) => {
    if (!canDelete(order)) return showActiveMessage();
    if (!selectedIds.includes(order.orderId)) {
      setSelectedIds((current) => [...current, order.orderId]);
    }
  };

  // Tap while selecting: add or remove this card (selection ends when nothing is left)
  const toggleSelect = (order: Order) => {
    if (!canDelete(order)) return showActiveMessage();
    setSelectedIds((current) =>
      current.includes(order.orderId)
        ? current.filter((id) => id !== order.orderId)
        : [...current, order.orderId]
    );
  };

  // Select every deletable order of the current filter
  const selectAll = () =>
    setSelectedIds(visibleOrders.filter(canDelete).map((order) => order.orderId));

  const confirmDelete = () => {
    const count = selectedIds.length;
    Alert.alert(
      count === 1 ? "Delete this order?" : `Delete ${count} orders?`,
      "They will be removed from your history.",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Delete",
          style: "destructive",
          onPress: async () => {
            if (!token) return;

            // The server only hides the orders (the admin still keeps them)
            const result = await postAuth("/orders/hide", { orderIds: selectedIds }, token);
            if (!result.success) {
              Alert.alert("Could not delete", result.error?.message ?? "Please try again.");
              return;
            }

            const hiddenIds: string[] = result.data.hiddenIds;
            setOrders((current) => current.filter((order) => !hiddenIds.includes(order.orderId)));
            clearSelection();
          },
        },
      ]
    );
  };

  return (
    <View style={styles.screen}>
      {selecting ? (
        // WhatsApp-style header while cards are selected
        <View style={[styles.selectHeader, { paddingTop: insets.top + 12 }]}>
          <Pressable onPress={clearSelection} hitSlop={12}>
            <Ionicons name="close" size={26} color={colors.white} />
          </Pressable>
          <Text style={styles.selectTitle}>{selectedIds.length} selected</Text>
          <Pressable onPress={selectAll} hitSlop={12} style={styles.headerIcon}>
            <Ionicons name="checkmark-done" size={24} color={colors.white} />
          </Pressable>
          <Pressable onPress={confirmDelete} hitSlop={12}>
            <Ionicons name="trash-outline" size={24} color={colors.white} />
          </Pressable>
        </View>
      ) : (
        <ScreenHeader title="My Orders" />
      )}

      <View style={styles.body}>
        <CategoryChips chips={FILTERS} selectedId={filter} onSelect={changeFilter} />

        {loading ? (
          <View style={styles.loadingBox}>
            <ActivityIndicator size="large" color={colors.orangeDark} />
          </View>
        ) : (
          <Animated.FlatList
            key={animKey}
            data={visibleOrders}
            keyExtractor={(order) => order.orderId}
            renderItem={({ item, index }) => (
              <OrderCard
                order={item}
                index={index}
                selecting={selecting}
                selected={selectedIds.includes(item.orderId)}
                onLongPress={() => startSelect(item)}
                onToggleSelect={() => toggleSelect(item)}
              />
            )}
            // The remaining cards slide up smoothly after a delete
            itemLayoutAnimation={LinearTransition}
            refreshing={refreshing}
            onRefresh={onRefresh}
            contentContainerStyle={styles.list}
            showsVerticalScrollIndicator={false}
            ListHeaderComponent={
              visibleOrders.some(canDelete) && !selecting ? (
                <Text style={styles.hint}>Tip: press and hold a finished order to delete it.</Text>
              ) : undefined
            }
            ListEmptyComponent={
              error ? (
                <View style={styles.empty}>
                  <Ionicons name="cloud-offline-outline" size={56} color={colors.maroon} />
                  <Text style={styles.emptyTitle}>Could not load orders</Text>
                  <Text style={styles.emptySubtitle}>{error}</Text>
                  <Pressable style={styles.retryButton} onPress={onRefresh}>
                    <Text style={styles.retryText}>Try again</Text>
                  </Pressable>
                </View>
              ) : (
                <View style={styles.empty}>
                  <Ionicons name="receipt-outline" size={56} color={colors.maroon} />
                  <Text style={styles.emptyTitle}>No orders here</Text>
                  <Text style={styles.emptySubtitle}>Your orders will appear in this list.</Text>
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
    paddingTop: 12,
  },
  loadingBox: { flex: 1, alignItems: "center", justifyContent: "center" },
  list: { paddingHorizontal: 16, paddingTop: 10, paddingBottom: 24 },
  hint: { fontSize: 12, color: colors.muted, textAlign: "center", marginBottom: 10 },

  // Header while selecting
  selectHeader: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 20,
    paddingBottom: 16,
  },
  selectTitle: { flex: 1, marginLeft: 14, fontSize: 20, fontWeight: "800", color: colors.white },
  headerIcon: { marginRight: 20 },

  card: {
    backgroundColor: colors.white,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 14,
    marginBottom: 12,
  },
  cardSelected: { borderWidth: 2, borderColor: colors.orange, backgroundColor: "#FFF3E6" },

  topRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  idRow: { flexDirection: "row", alignItems: "center" },
  tick: { marginRight: 8 },
  orderId: { fontSize: 16, fontWeight: "800", color: colors.maroon },
  badge: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 12 },
  badgeText: { fontSize: 12, fontWeight: "700" },

  timeRow: { flexDirection: "row", alignItems: "center", marginTop: 4 },
  time: { fontSize: 13, color: colors.muted, marginLeft: 4 },

  bottomRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginTop: 10,
  },
  summary: { fontSize: 14, color: colors.muted },
  totalRow: { flexDirection: "row", alignItems: "center" },
  total: { fontSize: 16, fontWeight: "800", color: colors.maroon },
  chevron: { marginLeft: 6 },

  details: { marginTop: 12, paddingTop: 10, borderTopWidth: 1, borderTopColor: colors.border },
  itemRow: { flexDirection: "row", justifyContent: "space-between", marginVertical: 3 },
  itemName: { fontSize: 14, color: colors.text },
  itemPrice: { fontSize: 14, fontWeight: "600", color: colors.text },
  meta: { fontSize: 13, color: colors.muted, marginTop: 6 },

  // Track Order button inside the opened card
  trackButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    marginTop: 12,
    paddingVertical: 10,
    borderRadius: radius.md,
    backgroundColor: colors.maroon,
  },
  trackText: { fontSize: 14, fontWeight: "700", color: colors.white },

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