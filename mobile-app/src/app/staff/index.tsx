import { useCallback, useEffect, useState } from "react";
import { View, Text, Pressable, ScrollView, StyleSheet, useWindowDimensions } from "react-native";
import { useRouter } from "expo-router";
import Animated, { FadeInDown } from "react-native-reanimated";
import { Ionicons } from "@expo/vector-icons";
import { colors, radius } from "../../constants/theme";
import { LOW_STOCK_LEVEL } from "../../constants/limits";
import { getJson } from "../../config";
import { useAuth } from "../../data/authStore";
import BrandHeader from "../../components/BrandHeader";
import type { Order } from "../../data/ordersData";

type Today = { orders: number; revenue: number };

export default function StaffHome() {
  const router = useRouter();
  const { width } = useWindowDimensions();
  const { user, token, signOut } = useAuth();

  // 3 tiles in a row on a laptop, 2 on a phone
  const perRow = width >= 1000 ? 3 : 2;

  const [queue, setQueue] = useState<Order[]>([]);
  const [today, setToday] = useState<Today>({ orders: 0, revenue: 0 });
  const [lowCount, setLowCount] = useState(0); // items at or below LOW_STOCK_LEVEL

  const load = useCallback(async () => {
    if (!token) return;
    const [queueResult, reportResult, menuResult] = await Promise.all([
      getJson("/orders/queue", token),
      getJson("/orders/report", token),
      getJson("/menu", token),
    ]);
    if (queueResult.success && queueResult.data) setQueue(queueResult.data.orders as Order[]);
    if (reportResult.success && reportResult.data) {
      const days = reportResult.data.days as { orders: number; revenue: number }[];
      setToday(days[days.length - 1] ?? { orders: 0, revenue: 0 });
    }
    if (menuResult.success && menuResult.data) {
      const items = menuResult.data.items as { stockQty: number }[];
      setLowCount(items.filter((item) => item.stockQty <= LOW_STOCK_LEVEL).length);
    }
  }, [token]);

  // Load now and refresh every 15 seconds
  useEffect(() => {
    load();
    const timer = setInterval(load, 15000);
    return () => clearInterval(timer);
  }, [load]);

  const count = (status: string) => queue.filter((order) => order.status === status).length;
  const newCount = count("PAID");

  const tiles = [
    {
      title: "Orders",
      note: queue.length === 0 ? "No open orders" : `${newCount} new, ${count("CONFIRMED")} preparing, ${count("READY")} ready`,
      icon: "receipt-outline" as const,
      route: "/staff/orders",
      badge: newCount,
      alert: false,
    },
    { title: "Manage Menu", note: "Add, edit, refill stock", icon: "restaurant-outline" as const, route: "/staff/menu", badge: 0, alert: false },
    { title: "Manage Deals", note: "Banners of the Home screen", icon: "megaphone-outline" as const, route: "/staff/deals", badge: 0, alert: false },
    { title: "Manual Billing", note: "Bill walk-in customers", icon: "calculator-outline" as const, route: "/staff/billing", badge: 0, alert: false },
    { title: "7-Day Report", note: "Sales of the last week", icon: "bar-chart-outline" as const, route: "/staff/report", badge: 0, alert: false },
    {
      title: "Low Stock",
      note:
        lowCount === 0
          ? "All items are in stock"
          : `${lowCount} ${lowCount === 1 ? "item is" : "items are"} running low`,
      icon: "alert-circle-outline" as const,
      route: "/staff/menu", // the "Low Stock" chip of Manage Menu shows the list
      badge: lowCount,
      alert: lowCount > 0,
    },
  ];

  const logout = () => {
    signOut();
    router.replace("/login");
  };

  return (
    <View style={styles.screen}>
      <BrandHeader
        title={`Hello, ${user?.name ?? "Staff"}`}
        subtitle={`${user?.staffId ? `${user.staffId}, ` : ""}what would you like to do?`}
        onLogout={logout}
      />

      {/* overflow hidden keeps the scrolling content inside the rounded corners */}
      <View style={styles.body}>
        <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
          {/* Today */}
          <Animated.View entering={FadeInDown.duration(350)} style={styles.todayCard}>
            <View style={styles.todayItem}>
              <Text style={styles.todayLabel}>Today's sales</Text>
              <Text style={styles.todayValue}>Rs. {today.revenue}</Text>
            </View>
            <View style={styles.todayDivider} />
            <View style={styles.todayItem}>
              <Text style={styles.todayLabel}>Today's orders</Text>
              <Text style={styles.todayValue}>{today.orders}</Text>
            </View>
          </Animated.View>

          <View style={styles.grid}>
            {tiles.map((tile, index) => (
              <Animated.View
                key={tile.title}
                entering={FadeInDown.delay(120 + index * 80).duration(350)}
                style={{ width: `${100 / perRow}%`, padding: 7 }}
              >
                <Pressable
                  onPress={() => router.push(tile.route as any)}
                  // hovered works on the laptop browser, pressed works on the phone
                  style={(state: any) => [
                    styles.tile,
                    tile.alert && styles.tileAlert,
                    (state.pressed || state.hovered) && styles.tileActive,
                    state.pressed && { transform: [{ scale: 0.98 }] },
                  ]}
                >
                  <View style={[styles.iconCircle, tile.alert && styles.iconCircleAlert]}>
                    <Ionicons name={tile.icon} size={30} color={colors.cream} />
                    {tile.badge > 0 && (
                      <View style={[styles.badge, tile.alert && styles.badgeAlert]}>
                        <Text style={styles.badgeText}>{tile.badge}</Text>
                      </View>
                    )}
                  </View>
                  <Text style={styles.tileTitle}>{tile.title}</Text>
                  <Text style={[styles.tileNote, tile.alert && styles.tileNoteAlert]}>{tile.note}</Text>
                </Pressable>
              </Animated.View>
            ))}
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
  content: { padding: 16, width: "100%", maxWidth: 1100, alignSelf: "center" },

  todayCard: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: colors.maroon,
    borderRadius: radius.lg,
    padding: 18,
    marginHorizontal: 7,
    marginBottom: 8,
    borderBottomWidth: 4,
    borderBottomColor: colors.orange,
  },
  todayItem: { flex: 1 },
  todayLabel: { fontSize: 13, color: colors.cream },
  todayValue: { fontSize: 24, fontWeight: "900", color: colors.white, marginTop: 2 },
  todayDivider: { width: 1, alignSelf: "stretch", backgroundColor: "rgba(255,255,255,0.25)", marginHorizontal: 16 },

  grid: { flexDirection: "row", flexWrap: "wrap" },
  tile: {
    backgroundColor: colors.white,
    borderRadius: radius.lg,
    borderWidth: 2,
    borderColor: colors.border,
    alignItems: "center",
    paddingVertical: 22,
    paddingHorizontal: 10,
    gap: 6,
    minHeight: 170,
  },
  // the Low Stock card turns red when something is running low
  tileAlert: { borderColor: "#E8B4B0", backgroundColor: "#FFF7F6" },
  // maroon border when hovered (laptop) or pressed (phone)
  tileActive: { borderColor: colors.maroon },
  iconCircle: {
    width: 62,
    height: 62,
    borderRadius: 31,
    backgroundColor: colors.maroon,
    borderWidth: 3,
    borderColor: colors.orange,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 4,
  },
  iconCircleAlert: { borderColor: colors.red },
  badge: {
    position: "absolute",
    top: -8,
    right: -10,
    minWidth: 24,
    height: 24,
    borderRadius: 12,
    paddingHorizontal: 6,
    backgroundColor: colors.orange,
    borderWidth: 2,
    borderColor: colors.white,
    alignItems: "center",
    justifyContent: "center",
  },
  badgeAlert: { backgroundColor: colors.red },
  badgeText: { fontSize: 12, fontWeight: "800", color: colors.white },
  tileTitle: { fontSize: 16, fontWeight: "800", color: colors.maroon, textAlign: "center" },
  tileNote: { fontSize: 12, color: colors.muted, textAlign: "center" },
  tileNoteAlert: { color: colors.red, fontWeight: "700" },
});