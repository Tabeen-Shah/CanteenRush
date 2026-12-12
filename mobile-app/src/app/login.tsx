import { useEffect, useRef, useState, type ComponentRef } from "react";

import {
  View,
  Text,
  TextInput,
  Pressable,
  StyleSheet,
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

const WAVES_HEIGHT = 90;

// The first screen of each role
const homeFor = (role: string) =>
  role === "staff" ? "/staff" : role === "admin" ? "/admin/dashboard" : "/home";

export default function Login() {
  const router = useRouter();
  const { signIn, user, ready } = useAuth();

  // Space taken by the status bar at the top of the screen
  const insets = useSafeAreaInsets();

  // Login form states
  const [id, setId] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false); // true while we wait for the server
  const [error, setError] = useState(""); // shown in red above the button (works on phone and browser)

  // True while the on-screen keyboard is open
  const [keyboardOpen, setKeyboardOpen] = useState(false);

  // References for the password field and the scroll view
  const passwordRef = useRef<TextInput>(null);
  const scrollRef = useRef<ComponentRef<typeof ScrollView>>(null);

  // Track the keyboard so the waves can hide while the user is typing
  useEffect(() => {
    const showListener = Keyboard.addListener("keyboardDidShow", () => setKeyboardOpen(true));
    const hideListener = Keyboard.addListener("keyboardDidHide", () => setKeyboardOpen(false));

    return () => {
      showListener.remove();
      hideListener.remove();
    };
  }, []);

  // Once somebody is logged in (a fresh login, or a login remembered by the browser),
  // send him to the first screen of his role
  useEffect(() => {
    if (ready && user) router.replace(homeFor(user.role) as any);
  }, [ready, user]);

  // Scroll to the bottom so the lower fields stay visible above the keyboard
  const scrollToBottom = () => {
    setTimeout(() => {
      scrollRef.current?.scrollToEnd({ animated: true });
    }, 250);
  };

  // Check the form, then ask the backend to log the user in
  const handleLogin = async () => {
    if (loading) return; // ignore double taps

    if (!id.trim() || !password) {
      setError("Please enter your ID and password.");
      return;
    }

    setError("");
    Keyboard.dismiss();
    setLoading(true);

    const result = await postJson("/auth/login", { id: id.trim(), password });

    setLoading(false);

    if (!result.success || !result.data) {
      setError(result.error?.message ?? "Something went wrong.");
      return;
    }

    // Remember the token and the user; the effect above opens the right screen
    signIn(result.data.token, result.data.user);
  };

  const screen = (
    // paddingTop keeps the scrolling content below the status bar
    <View style={[styles.container, { paddingTop: insets.top }]}>
      {/* Bottom orange decorative waves (hidden while typing) */}
      {!keyboardOpen && (
        <Svg
          style={styles.waves}
          width="100%"
          height={WAVES_HEIGHT}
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

      {/* Scrollable login content. Its bottom edge stops above the waves, so nothing overlaps them. */}
      <ScrollView
        ref={scrollRef}
        style={[styles.scroll, !keyboardOpen && { marginBottom: WAVES_HEIGHT }]}
        contentContainerStyle={styles.content}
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
            onSubmitEditing={() => (passwordRef.current as any)?.focus()}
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
            <Pressable onPress={() => router.push("/forgot-password" as any)} hitSlop={8} style={styles.forgotWrap}>
            <Text style={styles.forgotText}>Forgot password?</Text>
          </Pressable>
          {/* Error message (instead of an alert, because alerts do not work in the browser) */}
          {error ? <Text style={styles.error}>{error}</Text> : null}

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
  );

  return (
    <KeyboardAvoidingView
      style={styles.screen}
      behavior={Platform.OS === "ios" ? "padding" : "height"}
    >
      {/* On the phone, tapping an empty area closes the keyboard.
          In the browser this wrapper blocks the clicks on the input boxes, so it is skipped there. */}
      {Platform.OS === "web" ? (
        screen
      ) : (
        <TouchableWithoutFeedback onPress={Keyboard.dismiss}>{screen}</TouchableWithoutFeedback>
      )}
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
    paddingVertical: 20,
  },

  // Wrapper for all form elements (it does not stretch across a wide laptop screen)
  form: {
    width: "100%",
    maxWidth: 420,
    alignItems: "center",
  },

  // Bottom decorative waves
  waves: {
    position: "absolute",
    bottom: 0,
    left: 0,
    right: 0,
    width: "100%",
    height: WAVES_HEIGHT,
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

  // Red error text above the login button
  error: {
    width: "100%",
    fontSize: 13,
    fontWeight: "600",
    color: colors.red,
    marginBottom: 8,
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
    forgotWrap: { width: "100%", alignItems: "flex-end", marginTop: -4, marginBottom: 10 },
  forgotText: { fontSize: 13, fontWeight: "700", color: colors.orangeDark },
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