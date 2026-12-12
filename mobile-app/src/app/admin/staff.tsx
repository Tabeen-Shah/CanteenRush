import { useCallback, useState } from "react";
import {
  View,
  Text,
  Pressable,
  ScrollView,
  Modal,
  TextInput,
  ActivityIndicator,
  StyleSheet,
} from "react-native";
import { useFocusEffect, useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { colors, radius } from "../../constants/theme";
import { getJson, sendAuth } from "../../config";
import { useAuth } from "../../data/authStore";
import { useColumns } from "../../hooks/useColumns";
import { PASSWORD_HINT, PASSWORD_REGEX } from "../../constants/validation";
import ScreenHeader from "../../components/ScreenHeader";

type StaffRow = {
  staffId: string;
  name: string;
  contact: string;
  email: string;
  idCardNumber: string;
  address: string;
  isActive: boolean;
  createdAt?: string;
};

// 1234567890123 -> 12345-6789012-3 (the Pakistani ID card format)
const prettyCard = (digits: string) =>
  digits.length === 13 ? `${digits.slice(0, 5)}-${digits.slice(5, 12)}-${digits.slice(12)}` : digits;

// "12 Dec 2026"
const prettyDate = (iso?: string) =>
  iso ? new Date(iso).toLocaleDateString([], { day: "numeric", month: "short", year: "numeric" }) : "-";

// One row of the details popup
function DetailRow({ icon, label, value }: { icon: keyof typeof Ionicons.glyphMap; label: string; value: string }) {
  return (
    <View style={styles.detailRow}>
      <View style={styles.detailIcon}>
        <Ionicons name={icon} size={18} color={colors.maroon} />
      </View>
      <View style={styles.detailText}>
        <Text style={styles.detailLabel}>{label}</Text>
        <Text style={styles.detailValue} selectable>{value || "-"}</Text>
      </View>
    </View>
  );
}

export default function StaffAccounts() {
  const router = useRouter();
  const { token } = useAuth();
  const { columns } = useColumns();
  const cellWidth = `${100 / columns}%` as `${number}%`;

  const [staff, setStaff] = useState<StaffRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState<{ text: string; ok: boolean } | null>(null);

  const [detailId, setDetailId] = useState<string | null>(null); // staffId whose details are open
  const [resetFor, setResetFor] = useState<StaffRow | null>(null);
  const [newPassword, setNewPassword] = useState("");
  const [resetError, setResetError] = useState("");
  const [saving, setSaving] = useState(false);

  // Always read the member from the list, so the popup shows the latest status after Block/Unblock
  const detail = staff.find((s) => s.staffId === detailId) ?? null;

  const load = useCallback(async () => {
    if (!token) return;
    const result = await getJson("/auth/staff", token);
    setLoading(false);
    if (!result.success || !result.data) {
      setMessage({ text: result.error?.message ?? "Could not load the staff.", ok: false });
      return;
    }
    setStaff(result.data.staff as StaffRow[]);
  }, [token]);

  // Also reloads when we come back from the Create Staff screen
  useFocusEffect(
    useCallback(() => {
      load();
    }, [load])
  );

  const toggleBlock = async (member: StaffRow) => {
    if (!token) return;
    const result = await sendAuth("POST", `/auth/staff/${member.staffId}/active`, { isActive: !member.isActive }, token);
    if (!result.success) {
      setMessage({ text: result.error?.message ?? "Could not change it.", ok: false });
      return;
    }
    setStaff((current) => current.map((s) => (s.staffId === member.staffId ? { ...s, isActive: !member.isActive } : s)));
    setMessage({ text: `${member.name} is ${member.isActive ? "blocked" : "active again"}.`, ok: true });
  };

  const openReset = (member: StaffRow) => {
    setDetailId(null); // close the details popup first
    setResetFor(member);
    setNewPassword("");
    setResetError("");
  };

  const saveReset = async () => {
    if (!resetFor || !token || saving) return;
    if (!PASSWORD_REGEX.test(newPassword)) {
      setResetError(PASSWORD_HINT);
      return;
    }
    setSaving(true);
    const result = await sendAuth("POST", `/auth/staff/${resetFor.staffId}/password`, { password: newPassword }, token);
    setSaving(false);

    if (!result.success) {
      setResetError(result.error?.details?.[0]?.message ?? result.error?.message ?? "Could not change it.");
      return;
    }
    setMessage({ text: `New password set for ${resetFor.name}. Tell it to the staff member.`, ok: true });
    setResetFor(null);
  };

  return (
    <View style={styles.screen}>
      <ScreenHeader title="Staff Accounts" />

      <View style={styles.body}>
        <View style={styles.topBar}>
          <Text style={styles.count}>{staff.length} staff {staff.length === 1 ? "member" : "members"}</Text>
          <Pressable style={styles.addButton} onPress={() => router.push("/admin/create-staff" as any)}>
            <Ionicons name="person-add-outline" size={18} color={colors.white} />
            <Text style={styles.addText}>Add Staff</Text>
          </Pressable>
        </View>

        <ScrollView contentContainerStyle={styles.content}>
          {message && (
            <Text style={[styles.message, { color: message.ok ? colors.maroon : colors.red }]}>{message.text}</Text>
          )}
          {loading && <ActivityIndicator color={colors.maroon} style={{ marginTop: 30 }} />}
          {!loading && staff.length === 0 && <Text style={styles.empty}>No staff yet. Tap "Add Staff".</Text>}

          <View style={styles.grid}>
            {staff.map((member) => (
              <View key={member.staffId} style={{ width: cellWidth, padding: 6 }}>
                <Pressable
                  onPress={() => setDetailId(member.staffId)}
                  style={(state: any) => [
                    styles.card,
                    !member.isActive && styles.cardBlocked,
                    (state.hovered || state.pressed) && styles.cardActive,
                  ]}
                >
                  <View style={styles.cardTop}>
                    <View style={styles.avatar}>
                      <Ionicons name="person" size={22} color={colors.white} />
                    </View>
                    <View style={styles.info}>
                      <Text style={styles.name} numberOfLines={1}>{member.name}</Text>
                      <Text style={styles.staffId}>{member.staffId}</Text>
                    </View>
                    <View style={[styles.pill, { backgroundColor: member.isActive ? "#D8F2E0" : "#F9DEDC" }]}>
                      <Text style={[styles.pillText, { color: member.isActive ? "#1B7A3A" : "#B3261E" }]}>
                        {member.isActive ? "Active" : "Blocked"}
                      </Text>
                    </View>
                  </View>

                  <Text style={styles.line}>{member.contact}</Text>
                  <Text style={styles.line} numberOfLines={1}>{member.email}</Text>
                  <Text style={styles.line}>ID card: *********{member.idCardNumber.slice(-4)}</Text>
                  <Text style={styles.line} numberOfLines={2}>{member.address}</Text>

                  <View style={styles.actions}>
                    <Pressable style={styles.actionButton} onPress={() => openReset(member)}>
                      <Ionicons name="key-outline" size={18} color={colors.maroon} />
                      <Text style={styles.actionText}>Password</Text>
                    </Pressable>
                    <Pressable
                      style={[styles.actionButton, { borderColor: member.isActive ? colors.red : "#1B7A3A" }]}
                      onPress={() => toggleBlock(member)}
                    >
                      <Ionicons
                        name={member.isActive ? "ban-outline" : "checkmark-circle-outline"}
                        size={18}
                        color={member.isActive ? colors.red : "#1B7A3A"}
                      />
                      <Text style={[styles.actionText, { color: member.isActive ? colors.red : "#1B7A3A" }]}>
                        {member.isActive ? "Block" : "Unblock"}
                      </Text>
                    </Pressable>
                  </View>
                </Pressable>
              </View>
            ))}
          </View>
        </ScrollView>
      </View>

      {/* Details popup: everything the Admin typed when creating the account */}
      <Modal visible={!!detail} transparent animationType="fade" onRequestClose={() => setDetailId(null)}>
        <View style={styles.overlay}>
          <View style={styles.detailDialog}>
            <View style={styles.titleBar}>
              <View style={styles.avatarSmall}>
                <Ionicons name="person" size={20} color={colors.maroon} />
              </View>
              <View style={styles.titleText}>
                <Text style={styles.titleName} numberOfLines={1}>{detail?.name}</Text>
                <Text style={styles.titleId}>{detail?.staffId}</Text>
              </View>
              <View style={[styles.pill, { backgroundColor: detail?.isActive ? "#D8F2E0" : "#F9DEDC" }]}>
                <Text style={[styles.pillText, { color: detail?.isActive ? "#1B7A3A" : "#B3261E" }]}>
                  {detail?.isActive ? "Active" : "Blocked"}
                </Text>
              </View>
            </View>

            <ScrollView style={styles.detailScroll} showsVerticalScrollIndicator={false}>
              <DetailRow icon="id-card-outline" label="Staff ID" value={detail?.staffId ?? ""} />
              <DetailRow icon="person-outline" label="Full name" value={detail?.name ?? ""} />
              <DetailRow icon="call-outline" label="Contact" value={detail?.contact ?? ""} />
              <DetailRow icon="mail-outline" label="Email" value={detail?.email ?? ""} />
              <DetailRow icon="card-outline" label="ID card number" value={prettyCard(detail?.idCardNumber ?? "")} />
              <DetailRow icon="home-outline" label="Address" value={detail?.address ?? ""} />
              <DetailRow icon="calendar-outline" label="Account created" value={prettyDate(detail?.createdAt)} />
            </ScrollView>

            <View style={styles.detailActions}>
              <Pressable style={styles.actionButton} onPress={() => detail && openReset(detail)}>
                <Ionicons name="key-outline" size={18} color={colors.maroon} />
                <Text style={styles.actionText}>Password</Text>
              </Pressable>
              <Pressable
                style={[styles.actionButton, { borderColor: detail?.isActive ? colors.red : "#1B7A3A" }]}
                onPress={() => detail && toggleBlock(detail)}
              >
                <Ionicons
                  name={detail?.isActive ? "ban-outline" : "checkmark-circle-outline"}
                  size={18}
                  color={detail?.isActive ? colors.red : "#1B7A3A"}
                />
                <Text style={[styles.actionText, { color: detail?.isActive ? colors.red : "#1B7A3A" }]}>
                  {detail?.isActive ? "Block" : "Unblock"}
                </Text>
              </Pressable>
            </View>
            <Pressable style={styles.closeButton} onPress={() => setDetailId(null)}>
              <Text style={styles.closeText}>Close</Text>
            </Pressable>
          </View>
        </View>
      </Modal>

      {/* Reset password */}
      <Modal visible={!!resetFor} transparent animationType="fade" onRequestClose={() => setResetFor(null)}>
        <View style={styles.overlay}>
          <View style={styles.dialog}>
            <Text style={styles.dialogTitle}>New password for {resetFor?.name}</Text>
            <Text style={styles.dialogText}>Choose a new password and tell it to the staff member.</Text>
            <TextInput
              style={styles.input}
              value={newPassword}
              onChangeText={setNewPassword}
              placeholder="New password"
              placeholderTextColor={colors.muted}
              autoCapitalize="none"
              autoCorrect={false}
            />
            {resetError ? <Text style={styles.error}>{resetError}</Text> : null}
            <View style={styles.dialogRow}>
              <Pressable style={[styles.dialogButton, styles.cancelButton]} onPress={() => setResetFor(null)}>
                <Text style={styles.cancelText}>Cancel</Text>
              </Pressable>
              <Pressable
                style={[styles.dialogButton, styles.saveButton, saving && { opacity: 0.6 }]}
                onPress={saveReset}
                disabled={saving}
              >
                <Text style={styles.saveText}>{saving ? "Saving..." : "Change"}</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.maroon },
  body: {
    flex: 1,
    backgroundColor: colors.cream,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    overflow: "hidden",
  },
  topBar: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 16, paddingTop: 16 },
  count: { fontSize: 14, fontWeight: "700", color: colors.maroon },
  addButton: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: colors.maroon,
    borderRadius: radius.md,
    paddingHorizontal: 14,
    paddingVertical: 9,
    gap: 6,
  },
  addText: { fontSize: 14, fontWeight: "700", color: colors.white },

  content: { padding: 16, width: "100%", maxWidth: 1200, alignSelf: "center" },
  message: { fontSize: 14, fontWeight: "600", marginBottom: 8 },
  empty: { textAlign: "center", color: colors.muted, marginTop: 40 },

  grid: { flexDirection: "row", flexWrap: "wrap", marginHorizontal: -6 },
  // The border is always 2px, so the card never jumps when the color changes
  card: {
    backgroundColor: colors.white,
    borderRadius: radius.lg,
    borderWidth: 2,
    borderColor: colors.border,
    padding: 13,
  },
  cardActive: { borderColor: colors.maroon },
  cardBlocked: { opacity: 0.75 },
  cardTop: { flexDirection: "row", alignItems: "center", marginBottom: 8 },
  avatar: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: colors.maroon,
    alignItems: "center",
    justifyContent: "center",
    marginRight: 10,
  },
  info: { flex: 1, minWidth: 0 },
  name: { fontSize: 16, fontWeight: "800", color: colors.text },
  staffId: { fontSize: 13, color: colors.muted, marginTop: 1 },
  pill: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 12 },
  pillText: { fontSize: 12, fontWeight: "700" },
  line: { fontSize: 13, color: colors.text, marginTop: 3 },

  actions: { flexDirection: "row", gap: 10, marginTop: 12 },
  actionButton: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    borderWidth: 1,
    borderColor: colors.maroon,
    borderRadius: radius.md,
    paddingVertical: 8,
  },
  actionText: { fontSize: 14, fontWeight: "700", color: colors.maroon },

  overlay: { flex: 1, backgroundColor: "rgba(0,0,0,0.5)", alignItems: "center", justifyContent: "center", padding: 20 },

  // Details popup
  detailDialog: {
    width: "100%",
    maxWidth: 440,
    maxHeight: "92%",
    backgroundColor: colors.cream,
    borderRadius: radius.lg,
    overflow: "hidden",
  },
  titleBar: { flexDirection: "row", alignItems: "center", backgroundColor: colors.maroon, paddingHorizontal: 18, paddingVertical: 14 },
  avatarSmall: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: colors.cream,
    alignItems: "center",
    justifyContent: "center",
    marginRight: 12,
  },
  titleText: { flex: 1, minWidth: 0, paddingRight: 8 },
  titleName: { fontSize: 18, fontWeight: "800", color: colors.white },
  titleId: { fontSize: 13, color: colors.orangeLight, marginTop: 1 },
  detailScroll: { paddingHorizontal: 18, paddingTop: 6, flexGrow: 0 },
  detailRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 11,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  detailIcon: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: colors.white,
    alignItems: "center",
    justifyContent: "center",
    marginRight: 12,
  },
  detailText: { flex: 1, minWidth: 0 },
  detailLabel: { fontSize: 12, color: colors.muted },
  detailValue: { fontSize: 15, fontWeight: "600", color: colors.text, marginTop: 2 },
  detailActions: { flexDirection: "row", gap: 10, paddingHorizontal: 18, paddingTop: 14 },
  closeButton: {
    minHeight: 46,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.maroon,
    borderRadius: radius.md,
    margin: 18,
    marginTop: 12,
  },
  closeText: { fontSize: 15, fontWeight: "700", color: colors.white },

  // Reset password popup
  dialog: { width: "100%", maxWidth: 400, backgroundColor: colors.cream, borderRadius: radius.lg, padding: 20 },
  dialogTitle: { fontSize: 18, fontWeight: "800", color: colors.maroon },
  dialogText: { fontSize: 13, color: colors.muted, marginTop: 6, marginBottom: 12 },
  input: {
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 15,
    color: colors.text,
  },
  error: { color: colors.red, fontSize: 13, marginTop: 8 },
  dialogRow: { flexDirection: "row", gap: 12, marginTop: 16 },
  dialogButton: { flex: 1, minHeight: 44, borderRadius: radius.md, alignItems: "center", justifyContent: "center" },
  cancelButton: { borderWidth: 1, borderColor: colors.maroon },
  cancelText: { fontSize: 15, fontWeight: "700", color: colors.maroon },
  saveButton: { backgroundColor: colors.maroon },
  saveText: { fontSize: 15, fontWeight: "700", color: colors.white },
});