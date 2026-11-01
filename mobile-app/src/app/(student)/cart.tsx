import { View, Text, Image, Pressable, ScrollView, Alert, StyleSheet } from "react-native";
import Animated, {
  FadeInDown,
  FadeOutLeft,
  LinearTransition,
  ZoomIn,
} from "react-native-reanimated";
import { useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { colors, radius } from "../../constants/theme";
import { useCart, type CartLine } from "../../data/cartStore";
import ScreenHeader from "../../components/ScreenHeader";

// One item in the cart: picture, name, price, line total and the - / + buttons.
// Long-press the card to remove the item (after a confirmation).
function CartRow({ line, index }: { line: CartLine; index: number }) {
  const { increase, decrease, removeItem } = useCart();
  const { item, quantity } = line;

  // The + button stops when the quantity reaches the available stock
  const atStockLimit = quantity >= item.stock;

  const confirmRemove = () => {
    Alert.alert("Remove item?", `Remove ${item.name} from your cart?`, [
      { text: "Cancel", style: "cancel" },
      { text: "Remove", style: "destructive", onPress: () => removeItem(item.id) },
    ]);
  };

  return (
    // Cards glide in one after another; a removed card slides out and the rest move up
    <Animated.View
      entering={FadeInDown.delay(index * 60).duration(300)}
      exiting={FadeOutLeft.duration(220)}
      layout={LinearTransition.duration(250)}
    >
      <Pressable onLongPress={confirmRemove} delayLongPress={400} style={styles.rowCard}>
        {item.image ? (
          <Image source={item.image} style={styles.rowPicture} resizeMode="cover" />
        ) : (
          <View style={[styles.rowPicture, styles.placeholder]}>
            <Ionicons name="fast-food-outline" size={30} color={colors.maroon} />
          </View>
        )}

        <View style={styles.rowInfo}>
          <Text style={styles.rowName} numberOfLines={1}>
            {item.name}
          </Text>
          <Text style={styles.rowPrice}>Rs. {item.price} each</Text>
          <Text style={styles.lineTotal}>Rs. {item.price * quantity}</Text>
        </View>

        <View style={styles.stepper}>
          <Pressable
            onPress={() => decrease(item.id)}
            hitSlop={8}
            style={({ pressed }) => [styles.stepButton, pressed && styles.stepPressed]}
          >
            <Ionicons name="remove" size={18} color={colors.white} />
          </Pressable>

          {/* New key on every change, so the number pops in again */}
          <Animated.Text key={quantity} entering={ZoomIn.duration(180)} style={styles.quantity}>
            {quantity}
          </Animated.Text>

          <Pressable
            onPress={() => increase(item.id)}
            disabled={atStockLimit}
            hitSlop={8}
            style={({ pressed }) => [
              styles.stepButton,
              atStockLimit && styles.stepDisabled,
              pressed && styles.stepPressed,
            ]}
          >
            <Ionicons name="add" size={18} color={colors.white} />
          </Pressable>
        </View>
      </Pressable>
    </Animated.View>
  );
}

export default function Cart() {
  const router = useRouter();
  const { lines, subtotal, deliveryFee, total } = useCart();

  const isEmpty = lines.length === 0;

    const handleProceed = () => {
    router.push("/payment" as any);
  };

  return (
    <View style={styles.screen}>
      <ScreenHeader title="My Cart" />

      <View style={styles.body}>
        {isEmpty ? (
          // Empty cart message
          <View style={styles.empty}>
            <Ionicons name="cart-outline" size={64} color={colors.maroon} />
            <Text style={styles.emptyTitle}>Your cart is empty</Text>
            <Text style={styles.emptySubtitle}>Add something tasty from the menu.</Text>

            <Pressable style={styles.browseButton} onPress={() => router.push("/menu")}>
              <Text style={styles.browseText}>Browse Menu</Text>
            </Pressable>
          </View>
        ) : (
          <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
            {lines.map((line, index) => (
              <CartRow key={line.item.id} line={line} index={index} />
            ))}

            {/* Bill summary */}
            <Animated.View layout={LinearTransition.duration(250)} style={styles.summary}>
              <View style={styles.summaryRow}>
                <Text style={styles.summaryLabel}>Subtotal</Text>
                <Text style={styles.summaryValue}>Rs. {subtotal}</Text>
              </View>
              <View style={styles.summaryRow}>
                <Text style={styles.summaryLabel}>Delivery Fee</Text>
                <Text style={styles.summaryValue}>Rs. {deliveryFee}</Text>
              </View>

              <View style={styles.divider} />

              <View style={styles.summaryRow}>
                <Text style={styles.totalLabel}>Total</Text>
                <Text style={styles.totalValue}>Rs. {total}</Text>
              </View>
            </Animated.View>

            <Animated.View layout={LinearTransition.duration(250)}>
              <Pressable
                style={({ pressed }) => [styles.payButton, pressed && styles.payPressed]}
                onPress={handleProceed}
              >
                <Text style={styles.payText}>Proceed to Payment</Text>
                <View style={styles.payAmount}>
                  <Text style={styles.payAmountText}>Rs. {total}</Text>
                </View>
              </Pressable>
            </Animated.View>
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
  },
  content: { padding: 16, paddingBottom: 32 },

  // Cart item card (bigger, with a soft shadow)
  rowCard: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: colors.white,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 12,
    marginBottom: 14,
    shadowColor: colors.maroon,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.1,
    shadowRadius: 8,
    elevation: 3,
  },
  rowPicture: { width: 76, height: 76, borderRadius: 16, marginRight: 12 },
  placeholder: {
    backgroundColor: colors.cream,
    alignItems: "center",
    justifyContent: "center",
  },
  rowInfo: { flex: 1, paddingRight: 8 },
  rowName: { fontSize: 16, fontWeight: "800", color: colors.text },
  rowPrice: { fontSize: 12, color: colors.muted, marginTop: 3 },
  lineTotal: { fontSize: 16, fontWeight: "800", color: colors.maroon, marginTop: 6 },

  // - 1 + buttons: round maroon buttons with the number in the middle
  stepper: { flexDirection: "row", alignItems: "center" },
  stepButton: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: colors.maroon,
    alignItems: "center",
    justifyContent: "center",
  },
  stepDisabled: { backgroundColor: colors.border },
  stepPressed: { transform: [{ scale: 0.88 }] },
  quantity: {
    minWidth: 28,
    textAlign: "center",
    fontSize: 16,
    fontWeight: "800",
    color: colors.maroon,
  },

  // Bill summary card
  summary: {
    backgroundColor: colors.white,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: colors.border,
    borderLeftWidth: 4,
    borderLeftColor: colors.orange,
    padding: 16,
    marginTop: 2,
  },
  summaryRow: { flexDirection: "row", justifyContent: "space-between", marginVertical: 5 },
  summaryLabel: { fontSize: 14, color: colors.muted },
  summaryValue: { fontSize: 14, fontWeight: "600", color: colors.text },
  divider: { height: 1, backgroundColor: colors.border, marginVertical: 8 },
  totalLabel: { fontSize: 18, fontWeight: "800", color: colors.maroon },
  totalValue: { fontSize: 18, fontWeight: "800", color: colors.maroon },

  // Main button with the total on the right
  payButton: {
    minHeight: 54,
    backgroundColor: colors.maroon,
    borderRadius: radius.md,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 18,
    marginTop: 18,
  },
  payPressed: { opacity: 0.9, transform: [{ scale: 0.98 }] },
  payText: { fontSize: 16, fontWeight: "700", color: colors.white },
  payAmount: {
    backgroundColor: colors.orange,
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 5,
  },
  payAmountText: { fontSize: 14, fontWeight: "800", color: colors.white },

  // Empty cart
  empty: { flex: 1, alignItems: "center", justifyContent: "center", paddingHorizontal: 32 },
  emptyTitle: { fontSize: 20, fontWeight: "800", color: colors.maroon, marginTop: 14 },
  emptySubtitle: { fontSize: 14, color: colors.muted, marginTop: 6, textAlign: "center" },
  browseButton: {
    marginTop: 20,
    paddingHorizontal: 28,
    paddingVertical: 12,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.maroon,
  },
  browseText: { fontSize: 15, fontWeight: "700", color: colors.maroon },
});