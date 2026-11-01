import { useEffect, useRef, useState } from "react";

import {
  View,
  Text,
  TextInput,
  Pressable,
  StyleSheet,
  Alert,
  ScrollView,
  KeyboardAvoidingView,
  Keyboard,
  TouchableWithoutFeedback,
  Platform,
  Image,
} from "react-native";

import { Stack, useRouter } from "expo-router";
import Svg, { Path } from "react-native-svg";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { colors, radius } from "../constants/theme";
import AnimatedField from "../components/AnimatedField";
import { postJson } from "../config";

// Validation patterns, kept together so they are easy to change later
const NAME_REGEX = /^[A-Za-z][A-Za-z .'-]{2,}$/;
// Student ID: 2-digit year, 2-3 letter degree code, 3-digit roll number (e.g. 24-ST-061)
const STUDENT_ID_REGEX = /^\d{2}-[A-Z]{2,3}-\d{3}$/;
// Basic email format: something@something.something
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
// Pakistani mobile number: 03XXXXXXXXX (11 digits)
const CONTACT_REGEX = /^03\d{9}$/;
// At least 8 characters, with at least one letter and one number
const PASSWORD_REGEX = /^(?=.*[A-Za-z])(?=.*\d).{8,}$/;

export default function Signup() {
  const router = useRouter();

  // Space taken by the status bar at the top of the screen
  const insets = useSafeAreaInsets();

  // Signup form states
  const [name, setName] = useState("");
  const [studentId, setStudentId] = useState("");
  const [email, setEmail] = useState("");
  const [contact, setContact] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(false); // true while we wait for the server

  // True while the on-screen keyboard is open
  const [keyboardOpen, setKeyboardOpen] = useState(false);

  // References used to move from one field to the next
  const idRef = useRef<TextInput>(null);
  const emailRef = useRef<TextInput>(null);
  const contactRef = useRef<TextInput>(null);
  const passwordRef = useRef<TextInput>(null);
  const confirmRef = useRef<TextInput>(null);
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

  // Check the form on the phone first, then send it to the backend
  const handleSignup = async () => {
    if (loading) return; // ignore double taps

    // Clean the values before checking them
    const cleanName = name.trim();
    const cleanId = studentId.trim().toUpperCase();
    const cleanEmail = email.trim().toLowerCase();

    const newErrors: Record<string, string> = {};
    if (!NAME_REGEX.test(cleanName)) newErrors.name = "Enter your full name (letters only).";
    if (!STUDENT_ID_REGEX.test(cleanId)) newErrors.studentId = "Use the format 24-ST-061.";
    if (!EMAIL_REGEX.test(cleanEmail)) newErrors.email = "Enter a valid email, e.g. name@gmail.com.";
    if (!CONTACT_REGEX.test(contact)) newErrors.contact = "Enter an 11-digit number starting with 03.";
    if (!PASSWORD_REGEX.test(password)) newErrors.password = "At least 8 characters, with a letter and a number.";
    if (confirm !== password) newErrors.confirm = "Passwords do not match.";

    setErrors(newErrors);
    if (Object.keys(newErrors).length > 0) return; // stop if anything is invalid

    Keyboard.dismiss();
    setLoading(true);

    const result = await postJson("/auth/register/student", {
      name: cleanName,
      studentId: cleanId,
      email: cleanEmail,
      contact,
      password,
    });

    setLoading(false);

    if (!result.success) {
      const error = result.error;

      // The server found a wrong field: show its message under that field
      if (error?.details?.length) {
        const serverErrors: Record<string, string> = {};
        error.details.forEach((detail) => {
          serverErrors[detail.field] = detail.message;
        });
        setErrors(serverErrors);
        return;
      }

      // ID or email is already registered
      if (error?.code === "DUPLICATE") {
        setErrors({ studentId: "This ID or email is already registered." });
        return;
      }

      // Any other problem (for example no connection)
      Alert.alert("Signup failed", error?.message ?? "Something went wrong.");
      return;
    }

    // Account created: go to the login screen
    Alert.alert("Account created", "You can log in now.", [
      { text: "OK", onPress: () => router.replace("/login") },
    ]);
  };

  return (
    <KeyboardAvoidingView
      style={styles.screen}
      behavior={Platform.OS === "ios" ? "padding" : "height"}
    >
      {/* Hide the default navigation header of this screen */}
      <Stack.Screen options={{ headerShown: false, animation: "slide_from_right" }} />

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

          {/* Scrollable signup content */}
          <ScrollView
            ref={scrollRef}
            style={styles.scroll}
            contentContainerStyle={[
              styles.content,
              { paddingBottom: keyboardOpen ? 16 : 100 }, // leave room for the waves
            ]}
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode={Platform.OS === "ios" ? "interactive" : "on-drag"}
            showsVerticalScrollIndicator={false}
          >
            <View style={styles.form}>

              {/* App logo */}
              <Image
                source={require("../../assets/images/cr-logo-white.png")}
                style={styles.logo}
                resizeMode="contain"
              />

              {/* Heading */}
              <Text style={styles.heading}>Create Account</Text>
              <Text style={styles.subheading}>Join CanteenRush today</Text>

              <AnimatedField
                index={0}
                icon="person-outline"
                placeholder="Full Name"
                value={name}
                onChangeText={setName}
                autoCapitalize="words"
                returnKeyType="next"
                submitBehavior="submit"
                onSubmitEditing={() => idRef.current?.focus()}
                error={errors.name}
              />

              <AnimatedField
                index={1}
                inputRef={idRef}
                icon="school-outline"
                placeholder="ID (e.g. 24-ST-061)"
                value={studentId}
                onChangeText={setStudentId}
                autoCapitalize="characters"
                maxLength={12}
                returnKeyType="next"
                submitBehavior="submit"
                onSubmitEditing={() => emailRef.current?.focus()}
                error={errors.studentId}
              />

              <AnimatedField
                index={2}
                inputRef={emailRef}
                icon="mail-outline"
                placeholder="Email"
                value={email}
                onChangeText={setEmail}
                keyboardType="email-address"
                returnKeyType="next"
                submitBehavior="submit"
                onSubmitEditing={() => contactRef.current?.focus()}
                error={errors.email}
              />

              <AnimatedField
                index={3}
                inputRef={contactRef}
                icon="call-outline"
                placeholder="Contact (03XXXXXXXXX)"
                value={contact}
                onChangeText={(text) => setContact(text.replace(/\D/g, ""))} // keep digits only
                keyboardType="phone-pad"
                maxLength={11}
                onFocus={scrollToBottom}
                error={errors.contact}
              />

              <AnimatedField
                index={4}
                inputRef={passwordRef}
                icon="lock-closed-outline"
                placeholder="Password"
                value={password}
                onChangeText={setPassword}
                isPassword
                returnKeyType="next"
                submitBehavior="submit"
                onFocus={scrollToBottom}
                onSubmitEditing={() => confirmRef.current?.focus()}
                error={errors.password}
              />

              <AnimatedField
                index={5}
                inputRef={confirmRef}
                icon="lock-closed-outline"
                placeholder="Confirm Password"
                value={confirm}
                onChangeText={setConfirm}
                isPassword
                returnKeyType="done"
                onFocus={scrollToBottom}
                onSubmitEditing={handleSignup}
                error={errors.confirm}
              />

              {/* Sign up button (greyed out while waiting for the server) */}
              <Pressable
                style={[styles.button, loading && styles.buttonLoading]}
                onPress={handleSignup}
                disabled={loading}
              >
                <Text style={styles.buttonText}>{loading ? "Creating account..." : "Sign Up"}</Text>
              </Pressable>

              {/* Link back to the login screen */}
              <View style={styles.footerRow}>
                <Text style={styles.footerText}>Already have an account? </Text>
                <Pressable onPress={() => router.replace("/login")} hitSlop={8}>
                  <Text style={styles.footerLink}>Login</Text>
                </Pressable>
              </View>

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

  // Form is centered vertically; it scrolls only when the screen is too short
  content: {
    flexGrow: 1,
    justifyContent: "center",
    alignItems: "center",
    paddingHorizontal: 24,
    paddingTop: 8,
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

  // App logo (a little smaller than the login page logo)
  logo: {
    width: 195,
    height: 140,
    marginBottom: 6,
  },

  // Heading and subtitle
  heading: {
    width: "100%",
    fontSize: 26,
    fontWeight: "800",
    color: colors.maroon,
    textAlign: "left",
  },

  subheading: {
    width: "100%",
    fontSize: 14,
    color: colors.muted,
    marginTop: 4,
    marginBottom: 16,
    textAlign: "left",
  },

  // Main sign up button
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

  // "Already have an account? Login" line
  footerRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    marginTop: 16,
  },

  footerText: {
    fontSize: 14,
    color: colors.muted,
  },

  footerLink: {
    fontSize: 14,
    fontWeight: "700",
    color: colors.orangeDark,
  },
});