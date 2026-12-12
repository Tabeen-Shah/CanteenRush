import { useState } from "react";
import { useRouter } from "expo-router";
import FormScreen, { FormButton, FormMessage, FormNote } from "../components/FormScreen";
import AnimatedField from "../components/AnimatedField";
import { postJson } from "../config";

// Step 1 of 3: enter the Student ID
export default function ForgotPassword() {
  const router = useRouter();
  const [id, setId] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const submit = async () => {
    if (loading) return;
    if (!id.trim()) {
      setError("Enter your Student ID.");
      return;
    }
    setError("");
    setLoading(true);
    const result = await postJson("/auth/forgot-password", { id: id.trim() });
    setLoading(false);

    if (!result.success) {
      setError(result.error?.message ?? "Something went wrong.");
      return;
    }
    // The server answers the same for every ID, so we always go to the next step
    router.push({ pathname: "/verify-otp", params: { id: id.trim().toUpperCase() } } as any);
  };

  return (
    <FormScreen title="Forgot Password">
      <FormNote text="Enter your Student ID. If it is registered, we send a 6-digit code to your email." />

      <AnimatedField
        index={0}
        icon="school-outline"
        placeholder="Student ID (e.g. 24-ST-061)"
        value={id}
        onChangeText={setId}
        autoCapitalize="characters"
        maxLength={12}
        returnKeyType="done"
        onSubmitEditing={submit}
      />

      <FormMessage text={error} />
      <FormButton label="Send Code" onPress={submit} loading={loading} />
    </FormScreen>
  );
}