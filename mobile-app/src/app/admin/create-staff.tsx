import { useState } from "react";
import { useRouter } from "expo-router";
import FormScreen, { FormButton, FormMessage, FormNote } from "../../components/FormScreen";
import AnimatedField from "../../components/AnimatedField";
import { postAuth } from "../../config";
import { useAuth } from "../../data/authStore";
import {
  CONTACT_HINT,
  CONTACT_REGEX,
  NAME_HINT,
  NAME_REGEX,
  PASSWORD_HINT,
  PASSWORD_REGEX,
} from "../../constants/validation";

const STAFF_ID_REGEX = /^STF-\d{3,}$/;
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export default function CreateStaff() {
  const router = useRouter();
  const { token } = useAuth();

  const [staffId, setStaffId] = useState("");
  const [name, setName] = useState("");
  const [idCard, setIdCard] = useState("");
  const [contact, setContact] = useState("");
  const [email, setEmail] = useState("");
  const [address, setAddress] = useState("");
  const [password, setPassword] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [message, setMessage] = useState("");
  const [ok, setOk] = useState(false);
  const [loading, setLoading] = useState(false);

  const save = async () => {
    if (loading || !token) return;

    const cleanId = staffId.trim().toUpperCase();
    const cardDigits = idCard.replace(/-/g, "").trim();

    const next: Record<string, string> = {};
    if (!STAFF_ID_REGEX.test(cleanId)) next.staffId = "Use the format STF-482 (STF, a dash and at least 3 digits).";
    if (!NAME_REGEX.test(name.trim())) next.name = NAME_HINT;
    if (!/^\d{13}$/.test(cardDigits)) next.idCardNumber = "ID card number must have 13 digits.";
    if (!CONTACT_REGEX.test(contact)) next.contact = CONTACT_HINT;
    if (!EMAIL_REGEX.test(email.trim())) next.email = "Enter a valid email.";
    if (address.trim().length < 5) next.address = "Enter the address.";
    if (!PASSWORD_REGEX.test(password)) next.password = PASSWORD_HINT;
    setErrors(next);
    setMessage("");
    if (Object.keys(next).length > 0) return;

    setLoading(true);
    const result = await postAuth(
      "/auth/staff",
      {
        staffId: cleanId,
        name: name.trim(),
        idCardNumber: cardDigits,
        contact,
        email: email.trim().toLowerCase(),
        address: address.trim(),
        password,
      },
      token
    );
    setLoading(false);

    if (!result.success) {
      // The server shows its message under the wrong field
      if (result.error?.details?.length) {
        const serverErrors: Record<string, string> = {};
        result.error.details.forEach((detail) => {
          serverErrors[detail.field] = detail.message;
        });
        setErrors(serverErrors);
      }
      setOk(false);
      setMessage(result.error?.message ?? "Could not create the account.");
      return;
    }

    setOk(true);
    setMessage(`Account created. Give the staff ID ${cleanId} and the password to ${name.trim()}.`);
    setStaffId("");
    setName("");
    setIdCard("");
    setContact("");
    setEmail("");
    setAddress("");
    setPassword("");
    setErrors({});
  };

  return (
    <FormScreen title="Add Staff">
      <FormNote text="You choose the staff ID and the first password, and give both to the staff member." />

      <AnimatedField
        index={0}
        icon="id-card-outline"
        placeholder="Staff ID (e.g. STF-482)"
        value={staffId}
        onChangeText={setStaffId}
        autoCapitalize="characters"
        maxLength={12}
        error={errors.staffId}
      />
      <AnimatedField
        index={1}
        icon="person-outline"
        placeholder="Full Name"
        value={name}
        onChangeText={setName}
        autoCapitalize="words"
        error={errors.name}
      />
      <AnimatedField
        index={2}
        icon="card-outline"
        placeholder="ID card number (13 digits)"
        value={idCard}
        onChangeText={(text) => setIdCard(text.replace(/[^\d-]/g, ""))}
        keyboardType="number-pad"
        maxLength={15}
        error={errors.idCardNumber}
      />
      <AnimatedField
        index={3}
        icon="call-outline"
        placeholder="Contact (03XXXXXXXXX)"
        value={contact}
        onChangeText={(text) => setContact(text.replace(/\D/g, ""))}
        keyboardType="phone-pad"
        maxLength={11}
        error={errors.contact}
      />
      <AnimatedField
        index={4}
        icon="mail-outline"
        placeholder="Email"
        value={email}
        onChangeText={setEmail}
        keyboardType="email-address"
        error={errors.email}
      />
      <AnimatedField
        index={5}
        icon="home-outline"
        placeholder="Address"
        value={address}
        onChangeText={setAddress}
        autoCapitalize="sentences"
        error={errors.address}
      />
      <AnimatedField
        index={6}
        icon="lock-closed-outline"
        placeholder="First password"
        value={password}
        onChangeText={setPassword}
        isPassword
        returnKeyType="done"
        onSubmitEditing={save}
        error={errors.password}
      />

      <FormMessage text={message} ok={ok} />
      <FormButton label="Create Account" onPress={save} loading={loading} />
      {ok && <FormButton label="Back to Staff list" onPress={() => router.back()} variant="outline" />}
    </FormScreen>
  );
}