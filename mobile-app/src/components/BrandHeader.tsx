import { View, Text, Image, Pressable, StyleSheet } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { colors } from "../constants/theme";

type Props = { title: string; subtitle: string; onLogout: () => void };

// Header of the Staff and Admin home screens: logo, app name, greeting and orange decoration
export default function BrandHeader({ title, subtitle, onLogout }: Props) {
  const insets = useSafeAreaInsets();

  return (
    <View style={[styles.header, { paddingTop: insets.top + 6 }]}>
      {/* Soft orange circles in the background */}
      <View style={styles.circleBig} pointerEvents="none" />
      <View style={styles.circleSmall} pointerEvents="none" />

      <View style={styles.brandRow}>
        <Image
          source={require("../../assets/images/cr-logo-splash.png")}
          style={styles.logo}
          resizeMode="contain"
        />
        <Text style={styles.brand}>
          Canteen<Text style={styles.rush}>Rush</Text>
        </Text>
        <Pressable onPress={onLogout} hitSlop={10} style={styles.logout}>
          <Ionicons name="log-out-outline" size={24} color={colors.white} />
        </Pressable>
      </View>

      <Text style={styles.hello} numberOfLines={1}>{title}</Text>
      <Text style={styles.sub} numberOfLines={1}>{subtitle}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  header: { paddingHorizontal: 20, paddingBottom: 14, overflow: "hidden" },
  circleBig: {
    position: "absolute",
    right: -50,
    top: -60,
    width: 160,
    height: 160,
    borderRadius: 80,
    backgroundColor: colors.orange,
    opacity: 0.22,
  },
  circleSmall: {
    position: "absolute",
    right: 90,
    bottom: -45,
    width: 90,
    height: 90,
    borderRadius: 45,
    backgroundColor: colors.orangeLight,
    opacity: 0.16,
  },
  brandRow: { flexDirection: "row", alignItems: "center" },
  logo: { width: 44, height: 40, marginRight: 8, marginVertical: -6 },
  brand: { flex: 1, fontSize: 18, fontWeight: "800", color: colors.white },
  rush: { color: colors.orange },
  logout: { padding: 4 },
  hello: { fontSize: 20, fontWeight: "800", color: colors.white, marginTop: 8 },
  sub: { fontSize: 13, color: colors.cream, marginTop: 1 },
});