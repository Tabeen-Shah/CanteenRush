import type { ReactNode } from "react";
import { View, Text, Pressable, StyleSheet } from "react-native";
import { useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { colors } from "../constants/theme";

type Props = {
  title: string;
  children?: ReactNode; // optional extra content under the title (e.g. a search box)
};

// Maroon header with a back arrow and a title. Used on every screen except Home.
export default function ScreenHeader({ title, children }: Props) {
  const router = useRouter();
  const insets = useSafeAreaInsets();

  // Go to the previous screen; if there is none, go to Home
  const goBack = () => {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace("/home");
    }
  };

  return (
    <View style={[styles.header, { paddingTop: insets.top + 12 }]}>
      <View style={styles.row}>
        <Pressable onPress={goBack} hitSlop={12} style={styles.backButton}>
          <Ionicons name="arrow-back" size={26} color={colors.white} />
        </Pressable>
        <Text style={styles.title}>{title}</Text>
      </View>

      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  header: { paddingHorizontal: 20, paddingBottom: 16 },
  row: { flexDirection: "row", alignItems: "center" },
  backButton: { marginRight: 14 },
  title: { fontSize: 22, fontWeight: "800", color: colors.white },
});