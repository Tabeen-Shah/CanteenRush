import { useEffect, useRef, useState } from "react";
import { View, Text, Image, Pressable, StyleSheet } from "react-native";
import { useRouter } from "expo-router";
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withSequence,
  withSpring,
  withTiming,
} from "react-native-reanimated";
import { Ionicons } from "@expo/vector-icons";
import { colors, radius } from "../constants/theme";
import { useCart } from "../data/cartStore";
import type { MenuItem } from "../data/menuData";

type Props = {
  item: MenuItem;
  layout?: "row" | "tile"; // row = menu list, tile = small card for Popular Items
  onAdd?: (item: MenuItem) => void; // optional extra action after the item is added
};

export default function MenuItemCard({ item, layout = "row", onAdd }: Props) {
  const router = useRouter();
  const { addItem, lines } = useCart();

  // How many pieces of this item are already in the cart
  const inCart = lines.find((line) => line.item.id === item.id)?.quantity ?? 0;

  const outOfStock = item.stock <= 0;
  const atLimit = inCart >= item.stock; // the student already added all the stock
  const isTile = layout === "tile";

  // Low stock is shown in orange so the student notices it
  const stockText = outOfStock ? "Out of Stock" : `${item.stock} left`;
  const stockColor = outOfStock || item.stock <= 5 ? colors.orangeDark : colors.muted;

  // ----- Add animation -----
  const [justAdded, setJustAdded] = useState(false); // shows a check mark for a moment
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const pop = useSharedValue(1); // button size
  const floatY = useSharedValue(0); // "+1" label height
  const floatOpacity = useSharedValue(0); // "+1" label visibility

  // Stop the timer if the card disappears
  useEffect(() => {
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, []);

  const buttonStyle = useAnimatedStyle(() => ({ transform: [{ scale: pop.value }] }));
  const floatStyle = useAnimatedStyle(() => ({
    opacity: floatOpacity.value,
    transform: [{ translateY: floatY.value }],
  }));

  const handleAdd = () => {
    addItem(item); // put one piece in the cart
    onAdd?.(item);

    // Button: shrink a little, then spring back
    pop.value = withSequence(withTiming(0.8, { duration: 80 }), withSpring(1, { damping: 10, stiffness: 220 }));

    // "+1": appears, floats up and fades out
    floatY.value = 0;
    floatOpacity.value = 1;
    floatY.value = withTiming(-30, { duration: 650 });
    floatOpacity.value = withDelay(300, withTiming(0, { duration: 350 }));

    // Show a check mark instead of "+" for a short time
    setJustAdded(true);
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => setJustAdded(false), 800);
  };

  // Tapping the card opens the detail screen of this item
  const openDetail = () => {
    router.push({ pathname: "/item-detail", params: { id: item.id } } as any);
  };

  // Real photo if we have one, otherwise a simple placeholder icon
  const picture = item.image ? (
    <Image source={item.image} style={styles.picture} resizeMode="cover" />
  ) : (
    <View style={[styles.picture, styles.placeholder]}>
      <Ionicons name="fast-food-outline" size={isTile ? 36 : 28} color={colors.maroon} />
    </View>
  );

  const disabled = outOfStock || atLimit;

  const addButton = (
    <View>
      {/* Floating "+1" */}
      <Animated.View pointerEvents="none" style={[styles.floatLabel, floatStyle]}>
        <Text style={styles.floatText}>+1</Text>
      </Animated.View>

      <Animated.View style={buttonStyle}>
        <Pressable
          onPress={handleAdd}
          disabled={disabled}
          hitSlop={8}
          style={[
            styles.addButton,
            justAdded && styles.addButtonDone,
            disabled && !justAdded && styles.addButtonDisabled,
          ]}
        >
          <Ionicons name={justAdded ? "checkmark" : "add"} size={20} color={colors.white} />
        </Pressable>

        {/* Small badge: how many of this item are in the cart */}
        {inCart > 0 && (
          <View style={styles.badge}>
            <Text style={styles.badgeText}>{inCart}</Text>
          </View>
        )}
      </Animated.View>
    </View>
  );

  return (
    <Pressable
      onPress={openDetail}
      style={[styles.card, isTile ? styles.tile : styles.row, outOfStock && styles.dimmed]}
    >
      <View style={isTile ? styles.tilePicture : styles.rowPicture}>{picture}</View>

      <View style={styles.info}>
        <Text style={styles.name} numberOfLines={1}>
          {item.name}
        </Text>
        <Text style={styles.price}>Rs. {item.price}</Text>
        <Text style={[styles.stock, { color: stockColor }]}>{stockText}</Text>
      </View>

      <View style={isTile ? styles.tileButton : undefined}>{addButton}</View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.white,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 10,
    // Soft maroon shadow: the card looks lifted from the page
    shadowColor: "#4F060E",
    shadowOpacity: 0.22,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 6 },
    elevation: 6,
  },
  dimmed: { opacity: 0.55 },

  // Layout 1: horizontal row for the menu list
  row: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 12,
  },
  rowPicture: { width: 72, height: 72, marginRight: 12 },

  // Layout 2: small vertical card for Popular Items
  tile: { width: 160, marginRight: 12 },
  tilePicture: { width: "100%", height: 100, marginBottom: 8 },
  tileButton: { position: "absolute", right: 10, bottom: 10 },

  picture: { width: "100%", height: "100%", borderRadius: radius.md },
  placeholder: {
    backgroundColor: colors.cream,
    alignItems: "center",
    justifyContent: "center",
  },

  info: { flex: 1 },
  name: { fontSize: 15, fontWeight: "700", color: colors.text },
  price: { fontSize: 14, fontWeight: "600", color: colors.maroon, marginTop: 2 },
  stock: { fontSize: 12, marginTop: 2 },

  addButton: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: colors.maroon,
    alignItems: "center",
    justifyContent: "center",
  },
  addButtonDone: { backgroundColor: colors.orange },
  addButtonDisabled: { backgroundColor: colors.muted },

  // Cart count badge on the top-right of the button
  badge: {
    position: "absolute",
    top: -7,
    right: -7,
    minWidth: 18,
    height: 18,
    borderRadius: 9,
    paddingHorizontal: 4,
    backgroundColor: colors.orange,
    borderWidth: 1.5,
    borderColor: colors.white,
    alignItems: "center",
    justifyContent: "center",
  },
  badgeText: { fontSize: 10, fontWeight: "800", color: colors.white },

  // "+1" label that floats above the button
  floatLabel: {
    position: "absolute",
    top: -6,
    left: -4,
    right: -4,
    alignItems: "center",
  },
  floatText: { fontSize: 15, fontWeight: "900", color: colors.orangeDark },
});