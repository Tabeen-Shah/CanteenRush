import { useEffect } from "react";
import { View, Text, Pressable, ScrollView, ActivityIndicator, StyleSheet } from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import Animated, {
  Easing,
  FadeIn,
  FadeInDown,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
} from "react-native-reanimated";
import { Ionicons } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { colors, radius } from "../constants/theme";
import { useOrder } from "../hooks/useOrder";
import { formatTime } from "../data/ordersData";

export default function ReadyPickup() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { id } = useLocalSearchParams<{ id?: string }>();
  const { order, loading, error } = useOrder(id);

  // The ring "breathes" slowly (a very small size change)
  const breath = useSharedValue(1);
  useEffect(() => {
    breath.value = withRepeat(withTiming(1.06, { duration: 1800, easing: Easing.inOut(Easing.quad) }), -1, true);
  }, []);
  const ringStyle = useAnimatedStyle(() => ({ transform: [{ scale: breath.value }] }));

  const goHome = () => router.replace("/home");
  const goOrders = () => router.replace("/orders");

  if (loading) {
    return (
      <View style={[styles.screen, styles.center]}>
        <ActivityIndicator size="large" color={colors.white} />
      </View>
    );
  }

  if (!order) {
    return (
      <View style={[styles.screen, styles.center]}>
        <Text style={styles.title}>Order not found</Text>
        <Text style={styles.subtitle}>{error}</Text>
        <Pressable style={styles.primaryButton} onPress={goHome}>
          <Text style={styles.primaryText}>Back to Home</Text>
        </Pressable>
      </View>
    );
  }

  // One text and one icon for every state of the order
  const status = order.status;
  const view =
    status === "READY"
      ? { icon: "restaurant" as const, title: "Your order is ready!", sub: "Please collect it from the counter." }
      : status === "COLLECTED"
        ? { icon: "bag-check" as const, title: "Order collected", sub: "Enjoy your meal!" }
        : status === "CANCELLED"
          ? { icon: "close-circle" as const, title: "Order cancelled", sub: "Your payment will be returned." }
          : { icon: "time" as const, title: "Almost there", sub: "We will tell you when it is ready." };

  const pieces = order.items.reduce((sum, line) => sum + line.quantity, 0);

  return (
    <View style={styles.screen}>
      <ScrollView
        contentContainerStyle={[styles.content, { paddingTop: insets.top + 40, paddingBottom: insets.bottom + 24 }]}
        showsVerticalScrollIndicator={false}
      >
        <Animated.View entering={FadeIn.duration(500)}>
          <Animated.View style={[styles.ring, ringStyle]}>
            <Ionicons name={view.icon} size={54} color={colors.white} />
          </Animated.View>
        </Animated.View>

        <Animated.View entering={FadeInDown.delay(150).duration(450)} style={styles.centerBox}>
          <Text style={styles.title}>{view.title}</Text>
          <Text style={styles.subtitle}>{view.sub}</Text>
        </Animated.View>

        <Animated.View entering={FadeIn.delay(300).duration(500)} style={styles.idPill}>
          <Text style={styles.idText}>{order.orderId}</Text>
        </Animated.View>
        {status === "READY" && <Text style={styles.hint}>Show this Order ID at the counter</Text>}

        <Animated.View entering={FadeInDown.delay(400).duration(450)} style={styles.card}>
          <Text style={styles.cardTitle}>
            {pieces} {pieces === 1 ? "item" : "items"}, Rs. {order.totalAmount}
          </Text>
          {order.items.map((line) => (
            <Text key={line.itemId} style={styles.line}>
              {line.quantity} x {line.itemName}
            </Text>
          ))}
          {order.readyAt && status === "READY" && (
            <Text style={styles.meta}>Ready since {formatTime(order.readyAt)}</Text>
          )}
          {order.collectedAt && <Text style={styles.meta}>Collected at {formatTime(order.collectedAt)}</Text>}
        </Animated.View>

        <Animated.View entering={FadeInDown.delay(550).duration(450)} style={styles.buttons}>
          {status === "PAID" || status === "CONFIRMED" ? (
            <Pressable
              style={styles.primaryButton}
              onPress={() => router.replace({ pathname: "/track-order", params: { id: order.orderId } } as any)}
            >
              <Text style={styles.primaryText}>Track Order</Text>
            </Pressable>
          ) : (
            <Pressable style={styles.primaryButton} onPress={goOrders}>
              <Text style={styles.primaryText}>View My Orders</Text>
            </Pressable>
          )}
          <Pressable style={styles.secondaryButton} onPress={goHome}>
            <Text style={styles.secondaryText}>Back to Home</Text>
          </Pressable>
        </Animated.View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.maroon },
  center: { alignItems: "center", justifyContent: "center", padding: 24 },
  content: { alignItems: "center", paddingHorizontal: 20 },
  centerBox: { alignItems: "center", marginTop: 20 },

  ring: {
    width: 124,
    height: 124,
    borderRadius: 62,
    borderWidth: 4,
    borderColor: colors.orange,
    alignItems: "center",
    justifyContent: "center",
  },
  title: { fontSize: 26, fontWeight: "800", color: colors.white, textAlign: "center" },
  subtitle: { fontSize: 14, color: colors.cream, marginTop: 6, textAlign: "center", paddingHorizontal: 20 },

  idPill: {
    marginTop: 18,
    paddingHorizontal: 26,
    paddingVertical: 12,
    borderRadius: 26,
    backgroundColor: colors.orange,
  },
  idText: { fontSize: 28, fontWeight: "900", letterSpacing: 2, color: colors.white },
  hint: { fontSize: 13, color: colors.cream, marginTop: 10 },

  card: {
    width: "100%",
    maxWidth: 440,
    backgroundColor: colors.white,
    borderRadius: radius.lg,
    padding: 18,
    marginTop: 22,
  },
  cardTitle: { fontSize: 16, fontWeight: "800", color: colors.maroon, marginBottom: 8 },
  line: { fontSize: 14, color: colors.text, marginVertical: 2 },
  meta: { fontSize: 13, color: colors.muted, marginTop: 8 },

  buttons: { width: "100%", maxWidth: 440, marginTop: 22 },
  primaryButton: {
    minHeight: 52,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.orange,
    borderRadius: radius.md,
    paddingHorizontal: 24,
  },
  primaryText: { fontSize: 16, fontWeight: "800", color: colors.white },
  secondaryButton: {
    minHeight: 52,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: radius.md,
    borderWidth: 1.5,
    borderColor: colors.white,
    marginTop: 12,
  },
  secondaryText: { fontSize: 16, fontWeight: "700", color: colors.white },
});