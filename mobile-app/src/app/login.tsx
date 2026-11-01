import { useEffect, useRef, useState } from "react";

import {
  View,
  Text,
  TextInput,
  Pressable,
  StyleSheet,
  Alert,
  Image,
  ScrollView,
  KeyboardAvoidingView,
  Keyboard,
  TouchableWithoutFeedback,
  Platform,
} from "react-native";

import { useRouter } from "expo-router";
import Svg, { Path } from "react-native-svg";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { colors, radius } from "../constants/theme";
import AnimatedField from "../components/AnimatedField";
import { postJson } from "../config";
import { useAuth } from "../data/authStore";

export default function Login() {
  const router = useRouter();
  const { signIn } = useAuth();

  // Space taken by the status bar at the top of the screen
  const insets = useSafeAreaInsets();

  // Login form states
  const [id, setId] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false); // true while we wait for the server

  // True while the on-screen keyboard is open
  const [keyboardOpen, setKeyboardOpen] = useState(false);

  // References for the password field and the scroll view
  const passwordRef = useRef<TextInput>(null);
  const scrollRef = useRef<ScrollView>(null);

  // Track the keyboard so the waves can hide while the user is typing
  useEffect(() => {
    const showListener = Keyboard.addListener("keyboardDidShow", () => setKeyboardOpen(true));
    const hideListener = Keyboard.addListener("keyboardDidHide", () => setKeyboardOpen(false));

    return () => {
      showListener.remove();
      hideListener.remove();
    };
  }, []);

  // Scroll to the bottom so the lower fields stay visible above the keyboard
  const scrollToBottom = () => {
    setTimeout(() => {
      scrollRef.current?.scrollToEnd({ animated: true });
    }, 250);
  };

  // Check the form, then ask the backend to log the student in
  const handleLogin = async () => {
    if (loading) return; // ignore double taps

    if (!id.trim() || !password) {
      Alert.alert("Missing details", "Please enter your ID and password.");
      return;
    }

    Keyboard.dismiss();
    setLoading(true);

    const result = await postJson("/auth/login", { id: id.trim(), password });

    setLoading(false);

    if (!result.success || !result.data) {
      Alert.alert("Login failed", result.error?.message ?? "Something went wrong.");
      return;
    }

    // Remember the token and the student's name, then open Home
    signIn(result.data.token, result.data.user);
    // Send each role to its own first screen
        const role = result.data.user.role;
        if (role === "staff") router.replace("/staff");
        else if (role === "admin") router.replace("/admin/dashboard");
       else router.replace("/home");
  };

  return (
    <KeyboardAvoidingView
      style={styles.screen}
      behavior={Platform.OS === "ios" ? "padding" : "height"}
    >
      <TouchableWithoutFeedback onPress={Keyboard.dismiss}>
        {/* paddingTop keeps the scrolling content below the status bar */}
        <View style={[styles.container, { paddingTop: insets.top }]}>

          {/* Bottom orange decorative waves (hidden while typing) */}
          {!keyboardOpen && (
            <Svg
              style={styles.waves}
              width="100%"
              height="90"
              viewBox="0 0 400 90"
              preserveAspectRatio="none"
              pointerEvents="none"
            >
              <Path
                d="M0 35 C80 5 145 20 220 38 S340 48 400 25 L400 90 L0 90 Z"
                fill={colors.orangeLight}
                opacity={0.5}
              />
              <Path
                d="M0 48 C80 25 155 48 230 48 S340 35 400 45 L400 90 L0 90 Z"
                fill={colors.orange}
                opacity={0.8}
              />
              <Path
                d="M0 62 C90 48 160 68 240 60 S350 55 400 62 L400 90 L0 90 Z"
                fill={colors.orangeDark}
              />
            </Svg>
          )}

          {/* Scrollable login content */}
          <ScrollView
            ref={scrollRef}
            style={styles.scroll}
            contentContainerStyle={[
              styles.content,
              { paddingBottom: keyboardOpen ? 16 : 110 }, // leave room for the waves
            ]}
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode={Platform.OS === "ios" ? "interactive" : "on-drag"}
            showsVerticalScrollIndicator={false}
          >
            <View style={styles.form}>

              {/* App logo (no animation) */}
              <Image
                source={require("../../assets/images/cr-logo-white.png")}
                style={styles.logo}
                resizeMode="contain"
              />

              {/* Heading */}
              <Text style={styles.heading}>Welcome Back!</Text>
              <Text style={styles.subheading}>Log in to continue</Text>

              {/* Login ID input */}
              <AnimatedField
                index={0}
                icon="person-outline"
                placeholder="Login ID"
                value={id}
                onChangeText={setId}
                autoCapitalize="characters"
                returnKeyType="next"
                submitBehavior="submit"
                onSubmitEditing={() => passwordRef.current?.focus()}
              />

              {/* Password input (the eye toggle is built into AnimatedField) */}
              <AnimatedField
                index={1}
                inputRef={passwordRef}
                icon="lock-closed-outline"
                placeholder="Password"
                value={password}
                onChangeText={setPassword}
                isPassword
                returnKeyType="done"
                onFocus={scrollToBottom}
                onSubmitEditing={handleLogin}
              />

              {/* Login button (greyed out while waiting for the server) */}
              <Pressable
                style={[styles.button, loading && styles.buttonLoading]}
                onPress={handleLogin}
                disabled={loading}
              >
                <Text style={styles.buttonText}>{loading ? "Logging in..." : "Login"}</Text>
              </Pressable>

              {/* OR divider */}
              <View style={styles.dividerRow}>
                <View style={styles.dividerLine} />
                <Text style={styles.orText}>OR</Text>
                <View style={styles.dividerLine} />
              </View>

              {/* Go to the signup screen */}
              <Pressable style={styles.borderButton} onPress={() => router.push("/signup")}>
                <Text style={styles.borderButtonText}>Create New Account</Text>
              </Pressable>

            </View>
          </ScrollView>
        </View>
      </TouchableWithoutFeedback>
    </KeyboardAvoidingView>
  );
}

// Screen styles
const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.cream,
  },

  container: {
    flex: 1,
    backgroundColor: colors.cream,
  },

  scroll: {
    flex: 1,
    zIndex: 1,
  },

  content: {
    flexGrow: 1,
    justifyContent: "center",
    alignItems: "center",
    paddingHorizontal: 24,
    paddingTop: 28,
  },

  // Wrapper for all form elements
  form: {
    width: "100%",
    alignItems: "center",
  },

  // Bottom decorative waves
  waves: {
    position: "absolute",
    bottom: 0,
    left: 0,
    right: 0,
    width: "100%",
    height: 90,
  },

  // App logo
  logo: {
    width: 250,
    height: 180,
    marginBottom: 8,
  },

  // Heading and subtitle
  heading: {
    width: "100%",
    fontSize: 25,
    fontWeight: "800",
    color: colors.maroon,
    textAlign: "left",
  },

  subheading: {
    width: "100%",
    fontSize: 14,
    color: colors.muted,
    marginTop: 5,
    marginBottom: 24,
    textAlign: "left",
  },

  // Main login button
  button: {
    width: "100%",
    minHeight: 50,
    backgroundColor: colors.maroon,
    borderRadius: radius.md,
    paddingHorizontal: 14,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 6,
  },
  buttonLoading: { opacity: 0.6 },

  buttonText: {
    fontSize: 16,
    fontWeight: "700",
    color: colors.white,
  },

  // OR divider
  dividerRow: {
    width: "100%",
    flexDirection: "row",
    alignItems: "center",
    marginVertical: 16,
  },

  dividerLine: {
    flex: 1,
    height: 1,
    backgroundColor: colors.border,
  },

  orText: {
    marginHorizontal: 12,
    fontSize: 12,
    fontWeight: "600",
    color: colors.muted,
  },

  // Create account button
  borderButton: {
    width: "100%",
    minHeight: 50,
    borderWidth: 1,
    borderColor: colors.maroon,
    borderRadius: radius.md,
    paddingHorizontal: 14,
    alignItems: "center",
    justifyContent: "center",
  },

  borderButtonText: {
    fontSize: 16,
    fontWeight: "700",
    color: colors.maroon,
  },
});