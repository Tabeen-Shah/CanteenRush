import { useCallback, useEffect, useState } from "react";
import { View, Text, TextInput, Pressable, ScrollView, ActivityIndicator, StyleSheet } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { colors, radius } from "../../constants/theme";
import { getJson } from "../../config";
import { useAuth } from "../../data/authStore";
import { useColumns } from "../../hooks/useColumns";
import ScreenHeader from "../../components/ScreenHeader";
import CategoryChips from "../../components/CategoryChips";
import { formatWhen, prettyPaymentRef, statusStyles, type Order, type OrderStatus } from "../../data/ordersData";

type Filters = { from: string; to: string; staffId: string; status: string; studentId: string };
const EMPTY: Filters = { from: "", to: "", staffId: "", status: "", studentId: "" };

const STATUS_CHIPS = [
  { id: "", name: "All status" },
  { id: "PAID", name: "Paid" },
  { id: "CONFIRMED", name: "Confirmed" },
  { id: "READY", name: "Ready" },
  { id: "COLLECTED", name: "Collected" },
  { id: "CANCELLED", name: "Cancelled" },
];
const RANGE_CHIPS = [
  { id: "all", name: "All time" },
  { id: "today", name: "Today" },
  { id: "week", name: "Last 7 days" },
];

// The card color follows the status: collected = green, cancelled = red, the rest = white
const CARD_TONE: Partial<Record<OrderStatus, { bg: string; border: string }>> = {
  COLLECTED: { bg: "#EAF7EE", border: "#1B7A3A" },
  CANCELLED: { bg: "#FBE4E1", border: "#B3261E" },
};

// 2026-11-20 (local date)
const ymd = (date: Date) =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
const daysAgo = (days: number) => {
  const date = new Date();
  date.setDate(date.getDate() - days);
  return ymd(date);
};

export default function AllOrders() {
  const { token } = useAuth();
  const { columns } = useColumns();
  const cols = Math.min(columns, 2); // two cards in a row on a tablet or laptop
  const cellWidth = `${100 / cols}%` as `${number}%`;

  const [filters, setFilters] = useState<Filters>(EMPTY); // what the list uses now
  const [draft, setDraft] = useState({ from: "", to: "", studentId: "" }); // what is typed in the boxes
  const [staffIds, setStaffIds] = useState<string[]>([]);

  const [orders, setOrders] = useState<Order[]>([]);
  const [total, setTotal] = useState(0);
  const [pages, setPages] = useState(1);
  const [page, setPage] = useState(1);
  const [revenue, setRevenue] = useState(0);
  const [saleCount, setSaleCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState("");

  // The staff chips come from the staff list
  useEffect(() => {
    if (!token) return;
    getJson("/auth/staff", token).then((result) => {
      if (result.success && result.data) {
        setStaffIds((result.data.staff as { staffId: string }[]).map((s) => s.staffId));
      }
    });
  }, [token]);

  const load = useCallback(
    async (pageNumber: number) => {
      if (!token) return;
      const query = Object.entries({ ...filters, page: pageNumber })
        .filter(([, value]) => value !== "")
        .map(([key, value]) => `${key}=${encodeURIComponent(String(value))}`)
        .join("&");

      pageNumber === 1 ? setLoading(true) : setLoadingMore(true);
      const result = await getJson(`/admin/orders?${query}`, token);
      setLoading(false);
      setLoadingMore(false);

      if (!result.success || !result.data) {
        setError(result.error?.message ?? "Could not load the orders.");
        return;
      }
      setError("");
      const data = result.data;
      setOrders((current) => (pageNumber === 1 ? data.orders : [...current, ...data.orders]));
      setTotal(data.total);
      setPages(data.pages);
      setPage(data.page);
      setRevenue(data.revenue);
      setSaleCount(data.saleCount);
    },
    [token, filters]
  );

  // A new filter = the list starts again from page 1
  useEffect(() => {
    load(1);
  }, [load]);

  const range =
    !filters.from && !filters.to
      ? "all"
      : filters.from === ymd(new Date()) && filters.to === ymd(new Date())
        ? "today"
        : filters.from === daysAgo(6) && filters.to === ymd(new Date())
          ? "week"
          : "custom";

  const pickRange = (id: string) => {
    const next =
      id === "today"
        ? { from: ymd(new Date()), to: ymd(new Date()) }
        : id === "week"
          ? { from: daysAgo(6), to: ymd(new Date()) }
          : { from: "", to: "" };
    setDraft((current) => ({ ...current, ...next }));
    setFilters((current) => ({ ...current, ...next }));
  };

  const apply = () => {
    const dateOk = (value: string) => value === "" || /^\d{4}-\d{2}-\d{2}$/.test(value);
    if (!dateOk(draft.from.trim()) || !dateOk(draft.to.trim())) {
      setError("Use the date format 2026-11-20.");
      return;
    }
    setFilters((current) => ({
      ...current,
      from: draft.from.trim(),
      to: draft.to.trim(),
      studentId: draft.studentId.trim(),
    }));
  };

  const reset = () => {
    setDraft({ from: "", to: "", studentId: "" });
    setFilters(EMPTY);
  };

  const staffChips = [{ id: "", name: "All staff" }, ...staffIds.map((id) => ({ id, name: id }))];

  return (
    <View style={styles.screen}>
      <ScreenHeader title="All Orders" />

      <View style={styles.body}>
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          <View style={styles.inner}>
            {/* Filters */}
            <View style={styles.filterCard}>
              <Text style={styles.filterLabel}>Date</Text>
              <CategoryChips chips={RANGE_CHIPS} selectedId={range} onSelect={pickRange} />
              <View style={styles.inputRow}>
                <TextInput
                  style={styles.input}
                  value={draft.from}
                  onChangeText={(text) => setDraft((c) => ({ ...c, from: text }))}
                  placeholder="From 2026-11-01"
                  placeholderTextColor={colors.muted}
                  autoCapitalize="none"
                />
                <TextInput
                  style={styles.input}
                  value={draft.to}
                  onChangeText={(text) => setDraft((c) => ({ ...c, to: text }))}
                  placeholder="To 2026-11-20"
                  placeholderTextColor={colors.muted}
                  autoCapitalize="none"
                />
              </View>

              <Text style={styles.filterLabel}>Staff</Text>
              <CategoryChips
                chips={staffChips}
                selectedId={filters.staffId}
                onSelect={(id) => setFilters((c) => ({ ...c, staffId: id }))}
              />

              <Text style={styles.filterLabel}>Status</Text>
              <CategoryChips
                chips={STATUS_CHIPS}
                selectedId={filters.status}
                onSelect={(id) => setFilters((c) => ({ ...c, status: id }))}
              />

              <Text style={styles.filterLabel}>Student ID</Text>
              <View style={styles.inputRow}>
                <TextInput
                  style={styles.input}
                  value={draft.studentId}
                  onChangeText={(text) => setDraft((c) => ({ ...c, studentId: text }))}
                  placeholder="e.g. 24-ST-061"
                  placeholderTextColor={colors.muted}
                  autoCapitalize="characters"
                  onSubmitEditing={apply}
                />
              </View>

              <View style={styles.buttonRow}>
                <Pressable style={styles.applyButton} onPress={apply}>
                  <Ionicons name="search" size={18} color={colors.white} />
                  <Text style={styles.applyText}>Search</Text>
                </Pressable>
                <Pressable style={styles.resetButton} onPress={reset}>
                  <Text style={styles.resetText}>Clear all</Text>
                </Pressable>
              </View>
            </View>

            {/* Summary */}
            <View style={styles.summary}>
              <Text style={styles.summaryText}>
                {total} {total === 1 ? "order" : "orders"} found
              </Text>
              <Text style={styles.summaryRevenue}>
                Sales: Rs. {revenue} ({saleCount} paid orders, cancelled not counted)
              </Text>
            </View>

            {error ? <Text style={styles.error}>{error}</Text> : null}
            {loading && <ActivityIndicator color={colors.maroon} style={{ marginTop: 30 }} />}
            {!loading && orders.length === 0 && !error && <Text style={styles.empty}>No orders match these filters.</Text>}

            {/* The orders: small cards, two in a row */}
            <View style={styles.grid}>
              {orders.map((order) => {
                const badge = statusStyles[order.status];
                const tone = CARD_TONE[order.status];
                const pieces = order.items.reduce((sum, line) => sum + line.quantity, 0);
                return (
                  <View key={order.orderId} style={{ width: cellWidth, padding: 5 }}>
                    <View
                      style={[
                        styles.card,
                        { borderLeftColor: tone?.border ?? badge.color },
                        tone && { backgroundColor: tone.bg, borderColor: tone.border },
                      ]}
                    >
                      {/* Top: who ordered, and the order ID */}
                      <View style={styles.cardTop}>
                        <Text style={styles.who} numberOfLines={1}>
                          {order.orderType === "Walk-in" ? "Walk-in customer" : order.studentId}
                        </Text>
                        <Text style={styles.orderId}>{order.orderId}</Text>
                      </View>
                      <Text style={styles.time}>
                        {formatWhen(order.orderDate)}, {order.staffId ? `Staff ${order.staffId}` : "no staff yet"}
                      </Text>

                      {/* The items side by side */}
                      <View style={styles.itemsWrap}>
                        {order.items.map((line) => (
                          <View key={line.itemId} style={styles.itemChip}>
                            <Text style={styles.itemChipText}>
                              {line.quantity} x {line.itemName}
                            </Text>
                          </View>
                        ))}
                      </View>

                      {/* Bottom: status, payment and the total */}
                      <View style={styles.cardBottom}>
                        <View style={[styles.badge, { backgroundColor: badge.bg }]}>
                          <Text style={[styles.badgeText, { color: badge.color }]}>{badge.label}</Text>
                        </View>
                        <Text style={styles.pieces} numberOfLines={1}>
                          {pieces} {pieces === 1 ? "item" : "items"}
                          {order.payment ? `, ${prettyPaymentRef(order.payment.accountRef)}` : ""}
                        </Text>
                        <Text style={styles.total}>Rs. {order.totalAmount}</Text>
                      </View>
                    </View>
                  </View>
                );
              })}
            </View>

            {!loading && page < pages && (
              <Pressable style={styles.moreButton} onPress={() => load(page + 1)} disabled={loadingMore}>
                {loadingMore ? (
                  <ActivityIndicator color={colors.maroon} />
                ) : (
                  <Text style={styles.moreText}>Load more</Text>
                )}
              </Pressable>
            )}
          </View>
        </ScrollView>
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
    overflow: "hidden",
  },
  content: { padding: 16, paddingBottom: 32, alignItems: "center" },
  inner: { width: "100%", maxWidth: 1100 },

  filterCard: {
    backgroundColor: colors.white,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    paddingVertical: 12,
    paddingHorizontal: 4,
  },
  filterLabel: { fontSize: 13, fontWeight: "700", color: colors.maroon, marginLeft: 16, marginTop: 8 },
  inputRow: { flexDirection: "row", gap: 10, paddingHorizontal: 16, marginTop: 6 },
  input: {
    flex: 1,
    minWidth: 0,
    backgroundColor: colors.cream,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    paddingHorizontal: 12,
    paddingVertical: 9,
    fontSize: 14,
    color: colors.text,
  },
  buttonRow: { flexDirection: "row", gap: 10, paddingHorizontal: 16, marginTop: 14 },
  applyButton: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    minHeight: 44,
    backgroundColor: colors.maroon,
    borderRadius: radius.md,
  },
  applyText: { fontSize: 15, fontWeight: "700", color: colors.white },
  resetButton: {
    minHeight: 44,
    paddingHorizontal: 18,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.maroon,
  },
  resetText: { fontSize: 14, fontWeight: "700", color: colors.maroon },

  summary: { marginTop: 14, marginBottom: 4, paddingHorizontal: 4 },
  summaryText: { fontSize: 16, fontWeight: "800", color: colors.maroon },
  summaryRevenue: { fontSize: 13, color: colors.muted, marginTop: 2 },
  error: { color: colors.red, fontSize: 14, fontWeight: "600", marginVertical: 8 },
  empty: { textAlign: "center", color: colors.muted, marginTop: 30 },

  grid: { flexDirection: "row", flexWrap: "wrap", marginHorizontal: -5, marginTop: 6 },
  card: {
    backgroundColor: colors.white,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    borderLeftWidth: 5,
    paddingVertical: 10,
    paddingHorizontal: 12,
  },
  cardTop: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  who: { flex: 1, fontSize: 15, fontWeight: "800", color: colors.text, paddingRight: 8 },
  orderId: { fontSize: 13, fontWeight: "800", color: colors.maroon },
  time: { fontSize: 12, color: colors.muted, marginTop: 2 },

  itemsWrap: { flexDirection: "row", flexWrap: "wrap", gap: 6, marginTop: 8 },
  itemChip: {
    backgroundColor: "rgba(255,255,255,0.85)",
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 10,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  itemChipText: { fontSize: 12, color: colors.text },

  cardBottom: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginTop: 10,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: "rgba(0,0,0,0.08)",
  },
  badge: { paddingHorizontal: 10, paddingVertical: 3, borderRadius: 12 },
  badgeText: { fontSize: 12, fontWeight: "700" },
  pieces: { flex: 1, fontSize: 12, color: colors.muted },
  total: { fontSize: 15, fontWeight: "800", color: colors.maroon },

  moreButton: {
    marginTop: 14,
    minHeight: 46,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.maroon,
  },
  moreText: { fontSize: 15, fontWeight: "700", color: colors.maroon },
});