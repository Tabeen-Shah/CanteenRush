import { useCallback, useEffect, useState } from "react";
import { View, Text, Pressable, ScrollView, ActivityIndicator, StyleSheet } from "react-native";
import { useRouter } from "expo-router";
import Animated, { FadeInDown } from "react-native-reanimated";
import { Ionicons } from "@expo/vector-icons";
import { colors, radius } from "../../constants/theme";
import { getJson } from "../../config";
import { useAuth } from "../../data/authStore";
import { useColumns } from "../../hooks/useColumns";
import BrandHeader from "../../components/BrandHeader";

type Day = { date: string; orders: number; revenue: number };
type Report = {
  days: Day[];
  totals: { orders: number; revenue: number; online: number; walkIn: number };
  topItems: { name: string; quantity: number; revenue: number }[];
};
type Numbers = { todayOrders: number; todayRevenue: number; weekOrders: number; weekRevenue: number };
type StaffRow = Numbers & { staffId: string; name: string; isActive: boolean };

const CHART_HEIGHT = 140;
const STAFF_LIST_MAX_HEIGHT = 320; // phone only: the staff list scrolls inside after this height

// 12500 -> "12.5k"
const compact = (n: number) => (n >= 1000 ? `${(n / 1000).toFixed(1).replace(".0", "")}k` : String(n));

// "2026-11-03" -> { weekday: "Tue", day: "3" }
const dayLabel = (key: string) => {
  const [y, m, d] = key.split("-").map(Number);
  const date = new Date(y, m - 1, d);
  return { weekday: date.toLocaleDateString([], { weekday: "short" }), day: String(d) };
};

export default function AdminDashboard() {
  const router = useRouter();
  const { user, token, signOut } = useAuth();
  const { columns } = useColumns();
  const wide = columns >= 2;

  const [report, setReport] = useState<Report | null>(null);
  const [staff, setStaff] = useState<StaffRow[]>([]);
  const [waiting, setWaiting] = useState<Numbers | null>(null); // online orders no staff member has confirmed yet
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    if (!token) return;
    const [reportResult, staffResult] = await Promise.all([
      getJson("/orders/report", token),
      getJson("/admin/staff-summary", token),
    ]);
    setLoading(false);

    if (!reportResult.success || !reportResult.data) {
      setError(reportResult.error?.message ?? "Could not load the dashboard.");
      return;
    }
    setError("");
    setReport(reportResult.data as Report);
    if (staffResult.success && staffResult.data) {
      setStaff(staffResult.data.staff as StaffRow[]);
      setWaiting(staffResult.data.unassigned as Numbers | null);
    }
  }, [token]);

  // Load now and refresh every 15 seconds
  useEffect(() => {
    load();
    const timer = setInterval(load, 15000);
    return () => clearInterval(timer);
  }, [load]);

  const logout = () => {
    signOut();
    router.replace("/login");
  };

  const today = report?.days[report.days.length - 1];
  const maxRevenue = Math.max(1, ...(report?.days.map((day) => day.revenue) ?? [0]));

  const cards = report
    ? [
        { icon: "cash-outline" as const, label: "Today's sales", value: `Rs. ${today?.revenue ?? 0}` },
        { icon: "receipt-outline" as const, label: "Today's orders", value: String(today?.orders ?? 0) },
        { icon: "bar-chart-outline" as const, label: "7-day sales", value: `Rs. ${report.totals.revenue}` },
        { icon: "people-outline" as const, label: "7-day orders", value: String(report.totals.orders) },
      ]
    : [];

  const tiles = [
    { title: "Staff Accounts", note: "Create, block, reset password", icon: "people-circle-outline" as const, route: "/admin/staff" },
    { title: "All Orders", note: "Orders and payments with filters", icon: "list-outline" as const, route: "/admin/orders" },
  ];

  return (
    <View style={styles.screen}>
      <BrandHeader
        title={`Hello, ${user?.name ?? "Admin"}`}
        subtitle={`${user?.adminId ? `${user.adminId}, ` : ""}the canteen at a glance`}
        onLogout={logout}
      />

      <View style={styles.body}>
        <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
          {/* Shortcuts */}
          <View style={styles.tileRow}>
            {tiles.map((tile) => (
              <Pressable
                key={tile.title}
                onPress={() => router.push(tile.route as any)}
                style={(state: any) => [styles.tile, (state.pressed || state.hovered) && styles.tileActive]}
              >
                <View style={styles.tileIcon}>
                  <Ionicons name={tile.icon} size={24} color={colors.cream} />
                </View>
                <View style={styles.tileText}>
                  <Text style={styles.tileTitle}>{tile.title}</Text>
                  <Text style={styles.tileNote}>{tile.note}</Text>
                </View>
                <Ionicons name="chevron-forward" size={20} color={colors.muted} />
              </Pressable>
            ))}
          </View>

          {loading && <ActivityIndicator color={colors.maroon} style={{ marginTop: 40 }} />}
          {error ? <Text style={styles.error}>{error}</Text> : null}

          {report && (
            <>
              {/* Summary cards */}
              <View style={styles.cardsRow}>
                {cards.map((card, index) => (
                  <Animated.View key={card.label} entering={FadeInDown.delay(index * 70).duration(350)} style={styles.cardCell}>
                    <View style={styles.summaryCard}>
                      <View style={styles.cardIcon}>
                        <Ionicons name={card.icon} size={20} color={colors.white} />
                      </View>
                      <Text style={styles.cardValue}>{card.value}</Text>
                      <Text style={styles.cardLabel}>{card.label}</Text>
                    </View>
                  </Animated.View>
                ))}
              </View>

              <View style={[styles.panels, wide && styles.panelsWide]}>
                {/* Last 7 days: this card decides the height of the row */}
                <Animated.View entering={FadeInDown.delay(300).duration(400)} style={[styles.panel, wide && { flex: 3 }]}>
                  <Text style={styles.panelTitle}>Sales of the last 7 days</Text>
                  <View style={styles.chart}>
                    {report.days.map((day, index) => {
                      const label = dayLabel(day.date);
                      const isToday = index === report.days.length - 1;
                      const height = day.revenue === 0 ? 4 : Math.max(8, (day.revenue / maxRevenue) * CHART_HEIGHT);
                      return (
                        <View key={day.date} style={styles.barCol}>
                          <Text style={styles.barValue}>{day.revenue > 0 ? compact(day.revenue) : ""}</Text>
                          <View
                            style={[
                              styles.bar,
                              { height, backgroundColor: isToday ? colors.orange : colors.maroon },
                              day.revenue === 0 && { opacity: 0.25 },
                            ]}
                          />
                          <Text style={[styles.barDay, isToday && { color: colors.orangeDark }]}>{label.weekday}</Text>
                          <Text style={styles.barDate}>{label.day}</Text>
                        </View>
                      );
                    })}
                  </View>
                  <Text style={styles.split}>
                    Online orders: {report.totals.online}   Walk-in orders: {report.totals.walkIn}
                  </Text>
                </Animated.View>

                {/* Per staff member: same height as the chart card, the list scrolls inside */}
                <Animated.View entering={FadeInDown.delay(380).duration(400)} style={[styles.panel, wide && { flex: 3 }]}>
                  <Text style={styles.panelTitle}>Sales per staff member</Text>

                  <View style={wide ? styles.listBoxWide : undefined}>
                    <ScrollView
                      style={wide ? StyleSheet.absoluteFill : { maxHeight: STAFF_LIST_MAX_HEIGHT }}
                      nestedScrollEnabled
                      showsVerticalScrollIndicator={false}
                    >
                      {staff.length === 0 && <Text style={styles.empty}>No staff accounts yet.</Text>}
                      {staff.map((member) => (
                        <View key={member.staffId} style={styles.staffRow}>
                          <View style={styles.staffTop}>
                            <Text style={styles.staffName} numberOfLines={1}>{member.name}</Text>
                            <Text style={[styles.staffState, { color: member.isActive ? "#1B7A3A" : colors.red }]}>
                              {member.isActive ? "Active" : "Blocked"}
                            </Text>
                          </View>
                          <Text style={styles.staffId}>{member.staffId}</Text>
                          <Text style={styles.staffNumbers}>
                            Today: {member.todayOrders} orders, Rs. {member.todayRevenue}
                          </Text>
                          <Text style={styles.staffNumbers}>
                            7 days: {member.weekOrders} orders, Rs. {member.weekRevenue}
                          </Text>
                        </View>
                      ))}
                      {waiting && (
                        <View style={styles.staffRow}>
                          <Text style={styles.staffName}>Not confirmed yet</Text>
                          <Text style={styles.staffNumbers}>
                            {waiting.weekOrders} online orders waiting, Rs. {waiting.weekRevenue}
                          </Text>
                        </View>
                      )}
                    </ScrollView>
                  </View>
                </Animated.View>
              </View>

              {/* Best sellers */}
              <Animated.View entering={FadeInDown.delay(450).duration(400)} style={styles.panel}>
                <Text style={styles.panelTitle}>Top items (7 days)</Text>
                {report.topItems.length === 0 ? (
                  <Text style={styles.empty}>No sales in the last 7 days.</Text>
                ) : (
                  report.topItems.map((item, index) => (
                    <View key={item.name} style={styles.topItem}>
                      <Text style={styles.rank}>{index + 1}</Text>
                      <Text style={styles.topName} numberOfLines={1}>{item.name}</Text>
                      <Text style={styles.topQty}>{item.quantity} sold</Text>
                    </View>
                  ))
                )}
              </Animated.View>
            </>
          )}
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
  error: { color: colors.red, fontSize: 14, fontWeight: "600", marginTop: 12 },
  empty: { color: colors.muted, fontSize: 14 },

  tileRow: { flexDirection: "row", flexWrap: "wrap", gap: 10, marginBottom: 6 },
  tile: {
    flex: 1,
    minWidth: 240,
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: colors.white,
    borderRadius: radius.lg,
    borderWidth: 2,
    borderColor: colors.border,
    padding: 14,
  },
  tileActive: { borderColor: colors.maroon },
  tileIcon: {
    width: 46,
    height: 46,
    borderRadius: 23,
    backgroundColor: colors.maroon,
    borderWidth: 2,
    borderColor: colors.orange,
    alignItems: "center",
    justifyContent: "center",
    marginRight: 12,
  },
  tileText: { flex: 1 },
  tileTitle: { fontSize: 16, fontWeight: "800", color: colors.maroon },
  tileNote: { fontSize: 12, color: colors.muted, marginTop: 2 },

  cardsRow: { flexDirection: "row", flexWrap: "wrap", marginHorizontal: -5, marginTop: 8 },
  cardCell: { width: "50%", minWidth: 150, flexGrow: 1, flexBasis: "22%", padding: 5 },
  summaryCard: {
    backgroundColor: colors.white,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    borderBottomWidth: 3,
    borderBottomColor: colors.orange,
    padding: 14,
  },
  cardIcon: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: colors.maroon,
    alignItems: "center",
    justifyContent: "center",
  },
  cardValue: { fontSize: 22, fontWeight: "900", color: colors.maroon, marginTop: 10 },
  cardLabel: { fontSize: 13, color: colors.muted, marginTop: 2 },

  panels: { marginTop: 4 },
  // stretch = both cards get the same height (the chart card sets it)
  panelsWide: { flexDirection: "row", gap: 12, alignItems: "stretch" },
  panel: {
    backgroundColor: colors.white,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    borderLeftWidth: 4,
    borderLeftColor: colors.orange,
    padding: 16,
    marginTop: 8,
  },
  panelTitle: { fontSize: 17, fontWeight: "800", color: colors.maroon, marginBottom: 12 },

  // The staff list fills the rest of the card (laptop); its content scrolls inside
  listBoxWide: { flex: 1, minHeight: 140 },

  chart: { flexDirection: "row", alignItems: "flex-end", justifyContent: "space-between", minHeight: CHART_HEIGHT + 60 },
  barCol: { flex: 1, alignItems: "center", justifyContent: "flex-end" },
  barValue: { fontSize: 11, fontWeight: "700", color: colors.muted, marginBottom: 4, height: 14 },
  bar: { width: "55%", maxWidth: 46, borderTopLeftRadius: 6, borderTopRightRadius: 6 },
  barDay: { fontSize: 12, fontWeight: "700", color: colors.text, marginTop: 6 },
  barDate: { fontSize: 11, color: colors.muted },
  split: { fontSize: 13, color: colors.muted, marginTop: 12 },

  staffRow: { paddingVertical: 10, borderTopWidth: 1, borderTopColor: colors.border },
  staffTop: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  staffName: { flex: 1, fontSize: 15, fontWeight: "700", color: colors.text, paddingRight: 8 },
  staffState: { fontSize: 12, fontWeight: "700" },
  staffId: { fontSize: 12, color: colors.muted, marginBottom: 4 },
  staffNumbers: { fontSize: 13, color: colors.text, marginTop: 1 },

  topItem: { flexDirection: "row", alignItems: "center", paddingVertical: 6 },
  rank: { width: 26, fontSize: 16, fontWeight: "900", color: colors.orangeDark },
  topName: { flex: 1, fontSize: 14, fontWeight: "700", color: colors.text, paddingRight: 8 },
  topQty: { fontSize: 13, color: colors.muted },
});