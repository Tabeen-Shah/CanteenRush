import { useEffect, useState } from "react";
import { Text, StyleSheet } from "react-native";
import FormScreen, { FormButton, FormMessage, FormNote } from "../components/FormScreen";
import AnimatedField from "../components/AnimatedField";
import { colors } from "../constants/theme";
import { getJson, sendAuth } from "../config";
import { useAuth } from "../data/authStore";
import { CONTACT_HINT, CONTACT_REGEX, NAME_HINT, NAME_REGEX } from "../constants/validation";

export default function EditProfile() {
  const { token, user, updateUser } = useAuth();

  const [name, setName] = useState(user?.name ?? "");
  const [contact, setContact] = useState(user?.contact ?? "");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [message, setMessage] = useState("");
  const [ok, setOk] = useState(false);
  const [loading, setLoading] = useState(false);

  // Fill the form with the saved details (the contact number is not kept in the login)
  useEffect(() => {
    if (!token) return;
    getJson("/auth/me", token).then((result) => {
      if (result.success && result.data) {
        setName(result.data.user.name ?? "");
        setContact(result.data.user.contact ?? "");
      }
    });
  }, [token]);

  const save = async () => {
    if (loading || !token) return;

    const next: Record<string, string> = {};
    if (!NAME_REGEX.test(name.trim())) next.name = NAME_HINT;
    if (!CONTACT_REGEX.test(contact)) next.contact = CONTACT_HINT;
    setErrors(next);
    setMessage("");
    if (Object.keys(next).length > 0) return;

    setLoading(true);
    const result = await sendAuth("PATCH", "/auth/me", { name: name.trim(), contact }, token);
    setLoading(false);

    if (!result.success || !result.data) {
      const detail = result.error?.details?.[0];
      if (detail) setErrors({ [detail.field]: detail.message });
      setOk(false);
      setMessage(result.error?.message ?? "Could not save.");
      return;
    }

    updateUser({ name: result.data.user.name, contact: result.data.user.contact });
    setOk(true);
    setMessage("Profile updated.");
  };

  return (
    <FormScreen title="Edit Profile">
      <FormNote text="You can change your name and contact number. The Student ID and the email cannot be changed." />

      <Text style={styles.fixed}>Student ID: {user?.studentId ?? "-"}</Text>
      <Text style={styles.fixed}>Email: {user?.email ?? "-"}</Text>

      <AnimatedField
        index={0}
        icon="person-outline"
        placeholder="Full Name"
        value={name}
        onChangeText={setName}
        autoCapitalize="words"
        returnKeyType="next"
        error={errors.name}
      />
      <AnimatedField
        index={1}
        icon="call-outline"
        placeholder="Contact (03XXXXXXXXX)"
        value={contact}
        onChangeText={(text) => setContact(text.replace(/\D/g, ""))}
        keyboardType="phone-pad"
        maxLength={11}
        returnKeyType="done"
        onSubmitEditing={save}
        error={errors.contact}
      />

      <FormMessage text={message} ok={ok} />
      <FormButton label="Save Changes" onPress={save} loading={loading} />
    </FormScreen>
  );
}

const styles = StyleSheet.create({
  fixed: { fontSize: 14, fontWeight: "600", color: colors.maroon, marginBottom: 6 },
});