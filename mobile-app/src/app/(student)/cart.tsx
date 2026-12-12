import { useCallback } from "react";
import { View, Text, Image, Pressable, ScrollView, Alert, StyleSheet } from "react-native";
import Animated, {
  FadeInDown,
  FadeOutLeft,
  LinearTransition,
  ZoomIn,
} from "react-native-reanimated";
import { useFocusEffect, useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { colors, radius } from "../../constants/theme";
import { MAX_PER_ITEM } from "../../constants/limits";
import { useCart, isSoldOut, type CartLine } from "../../data/cartStore";
import { useMenu } from "../../data/menuStore";
import ScreenHeader from "../../components/ScreenHeader";

// One item in the cart: picture, name, price, line total and the - / + buttons.
// Long-press the card to remove the item (after a confirmation).
function CartRow({ line, index }: { line: CartLine; index: number }) {
  const { increase, decrease, removeItem } = useCart();
  const { item, quantity } = line;

  const soldOut = isSoldOut(line);
  // The + button stops when the quantity reaches the available stock
  const atStockLimit = quantity >= Math.min(item.stock, MAX_PER_ITEM);

  const confirmRemove = () => {
    Alert.alert("Remove item?", `Remove ${item.name} from your cart?`, [
      { text: "Cancel", style: "cancel" },
      { text: "Remove", style: "destructive", onPress: () => removeItem(item.id) },
    ]);
  };

  return (
    <Animated.View
      entering={FadeInDown.delay(index * 60).duration(300)}
      exiting={FadeOutLeft.duration(220)}
      layout={LinearTransition.duration(250)}
    >
      <Pressable
        onLongPress={confirmRemove}
        delayLongPress={400}
        style={[styles.rowCard, soldOut && styles.rowSoldOut]}
      >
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
          {soldOut ? (
            <View style={styles.soldPill}>
              <Text style={styles.soldText}>Sold out</Text>
            </View>
          ) : (
            <>
              <Text style={styles.rowPrice}>Rs. {item.price} each</Text>
              <Text style={styles.lineTotal}>Rs. {item.price * quantity}</Text>
            </>
          )}
        </View>

        {soldOut ? (
          <Pressable onPress={() => removeItem(item.id)} hitSlop={8} style={styles.trashButton}>
            <Ionicons name="trash-outline" size={20} color="#B3261E" />
          </Pressable>
        ) : (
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
        )}
      </Pressable>
    </Animated.View>
  );
}

export default function Cart() {
  const router = useRouter();
  const { reload } = useMenu();
  const { lines, total, notice, hasSoldOut, removeSoldOut, clearNotice } = useCart();

  const isEmpty = lines.length === 0;

  // Every time the Cart is opened, get the real stock (the cart matches it by itself)
  useFocusEffect(
    useCallback(() => {
      reload();
    }, [reload])
  );

  const handleProceed = () => {
    if (hasSoldOut) return;
    router.push("/payment" as any);
  };

  return (
    <View style={styles.screen}>
      <ScreenHeader title="My Cart" />

      <View style={styles.body}>
        {isEmpty ? (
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
            {/* What changed while the student was shopping */}
            {notice ? (
              <Animated.View entering={FadeInDown.duration(300)} style={styles.noticeBox}>
                <Ionicons name="alert-circle" size={20} color="#B3261E" />
                <Text style={styles.noticeText}>{notice} Your cart was updated.</Text>
                <Pressable onPress={clearNotice} hitSlop={10}>
                  <Ionicons name="close" size={18} color="#B3261E" />
                </Pressable>
              </Animated.View>
            ) : null}

            {lines.map((line, index) => (
              <CartRow key={line.item.id} line={line} index={index} />
            ))}

            {hasSoldOut && (
              <Pressable style={styles.removeSoldButton} onPress={removeSoldOut}>
                <Ionicons name="trash-outline" size={18} color="#B3261E" />
                <Text style={styles.removeSoldText}>Remove sold out items</Text>
              </Pressable>
            )}

            {/* Bill summary */}
            <Animated.View layout={LinearTransition.duration(250)} style={styles.summary}>
              <View style={styles.summaryRow}>
                <Text style={styles.totalLabel}>Total</Text>
                <Text style={styles.totalValue}>Rs. {total}</Text>
              </View>
            </Animated.View>

            <Animated.View layout={LinearTransition.duration(250)}>
              <Pressable
                style={({ pressed }) => [
                  styles.payButton,
                  pressed && styles.payPressed,
                  (hasSoldOut || total === 0) && styles.payOff,
                ]}
                onPress={handleProceed}
                disabled={hasSoldOut || total === 0}
              >
                <Text style={styles.payText}>
                  {hasSoldOut ? "Remove sold out items first" : "Proceed to Payment"}
                </Text>
                {!hasSoldOut && (
                  <View style={styles.payAmount}>
                    <Text style={styles.payAmountText}>Rs. {total}</Text>
                  </View>
                )}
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

  noticeBox: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    backgroundColor: "#F9DEDC",
    borderRadius: radius.md,
    padding: 12,
    marginBottom: 14,
  },
  noticeText: { flex: 1, fontSize: 13, fontWeight: "600", lineHeight: 19, color: "#B3261E" },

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
  rowSoldOut: { opacity: 0.6, borderColor: "#B3261E" },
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

  soldPill: {
    alignSelf: "flex-start",
    marginTop: 8,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
    backgroundColor: "#F9DEDC",
  },
  soldText: { fontSize: 12, fontWeight: "800", color: "#B3261E" },
  trashButton: { padding: 8 },

  removeSoldButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    minHeight: 46,
    borderRadius: radius.md,
    borderWidth: 1.5,
    borderColor: "#B3261E",
    marginBottom: 14,
  },
  removeSoldText: { fontSize: 14, fontWeight: "700", color: "#B3261E" },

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
  payOff: { opacity: 0.5, justifyContent: "center" },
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