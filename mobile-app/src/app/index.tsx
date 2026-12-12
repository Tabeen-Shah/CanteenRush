import { useEffect } from "react";
import { View, Image, StyleSheet } from "react-native";
import { useRouter } from "expo-router";
import { colors } from "../constants/theme";

export default function Splash() {
  const router = useRouter();

  useEffect(() => {
    // Show the splash for 2 seconds, then go to the login screen
    const timer = setTimeout(() => {
      router.replace("/login");
    }, 5000);

    // Cleanup: cancel the timer if the screen closes earlier
    return () => clearTimeout(timer);
  }, []);

  return (
    <View style={styles.container}>
      <Image
        source={require("../../assets/images/cr-logo-splash.png")}
        style={styles.logo}
        resizeMode="contain"
      />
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
