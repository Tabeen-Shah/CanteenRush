import { useCallback, useEffect, useRef, useState } from "react";
import {
  View,
  Text,
  Pressable,
  ScrollView,
  Modal,
  ActivityIndicator,
  Platform,
  Vibration,
  StyleSheet,
} from "react-native";
import Animated, {
  FadeIn,
  FadeInDown,
  FadeOut,
  LinearTransition,
  cancelAnimation,
  interpolateColor,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
} from "react-native-reanimated";
import { Ionicons } from "@expo/vector-icons";
import { colors, radius } from "../../constants/theme";
import { getJson, sendAuth } from "../../config";
import { useAuth } from "../../data/authStore";
import { useColumns } from "../../hooks/useColumns";
import ScreenHeader from "../../components/ScreenHeader";
import {
  formatTime,
  minutesSince,
  prettyPaymentRef,
  statusStyles,
  timeAgo,
  type Order,
  type OrderStatus,
} from "../../data/ordersData";

const ETA_OPTIONS = [5, 10, 15, 20]; // minutes the staff can promise

// ===== New order alert sound =====
// One audio context for the whole page (the browser allows it after the first click)
let audioContext: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (Platform.OS !== "web" || typeof window === "undefined") return null;
  const Ctor = (window as any).AudioContext || (window as any).webkitAudioContext;
  if (!Ctor) return null;
  if (!audioContext) audioContext = new Ctor();
  if (audioContext && audioContext.state === "suspended") audioContext.resume();
  return audioContext;
}

// A happy "cha-ching" melody: four rising notes and a bell (laptop browser), or a vibration (phone)
function playAlert() {
  if (Platform.OS !== "web") {
    Vibration.vibrate([0, 300, 150, 300]);
    return;
  }
  const ctx = getAudioContext();
  if (!ctx) return;

  // One soft note with a quick start and a smooth fade
  const note = (frequency: number, delay: number, length: number, volume: number, type: OscillatorType) => {
    const oscillator = ctx.createOscillator();
    const gain = ctx.createGain();
    const start = ctx.currentTime + delay;

    oscillator.type = type;
    oscillator.frequency.value = frequency;
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(volume, start + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + length);

    oscillator.connect(gain);
    gain.connect(ctx.destination);
    oscillator.start(start);
    oscillator.stop(start + length + 0.02);
  };

  // Four rising notes: C, E, G, high C
  [523.25, 659.25, 783.99, 1046.5].forEach((frequency, index) => {
    note(frequency, index * 0.11, 0.22, 0.3, "triangle");
  });

  // The bell "ting" at the end (two tones together, long fade)
  note(2093, 0.5, 1.1, 0.25, "sine");
  note(3136, 0.5, 0.8, 0.1, "sine");
}

type Tab = "new" | "preparing" | "ready";
const TABS: { id: Tab; title: string; status: OrderStatus; empty: string }[] = [
  { id: "new", title: "New", status: "PAID", empty: "No new orders." },
  { id: "preparing", title: "Preparing", status: "CONFIRMED", empty: "Nothing is being prepared." },
  { id: "ready", title: "Ready", status: "READY", empty: "No order is waiting at the counter." },
];

type CardProps = {
  order: Order;
  eta: number;
  busy: boolean;
  onEta: (minutes: number) => void;
  onAction: (action: "confirm" | "ready" | "collected") => void;
  onCancel: () => void;
};

// One order card with the buttons for its current step
function OrderCard({ order, eta, busy, onEta, onAction, onCancel }: CardProps) {
  const badge = statusStyles[order.status];
  const waited = minutesSince(order.orderDate);
  // A new order that waits too long turns orange, then red
  const waitColor = order.status === "PAID" ? (waited >= 20 ? "#B3261E" : waited >= 10 ? colors.orangeDark : colors.muted) : colors.muted;
  const pieces = order.items.reduce((sum, line) => sum + line.quantity, 0);

  return (
    <Animated.View
      entering={FadeInDown.duration(300)}
      exiting={FadeOut.duration(150)}
      layout={LinearTransition}
      style={[styles.card, { borderLeftColor: badge.color }]}
    >
      <View style={styles.cardTop}>
        <Text style={styles.orderId}>{order.orderId}</Text>
        <Text style={[styles.ago, { color: waitColor }]}>{timeAgo(order.orderDate)}</Text>
      </View>

      <View style={styles.whoRow}>
        <Ionicons name="person-outline" size={14} color={colors.muted} />
        <Text style={styles.who}>{order.orderType === "Walk-in" ? "Walk-in" : order.studentId}</Text>
        {order.payment && <Text style={styles.payPill}>{prettyPaymentRef(order.payment.accountRef)}</Text>}
      </View>

      <View style={styles.lines}>
        {order.items.map((line) => (
          <View key={line.itemId} style={styles.lineRow}>
            <Text style={styles.lineName}>
              {line.quantity} x {line.itemName}
            </Text>
          </View>
        ))}
      </View>

      <View style={styles.totalRow}>
        <Text style={styles.pieces}>{pieces} {pieces === 1 ? "item" : "items"}</Text>
        <Text style={styles.total}>Rs. {order.totalAmount}</Text>
      </View>

      {/* NEW: choose the time, then confirm */}
      {order.status === "PAID" && (
        <>
          <Text style={styles.etaLabel}>Ready in</Text>
          <View style={styles.etaRow}>
            {ETA_OPTIONS.map((minutes) => (
              <Pressable
                key={minutes}
                onPress={() => onEta(minutes)}
                style={[styles.etaChip, eta === minutes && styles.etaChipOn]}
              >
                <Text style={[styles.etaText, eta === minutes && styles.etaTextOn]}>{minutes} min</Text>
              </Pressable>
            ))}
          </View>
          <View style={styles.actionRow}>
            <Pressable style={[styles.mainButton, busy && styles.busy]} onPress={() => onAction("confirm")} disabled={busy}>
              <Ionicons name="checkmark-circle-outline" size={18} color={colors.white} />
              <Text style={styles.mainText}>Confirm</Text>
            </Pressable>
            <Pressable style={styles.cancelButton} onPress={onCancel} disabled={busy}>
              <Text style={styles.cancelText}>Cancel</Text>
            </Pressable>
          </View>
        </>
      )}

      {/* PREPARING: mark it ready */}
      {order.status === "CONFIRMED" && (
        <>
          <Text style={styles.note}>
            Promised {order.etaMinutes} min
            {order.confirmedAt ? `, confirmed at ${formatTime(order.confirmedAt)}` : ""}
            {order.staffId ? ` by ${order.staffId}` : ""}
          </Text>
          <View style={styles.actionRow}>
            <Pressable
              style={[styles.mainButton, styles.readyButton, busy && styles.busy]}
              onPress={() => onAction("ready")}
              disabled={busy}
            >
              <Ionicons name="restaurant-outline" size={18} color={colors.white} />
              <Text style={styles.mainText}>Ready</Text>
            </Pressable>
            <Pressable style={styles.cancelButton} onPress={onCancel} disabled={busy}>
              <Text style={styles.cancelText}>Cancel</Text>
            </Pressable>
          </View>
        </>
      )}

      {/* READY: the student takes the food */}
      {order.status === "READY" && (
        <>
          <Text style={styles.note}>
            Ready {order.readyAt ? timeAgo(order.readyAt) : ""}. Waiting for the student.
          </Text>
          <Pressable
            style={[styles.mainButton, styles.collectButton, busy && styles.busy]}
            onPress={() => onAction("collected")}
            disabled={busy}
          >
            <Ionicons name="bag-check-outline" size={18} color={colors.white} />
            <Text style={styles.mainText}>Collected</Text>
          </Pressable>
        </>
      )}
    </Animated.View>
  );
}

export default function StaffOrders() {
  const { token } = useAuth();
  const { columns } = useColumns();
  const wide = columns === 3; // a laptop: three columns side by side

  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [offline, setOffline] = useState(false);
  const [updatedAt, setUpdatedAt] = useState<Date | null>(null);
  const [banner, setBanner] = useState<string | null>(null);
  const [tab, setTab] = useState<Tab>("new");
  const [etaFor, setEtaFor] = useState<Record<string, number>>({});
  const [busyId, setBusyId] = useState<string | null>(null);
  const [cancelTarget, setCancelTarget] = useState<Order | null>(null);
  const [soundOn, setSoundOn] = useState(true);

  // Order IDs we have already seen as NEW (the first load does not make a sound)
  const seenNew = useRef<Set<string>>(new Set());
  const firstLoad = useRef(true);
  const soundRef = useRef(soundOn);
  soundRef.current = soundOn;

  // ===== Blink: 0 = calm, 1 = bright =====
  const blink = useSharedValue(0);
  const newCount = orders.filter((order) => order.status === "PAID").length;

  useEffect(() => {
    if (newCount > 0) {
      blink.value = withRepeat(
        withSequence(withTiming(1, { duration: 700 }), withTiming(0, { duration: 700 })),
        -1,
        false
      );
    } else {
      cancelAnimation(blink);
      blink.value = withTiming(0, { duration: 200 });
    }
  }, [newCount > 0]);

  const blinkStyle = useAnimatedStyle(() => ({
    backgroundColor: interpolateColor(blink.value, [0, 1], ["#FFE3C7", colors.orange]),
  }));
  const blinkTextStyle = useAnimatedStyle(() => ({
    opacity: 0.75 + blink.value * 0.25,
  }));

  const load = useCallback(async () => {
    if (!token) return;
    const result = await getJson("/orders/queue", token);
    setLoading(false);

    if (!result.success || !result.data) {
      setOffline(true);
      return;
    }
    const list = result.data.orders as Order[];
    setOffline(false);
    setOrders(list);
    setUpdatedAt(new Date());

    // A NEW order that we have not seen before: alert the staff
    const incoming = list.filter((order) => order.status === "PAID").map((order) => order.orderId);
    const fresh = incoming.filter((id) => !seenNew.current.has(id));
    incoming.forEach((id) => seenNew.current.add(id));
    if (!firstLoad.current && fresh.length > 0 && soundRef.current) playAlert();
    firstLoad.current = false;
  }, [token]);

  // Load now and then every 10 seconds
  useEffect(() => {
    load();
    const timer = setInterval(load, 10000);
    return () => clearInterval(timer);
  }, [load]);

  // The sound button also "unlocks" the sound in the browser
  const toggleSound = () => {
    const next = !soundOn;
    setSoundOn(next);
    if (next) playAlert(); // a short test sound
  };

  // One function for every button (confirm, ready, collected, cancel)
  const act = async (order: Order, action: "confirm" | "ready" | "collected" | "cancel") => {
    if (!token || busyId) return;
    setBusyId(order.orderId);
    setBanner(null);

    const body = action === "confirm" ? { etaMinutes: etaFor[order.orderId] ?? 10 } : {};
    const result = await sendAuth("POST", `/orders/${order.orderId}/${action}`, body, token);

    setBusyId(null);
    if (!result.success) setBanner(result.error?.message ?? "Could not update the order.");
    await load(); // always show the latest list
  };

  const listFor = (status: OrderStatus) => orders.filter((order) => order.status === status);

  const renderCards = (status: OrderStatus, empty: string) => {
    const list = listFor(status);
    if (list.length === 0) return <Text style={styles.empty}>{empty}</Text>;
    return list.map((order) => (
      <OrderCard
        key={order.orderId}
        order={order}
        eta={etaFor[order.orderId] ?? 10}
        busy={busyId === order.orderId}
        onEta={(minutes) => setEtaFor((current) => ({ ...current, [order.orderId]: minutes }))}
        onAction={(action) => act(order, action)}
        onCancel={() => setCancelTarget(order)}
      />
    ));
  };

  const activeTab = TABS.find((t) => t.id === tab) ?? TABS[0];

  return (
    <View style={styles.screen}>
      <ScreenHeader title="Orders" />

      <View style={styles.body}>
        {/* Status bar: live dot, last update, sound, refresh */}
        <View style={styles.statusBar}>
          <View style={[styles.liveDot, { backgroundColor: offline ? "#B3261E" : "#1B7A3A" }]} />
          <Text style={styles.statusText}>
            {offline
              ? "Cannot reach the server"
              : updatedAt
                ? `Live, updated ${formatTime(updatedAt.toISOString())}`
                : "Loading..."}
          </Text>
          <Pressable onPress={toggleSound} hitSlop={10} style={styles.soundButton}>
            <Ionicons
              name={soundOn ? "volume-high" : "volume-mute"}
              size={20}
              color={soundOn ? colors.maroon : colors.muted}
            />
            <Text style={[styles.soundText, !soundOn && { color: colors.muted }]}>
              {soundOn ? "Sound on" : "Sound off"}
            </Text>
          </Pressable>
          <Pressable onPress={load} hitSlop={10} style={styles.refresh}>
            <Ionicons name="refresh" size={20} color={colors.maroon} />
          </Pressable>
        </View>

        {/* Blinking banner while new orders are waiting */}
        {newCount > 0 && (
          <Pressable onPress={() => setTab("new")} style={styles.alertWrap}>
            <Animated.View style={[styles.alertBox, blinkStyle]}>
              <Ionicons name="notifications" size={20} color={colors.maroon} />
              <Animated.Text style={[styles.alertText, blinkTextStyle]}>
                {newCount} new {newCount === 1 ? "order is" : "orders are"} waiting
              </Animated.Text>
            </Animated.View>
          </Pressable>
        )}

        {banner && (
          <Pressable onPress={() => setBanner(null)} style={styles.banner}>
            <Text style={styles.bannerText}>{banner}</Text>
            <Ionicons name="close" size={16} color="#B3261E" />
          </Pressable>
        )}

        {loading ? (
          <ActivityIndicator color={colors.maroon} style={{ marginTop: 40 }} />
        ) : wide ? (
          // Laptop: three columns, each one scrolls by itself
          <View style={styles.columnsRow}>
            {TABS.map((t) => {
              const blinking = t.id === "new" && newCount > 0;
              return (
                <View key={t.id} style={styles.column}>
                  <Animated.View style={[styles.columnHeader, blinking && blinkStyle]}>
                    <Text style={styles.columnTitle}>{t.title}</Text>
                    <View style={styles.count}>
                      <Text style={styles.countText}>{listFor(t.status).length}</Text>
                    </View>
                  </Animated.View>
                  <ScrollView contentContainerStyle={styles.columnScroll} showsVerticalScrollIndicator={false}>
                    {renderCards(t.status, t.empty)}
                  </ScrollView>
                </View>
              );
            })}
          </View>
        ) : (
          // Phone or tablet: tabs on top, one list at a time
          <>
            <View style={styles.tabs}>
              {TABS.map((t) => {
                const on = t.id === tab;
                const blinking = t.id === "new" && newCount > 0 && !on;
                return (
                  <Animated.View key={t.id} style={[styles.tabWrap, blinking && blinkStyle]}>
                    <Pressable onPress={() => setTab(t.id)} style={[styles.tab, on && styles.tabOn]}>
                      <Text style={[styles.tabText, on && styles.tabTextOn]}>{t.title}</Text>
                      <View style={[styles.count, on && styles.countOn]}>
                        <Text style={[styles.countText, on && { color: colors.maroon }]}>{listFor(t.status).length}</Text>
                      </View>
                    </Pressable>
                  </Animated.View>
                );
              })}
            </View>
            <ScrollView contentContainerStyle={styles.singleScroll} showsVerticalScrollIndicator={false}>
              <View style={styles.singleInner}>{renderCards(activeTab.status, activeTab.empty)}</View>
            </ScrollView>
          </>
        )}
      </View>

      {/* Confirm before cancelling */}
      <Modal visible={!!cancelTarget} transparent animationType="fade" onRequestClose={() => setCancelTarget(null)}>
        <View style={styles.overlay}>
          <Animated.View entering={FadeIn.duration(200)} style={styles.dialog}>
            <Text style={styles.dialogTitle}>Cancel {cancelTarget?.orderId}?</Text>
            <Text style={styles.dialogText}>
              The items go back to the stock and the student is told that the order was cancelled.
            </Text>
            <View style={styles.dialogRow}>
              <Pressable style={[styles.dialogButton, styles.keepButton]} onPress={() => setCancelTarget(null)}>
                <Text style={styles.keepText}>Keep it</Text>
              </Pressable>
              <Pressable
                style={[styles.dialogButton, styles.confirmCancel]}
                onPress={() => {
                  const target = cancelTarget;
                  setCancelTarget(null);
                  if (target) act(target, "cancel");
                }}
              >
                <Text style={styles.confirmCancelText}>Cancel order</Text>
              </Pressable>
            </View>
          </Animated.View>
        </View>
      </Modal>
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

  statusBar: { flexDirection: "row", alignItems: "center", paddingHorizontal: 20, paddingTop: 14, paddingBottom: 8 },
  liveDot: { width: 9, height: 9, borderRadius: 5, marginRight: 8 },
  statusText: { flex: 1, fontSize: 13, color: colors.muted },
  soundButton: { flexDirection: "row", alignItems: "center", gap: 4, marginRight: 14, padding: 4 },
  soundText: { fontSize: 13, fontWeight: "700", color: colors.maroon },
  refresh: { padding: 4 },

  // Blinking banner
  alertWrap: { paddingHorizontal: 16, marginBottom: 8 },
  alertBox: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    paddingVertical: 10,
    borderRadius: radius.md,
    borderWidth: 1.5,
    borderColor: colors.orangeDark,
  },
  alertText: { fontSize: 15, fontWeight: "800", color: colors.maroon },

  banner: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginHorizontal: 16,
    marginBottom: 8,
    padding: 10,
    borderRadius: radius.md,
    backgroundColor: "#F9DEDC",
  },
  bannerText: { flex: 1, fontSize: 13, fontWeight: "600", color: "#B3261E", paddingRight: 8 },

  // Laptop layout
  columnsRow: { flex: 1, flexDirection: "row", paddingHorizontal: 12, paddingBottom: 12, gap: 12 },
  column: { flex: 1, minWidth: 0, backgroundColor: "#FBEFE3", borderRadius: radius.lg, overflow: "hidden" },
  columnHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderBottomWidth: 2,
    borderBottomColor: colors.orange,
  },
  columnTitle: { fontSize: 17, fontWeight: "800", color: colors.maroon },
  columnScroll: { padding: 10 },

  count: {
    minWidth: 26,
    height: 26,
    borderRadius: 13,
    paddingHorizontal: 7,
    backgroundColor: colors.maroon,
    alignItems: "center",
    justifyContent: "center",
  },
  countOn: { backgroundColor: colors.white },
  countText: { fontSize: 13, fontWeight: "800", color: colors.white },

  // Phone layout
  tabs: { flexDirection: "row", gap: 8, paddingHorizontal: 16, paddingBottom: 10 },
  tabWrap: { flex: 1, borderRadius: 20 },
  tab: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    paddingVertical: 9,
    borderRadius: 20,
    borderWidth: 1.5,
    borderColor: colors.maroon,
  },
  tabOn: { backgroundColor: colors.maroon },
  tabText: { fontSize: 14, fontWeight: "700", color: colors.maroon },
  tabTextOn: { color: colors.white },
  singleScroll: { padding: 16, paddingTop: 4 },
  singleInner: { width: "100%", maxWidth: 560, alignSelf: "center" },

  empty: { textAlign: "center", color: colors.muted, marginTop: 30, fontSize: 14 },

  // Order card
  card: {
    backgroundColor: colors.white,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    borderLeftWidth: 5,
    padding: 14,
    marginBottom: 10,
  },
  cardTop: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  orderId: { fontSize: 17, fontWeight: "800", color: colors.maroon },
  ago: { fontSize: 12, fontWeight: "700" },
  whoRow: { flexDirection: "row", alignItems: "center", gap: 6, marginTop: 6, flexWrap: "wrap" },
  who: { fontSize: 14, fontWeight: "700", color: colors.text },
  payPill: {
    fontSize: 11,
    fontWeight: "700",
    color: colors.maroon,
    backgroundColor: colors.cream,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 8,
    overflow: "hidden",
  },
  lines: { marginTop: 10, paddingTop: 8, borderTopWidth: 1, borderTopColor: colors.border },
  lineRow: { marginVertical: 2 },
  lineName: { fontSize: 14, color: colors.text },
  totalRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginTop: 10 },
  pieces: { fontSize: 13, color: colors.muted },
  total: { fontSize: 16, fontWeight: "800", color: colors.maroon },

  etaLabel: { fontSize: 12, fontWeight: "700", color: colors.muted, marginTop: 12, marginBottom: 6 },
  etaRow: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  etaChip: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 16, borderWidth: 1.5, borderColor: colors.maroon },
  etaChipOn: { backgroundColor: colors.maroon },
  etaText: { fontSize: 13, fontWeight: "700", color: colors.maroon },
  etaTextOn: { color: colors.white },
  note: { fontSize: 12, color: colors.muted, marginTop: 10 },

  actionRow: { flexDirection: "row", gap: 8, marginTop: 12 },
  mainButton: {
    flex: 1,
    minHeight: 44,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    borderRadius: radius.md,
    backgroundColor: colors.maroon,
  },
  readyButton: { backgroundColor: colors.orangeDark },
  collectButton: { backgroundColor: "#1B7A3A", marginTop: 12 },
  mainText: { fontSize: 15, fontWeight: "800", color: colors.white },
  busy: { opacity: 0.55 },
  cancelButton: {
    minHeight: 44,
    paddingHorizontal: 16,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: radius.md,
    borderWidth: 1.5,
    borderColor: "#B3261E",
  },
  cancelText: { fontSize: 14, fontWeight: "700", color: "#B3261E" },

  overlay: { flex: 1, backgroundColor: "rgba(0,0,0,0.5)", alignItems: "center", justifyContent: "center", padding: 20 },
  dialog: { width: "100%", maxWidth: 400, backgroundColor: colors.cream, borderRadius: radius.lg, padding: 20 },
  dialogTitle: { fontSize: 18, fontWeight: "800", color: colors.maroon },
  dialogText: { fontSize: 14, color: colors.text, marginTop: 8, lineHeight: 20 },
  dialogRow: { flexDirection: "row", gap: 12, marginTop: 18 },
  dialogButton: { flex: 1, minHeight: 44, borderRadius: radius.md, alignItems: "center", justifyContent: "center" },
  keepButton: { borderWidth: 1, borderColor: colors.maroon },
  keepText: { fontSize: 15, fontWeight: "700", color: colors.maroon },
  confirmCancel: { backgroundColor: "#B3261E" },
  confirmCancelText: { fontSize: 15, fontWeight: "700", color: colors.white },
});