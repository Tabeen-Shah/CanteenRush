import type { ReactNode } from "react";
import { View, Text, Pressable, ScrollView, ActivityIndicator, StyleSheet } from "react-native";
import { colors, radius } from "../constants/theme";
import ScreenHeader from "./ScreenHeader";

// Shared layout of every simple form screen: maroon header, cream body, centered content
export default function FormScreen({ title, children }: { title: string; children: ReactNode }) {
  return (
    <View style={styles.screen}>
      <ScreenHeader title={title} />
      <View style={styles.body}>
        <ScrollView
          contentContainerStyle={styles.content}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <View style={styles.inner}>{children}</View>
        </ScrollView>
      </View>
    </View>
  );
}

// Small grey explanation text
export function FormNote({ text }: { text: string }) {
  return <Text style={styles.note}>{text}</Text>;
}

// Red (error) or green (ok) message. Shows nothing when the text is empty.
export function FormMessage({ text, ok = false }: { text: string; ok?: boolean }) {
  if (!text) return null;
  return <Text style={[styles.message, { color: ok ? "#1B7A3A" : colors.error }]}>{text}</Text>;
}

type ButtonProps = {
  label: string;
  onPress: () => void;
  loading?: boolean;
  variant?: "solid" | "outline";
};

export function FormButton({ label, onPress, loading = false, variant = "solid" }: ButtonProps) {
  const solid = variant === "solid";
  return (
    <Pressable
      style={[styles.button, solid ? styles.solid : styles.outline, loading && { opacity: 0.6 }]}
      onPress={onPress}
      disabled={loading}
    >
      {loading ? (
        <ActivityIndicator color={solid ? colors.white : colors.maroon} />
      ) : (
        <Text style={[styles.buttonText, { color: solid ? colors.white : colors.maroon }]}>{label}</Text>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.maroon },
  body: {
    flex: 1,
    backgroundColor: colors.cream,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
  },
  content: { padding: 20, paddingTop: 24, paddingBottom: 32, alignItems: "center" },
  inner: { width: "100%", maxWidth: 440 },

  note: { fontSize: 13, lineHeight: 19, color: colors.muted, marginBottom: 16 },
  message: { fontSize: 13, fontWeight: "600", marginBottom: 10, marginLeft: 2 },

  button: {
    minHeight: 50,
    borderRadius: radius.md,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 14,
    marginTop: 6,
  },
  solid: { backgroundColor: colors.maroon },
  outline: { borderWidth: 1, borderColor: colors.maroon },
  buttonText: { fontSize: 16, fontWeight: "700" },
});