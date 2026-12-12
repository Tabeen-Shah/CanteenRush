import { View, Text, Image, StyleSheet, type ImageSourcePropType } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { colors, radius } from "../constants/theme";

type Props = {
  title: string;
  subtitle: string;
  image?: ImageSourcePropType; // the picture the staff added
};

// Banner of the Home slider: a full-width photo (with a small strip of text), or an orange banner
export default function PromoBanner({ title, subtitle, image }: Props) {
  if (image) {
    return (
      <View style={styles.photoBanner}>
        <Image source={image} style={styles.photo} resizeMode="cover" />
        {title || subtitle ? (
          <View style={styles.strip}>
            {title ? <Text style={styles.stripTitle} numberOfLines={1}>{title}</Text> : null}
            {subtitle ? <Text style={styles.stripSub} numberOfLines={1}>{subtitle}</Text> : null}
          </View>
        ) : null}
      </View>
    );
  }

  return (
    <View style={styles.banner}>
      <View style={styles.textBox}>
        <Text style={styles.title}>{title}</Text>
        {subtitle ? <Text style={styles.subtitle}>{subtitle}</Text> : null}
      </View>
      <Ionicons name="fast-food" size={80} color="rgba(255,255,255,0.85)" />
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
    height: 150,
  },
  textBox: { flex: 1, paddingRight: 10 },
  title: { fontSize: 24, fontWeight: "800", color: colors.white },
  subtitle: { fontSize: 13, color: colors.white, marginTop: 6 },

  photoBanner: { height: 150, borderRadius: radius.lg, overflow: "hidden", backgroundColor: colors.cream },
  photo: { width: "100%", height: "100%" },
  strip: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    paddingHorizontal: 14,
    paddingVertical: 8,
    backgroundColor: "rgba(79,6,14,0.72)",
  },
  stripTitle: { fontSize: 16, fontWeight: "800", color: colors.white },
  stripSub: { fontSize: 12, color: colors.cream, marginTop: 1 },
});