import { useEffect, useRef } from "react";
import { View, Text, Pressable, ScrollView, StyleSheet, Alert, Animated, Platform } from "react-native";
import { useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { colors, radius } from "../../constants/theme";
import { useAuth } from "../../data/authStore";

// route = null means "not built yet"
const TILES = [
  { title: "Orders", note: "Incoming orders queue", icon: "receipt-outline", route: "/staff/orders" },
  { title: "Manage Menu", note: "Add, edit, refill stock", icon: "restaurant-outline", route: "/staff/menu" },
  { title: "Manual Billing", note: "Bill walk-in customers", icon: "calculator-outline", route: null },
  { title: "7-Day Report", note: "Sales of the last week", icon: "bar-chart-outline", route: null },
] as const;

export default function StaffHome() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { user, signOut } = useAuth();

  // One animated value per tile: tiles fade in and slide up one after another
  const anims = useRef(TILES.map(() => new Animated.Value(0))).current;
  useEffect(() => {
    Animated.stagger(
      90,
      anims.map((a) =>
        Animated.timing(a, { toValue: 1, duration: 350, useNativeDriver: Platform.OS !== "web" })
      )
    ).start();
  }, [anims]);

  const logout = () => {
    signOut();
    router.replace("/login");
  };

  return (
    <View style={styles.screen}>
      <View style={[styles.header, { paddingTop: insets.top + 16 }]}>
        <View>
          <Text style={styles.hello}>Hello, {user?.name ?? "Staff"}</Text>
          <Text style={styles.sub}>What would you like to do?</Text>
        </View>
        <Pressable onPress={logout} hitSlop={10}>
          <Ionicons name="log-out-outline" size={28} color={colors.white} />
        </Pressable>
      </View>

      {/* overflow hidden keeps the scrolling content inside the rounded corners */}
      <View style={styles.body}>
        <ScrollView contentContainerStyle={styles.content}>
          <View style={styles.grid}>
            {TILES.map((tile, index) => (
              <Animated.View
                key={tile.title}
                style={[
                  styles.tileWrap,
                  {
                    opacity: anims[index],
                    transform: [{ translateY: anims[index].interpolate({ inputRange: [0, 1], outputRange: [24, 0] }) }],
                  },
                ]}
              >
                <Pressable
                  onPress={() =>
                    tile.route
                      ? router.push(tile.route as any)
                      : Alert.alert("Coming soon", "This screen is not built yet.")
                  }
                  // hovered works on the laptop browser, pressed works on the phone
                  style={(state: any) => [
                    styles.tile,
                    (state.pressed || state.hovered) && styles.tileActive,
                    state.pressed && { transform: [{ scale: 0.97 }] },
                  ]}
                >
                  <View style={styles.iconCircle}>
                    <Ionicons name={tile.icon} size={30} color={colors.cream} />
                  </View>
                  <Text style={styles.tileTitle}>{tile.title}</Text>
                  <Text style={styles.tileNote}>{tile.route ? tile.note : "Coming soon"}</Text>
                </Pressable>
              </Animated.View>
            ))}
          </View>
        </ScrollView>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.maroon },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 20,
    paddingBottom: 22,
  },
  hello: { fontSize: 22, fontWeight: "800", color: colors.white },
  sub: { fontSize: 14, color: colors.cream, marginTop: 2 },

  body: {
    flex: 1,
    backgroundColor: colors.cream,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    overflow: "hidden",
  },
  content: { padding: 20, width: "100%", maxWidth: 640, alignSelf: "center" },
  grid: { flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", rowGap: 14 },
  tileWrap: { width: "48%" },
  tile: {
    backgroundColor: colors.white,
    borderRadius: radius.lg,
    borderWidth: 2,
    borderColor: colors.border,
    alignItems: "center",
    paddingVertical: 22,
    paddingHorizontal: 10,
    gap: 6,
  },
  // maroon border when hovered (laptop) or pressed (phone)
  tileActive: { borderColor: colors.maroon },
  iconCircle: {
    width: 62,
    height: 62,
    borderRadius: 31,
    backgroundColor: colors.maroon,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 4,
  },
  tileTitle: { fontSize: 16, fontWeight: "800", color: colors.maroon, textAlign: "center" },
  tileNote: { fontSize: 12, color: colors.muted, textAlign: "center" },
});