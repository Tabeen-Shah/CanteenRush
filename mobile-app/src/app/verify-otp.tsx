import { useEffect, useState } from "react";
import { Pressable, Text, StyleSheet } from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import FormScreen, { FormButton, FormMessage, FormNote } from "../components/FormScreen";
import AnimatedField from "../components/AnimatedField";
import { colors } from "../constants/theme";
import { postJson } from "../config";

const RESEND_SECONDS = 60; // same waiting time as the server

// Step 2 of 3: enter the 6-digit code
export default function VerifyOtp() {
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id?: string }>();

  const [otp, setOtp] = useState("");
  const [error, setError] = useState("");
  const [info, setInfo] = useState("");
  const [loading, setLoading] = useState(false);
  const [wait, setWait] = useState(RESEND_SECONDS); // seconds until "Send again" works

  useEffect(() => {
    if (wait <= 0) return;
    const timer = setTimeout(() => setWait((seconds) => seconds - 1), 1000);
    return () => clearTimeout(timer);
  }, [wait]);

  const submit = async () => {
    if (loading) return;
    if (!/^\d{6}$/.test(otp)) {
      setError("Enter the 6-digit code.");
      return;
    }
    setError("");
    setInfo("");
    setLoading(true);
    const result = await postJson("/auth/verify-otp", { id, otp });
    setLoading(false);

    if (!result.success || !result.data) {
      setError(result.error?.message ?? "Something went wrong.");
      return;
    }
    router.replace({ pathname: "/reset-password", params: { resetToken: result.data.resetToken } } as any);
  };

  const resend = async () => {
    if (wait > 0 || !id) return;
    setError("");
    await postJson("/auth/forgot-password", { id });
    setInfo("If the ID is registered, a new code was sent.");
    setWait(RESEND_SECONDS);
  };

  return (
    <FormScreen title="Enter Code">
      <FormNote text={`We sent a 6-digit code to the email of ${id ?? "your account"}. It is valid for 10 minutes.`} />

      <AnimatedField
        index={0}
        icon="keypad-outline"
        placeholder="6-digit code"
        value={otp}
        onChangeText={(text) => setOtp(text.replace(/\D/g, "").slice(0, 6))}
        keyboardType="number-pad"
        maxLength={6}
        returnKeyType="done"
        onSubmitEditing={submit}
      />

      <FormMessage text={error} />
      <FormMessage text={info} ok />
      <FormButton label="Verify Code" onPress={submit} loading={loading} />

      <Pressable onPress={resend} disabled={wait > 0} style={styles.resend}>
        <Text style={[styles.resendText, wait > 0 && { color: colors.muted }]}>
          {wait > 0 ? `Send again in ${wait}s` : "Send the code again"}
        </Text>
      </Pressable>
    </FormScreen>
  );
}

const styles = StyleSheet.create({
  resend: { alignSelf: "center", marginTop: 16, padding: 6 },
  resendText: { fontSize: 14, fontWeight: "700", color: colors.orangeDark },
});