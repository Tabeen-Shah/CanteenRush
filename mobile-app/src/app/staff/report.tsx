import { useCallback, useEffect, useState } from "react";
import { View, Text, Pressable, ScrollView, ActivityIndicator, StyleSheet } from "react-native";
import Animated, { FadeInDown } from "react-native-reanimated";
import { Ionicons } from "@expo/vector-icons";
import { colors, radius } from "../../constants/theme";
import { getJson } from "../../config";
import { useAuth } from "../../data/authStore";
import { useColumns } from "../../hooks/useColumns";
import ScreenHeader from "../../components/ScreenHeader";

type Day = { date: string; orders: number; revenue: number };
type Report = {
  days: Day[];
  totals: { orders: number; revenue: number; online: number; walkIn: number };
  topItems: { name: string; quantity: number; revenue: number }[];
};

const CHART_HEIGHT = 150;

// 12500 -> "12.5k"
const compact = (n: number) => (n >= 1000 ? `${(n / 1000).toFixed(1).replace(".0", "")}k` : String(n));

// "2026-11-03" -> { weekday: "Tue", day: "3" }
const dayLabel = (key: string) => {
  const [y, m, d] = key.split("-").map(Number);
  const date = new Date(y, m - 1, d);
  return { weekday: date.toLocaleDateString([], { weekday: "short" }), day: String(d) };
};

export default function SevenDayReport() {
  const { token } = useAuth();
  const { columns } = useColumns();
  const wide = columns >= 2;

  const [report, setReport] = useState<Report | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    const result = await getJson("/orders/report", token);
    setLoading(false);

    if (!result.success || !result.data) {
      setError(result.error?.message ?? "Could not load the report.");
      return;
    }
    setError("");
    setReport(result.data as Report);
  }, [token]);

  useEffect(() => {
    load();
  }, [load]);

  const maxRevenue = Math.max(1, ...(report?.days.map((day) => day.revenue) ?? [0]));
  const maxSold = Math.max(1, ...(report?.topItems.map((item) => item.quantity) ?? [0]));

  // The four summary cards
  const cards = report
    ? [
        { icon: "cash-outline" as const, label: "Revenue", value: `Rs. ${report.totals.revenue}` },
        { icon: "receipt-outline" as const, label: "Orders", value: String(report.totals.orders) },
        { icon: "phone-portrait-outline" as const, label: "Online", value: String(report.totals.online) },
        { icon: "storefront-outline" as const, label: "Walk-in", value: String(report.totals.walkIn) },
      ]
    : [];

  return (
    <View style={styles.screen}>
      <ScreenHeader title="7-Day Report" />

      <View style={styles.body}>
        <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
          <View style={styles.topRow}>
            <Text style={styles.range}>Last 7 days, cancelled orders not counted</Text>
            <Pressable onPress={load} hitSlop={10}>
              <Ionicons name="refresh" size={20} color={colors.maroon} />
            </Pressable>
          </View>

          {loading && !report && <ActivityIndicator color={colors.maroon} style={{ marginTop: 40 }} />}
          {error ? <Text style={styles.error}>{error}</Text> : null}

          {report && (
            <>
              {/* Summary cards */}
              <View style={styles.cardsRow}>
                {cards.map((card, index) => (
                  <Animated.View
                    key={card.label}
                    entering={FadeInDown.delay(index * 70).duration(350)}
                    style={styles.cardCell}
                  >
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
                {/* Revenue per day */}
                <Animated.View entering={FadeInDown.delay(300).duration(400)} style={[styles.panel, wide && styles.panelChart]}>
                  <Text style={styles.panelTitle}>Revenue per day</Text>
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
                </Animated.View>

                {/* Best sellers */}
                <Animated.View entering={FadeInDown.delay(380).duration(400)} style={[styles.panel, wide && styles.panelTop]}>
                  <Text style={styles.panelTitle}>Top items</Text>
                  {report.topItems.length === 0 ? (
                    <Text style={styles.empty}>No sales in the last 7 days.</Text>
                  ) : (
                    report.topItems.map((item, index) => (
                      <View key={item.name} style={styles.topRowItem}>
                        <Text style={styles.rank}>{index + 1}</Text>
                        <View style={styles.topInfo}>
                          <View style={styles.topLine}>
                            <Text style={styles.topName} numberOfLines={1}>{item.name}</Text>
                            <Text style={styles.topQty}>{item.quantity} sold</Text>
                          </View>
                          <View style={styles.track}>
                            <View style={[styles.fill, { width: `${(item.quantity / maxSold) * 100}%` }]} />
                          </View>
                        </View>
                      </View>
                    ))
                  )}
                </Animated.View>
              </View>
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
  topRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 12 },
  range: { fontSize: 13, color: colors.muted },
  error: { color: colors.red, fontSize: 14, fontWeight: "600", marginTop: 12 },
  empty: { color: colors.muted, fontSize: 14, marginTop: 8 },

  // Four cards: they wrap, so nothing overlaps on a small screen
  cardsRow: { flexDirection: "row", flexWrap: "wrap", marginHorizontal: -5 },
  cardCell: { width: "50%", minWidth: 150, flexGrow: 1, flexBasis: "22%", padding: 5 },
  summaryCard: {
    backgroundColor: colors.white,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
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

  panels: { marginTop: 10 },
  panelsWide: { flexDirection: "row", gap: 12, alignItems: "flex-start" },
  panel: {
    backgroundColor: colors.white,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 16,
    marginTop: 8,
  },
  panelChart: { flex: 3, marginTop: 8 },
  panelTop: { flex: 2, marginTop: 8 },
  panelTitle: { fontSize: 17, fontWeight: "800", color: colors.maroon, marginBottom: 12 },

  chart: { flexDirection: "row", alignItems: "flex-end", justifyContent: "space-between", minHeight: CHART_HEIGHT + 60 },
  barCol: { flex: 1, alignItems: "center", justifyContent: "flex-end" },
  barValue: { fontSize: 11, fontWeight: "700", color: colors.muted, marginBottom: 4, height: 14 },
  bar: { width: "55%", maxWidth: 46, borderTopLeftRadius: 6, borderTopRightRadius: 6 },
  barDay: { fontSize: 12, fontWeight: "700", color: colors.text, marginTop: 6 },
  barDate: { fontSize: 11, color: colors.muted },

  topRowItem: { flexDirection: "row", alignItems: "center", marginBottom: 12 },
  rank: { width: 26, fontSize: 16, fontWeight: "900", color: colors.orangeDark },
  topInfo: { flex: 1, minWidth: 0 },
  topLine: { flexDirection: "row", justifyContent: "space-between" },
  topName: { flex: 1, fontSize: 14, fontWeight: "700", color: colors.text, paddingRight: 8 },
  topQty: { fontSize: 13, color: colors.muted },
  track: { height: 8, borderRadius: 4, backgroundColor: colors.cream, marginTop: 6 },
  fill: { height: 8, borderRadius: 4, backgroundColor: colors.orange },
});