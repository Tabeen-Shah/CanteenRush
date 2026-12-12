import { useState } from "react";
import { useLocalSearchParams, useRouter } from "expo-router";
import FormScreen, { FormButton, FormMessage, FormNote } from "../components/FormScreen";
import AnimatedField from "../components/AnimatedField";
import { postJson } from "../config";
import { PASSWORD_HINT, PASSWORD_REGEX } from "../constants/validation";

// Step 3 of 3: choose the new password
export default function ResetPassword() {
  const router = useRouter();
  const { resetToken } = useLocalSearchParams<{ resetToken?: string }>();

  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [message, setMessage] = useState("");
  const [expired, setExpired] = useState(false); // the reset session ended: start again
  const [done, setDone] = useState(false);
  const [loading, setLoading] = useState(false);

  const submit = async () => {
    if (loading) return;

    const next: Record<string, string> = {};
    if (!PASSWORD_REGEX.test(password)) next.password = PASSWORD_HINT;
    if (confirm !== password) next.confirm = "Passwords do not match.";
    setErrors(next);
    if (Object.keys(next).length > 0) return;

    setMessage("");
    setLoading(true);
    const result = await postJson("/auth/reset-password", { resetToken, password });
    setLoading(false);

    if (!result.success) {
      setMessage(result.error?.message ?? "Something went wrong.");
      if (result.error?.code === "INVALID_TOKEN") setExpired(true);
      return;
    }
    setDone(true);
  };

  if (done) {
    return (
      <FormScreen title="New Password">
        <FormMessage text="Password changed. You can log in now." ok />
        <FormButton label="Go to Login" onPress={() => router.replace("/login")} />
      </FormScreen>
    );
  }

  return (
    <FormScreen title="New Password">
      <FormNote text="Choose a new password. Use at least 8 characters, with a letter and a number." />

      <AnimatedField
        index={0}
        icon="lock-closed-outline"
        placeholder="New password"
        value={password}
        onChangeText={setPassword}
        isPassword
        returnKeyType="next"
        error={errors.password}
      />
      <AnimatedField
        index={1}
        icon="lock-closed-outline"
        placeholder="Confirm new password"
        value={confirm}
        onChangeText={setConfirm}
        isPassword
        returnKeyType="done"
        onSubmitEditing={submit}
        error={errors.confirm}
      />

      <FormMessage text={message} />
      {expired ? (
        <FormButton label="Start again" onPress={() => router.replace("/forgot-password" as any)} />
      ) : (
        <FormButton label="Change Password" onPress={submit} loading={loading} />
      )}
    </FormScreen>
  );
}