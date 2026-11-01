import { View, Text, StyleSheet } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { colors } from "../constants/theme";
import ScreenHeader from "./ScreenHeader";

type Props = {
  title: string;
  icon: keyof typeof Ionicons.glyphMap;
};

// Temporary screen for tabs that are not built yet
export default function PlaceholderScreen({ title, icon }: Props) {
  return (
    <View style={styles.screen}>
      <ScreenHeader title={title} />

      <View style={styles.body}>
        <Ionicons name={icon} size={56} color={colors.maroon} />
        <Text style={styles.title}>{title}</Text>
        <Text style={styles.subtitle}>Coming soon</Text>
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
    alignItems: "center",
    justifyContent: "center",
  },
  title: { fontSize: 22, fontWeight: "800", color: colors.maroon, marginTop: 12 },
  subtitle: { fontSize: 14, color: colors.muted, marginTop: 4 },
});