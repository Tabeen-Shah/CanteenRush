import { useEffect, useState } from "react";
import {
  View,
  Text,
  TextInput,
  Pressable,
  ScrollView,
  Alert,
  ActivityIndicator,
  StyleSheet,
} from "react-native";
import { useRouter } from "expo-router";
import Animated, {
  FadeIn,
  FadeInDown,
  ZoomIn,
  ZoomOut,
  interpolateColor,
  useAnimatedStyle,
  useSharedValue,
  withSequence,
  withTiming,
} from "react-native-reanimated";
import { Ionicons } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { colors, radius } from "../constants/theme";
import ScreenHeader from "../components/ScreenHeader";
import { postAuth } from "../config";
import { useAuth } from "../data/authStore";
import { useCart } from "../data/cartStore";
import { useMenu } from "../data/menuStore";

type Method = "card" | "jazzcash" | "easypaisa";
type IconName = keyof typeof Ionicons.glyphMap;

const METHODS: { id: Method; label: string; icon: IconName }[] = [
  { id: "card", label: "Card", icon: "card-outline" },
  { id: "jazzcash", label: "JazzCash", icon: "phone-portrait-outline" },
  { id: "easypaisa", label: "Easypaisa", icon: "phone-portrait-outline" },
];

// "4242424242424242" -> "4242 4242 4242 4242"
const formatCard = (text: string) =>
  text.replace(/\D/g, "").slice(0, 16).replace(/(\d{4})(?=\d)/g, "$1 ");

// One payment method button. It changes color softly when selected and shows a small tick.
function MethodPill({
  label,
  icon,
  active,
  disabled,
  onPress,
}: {
  label: string;
  icon: IconName;
  active: boolean;
  disabled: boolean;
  onPress: () => void;
}) {
  const progress = useSharedValue(active ? 1 : 0);

  useEffect(() => {
    progress.value = withTiming(active ? 1 : 0, { duration: 200 });
  }, [active]);

  const animatedStyle = useAnimatedStyle(() => ({
    backgroundColor: interpolateColor(progress.value, [0, 1], [colors.white, "#FFF0E0"]),
    borderColor: interpolateColor(progress.value, [0, 1], [colors.border, colors.orange]),
    transform: [{ scale: 1 + progress.value * 0.02 }],
  }));

  return (
    <Pressable style={styles.methodWrap} onPress={onPress} disabled={disabled}>
      <Animated.View style={[styles.methodPill, animatedStyle]}>
        <Ionicons name={icon} size={22} color={colors.maroon} />
        {/* The text shrinks by itself if the name does not fit, so it never overlaps */}
        <Text style={styles.methodText} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7}>
          {label}
        </Text>

        {active && (
          <Animated.View
            entering={ZoomIn.duration(220)}
            exiting={ZoomOut.duration(150)}
            style={styles.methodBadge}
          >
            <Ionicons name="checkmark" size={12} color={colors.white} />
          </Animated.View>
        )}
      </Animated.View>
    </Pressable>
  );
}

export default function Payment() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { token } = useAuth();
  const { lines, total, clearCart } = useCart();
  const { reload: reloadMenu } = useMenu();

  const [method, setMethod] = useState<Method>("card");
  const [account, setAccount] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  // Small shake of the number box (used when there is an error)
  const shake = useSharedValue(0);
  const shakeStyle = useAnimatedStyle(() => ({ transform: [{ translateX: shake.value }] }));

  // Light press animation of the Pay button
  const payScale = useSharedValue(1);
  const payStyle = useAnimatedStyle(() => ({ transform: [{ scale: payScale.value }] }));

  const showError = (message: string) => {
    setError(message);
    shake.value = withSequence(
      withTiming(-4, { duration: 50 }),
      withTiming(4, { duration: 50 }),
      withTiming(-3, { duration: 50 }),
      withTiming(0, { duration: 50 })
    );
  };

  const methodLabel = METHODS.find((m) => m.id === method)?.label ?? "";

  const changeMethod = (id: Method) => {
    setMethod(id);
    setAccount("");
    setError("");
  };

  const onChangeAccount = (text: string) => {
    setAccount(method === "card" ? formatCard(text) : text.replace(/\D/g, "").slice(0, 11));
  };

  const handlePay = async () => {
    if (loading || !token) return;

    // Check the number on the phone first (the server checks it again)
    const digits = account.replace(/\D/g, "");
    if (method === "card" && digits.length !== 16) {
      return showError("Enter a 16-digit card number.");
    }
    if (method !== "card" && !/^03\d{9}$/.test(digits)) {
      return showError("Enter a mobile number like 03001234567.");
    }

    setError("");
    setLoading(true);

    // ONE request: the server checks the stock, takes it, and saves the order and the payment.
    // Nothing is changed in the database unless everything succeeds.
    const payment =
      method === "card"
        ? { method: "card", account: digits }
        : { method: "wallet", provider: method, account: digits };

    const result = await postAuth(
      "/orders",
      { items: lines.map((line) => ({ itemId: line.item.id, quantity: line.quantity })), payment },
      token
    );
    setLoading(false);

    if (!result.success) {
      reloadMenu(); // refresh the stock numbers

      const code = result.error?.code ?? "";
      if (code === "OUT_OF_STOCK" || code === "ITEM_NOT_FOUND") {
        Alert.alert("Stock changed", result.error?.message ?? "An item is not available.", [
          { text: "Back to cart", onPress: () => router.back() },
        ]);
      } else {
        showError(result.error?.message ?? "Payment failed. Please try again.");
      }
      return;
    }

    // Done: refresh the menu stock, open the receipt, empty the cart
    reloadMenu();
    router.replace({
      pathname: "/receipt",
      params: {
        data: JSON.stringify({ order: result.data.order, payment: result.data.payment }),
      },
    } as any);
    clearCart();
  };

  return (
    <View style={styles.screen}>
      <ScreenHeader title="Payment" />

      <View style={styles.body}>
        <ScrollView
          contentContainerStyle={styles.content}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          {/* Method buttons */}
          <Animated.View entering={FadeInDown.duration(400)}>
            <Text style={styles.sectionTitle}>Payment Method</Text>
            <View style={styles.methodRow}>
              {METHODS.map((m) => (
                <MethodPill
                  key={m.id}
                  label={m.label}
                  icon={m.icon}
                  active={m.id === method}
                  disabled={loading}
                  onPress={() => changeMethod(m.id)}
                />
              ))}
            </View>
          </Animated.View>

          {/* Number box: it fades in again whenever the method changes (because of key) */}
          <Animated.View key={method} entering={FadeInDown.duration(400)} style={styles.card}>
            <Text style={styles.inputLabel}>
              {method === "card" ? "Card number" : `${methodLabel} mobile number`}
            </Text>
            <Animated.View style={shakeStyle}>
              <TextInput
                style={[styles.input, !!error && styles.inputError]}
                value={account}
                onChangeText={onChangeAccount}
                placeholder={method === "card" ? "1234 5678 9012 3456" : "03001234567"}
                placeholderTextColor={colors.muted}
                keyboardType="number-pad"
                maxLength={method === "card" ? 19 : 11}
                editable={!loading}
              />
            </Animated.View>
            <Text style={styles.demoNote}>Demo payment: no real money is charged.</Text>
          </Animated.View>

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

        {/* Pay button stays at the bottom */}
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
          <Text style={styles.secure}>Your payment is secure</Text>
        </Animated.View>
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
  },
  content: { padding: 16, paddingTop: 20, paddingBottom: 24 },

  sectionTitle: { fontSize: 16, fontWeight: "800", color: colors.maroon, marginBottom: 10 },

  // Three equal buttons with a gap between them (icon on top, name below)
  methodRow: { flexDirection: "row", gap: 10, marginBottom: 16, paddingTop: 6 },
  methodWrap: { flex: 1 },
  methodPill: {
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 12,
    paddingHorizontal: 4,
    borderRadius: radius.md,
    borderWidth: 2,
  },
  methodText: { fontSize: 13, fontWeight: "700", color: colors.maroon, marginTop: 4 },
  methodBadge: {
    position: "absolute",
    top: -8,
    right: -6,
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: colors.orange,
    borderWidth: 2,
    borderColor: colors.white,
    alignItems: "center",
    justifyContent: "center",
  },

  card: {
    backgroundColor: colors.white,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 16,
    marginBottom: 14,
  },
  inputLabel: { fontSize: 13, fontWeight: "600", color: colors.muted, marginBottom: 8 },
  input: {
    borderWidth: 1.5,
    borderColor: colors.border,
    borderRadius: radius.md,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 17,
    fontWeight: "600",
    letterSpacing: 1,
    color: colors.text,
    backgroundColor: colors.cream,
  },
  inputError: { borderColor: "#B3261E" },
  demoNote: { fontSize: 12, color: colors.muted, marginTop: 10 },
  error: { fontSize: 13, fontWeight: "600", color: "#B3261E", marginBottom: 14, marginLeft: 4 },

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