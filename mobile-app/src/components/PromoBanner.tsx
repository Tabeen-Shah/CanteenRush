import { View, Text, Image, StyleSheet, type ImageSourcePropType } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { colors, radius } from "../constants/theme";

type Props = {
  title: string;
  subtitle: string;
  image?: ImageSourcePropType; // promo photo, added later
};

// Orange hero banner for canteen deals and promotions
export default function PromoBanner({ title, subtitle, image }: Props) {
  return (
    <View style={styles.banner}>
      <View style={styles.textBox}>
        <Text style={styles.title}>{title}</Text>
        <Text style={styles.subtitle}>{subtitle}</Text>
      </View>

      {image ? (
        <Image source={image} style={styles.image} resizeMode="contain" />
      ) : (
        <Ionicons name="fast-food" size={80} color="rgba(255,255,255,0.85)" />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  banner: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: colors.orange,
    borderRadius: radius.lg,
    paddingHorizontal: 20,
    paddingVertical: 18,
    minHeight: 130,
  },
  textBox: { flex: 1, paddingRight: 10 },
  title: { fontSize: 24, fontWeight: "800", color: colors.white },
  subtitle: { fontSize: 13, color: colors.white, marginTop: 6 },
  image: { width: 120, height: 100 },
});