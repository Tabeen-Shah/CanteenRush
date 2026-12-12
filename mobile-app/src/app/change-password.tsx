import { useState } from "react";
import FormScreen, { FormButton, FormMessage, FormNote } from "../components/FormScreen";
import AnimatedField from "../components/AnimatedField";
import { postAuth } from "../config";
import { useAuth } from "../data/authStore";
import { PASSWORD_HINT, PASSWORD_REGEX } from "../constants/validation";

export default function ChangePassword() {
  const { token } = useAuth();

  const [oldPassword, setOldPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [message, setMessage] = useState("");
  const [ok, setOk] = useState(false);
  const [loading, setLoading] = useState(false);

  const save = async () => {
    if (loading || !token) return;

    const next: Record<string, string> = {};
    if (!oldPassword) next.oldPassword = "Enter your old password.";
    if (!PASSWORD_REGEX.test(newPassword)) next.newPassword = PASSWORD_HINT;
    if (confirm !== newPassword) next.confirm = "Passwords do not match.";
    setErrors(next);
    setMessage("");
    if (Object.keys(next).length > 0) return;

    setLoading(true);
    const result = await postAuth("/auth/change-password", { oldPassword, newPassword }, token);
    setLoading(false);

    if (!result.success) {
      const detail = result.error?.details?.[0];
      if (detail) setErrors({ [detail.field]: detail.message });
      setOk(false);
      setMessage(result.error?.message ?? "Could not change the password.");
      return;
    }

    setOldPassword("");
    setNewPassword("");
    setConfirm("");
    setOk(true);
    setMessage("Password changed.");
  };

  return (
    <FormScreen title="Change Password">
      <FormNote text="Enter your old password first, then choose a new one." />

      <AnimatedField
        index={0}
        icon="lock-closed-outline"
        placeholder="Old password"
        value={oldPassword}
        onChangeText={setOldPassword}
        isPassword
        returnKeyType="next"
        error={errors.oldPassword}
      />
      <AnimatedField
        index={1}
        icon="lock-open-outline"
        placeholder="New password"
        value={newPassword}
        onChangeText={setNewPassword}
        isPassword
        returnKeyType="next"
        error={errors.newPassword}
      />
      <AnimatedField
        index={2}
        icon="lock-open-outline"
        placeholder="Confirm new password"
        value={confirm}
        onChangeText={setConfirm}
        isPassword
        returnKeyType="done"
        onSubmitEditing={save}
        error={errors.confirm}
      />

      <FormMessage text={message} ok={ok} />
      <FormButton label="Change Password" onPress={save} loading={loading} />
    </FormScreen>
  );
}