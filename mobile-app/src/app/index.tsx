import { useEffect, useState } from "react";
import { View, Image, StyleSheet } from "react-native";
import { useRouter } from "expo-router";
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withTiming,
} from "react-native-reanimated";
import { colors } from "../constants/theme";
import { useAuth, homeFor } from "../data/authStore";

// The phone's own splash shows the logo smaller (200). We start from that size and grow softly to 260,
// so there is no sudden jump between the two screens.
const START_SCALE = 200 / 260;
const SHOW_MS = 5000;
const FADE_OUT_MS = 450;

export default function Splash() {
  const router = useRouter();
  const { user, ready } = useAuth();
  const [timeUp, setTimeUp] = useState(false);
  const scale = useSharedValue(START_SCALE);
  const screenOpacity = useSharedValue(1);

  useEffect(() => {
    // The logo grows gently (timing only, no bounce)
    scale.value = withTiming(1, { duration: 900, easing: Easing.out(Easing.cubic) });

    // Soft fade just before leaving
    screenOpacity.value = withDelay(
      SHOW_MS - FADE_OUT_MS,
      withTiming(0, { duration: FADE_OUT_MS, easing: Easing.out(Easing.quad) })
    );

    const timer = setTimeout(() => setTimeUp(true), SHOW_MS);
    return () => clearTimeout(timer);
  }, []);

  // After the splash: a remembered login goes straight to its home screen, everybody else to the login
  useEffect(() => {
    if (!timeUp || !ready) return;
    router.replace((user ? homeFor(user.role) : "/login") as any);
  }, [timeUp, ready, user]);

  const logoStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
    opacity: screenOpacity.value,
  }));

  return (
    <View style={styles.container}>
      <Animated.View style={logoStyle}>
        <Image
          source={require("../../assets/images/cr-logo-splash.png")}
          style={styles.logo}
          resizeMode="contain"
        />
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.maroon,
    alignItems: "center",
    justifyContent: "center",
  },
  logo: { width: 260, height: 260 },
});
