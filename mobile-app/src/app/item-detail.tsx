import { useEffect, useRef, useState } from "react";
import { View, Text, Image, Pressable, ScrollView, StyleSheet } from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import Animated, {
  FadeIn,
  FadeInDown,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";
import { Ionicons } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { colors, radius } from "../constants/theme";
import { useCart } from "../data/cartStore";
import { useMenu } from "../data/menuStore";
import { MAX_PER_ITEM } from "../constants/limits";


export default function ItemDetail() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { id } = useLocalSearchParams<{ id?: string }>();
  const { items, categories } = useMenu();
  const { lines, addItem, totalCount } = useCart();

  const [qty, setQty] = useState(1);
  const [added, setAdded] = useState(false); // true for a moment after "Add to Cart"
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Light press animation of the Add button
  const addScale = useSharedValue(1);
  const addStyle = useAnimatedStyle(() => ({ transform: [{ scale: addScale.value }] }));

  // Stop the timer if the screen closes earlier
  useEffect(() => {
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, []);

  const item = items.find((i) => i.id === id);

  // Item not found (for example the menu is still loading)
  if (!item) {
    return (
      <View style={[styles.screen, styles.centerBox]}>
        <Ionicons name="alert-circle-outline" size={56} color={colors.white} />
        <Text style={styles.notFoundText}>Item not found</Text>
        <Pressable style={styles.notFoundButton} onPress={() => router.back()}>
          <Text style={styles.notFoundButtonText}>Go back</Text>
        </Pressable>
      </View>
    );
  }

  // How many pieces of this item are already in the cart, and how many more can be added
  const inCart = lines.find((line) => line.item.id === item.id)?.quantity ?? 0;
  const outOfStock = item.stock <= 0;
  const maxCanAdd = Math.max(0, Math.min(item.stock, MAX_PER_ITEM) - inCart);
  const quantity = Math.min(qty, Math.max(maxCanAdd, 1)); // never above what can be added

  // Category names (a sub-category has a main category as its parent)
  const category = categories.find((c) => c.id === item.categoryId);
  const parent = category?.parentId ? categories.find((c) => c.id === category.parentId) : undefined;
  const mainName = parent?.name ?? category?.name ?? "";
  const subName = parent ? category?.name : undefined;

  // Stock label: green when fine, orange when low, red when finished
  const lowStock = !outOfStock && item.stock <= 5;
  const stockLabel = outOfStock
    ? "Out of stock"
    : lowStock
      ? `Only ${item.stock} left`
      : `In stock, ${item.stock} available`;
  const stockColor = outOfStock ? "#B3261E" : lowStock ? colors.orangeDark : "#1B7A3A";
  const stockBg = outOfStock ? "#F9DEDC" : lowStock ? "#FFF0E0" : "#D8F2E0";

  const handleAdd = () => {
    if (maxCanAdd <= 0 || added) return;

    for (let i = 0; i < quantity; i++) addItem(item); // the cart adds one piece each time
    setAdded(true);

    // Show the check mark for a moment, then go back to the menu
    timerRef.current = setTimeout(() => router.back(), 900);
  };

  // Text on the main button
  const buttonText = added
    ? "Added to cart"
    : outOfStock
      ? "Out of stock"
      : maxCanAdd <= 0
        ? "All available pieces are in your cart"
        : `Add to Cart   Rs. ${item.price * quantity}`;

  const buttonDisabled = !added && maxCanAdd <= 0;

  return (
    <View style={styles.screen}>
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.scrollContent}>
        {/* Big picture area */}
        <Animated.View
          entering={FadeIn.duration(400)}
          style={[styles.hero, { paddingTop: insets.top + 64 }]}
        >
          {item.image ? (
            <Image source={item.image} style={styles.heroImage} resizeMode="cover" />
          ) : (
            <View style={styles.heroPlaceholder}>
              <Ionicons name="fast-food-outline" size={84} color={colors.maroon} />
            </View>
          )}
        </Animated.View>

        {/* Details sheet */}
        <Animated.View entering={FadeInDown.delay(100).duration(450)} style={styles.sheet}>
          <View style={styles.nameRow}>
            <Text style={styles.name}>{item.name}</Text>
            {item.isPopular && (
              <View style={styles.popularBadge}>
                <Ionicons name="flame" size={14} color={colors.orangeDark} />
                <Text style={styles.popularText}>Popular</Text>
              </View>
            )}
          </View>

          <Text style={styles.price}>Rs. {item.price}</Text>

          <View style={[styles.stockPill, { backgroundColor: stockBg }]}>
            <Text style={[styles.stockText, { color: stockColor }]}>{stockLabel}</Text>
          </View>
            {item.description ? <Text style={styles.description}>{item.description}</Text> : null}
          <View style={styles.card}>
            <View style={styles.infoRow}>
              <Text style={styles.infoLabel}>Category</Text>
              <Text style={styles.infoValue}>{mainName || "-"}</Text>
            </View>
            {subName ? (
              <>
                <View style={styles.divider} />
                <View style={styles.infoRow}>
                  <Text style={styles.infoLabel}>Type</Text>
                  <Text style={styles.infoValue}>{subName}</Text>
                </View>
              </>
            ) : null}
            <View style={styles.divider} />
            <View style={styles.infoRow}>
              <Text style={styles.infoLabel}>Pickup</Text>
              <Text style={styles.infoValue}>From the canteen counter</Text>
            </View>
            {inCart > 0 && (
              <>
                <View style={styles.divider} />
                <View style={styles.infoRow}>
                  <Text style={styles.infoLabel}>Already in your cart</Text>
                  <Text style={styles.infoValue}>{inCart}</Text>
                </View>
              </>
            )}
          </View>
        </Animated.View>
      </ScrollView>

      {/* Back and cart buttons on top of the picture */}
      <View style={[styles.topBar, { paddingTop: insets.top + 8 }]}>
        <Pressable style={styles.roundButton} onPress={() => router.back()} hitSlop={8}>
          <Ionicons name="arrow-back" size={22} color={colors.white} />
        </Pressable>

        <Pressable style={styles.roundButton} onPress={() => router.push("/cart" as any)} hitSlop={8}>
          <Ionicons name="cart-outline" size={22} color={colors.white} />
          {totalCount > 0 && (
            <View style={styles.cartBadge}>
              <Text style={styles.cartBadgeText}>{totalCount}</Text>
            </View>
          )}
        </Pressable>
      </View>

      {/* Bottom bar: quantity and Add to Cart */}
      <Animated.View
        entering={FadeInDown.delay(250).duration(400)}
        style={[styles.bottomBar, { paddingBottom: insets.bottom + 12 }]}
      >
        {maxCanAdd > 0 && !added && (
          <View style={styles.stepper}>
            <Pressable
              style={[styles.stepButton, quantity <= 1 && styles.stepButtonOff]}
              onPress={() => setQty(Math.max(1, quantity - 1))}
              disabled={quantity <= 1}
              hitSlop={6}
            >
              <Ionicons name="remove" size={20} color={colors.white} />
            </Pressable>

            <Animated.Text key={quantity} entering={FadeIn.duration(150)} style={styles.qtyText}>
              {quantity}
            </Animated.Text>

            <Pressable
              style={[styles.stepButton, quantity >= maxCanAdd && styles.stepButtonOff]}
              onPress={() => setQty(Math.min(maxCanAdd, quantity + 1))}
              disabled={quantity >= maxCanAdd}
              hitSlop={6}
            >
              <Ionicons name="add" size={20} color={colors.white} />
            </Pressable>
          </View>
        )}

        <Pressable
          style={styles.addWrap}
          onPress={handleAdd}
          onPressIn={() => (addScale.value = withTiming(0.98, { duration: 80 }))}
          onPressOut={() => (addScale.value = withTiming(1, { duration: 120 }))}
          disabled={buttonDisabled || added}
        >
          <Animated.View
            style={[
              styles.addButton,
              added && styles.addButtonDone,
              buttonDisabled && styles.addButtonOff,
              addStyle,
            ]}
          >
            <Ionicons
              name={added ? "checkmark-circle" : "cart"}
              size={20}
              color={colors.white}
            />
            <Text style={styles.addText} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7}>
              {buttonText}
            </Text>
          </Animated.View>
        </Pressable>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.maroon },
  scrollContent: { paddingBottom: 130 },

  centerBox: { alignItems: "center", justifyContent: "center", padding: 24 },
  notFoundText: { fontSize: 18, fontWeight: "700", color: colors.white, marginTop: 12 },
  notFoundButton: {
    marginTop: 16,
    paddingHorizontal: 24,
    paddingVertical: 10,
    borderRadius: radius.md,
    backgroundColor: colors.orange,
  },
  notFoundButtonText: { fontSize: 15, fontWeight: "700", color: colors.white },

  // Top picture area
  hero: { alignItems: "center", paddingBottom: 44 },
  heroImage: { width: 220, height: 220, borderRadius: 110 },
  heroPlaceholder: {
    width: 190,
    height: 190,
    borderRadius: 95,
    backgroundColor: colors.cream,
    borderWidth: 4,
    borderColor: colors.orange,
    alignItems: "center",
    justifyContent: "center",
  },

  // Back and cart buttons
  topBar: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    flexDirection: "row",
    justifyContent: "space-between",
    paddingHorizontal: 16,
  },
  roundButton: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: "rgba(255,255,255,0.16)",
    alignItems: "center",
    justifyContent: "center",
  },
  cartBadge: {
    position: "absolute",
    top: -4,
    right: -4,
    minWidth: 18,
    height: 18,
    borderRadius: 9,
    paddingHorizontal: 4,
    backgroundColor: colors.orange,
    borderWidth: 1.5,
    borderColor: colors.maroon,
    alignItems: "center",
    justifyContent: "center",
  },
  cartBadgeText: { fontSize: 10, fontWeight: "800", color: colors.white },

  // Cream sheet with the item details
  sheet: {
    backgroundColor: colors.cream,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    marginTop: -28,
    padding: 20,
    minHeight: 420,
  },
  nameRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  name: { flex: 1, fontSize: 24, fontWeight: "800", color: colors.maroon, paddingRight: 8 },
  popularBadge: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 14,
    backgroundColor: "#FFF0E0",
  },
  popularText: { fontSize: 12, fontWeight: "700", color: colors.orangeDark, marginLeft: 4 },

  price: { fontSize: 22, fontWeight: "800", color: colors.orangeDark, marginTop: 6 },
  stockPill: {
    alignSelf: "flex-start",
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 14,
    marginTop: 12,
  },
  stockText: { fontSize: 13, fontWeight: "700" },
  description: { fontSize: 14, lineHeight: 21, color: colors.text, marginTop: 14 },
  card: {
    backgroundColor: colors.white,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: 16,
    paddingVertical: 4,
    marginTop: 20,
  },
  infoRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingVertical: 13,
  },
  infoLabel: { fontSize: 14, color: colors.muted },
  infoValue: { fontSize: 14, fontWeight: "700", color: colors.text, flexShrink: 1, textAlign: "right" },
  divider: { height: 1, backgroundColor: colors.border },

  // Bottom bar
  bottomBar: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 16,
    paddingTop: 12,
    backgroundColor: colors.cream,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  stepper: {
    flexDirection: "row",
    alignItems: "center",
    marginRight: 12,
  },
  stepButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: colors.maroon,
    alignItems: "center",
    justifyContent: "center",
  },
  stepButtonOff: { backgroundColor: colors.muted, opacity: 0.5 },
  qtyText: {
    minWidth: 38,
    textAlign: "center",
    fontSize: 18,
    fontWeight: "800",
    color: colors.maroon,
  },
  addWrap: { flex: 1 },
  addButton: {
    minHeight: 52,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 12,
    backgroundColor: colors.orangeDark,
    borderRadius: radius.md,
  },
  addButtonDone: { backgroundColor: "#1B7A3A" },
  addButtonOff: { backgroundColor: colors.muted, opacity: 0.6 },
  addText: { flexShrink: 1, fontSize: 16, fontWeight: "800", color: colors.white, marginLeft: 8 },
});