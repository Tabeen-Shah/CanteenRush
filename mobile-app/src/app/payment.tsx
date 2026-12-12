import { useEffect, useRef, useState } from "react";
import { View, Text, Pressable, ScrollView, ActivityIndicator, Platform, StyleSheet } from "react-native";
import { useRouter } from "expo-router";
import * as WebBrowser from "expo-web-browser";
import * as ExpoLinking from "expo-linking";
import Svg, { Path } from "react-native-svg";
import Animated, { FadeIn, FadeInDown, useAnimatedStyle, useSharedValue, withTiming } from "react-native-reanimated";
import { Ionicons } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { colors, radius } from "../constants/theme";
import ScreenHeader from "../components/ScreenHeader";
import { getJson, postAuth } from "../config";
import { useAuth } from "../data/authStore";
import { useCart } from "../data/cartStore";
import { useMenu } from "../data/menuStore";

// What the server gives us when the stock is held and the Safepay page is ready
type Session = { sessionId: string; checkoutUrl: string; expiresAt: string };

// Height of the decorative waves at the bottom of the screen
const WAVES_HEIGHT = 90;

// The address that opens this app again (phone only). In the browser the payment tab closes itself.
const RETURN_URL = Platform.OS === "web" ? undefined : ExpoLinking.createURL("payment-done");

// Phone: the payment page opens inside the app and closes itself when the payment is done.
// Browser: a new tab.
async function openPaymentPage(url: string) {
  if (Platform.OS === "web") {
    window.open(url, "_blank");
    return;
  }
  try {
    await WebBrowser.openAuthSessionAsync(url, RETURN_URL);
  } catch {
    // the button on the screen opens it again
  }
}

export default function Payment() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { token } = useAuth();
  const { lines, total, hasSoldOut, clearCart } = useCart();
  const { reload: reloadMenu } = useMenu();

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [session, setSession] = useState<Session | null>(null);
  const [endedMessage, setEndedMessage] = useState(""); // set when the payment did not happen

  const doneRef = useRef(false); // makes sure we leave this screen only once

  // Light press animation of the Pay button
  const payScale = useSharedValue(1);
  const payStyle = useAnimatedStyle(() => ({ transform: [{ scale: payScale.value }] }));

  // The payment is confirmed: open the receipt and empty the cart
  const finish = async (orderId: string) => {
    if (doneRef.current || !token) return;
    doneRef.current = true;

    const result = await getJson(`/orders/${orderId}`, token);
    reloadMenu();
    clearCart();

    if (!result.success || !result.data) {
      router.replace("/orders" as any); // the order exists, only the receipt could not be loaded
      return;
    }
    const order = result.data.order;
    router.replace({
      pathname: "/receipt",
      params: { data: JSON.stringify({ order, payment: order.payment }) },
    } as any);
  };

  // The payment did not happen: stop waiting and tell the student
  const endWith = (message: string) => {
    if (doneRef.current) return;
    doneRef.current = true;
    setEndedMessage(message);
    reloadMenu(); // the held stock is back in the menu
  };

  // While the student pays: ask the server every 3 seconds (the held time is not shown on the screen)
  useEffect(() => {
    if (!session || !token) return;
    let stopped = false;

    const check = async (timeIsOver = false) => {
      const result = await getJson(`/payments/${session.sessionId}`, token);
      if (stopped || doneRef.current) return;

      const status = result.data?.status;
      if (status === "ORDER_PLACED" && result.data?.orderId) {
        stopped = true;
        await finish(result.data.orderId);
      } else if (status === "FAILED") {
        stopped = true;
        endWith(
          result.data?.failReason === "OUT_OF_STOCK_AFTER_PAYMENT"
            ? "Your payment was received, but the items are sold out. Please contact the canteen for a refund."
            : "The payment could not be completed. Please try again."
        );
      } else if (timeIsOver) {
        stopped = true;
        endWith("Your payment session has ended. Please try again.");
      }
    };

    const clock = setInterval(() => {
      if (Date.now() >= new Date(session.expiresAt).getTime()) {
        clearInterval(clock);
        check(true); // one last look, then the session is over
      }
    }, 1000);
    const poll = setInterval(() => check(), 3000);

    return () => {
      stopped = true;
      clearInterval(clock);
      clearInterval(poll);
    };
  }, [session]);

  const handlePay = async () => {
    if (loading || !token) return;

    if (hasSoldOut || lines.length === 0) {
      setError("Some items are sold out. Go back to the cart and remove them.");
      return;
    }

    setError("");
    setLoading(true);

    // The server holds the stock and asks Safepay for the payment page
    const result = await postAuth(
      "/payments/checkout",
      {
        items: lines.map((line) => ({ itemId: line.item.id, quantity: line.quantity })),
        ...(RETURN_URL ? { returnUrl: RETURN_URL } : {}),
      },
      token
    );

    if (!result.success || !result.data) {
      const code = result.error?.code ?? "";
      // Somebody else was faster: get the real stock. The cart tells the student what changed.
      if (code === "OUT_OF_STOCK" || code === "ITEM_NOT_FOUND") {
        await reloadMenu();
        setLoading(false);
        router.back();
        return;
      }
      setLoading(false);
      setError(result.error?.message ?? "Could not start the payment. Please try again.");
      return;
    }

    const data = result.data as Session;
    setLoading(false);
    setSession(data);
    openPaymentPage(data.checkoutUrl);
  };

  const waiting = !!session && !endedMessage;

  return (
    <View style={styles.screen}>
      <ScreenHeader title="Payment" />

      <View style={styles.body}>
        {/* Orange waves at the bottom, only after the payment has started (the Pay bar is hidden then) */}
        {session && (
          <Svg
            style={styles.waves}
            width="100%"
            height={WAVES_HEIGHT}
            viewBox="0 0 400 90"
            preserveAspectRatio="none"
            pointerEvents="none"
          >
            <Path
              d="M0 35 C80 5 145 20 220 38 S340 48 400 25 L400 90 L0 90 Z"
              fill={colors.orangeLight}
              opacity={0.5}
            />
            <Path
              d="M0 48 C80 25 155 48 230 48 S340 35 400 45 L400 90 L0 90 Z"
              fill={colors.orange}
              opacity={0.8}
            />
            <Path
              d="M0 62 C90 48 160 68 240 60 S350 55 400 62 L400 90 L0 90 Z"
              fill={colors.orangeDark}
            />
          </Svg>
        )}

        <ScrollView
          contentContainerStyle={[styles.content, session && { paddingBottom: WAVES_HEIGHT + 24 }]}
          showsVerticalScrollIndicator={false}
        >
          {/* Payment in progress: a plain white card, like the other cards of the app */}
          {waiting && session && (
            <Animated.View entering={FadeIn.duration(300)} style={styles.waitCard}>
              <View style={styles.waitRow}>
                <ActivityIndicator size="small" color={colors.orangeDark} />
                <View style={styles.waitTextBox}>
                  <Text style={styles.waitTitle}>Payment in progress</Text>
                  <Text style={styles.waitText}>Complete the payment on the Safepay page.</Text>
                </View>
              </View>
              <Pressable style={styles.openButton} onPress={() => openPaymentPage(session.checkoutUrl)}>
                <Ionicons name="card-outline" size={18} color={colors.maroon} />
                <Text style={styles.openText}>Return to payment page</Text>
              </Pressable>
            </Animated.View>
          )}

          {/* The payment did not happen */}
          {endedMessage ? (
            <Animated.View entering={FadeIn.duration(300)} style={styles.endCard}>
              <Ionicons name="alert-circle-outline" size={34} color="#B3261E" />
              <Text style={styles.endText}>{endedMessage}</Text>
              <Pressable style={styles.backButton} onPress={() => router.back()}>
                <Text style={styles.backText}>Back to Cart</Text>
              </Pressable>
            </Animated.View>
          ) : null}

          {error ? (
            <Animated.Text entering={FadeIn.duration(200)} style={styles.error}>
              {error}
            </Animated.Text>
          ) : null}

          {/* Order summary: rows come in one after another */}
          <Animated.View entering={FadeInDown.delay(150).duration(400)} style={styles.card}>
            <Text style={styles.sectionTitle}>Order Summary</Text>
            {lines.map((line, index) => (
              <Animated.View
                key={line.item.id}
                entering={FadeInDown.delay(300 + index * 90).duration(400)}
                style={styles.summaryRow}
              >
                <Text style={styles.summaryName}>
                  {line.quantity} x {line.item.name}
                </Text>
                <Text style={styles.summaryPrice}>Rs. {line.item.price * line.quantity}</Text>
              </Animated.View>
            ))}
            <View style={styles.divider} />
            <View style={styles.summaryRowPlain}>
              <Text style={styles.totalLabel}>Total</Text>
              <Text style={styles.totalValue}>Rs. {total}</Text>
            </View>
          </Animated.View>
        </ScrollView>

        {/* Pay button stays at the bottom (hidden once the payment has started) */}
        {!session && (
          <Animated.View
            entering={FadeInDown.delay(250).duration(400)}
            style={[styles.payBar, { paddingBottom: insets.bottom + 12 }]}
          >
            <Pressable
              onPress={handlePay}
              onPressIn={() => (payScale.value = withTiming(0.98, { duration: 80 }))}
              onPressOut={() => (payScale.value = withTiming(1, { duration: 120 }))}
              disabled={loading}
            >
              <Animated.View style={[styles.payButton, loading && styles.payButtonBusy, payStyle]}>
                {loading ? (
                  <ActivityIndicator color={colors.white} />
                ) : (
                  <>
                    <Ionicons name="lock-closed" size={18} color={colors.white} />
                    <Text style={styles.payText}>Pay Now  Rs. {total}</Text>
                  </>
                )}
              </Animated.View>
            </Pressable>
            <Text style={styles.secure}>Payments are processed by Safepay</Text>
          </Animated.View>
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
  content: { padding: 16, paddingTop: 20, paddingBottom: 24 },

  // Decorative waves at the bottom of the cream body
  waves: {
    position: "absolute",
    bottom: 0,
    left: 0,
    right: 0,
    width: "100%",
    height: WAVES_HEIGHT,
  },

  sectionTitle: { fontSize: 16, fontWeight: "800", color: colors.maroon, marginBottom: 10 },

  card: {
    backgroundColor: colors.white,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    borderLeftWidth: 4,
    borderLeftColor: colors.orange,
    padding: 16,
    marginBottom: 14,
  },
  error: { fontSize: 13, fontWeight: "600", color: "#B3261E", marginBottom: 14, marginLeft: 4 },

  // Payment in progress card
  waitCard: {
    backgroundColor: colors.white,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    borderLeftWidth: 4,
    borderLeftColor: colors.orange,
    padding: 16,
    marginBottom: 14,
  },
  waitRow: { flexDirection: "row", alignItems: "center", gap: 14 },
  waitTextBox: { flex: 1 },
  waitTitle: { fontSize: 16, fontWeight: "800", color: colors.maroon },
  waitText: { fontSize: 13, color: colors.muted, marginTop: 2 },
  openButton: {
    minHeight: 46,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    borderRadius: radius.md,
    borderWidth: 1.5,
    borderColor: colors.maroon,
    marginTop: 14,
    paddingHorizontal: 16,
  },
  openText: { fontSize: 15, fontWeight: "700", color: colors.maroon },

  // "Payment did not happen" card
  endCard: {
    alignItems: "center",
    backgroundColor: "#F9DEDC",
    borderRadius: radius.lg,
    padding: 20,
    marginBottom: 14,
  },
  endText: { fontSize: 14, lineHeight: 20, color: "#B3261E", textAlign: "center", marginTop: 8 },
  backButton: {
    minHeight: 46,
    alignSelf: "stretch",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.maroon,
    borderRadius: radius.md,
    marginTop: 16,
  },
  backText: { fontSize: 15, fontWeight: "800", color: colors.white },

  summaryRow: { flexDirection: "row", justifyContent: "space-between", marginVertical: 4 },
  summaryRowPlain: { flexDirection: "row", justifyContent: "space-between" },
  summaryName: { flex: 1, fontSize: 14, color: colors.text, paddingRight: 8 },
  summaryPrice: { fontSize: 14, fontWeight: "600", color: colors.text },
  divider: { height: 1, backgroundColor: colors.border, marginVertical: 10 },
  totalLabel: { fontSize: 16, fontWeight: "800", color: colors.maroon },
  totalValue: { fontSize: 18, fontWeight: "800", color: colors.maroon },

  payBar: {
    paddingHorizontal: 16,
    paddingTop: 12,
    backgroundColor: colors.cream,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  payButton: {
    minHeight: 54,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.orangeDark,
    borderRadius: radius.md,
  },
  payButtonBusy: { opacity: 0.7 },
  payText: { fontSize: 17, fontWeight: "800", color: colors.white, marginLeft: 8 },
  secure: { fontSize: 12, color: colors.muted, textAlign: "center", marginTop: 8 },
});