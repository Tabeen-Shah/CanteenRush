import { useEffect, useState } from "react";
import { Modal, Platform, View, Text, Image, Pressable, ScrollView, StyleSheet, useWindowDimensions } from "react-native";
import Animated, { Easing, FadeInDown, useAnimatedStyle, useSharedValue, withTiming } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { BlurView } from "expo-blur";
import Constants from "expo-constants";
import { colors } from "../constants/theme";

// A centered, floating card in a Modal. The screen behind it is darkened (and blurred on iOS and the web).
// Only gentle timing animations are used (no springs).
const CARD_BG = colors.maroon; // the same maroon as the logo picture, so the logo blends in
const CARD_EDGE = "#9B3A48"; // lighter edge, so the card looks lifted
const PILL_BG = "#4A0710";
const PEACH = "#FFF1E3";
const PEACH_DARK = "#FFD9B8";
const LINE = "#F0CBAE";

type Props = {
  visible: boolean;
  onClose: () => void;
};

export default function AboutPanel({ visible, onClose }: Props) {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const cardWidth = Math.min(380, width - 28);

  const progress = useSharedValue(0);
  // Stay mounted while the card fades out, so the closing animation can be seen
  const [mounted, setMounted] = useState(visible);

  useEffect(() => {
    if (visible) {
      setMounted(true);
      progress.value = withTiming(1, { duration: 300, easing: Easing.out(Easing.cubic) });
      return;
    }
    progress.value = withTiming(0, { duration: 220, easing: Easing.in(Easing.cubic) });
    const timer = setTimeout(() => setMounted(false), 240);
    return () => clearTimeout(timer);
  }, [visible]);

  const backdropStyle = useAnimatedStyle(() => ({ opacity: progress.value }));
  const cardStyle = useAnimatedStyle(() => ({
    opacity: progress.value,
    transform: [{ scale: 0.94 + 0.06 * progress.value }, { translateY: (1 - progress.value) * 18 }],
  }));

  const version = Constants.expoConfig?.version ?? "1.0.0";

  const openHelp = () => {
    onClose();
    router.push("/help" as any);
  };

  return (
    <Modal visible={mounted} transparent animationType="none" statusBarTranslucent navigationBarTranslucent onRequestClose={onClose}>
    <View style={styles.overlay}>
      {/* Blurred, darkened background; tapping it closes the card */}
      <Animated.View style={[StyleSheet.absoluteFill, backdropStyle]}>
        {/* Android cannot blur the screen behind a Modal, so it only gets the dark layer */}
        {Platform.OS !== "android" && <BlurView intensity={55} tint="dark" style={StyleSheet.absoluteFill} />}
        <View style={[styles.scrim, Platform.OS === "android" && styles.scrimAndroid]} />
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />
      </Animated.View>

      <View style={[styles.center, { paddingTop: insets.top + 10, paddingBottom: insets.bottom + 10 }]} pointerEvents="box-none">
        <Animated.View style={[styles.card, { width: cardWidth, maxHeight: height * 0.86 }, cardStyle]}>
          {/* Header */}
          <View style={styles.header}>
            <Image
              source={require("../../assets/images/cr-logo-splash.png")}
              style={styles.headerLogo}
              resizeMode="contain"
            />
            <View style={{ flex: 1 }}>
              <Text style={styles.title}>About</Text>
              <Text style={styles.subtitle}>CanteenRush</Text>
              <View style={styles.titleLine} />
            </View>
            <Pressable hitSlop={10} onPress={onClose} style={styles.closeButton}>
              <Ionicons name="close" size={22} color={colors.white} />
            </Pressable>
          </View>

          <ScrollView
            style={{ flexGrow: 0 }}
            contentContainerStyle={styles.bodyContent}
            showsVerticalScrollIndicator={false}
          >
            {/* About the app */}
            <Animated.View entering={FadeInDown.delay(100).duration(380)} style={styles.card2}>
              <Pill icon="information" label="About the App" />
              <View style={styles.appRow}>
                <View style={styles.illustration}>
                  <Ionicons name="phone-portrait" size={44} color={colors.maroon} />
                  <View style={styles.illustrationBadge}>
                    <Ionicons name="restaurant" size={13} color={colors.white} />
                  </View>
                </View>
                <Text style={styles.paragraph}>Order from your phone, pay online and collect when it is ready.</Text>
              </View>
              <View style={styles.separator} />
              <View style={styles.factsRow}>
                <Fact icon="calendar-outline" text="Built in December 2026" />
                <View style={styles.factDivider} />
                <Fact icon="phone-portrait-outline" text={`Version ${version}`} />
              </View>
            </Animated.View>

            {/* About the developer */}
            <Animated.View entering={FadeInDown.delay(200).duration(380)} style={styles.card2}>
              <Pill icon="code-slash" label="About the Developer" />
              <View style={styles.devRow}>
                <View style={styles.avatarRing}>
                  <View style={styles.avatar}>
                    <Text style={styles.avatarText}>TS</Text>
                  </View>
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.devName}>Tabeen Shah</Text>
                  <View style={styles.rollChip}>
                    <Text style={styles.rollText}>24-ST-061</Text>
                  </View>
                </View>
              </View>
              <View style={styles.deptRow}>
                <Ionicons name="laptop-outline" size={17} color={colors.maroon} />
                <Text style={styles.deptText}>Software Engineering Technology</Text>
              </View>
            </Animated.View>

            {/* University and department */}
            <Animated.View entering={FadeInDown.delay(300).duration(380)} style={[styles.card2, styles.logosCard]}>
              <Ionicons name="sparkles" size={16} color={colors.orange} style={styles.sparkLeft} />
              <View style={styles.logoItem}>
                <Image source={require("../../assets/images/ptut-logo.png")} style={styles.ptut} resizeMode="contain" />
                <Text style={styles.logoName}>PTUT</Text>
              </View>
              <View style={styles.logoDivider} />
              <View style={styles.logoItem}>
                <Image source={require("../../assets/images/astc-icon.png")} style={styles.astc} resizeMode="contain" />
                <Text style={styles.logoName}>ASTC</Text>
              </View>
              <Ionicons name="sparkles" size={16} color={colors.orange} style={styles.sparkRight} />
            </Animated.View>

            <Animated.View entering={FadeInDown.delay(400).duration(380)}>
              <Pressable style={styles.helpButton} onPress={openHelp}>
                <View style={styles.helpIcon}>
                  <Ionicons name="help" size={16} color={colors.white} />
                </View>
                <Text style={styles.helpText}>Help & Support</Text>
                <Ionicons name="chevron-forward" size={20} color={colors.white} />
              </Pressable>
            </Animated.View>
          </ScrollView>
        </Animated.View>
      </View>
    </View>
    </Modal>
  );
}

function Pill({ icon, label }: { icon: keyof typeof Ionicons.glyphMap; label: string }) {
  return (
    <View style={styles.pill}>
      <View style={styles.pillIcon}>
        <Ionicons name={icon} size={13} color={colors.white} />
      </View>
      <Text style={styles.pillText}>{label}</Text>
    </View>
  );
}

function Fact({ icon, text }: { icon: keyof typeof Ionicons.glyphMap; text: string }) {
  return (
    <View style={styles.fact}>
      <Ionicons name={icon} size={20} color={colors.maroon} />
      <Text style={styles.factText}>{text}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  overlay: { flex: 1 },
  scrim: { ...StyleSheet.absoluteFillObject, backgroundColor: "rgba(30,0,5,0.45)" },
  scrimAndroid: { backgroundColor: "rgba(25,0,4,0.72)" },
  center: { flex: 1, alignItems: "center", justifyContent: "center", paddingHorizontal: 14 },

  card: {
    backgroundColor: CARD_BG,
    borderRadius: 30,
    borderWidth: 1.5,
    borderColor: CARD_EDGE,
    overflow: "hidden",
    shadowColor: colors.orange,
    shadowOpacity: 0.3,
    shadowRadius: 24,
    shadowOffset: { width: 0, height: 8 },
    elevation: 24,
  },

  header: { flexDirection: "row", alignItems: "center", paddingHorizontal: 16, paddingTop: 16, paddingBottom: 6 },
  headerLogo: { width: 62, height: 58, marginRight: 8 },
  title: { fontSize: 26, fontWeight: "800", color: colors.white },
  subtitle: { fontSize: 20, fontWeight: "800", color: colors.orange },
  titleLine: { width: 70, height: 3, borderRadius: 2, backgroundColor: colors.orange, marginTop: 2 },
  closeButton: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: "rgba(255,255,255,0.16)",
    alignItems: "center",
    justifyContent: "center",
  },

  bodyContent: { padding: 14, paddingTop: 8 },

  card2: {
    backgroundColor: PEACH,
    borderRadius: 22,
    padding: 14,
    marginBottom: 12,
  },

  pill: {
    alignSelf: "flex-start",
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: PILL_BG,
    borderRadius: 16,
    paddingVertical: 4,
    paddingLeft: 5,
    paddingRight: 12,
    marginBottom: 10,
  },
  pillIcon: {
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: colors.orange,
    alignItems: "center",
    justifyContent: "center",
    marginRight: 8,
  },
  pillText: { fontSize: 13, fontWeight: "800", color: colors.white },

  appRow: { flexDirection: "row", alignItems: "center" },
  illustration: {
    width: 76,
    height: 76,
    borderRadius: 38,
    backgroundColor: PEACH_DARK,
    alignItems: "center",
    justifyContent: "center",
    marginRight: 14,
  },
  illustrationBadge: {
    position: "absolute",
    right: 2,
    bottom: 4,
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: colors.orange,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 2,
    borderColor: PEACH,
  },
  paragraph: { flex: 1, fontSize: 14, lineHeight: 20, color: colors.text },

  separator: { height: 1, backgroundColor: LINE, marginVertical: 10 },
  factsRow: { flexDirection: "row", alignItems: "center" },
  fact: { flex: 1, flexDirection: "row", alignItems: "center" },
  factText: { flex: 1, marginLeft: 8, fontSize: 13, color: colors.text },
  factDivider: { width: 1, height: 34, backgroundColor: LINE, marginHorizontal: 10 },

  devRow: { flexDirection: "row", alignItems: "center", marginBottom: 8 },
  avatarRing: {
    width: 66,
    height: 66,
    borderRadius: 33,
    borderWidth: 4,
    borderColor: colors.orange,
    alignItems: "center",
    justifyContent: "center",
    marginRight: 14,
  },
  avatar: {
    width: 54,
    height: 54,
    borderRadius: 27,
    backgroundColor: colors.maroon,
    alignItems: "center",
    justifyContent: "center",
  },
  avatarText: { fontSize: 20, fontWeight: "800", color: colors.white },
  devName: { fontSize: 22, fontWeight: "800", color: colors.maroon },
  rollChip: {
    alignSelf: "flex-start",
    backgroundColor: PEACH_DARK,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 3,
    marginTop: 4,
  },
  rollText: { fontSize: 15, fontWeight: "800", color: colors.orangeDark },
  deptRow: { flexDirection: "row", alignItems: "center" },
  deptText: { flex: 1, marginLeft: 8, fontSize: 14, color: colors.text },

  logosCard: { flexDirection: "row", alignItems: "center", justifyContent: "space-evenly", paddingVertical: 16 },
  logoItem: { alignItems: "center" },
  ptut: { width: 64, height: 64 },
  astc: { width: 86, height: 60 },
  logoName: { marginTop: 6, fontSize: 14, fontWeight: "800", letterSpacing: 1, color: colors.maroon },
  logoDivider: { width: 1, height: 70, backgroundColor: LINE },
  sparkLeft: { position: "absolute", left: 8, top: 8 },
  sparkRight: { position: "absolute", right: 8, bottom: 8 },

  helpButton: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: CARD_BG,
    borderRadius: 28,
    borderWidth: 3,
    borderColor: colors.orange,
    paddingVertical: 12,
    paddingHorizontal: 14,
  },
  helpIcon: {
    width: 26,
    height: 26,
    borderRadius: 13,
    borderWidth: 2,
    borderColor: colors.white,
    alignItems: "center",
    justifyContent: "center",
  },
  helpText: { flex: 1, textAlign: "center", fontSize: 16, fontWeight: "800", color: colors.white },
});
