import { useCallback, useEffect, useMemo, useState } from "react";
import {
  View,
  Text,
  TextInput,
  Pressable,
  ScrollView,
  ActivityIndicator,
  StyleSheet,
  useWindowDimensions,
} from "react-native";
import Animated, { FadeIn, FadeInDown } from "react-native-reanimated";
import { Ionicons } from "@expo/vector-icons";
import { colors, radius } from "../../constants/theme";
import { getJson, sendAuth } from "../../config";
import { useAuth } from "../../data/authStore";
import ScreenHeader from "../../components/ScreenHeader";
import { type ServerItem } from "../../components/ProductForm";
import { MAX_PER_ITEM } from "../../constants/limits";


type Sale = { orderId: string; totalAmount: number };

export default function ManualBilling() {
  const { token } = useAuth();
  const { width } = useWindowDimensions();
  const wide = width >= 900; // menu on the left, bill on the right
  const tileCols = width >= 1300 ? 4 : wide ? 3 : 2;

  const [items, setItems] = useState<ServerItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("All");
  const [qty, setQty] = useState<Record<string, number>>({}); // itemId -> pieces in the bill
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [sale, setSale] = useState<Sale | null>(null); // set after a successful sale

  const load = useCallback(async () => {
    if (!token) return;
    const result = await getJson("/menu", token);
    setLoading(false);
    if (result.success && result.data) setItems(result.data.items as ServerItem[]);
  }, [token]);

  useEffect(() => {
    load();
  }, [load]);

  // Hidden items cannot be sold
  const sellable = useMemo(() => items.filter((item) => item.isAvailable), [items]);
  const categories = useMemo(() => ["All", ...new Set(sellable.map((item) => item.category))], [sellable]);

  const shown = sellable.filter(
    (item) =>
      (category === "All" || item.category === category) &&
      item.name.toLowerCase().includes(search.trim().toLowerCase())
  );

  const billLines = sellable
    .filter((item) => (qty[item.itemId] ?? 0) > 0)
    .map((item) => ({ item, quantity: qty[item.itemId] }));
  const total = billLines.reduce((sum, line) => sum + line.item.price * line.quantity, 0);
  const pieces = billLines.reduce((sum, line) => sum + line.quantity, 0);

  const limitOf = (item: ServerItem) => Math.min(item.stockQty, MAX_PER_ITEM);

  const add = (item: ServerItem) => {
    setError("");
    setQty((current) => {
      const now = current[item.itemId] ?? 0;
      return now >= limitOf(item) ? current : { ...current, [item.itemId]: now + 1 };
    });
  };

  const remove = (item: ServerItem) => {
    setQty((current) => {
      const next = (current[item.itemId] ?? 0) - 1;
      const copy = { ...current };
      if (next <= 0) delete copy[item.itemId];
      else copy[item.itemId] = next;
      return copy;
    });
  };

  const completeSale = async () => {
    if (!token || saving || billLines.length === 0) return;
    setSaving(true);
    setError("");

    const result = await sendAuth(
      "POST",
      "/orders/walk-in",
      { items: billLines.map((line) => ({ itemId: line.item.itemId, quantity: line.quantity })) },
      token
    );
    setSaving(false);

    if (!result.success) {
      setError(result.error?.message ?? "Could not save the bill.");
      load(); // the stock may have changed
      return;
    }

    setSale({ orderId: result.data.order.orderId, totalAmount: result.data.order.totalAmount });
    setQty({});
    load(); // show the new stock numbers
  };

  const newSale = () => {
    setSale(null);
    setError("");
  };

  // ----- The bill panel -----
  const billPanel = (
    <View style={[styles.bill, wide && styles.billWide]}>
      {sale ? (
        <Animated.View entering={FadeIn.duration(300)} style={styles.saleDone}>
          <View style={styles.tick}>
            <Ionicons name="checkmark" size={36} color={colors.white} />
          </View>
          <Text style={styles.doneTitle}>Sale completed</Text>
          <Text style={styles.doneId}>{sale.orderId}</Text>
          <Text style={styles.doneTotal}>Cash received: Rs. {sale.totalAmount}</Text>
          <Pressable style={styles.payButton} onPress={newSale}>
            <Text style={styles.payText}>New Sale</Text>
          </Pressable>
        </Animated.View>
      ) : (
        <>
          <View style={styles.billHeader}>
            <Text style={styles.billTitle}>Current Bill</Text>
            {billLines.length > 0 && (
              <Pressable onPress={() => setQty({})} hitSlop={8}>
                <Text style={styles.clearText}>Clear</Text>
              </Pressable>
            )}
          </View>

          {billLines.length === 0 ? (
            <Text style={styles.billEmpty}>Tap an item to add it to the bill.</Text>
          ) : (
            billLines.map(({ item, quantity }) => (
              <View key={item.itemId} style={styles.billRow}>
                <View style={styles.billInfo}>
                  <Text style={styles.billName} numberOfLines={1}>{item.name}</Text>
                  <Text style={styles.billPrice}>Rs. {item.price * quantity}</Text>
                </View>
                <View style={styles.stepper}>
                  <Pressable style={styles.stepButton} onPress={() => remove(item)} hitSlop={6}>
                    <Ionicons name="remove" size={18} color={colors.white} />
                  </Pressable>
                  <Text style={styles.stepQty}>{quantity}</Text>
                  <Pressable
                    style={[styles.stepButton, quantity >= limitOf(item) && styles.stepOff]}
                    onPress={() => add(item)}
                    disabled={quantity >= limitOf(item)}
                    hitSlop={6}
                  >
                    <Ionicons name="add" size={18} color={colors.white} />
                  </Pressable>
                </View>
              </View>
            ))
          )}

          <View style={styles.totalBox}>
            <Text style={styles.totalLabel}>Total ({pieces} {pieces === 1 ? "item" : "items"})</Text>
            <Text style={styles.totalValue}>Rs. {total}</Text>
          </View>

          <View style={styles.cashRow}>
            <Ionicons name="cash-outline" size={18} color={colors.maroon} />
            <Text style={styles.cashText}>Payment: cash at the counter</Text>
          </View>

          {error ? <Text style={styles.error}>{error}</Text> : null}

          <Pressable
            style={[styles.payButton, (billLines.length === 0 || saving) && styles.payOff]}
            onPress={completeSale}
            disabled={billLines.length === 0 || saving}
          >
            {saving ? (
              <ActivityIndicator color={colors.white} />
            ) : (
              <Text style={styles.payText}>Complete Sale  Rs. {total}</Text>
            )}
          </Pressable>
        </>
      )}
    </View>
  );

  // ----- The menu panel -----
  const menuPanel = (
    <View style={styles.menu}>
      <View style={styles.searchBox}>
        <Ionicons name="search" size={18} color={colors.muted} />
        <TextInput
          style={styles.searchInput}
          value={search}
          onChangeText={setSearch}
          placeholder="Search an item"
          placeholderTextColor={colors.muted}
        />
      </View>

      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
        {categories.map((name) => {
          const on = name === category;
          return (
            <Pressable key={name} onPress={() => setCategory(name)} style={[styles.chip, on && styles.chipOn]}>
              <Text style={[styles.chipText, on && styles.chipTextOn]}>{name}</Text>
            </Pressable>
          );
        })}
      </ScrollView>

      {loading ? (
        <ActivityIndicator color={colors.maroon} style={{ marginTop: 30 }} />
      ) : shown.length === 0 ? (
        <Text style={styles.empty}>No item found.</Text>
      ) : (
        <View style={styles.grid}>
          {shown.map((item, index) => {
            const inBill = qty[item.itemId] ?? 0;
            const out = item.stockQty <= 0;
            const full = inBill >= limitOf(item);
            return (
              <Animated.View
                key={item.itemId}
                entering={FadeInDown.delay(Math.min(index, 8) * 30).duration(250)}
                style={{ width: `${100 / tileCols}%`, padding: 5 }}
              >
                <Pressable
                  onPress={() => add(item)}
                  disabled={out || full}
                  style={[styles.tile, (out || full) && styles.tileOff, inBill > 0 && styles.tileOn]}
                >
                  <Text style={styles.tileName} numberOfLines={2}>{item.name}</Text>
                  <Text style={styles.tilePrice}>Rs. {item.price}</Text>
                  <Text style={[styles.tileStock, item.stockQty <= 5 && { color: colors.red }]}>
                    {out ? "Out of stock" : `${item.stockQty} left`}
                  </Text>
                  {inBill > 0 && (
                    <View style={styles.tileBadge}>
                      <Text style={styles.tileBadgeText}>{inBill}</Text>
                    </View>
                  )}
                </Pressable>
              </Animated.View>
            );
          })}
        </View>
      )}
    </View>
  );

  return (
    <View style={styles.screen}>
      <ScreenHeader title="Manual Billing" />

      <View style={styles.body}>
        {wide ? (
          // Laptop: menu and bill side by side, each one scrolls by itself
          <View style={styles.row}>
            <ScrollView style={styles.leftScroll} contentContainerStyle={styles.pad} showsVerticalScrollIndicator={false}>
              {menuPanel}
            </ScrollView>
            <ScrollView style={styles.rightScroll} contentContainerStyle={styles.pad} showsVerticalScrollIndicator={false}>
              {billPanel}
            </ScrollView>
          </View>
        ) : (
          // Phone: the bill comes below the menu
          <ScrollView contentContainerStyle={styles.pad} showsVerticalScrollIndicator={false}>
            {menuPanel}
            {billPanel}
          </ScrollView>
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
    overflow: "hidden",
  },
  row: { flex: 1, flexDirection: "row" },
  leftScroll: { flex: 1 },
  rightScroll: { width: 400 },
  pad: { padding: 16 },

  menu: { width: "100%" },
  searchBox: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    paddingHorizontal: 12,
    marginBottom: 10,
  },
  searchInput: { flex: 1, paddingVertical: 10, paddingHorizontal: 8, fontSize: 15, color: colors.text },
  chipRow: { gap: 8, paddingBottom: 10 },
  chip: { paddingHorizontal: 14, paddingVertical: 7, borderRadius: 18, borderWidth: 1.5, borderColor: colors.maroon },
  chipOn: { backgroundColor: colors.maroon },
  chipText: { fontSize: 14, fontWeight: "700", color: colors.maroon },
  chipTextOn: { color: colors.white },
  empty: { textAlign: "center", color: colors.muted, marginTop: 30 },

  grid: { flexDirection: "row", flexWrap: "wrap", marginHorizontal: -5 },
  tile: {
    backgroundColor: colors.white,
    borderRadius: radius.lg,
    borderWidth: 1.5,
    borderColor: colors.border,
    padding: 12,
    minHeight: 104,
  },
  tileOn: { borderColor: colors.orange, backgroundColor: "#FFF3E6" },
  tileOff: { opacity: 0.45 },
  tileName: { fontSize: 15, fontWeight: "700", color: colors.text },
  tilePrice: { fontSize: 14, fontWeight: "800", color: colors.maroon, marginTop: 6 },
  tileStock: { fontSize: 12, color: colors.muted, marginTop: 2 },
  tileBadge: {
    position: "absolute",
    top: 8,
    right: 8,
    minWidth: 24,
    height: 24,
    borderRadius: 12,
    paddingHorizontal: 6,
    backgroundColor: colors.orangeDark,
    alignItems: "center",
    justifyContent: "center",
  },
  tileBadgeText: { fontSize: 12, fontWeight: "800", color: colors.white },

  // Bill
  bill: {
    backgroundColor: colors.white,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 16,
    marginTop: 14,
  },
  billWide: { marginTop: 0 },
  billHeader: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 8 },
  billTitle: { fontSize: 18, fontWeight: "800", color: colors.maroon },
  clearText: { fontSize: 13, fontWeight: "700", color: colors.red },
  billEmpty: { fontSize: 14, color: colors.muted, paddingVertical: 18, textAlign: "center" },
  billRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  billInfo: { flex: 1, minWidth: 0, paddingRight: 8 },
  billName: { fontSize: 14, fontWeight: "700", color: colors.text },
  billPrice: { fontSize: 13, color: colors.muted, marginTop: 2 },
  stepper: { flexDirection: "row", alignItems: "center" },
  stepButton: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: colors.maroon,
    alignItems: "center",
    justifyContent: "center",
  },
  stepOff: { opacity: 0.4 },
  stepQty: { minWidth: 30, textAlign: "center", fontSize: 16, fontWeight: "800", color: colors.maroon },

  totalBox: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginTop: 14 },
  totalLabel: { fontSize: 15, fontWeight: "700", color: colors.text },
  totalValue: { fontSize: 22, fontWeight: "900", color: colors.maroon },
  cashRow: { flexDirection: "row", alignItems: "center", gap: 8, marginTop: 10 },
  cashText: { fontSize: 13, color: colors.muted },
  error: { fontSize: 13, fontWeight: "600", color: colors.red, marginTop: 10 },

  payButton: {
    minHeight: 50,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.maroon,
    borderRadius: radius.md,
    marginTop: 14,
    paddingHorizontal: 16,
  },
  payOff: { opacity: 0.45 },
  payText: { fontSize: 16, fontWeight: "800", color: colors.white },

  // After the sale
  saleDone: { alignItems: "center", paddingVertical: 20 },
  tick: {
    width: 70,
    height: 70,
    borderRadius: 35,
    backgroundColor: "#1B7A3A",
    alignItems: "center",
    justifyContent: "center",
  },
  doneTitle: { fontSize: 20, fontWeight: "800", color: colors.maroon, marginTop: 12 },
  doneId: { fontSize: 22, fontWeight: "900", letterSpacing: 2, color: colors.orangeDark, marginTop: 6 },
  doneTotal: { fontSize: 15, color: colors.text, marginTop: 6, marginBottom: 6 },
});