import type { ReactNode } from "react";
import { View, Text, Image, Pressable, StyleSheet } from "react-native";
import { useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { colors } from "../constants/theme";
import { useAuth } from "../data/authStore";

type Props = {
  title: string;
  children?: ReactNode; // optional extra content under the title (e.g. a search box)
};

// Maroon header with a back arrow and a title. Used on every screen except Home.
// Staff and Admin screens also show the small CanteenRush logo.
export default function ScreenHeader({ title, children }: Props) {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { user } = useAuth();
  const branded = user?.role === "staff" || user?.role === "admin";

  // Go to the previous screen; if there is none, go to the home of this role
  const goBack = () => {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace(user?.role === "staff" ? "/staff" : user?.role === "admin" ? ("/admin/dashboard" as any) : "/home");
    }
  };

  return (
    <View style={[styles.header, { paddingTop: insets.top + (branded ? 6 : 12) }, branded && styles.headerSlim]}>
      <View style={styles.row}>
        <Pressable onPress={goBack} hitSlop={12} style={styles.backButton}>
          <Ionicons name="arrow-back" size={26} color={colors.white} />
        </Pressable>
        <Text style={styles.title}>{title}</Text>
        {branded && (
          <Image
            source={require("../../assets/images/cr-logo-splash.png")}
            style={styles.logo}
            resizeMode="contain"
          />
        )}
      </View>

      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  header: { paddingHorizontal: 20, paddingBottom: 16 },
  headerSlim: { paddingBottom: 10 },
  row: { flexDirection: "row", alignItems: "center" },
  backButton: { marginRight: 14 },
  title: { flex: 1, fontSize: 22, fontWeight: "800", color: colors.white },
  logo: { width: 44, height: 40, marginVertical: -6 },
});