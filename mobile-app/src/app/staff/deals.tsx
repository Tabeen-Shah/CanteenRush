import { useCallback, useEffect, useState } from "react";
import {
  View,
  Text,
  Image,
  Pressable,
  ScrollView,
  Switch,
  Modal,
  TextInput,
  ActivityIndicator,
  StyleSheet,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { colors, radius } from "../../constants/theme";
import { getJson, imageUri, sendAuth, uploadAuth } from "../../config";
import { useAuth } from "../../data/authStore";
import { useColumns } from "../../hooks/useColumns";
import { appendPhoto, pickPhoto } from "../../utils/photo";
import type { ServerPromo } from "../../data/promoData";
import ScreenHeader from "../../components/ScreenHeader";

export default function ManageDeals() {
  const { token } = useAuth();
  const { columns } = useColumns();
  const cellWidth = `${100 / columns}%` as `${number}%`;

  const [promos, setPromos] = useState<ServerPromo[]>([]);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState<{ text: string; ok: boolean } | null>(null);

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<ServerPromo | null>(null);
  const [title, setTitle] = useState("");
  const [subtitle, setSubtitle] = useState("");
  const [pickedUri, setPickedUri] = useState<string | null>(null); // a new picture, not uploaded yet
  const [removePhoto, setRemovePhoto] = useState(false);
  const [formError, setFormError] = useState("");
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState<ServerPromo | null>(null);

  const load = useCallback(async () => {
    if (!token) return;
    const result = await getJson("/promos?all=true", token);
    setLoading(false);
    if (!result.success || !result.data) {
      setMessage({ text: result.error?.message ?? "Could not load the deals.", ok: false });
      return;
    }
    setPromos(result.data.promos as ServerPromo[]);
  }, [token]);

  useEffect(() => {
    load();
  }, [load]);

  const openForm = (promo: ServerPromo | null) => {
    setEditing(promo);
    setTitle(promo?.title ?? "");
    setSubtitle(promo?.subtitle ?? "");
    setPickedUri(null);
    setRemovePhoto(false);
    setFormError("");
    setFormOpen(true);
  };

  // The picture shown in the preview: the new one, else the saved one
  const shownUri = pickedUri ?? (!removePhoto && editing?.imageUrl ? imageUri(editing.imageUrl) : null);

  const choosePhoto = async () => {
    const uri = await pickPhoto([16, 9]);
    if (uri) {
      setPickedUri(uri);
      setRemovePhoto(false);
    }
  };

  const save = async () => {
    if (saving || !token) return;
    if (!title.trim() && !shownUri) {
      setFormError("Add a title or a photo.");
      return;
    }

    setSaving(true);
    setFormError("");

    const form = new FormData();
    form.append("title", title.trim());
    form.append("subtitle", subtitle.trim());
    if (pickedUri) await appendPhoto(form, pickedUri);
    else if (removePhoto) form.append("removeImage", "true");

    const result = await uploadAuth(editing ? `/promos/${editing._id}` : "/promos", form, token);
    setSaving(false);

    if (!result.success) {
      setFormError(result.error?.details?.[0]?.message ?? result.error?.message ?? "Could not save.");
      return;
    }
    setFormOpen(false);
    setMessage({ text: editing ? "Deal updated." : "Deal added.", ok: true });
    load();
  };

  const toggleActive = async (promo: ServerPromo, value: boolean) => {
    if (!token) return;
    const result = await sendAuth("PATCH", `/promos/${promo._id}/active`, { isActive: value }, token);
    if (!result.success) {
      setMessage({ text: result.error?.message ?? "Could not change it.", ok: false });
      return;
    }
    setPromos((current) => current.map((p) => (p._id === promo._id ? { ...p, isActive: value } : p)));
  };

  const confirmDelete = async () => {
    if (!deleting || !token) return;
    const result = await sendAuth("DELETE", `/promos/${deleting._id}`, null, token);
    setDeleting(null);
    if (!result.success) {
      setMessage({ text: result.error?.message ?? "Could not delete it.", ok: false });
      return;
    }
    setMessage({ text: "Deal deleted.", ok: true });
    load();
  };

  return (
    <View style={styles.screen}>
      <ScreenHeader title="Manage Deals" />

      <View style={styles.body}>
        <View style={styles.topBar}>
          <Text style={styles.hint}>These banners slide on the student Home screen.</Text>
          <Pressable style={styles.addButton} onPress={() => openForm(null)}>
            <Ionicons name="add" size={20} color={colors.white} />
            <Text style={styles.addText}>New Deal</Text>
          </Pressable>
        </View>

        <ScrollView contentContainerStyle={styles.content}>
          {message && (
            <Text style={[styles.message, { color: message.ok ? colors.maroon : colors.red }]}>{message.text}</Text>
          )}
          {loading && <ActivityIndicator color={colors.maroon} style={{ marginTop: 30 }} />}
          {!loading && promos.length === 0 && (
            <Text style={styles.empty}>No deals yet. Tap "New Deal" to add one.</Text>
          )}

          <View style={styles.grid}>
            {promos.map((promo) => (
              <View key={promo._id} style={{ width: cellWidth, padding: 6 }}>
                <View style={[styles.card, !promo.isActive && styles.cardOff]}>
                  {promo.imageUrl ? (
                    <Image source={{ uri: imageUri(promo.imageUrl) }} style={styles.cardPhoto} resizeMode="cover" />
                  ) : (
                    <View style={[styles.cardPhoto, styles.cardPhotoEmpty]}>
                      <Ionicons name="fast-food" size={40} color="rgba(255,255,255,0.85)" />
                    </View>
                  )}

                  <View style={styles.cardRow}>
                    <View style={styles.cardInfo}>
                      <Text style={styles.cardTitle} numberOfLines={1}>{promo.title || "(no title)"}</Text>
                      {promo.subtitle ? <Text style={styles.cardSub} numberOfLines={1}>{promo.subtitle}</Text> : null}
                    </View>
                    <View style={styles.switchBox}>
                      <Switch
                        value={promo.isActive}
                        onValueChange={(v) => toggleActive(promo, v)}
                        trackColor={{ false: colors.border, true: colors.maroon }}
                        thumbColor={colors.white}
                        {...({ activeThumbColor: colors.white } as any)}
                      />
                      <Text style={styles.switchLabel}>{promo.isActive ? "Showing" : "Hidden"}</Text>
                    </View>
                  </View>

                  <View style={styles.actions}>
                    <Pressable style={styles.actionButton} onPress={() => openForm(promo)}>
                      <Ionicons name="create-outline" size={18} color={colors.maroon} />
                      <Text style={styles.actionText}>Edit</Text>
                    </Pressable>
                    <Pressable style={[styles.actionButton, styles.deleteButton]} onPress={() => setDeleting(promo)}>
                      <Ionicons name="trash-outline" size={18} color={colors.red} />
                      <Text style={[styles.actionText, { color: colors.red }]}>Delete</Text>
                    </Pressable>
                  </View>
                </View>
              </View>
            ))}
          </View>
        </ScrollView>
      </View>

      {/* Add / edit form */}
      <Modal visible={formOpen} transparent animationType="fade" onRequestClose={() => setFormOpen(false)}>
        <View style={styles.overlay}>
          <View style={styles.dialog}>
            <View style={styles.titleBar}>
              <Text style={styles.dialogTitleWhite}>{editing ? "Edit Deal" : "New Deal"}</Text>
            </View>

            <ScrollView style={styles.formScroll} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
              <Text style={styles.label}>Photo</Text>
              {shownUri ? (
                <Image source={{ uri: shownUri }} style={styles.preview} resizeMode="cover" />
              ) : (
                <View style={[styles.preview, styles.previewEmpty]}>
                  <Ionicons name="image-outline" size={34} color={colors.maroon} />
                  <Text style={styles.previewText}>No photo (an orange banner is shown)</Text>
                </View>
              )}
              <View style={styles.photoRow}>
                <Pressable style={styles.photoButton} onPress={choosePhoto}>
                  <Ionicons name="camera-outline" size={18} color={colors.maroon} />
                  <Text style={styles.photoButtonText}>{shownUri ? "Change Photo" : "Add Photo"}</Text>
                </Pressable>
                {shownUri ? (
                  <Pressable
                    onPress={() => {
                      setPickedUri(null);
                      setRemovePhoto(true);
                    }}
                    hitSlop={8}
                  >
                    <Text style={styles.removeText}>Remove</Text>
                  </Pressable>
                ) : null}
              </View>

              <Text style={styles.label}>Title (optional with a photo)</Text>
              <TextInput
                style={styles.input}
                value={title}
                onChangeText={setTitle}
                maxLength={40}
                placeholder="e.g. Combo Deal, Save 20%"
                placeholderTextColor={colors.muted}
              />

              <Text style={styles.label}>Subtitle (optional)</Text>
              <TextInput
                style={styles.input}
                value={subtitle}
                onChangeText={setSubtitle}
                maxLength={80}
                placeholder="e.g. Burger + Fries + Drink"
                placeholderTextColor={colors.muted}
              />

              {formError ? <Text style={styles.error}>{formError}</Text> : null}
            </ScrollView>

            <View style={styles.dialogRow}>
              <Pressable style={[styles.dialogButton, styles.cancelButton]} onPress={() => setFormOpen(false)}>
                <Text style={styles.cancelText}>Cancel</Text>
              </Pressable>
              <Pressable
                style={[styles.dialogButton, styles.saveButton, saving && { opacity: 0.6 }]}
                onPress={save}
                disabled={saving}
              >
                <Text style={styles.saveText}>{saving ? "Saving..." : "Save"}</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>

      {/* Delete confirmation */}
      <Modal visible={!!deleting} transparent animationType="fade" onRequestClose={() => setDeleting(null)}>
        <View style={styles.overlay}>
          <View style={[styles.dialog, { padding: 20 }]}>
            <Text style={styles.dialogTitle}>Delete this deal?</Text>
            <Text style={styles.dialogText}>It will disappear from the student Home screen.</Text>
            <View style={styles.dialogRow}>
              <Pressable style={[styles.dialogButton, styles.cancelButton]} onPress={() => setDeleting(null)}>
                <Text style={styles.cancelText}>Cancel</Text>
              </Pressable>
              <Pressable style={[styles.dialogButton, styles.deleteConfirm]} onPress={confirmDelete}>
                <Text style={styles.saveText}>Delete</Text>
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
  topBar: { flexDirection: "row", alignItems: "center", paddingHorizontal: 16, paddingTop: 16, paddingBottom: 4, gap: 10 },
  hint: { flex: 1, fontSize: 13, color: colors.muted },
  addButton: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: colors.maroon,
    borderRadius: radius.md,
    paddingHorizontal: 14,
    paddingVertical: 9,
    gap: 4,
  },
  addText: { fontSize: 14, fontWeight: "700", color: colors.white },

  content: { padding: 16, width: "100%", maxWidth: 1200, alignSelf: "center" },
  message: { fontSize: 14, fontWeight: "600", marginBottom: 8 },
  empty: { textAlign: "center", color: colors.muted, marginTop: 40 },

  grid: { flexDirection: "row", flexWrap: "wrap", marginHorizontal: -6 },
  card: {
    backgroundColor: colors.white,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    overflow: "hidden",
  },
  cardOff: { opacity: 0.7 },
  cardPhoto: { width: "100%", height: 130 },
  cardPhotoEmpty: { backgroundColor: colors.orange, alignItems: "center", justifyContent: "center" },
  cardRow: { flexDirection: "row", alignItems: "center", padding: 12 },
  cardInfo: { flex: 1, minWidth: 0 },
  cardTitle: { fontSize: 16, fontWeight: "700", color: colors.text },
  cardSub: { fontSize: 13, color: colors.muted, marginTop: 2 },
  switchBox: { alignItems: "center", marginLeft: 8 },
  switchLabel: { fontSize: 11, color: colors.muted, marginTop: 2 },
  actions: { flexDirection: "row", gap: 10, paddingHorizontal: 12, paddingBottom: 12 },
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
  deleteButton: { borderColor: colors.red },
  actionText: { fontSize: 14, fontWeight: "700", color: colors.maroon },

  overlay: { flex: 1, backgroundColor: "rgba(0,0,0,0.5)", alignItems: "center", justifyContent: "center", padding: 16 },
  dialog: {
    width: "100%",
    maxWidth: 480,
    maxHeight: "92%",
    backgroundColor: colors.cream,
    borderRadius: radius.lg,
    overflow: "hidden",
  },
  titleBar: { backgroundColor: colors.maroon, paddingHorizontal: 18, paddingVertical: 14 },
  dialogTitleWhite: { fontSize: 20, fontWeight: "800", color: colors.white },
  dialogTitle: { fontSize: 18, fontWeight: "800", color: colors.maroon },
  dialogText: { fontSize: 14, color: colors.text, marginTop: 8 },
  formScroll: { paddingHorizontal: 18, paddingBottom: 6, flexGrow: 0 },
  label: { fontSize: 13, fontWeight: "700", color: colors.maroon, marginTop: 12, marginBottom: 6 },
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
  preview: { width: "100%", height: 150, borderRadius: radius.md },
  previewEmpty: {
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: "center",
    justifyContent: "center",
  },
  previewText: { fontSize: 12, color: colors.muted, marginTop: 6 },
  photoRow: { flexDirection: "row", alignItems: "center", gap: 16, marginTop: 10 },
  photoButton: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.maroon,
  },
  photoButtonText: { fontSize: 14, fontWeight: "700", color: colors.maroon },
  removeText: { fontSize: 13, fontWeight: "700", color: colors.red },
  error: { color: colors.red, fontSize: 13, marginTop: 10 },

  dialogRow: { flexDirection: "row", gap: 12, padding: 18 },
  dialogButton: { flex: 1, minHeight: 46, borderRadius: radius.md, alignItems: "center", justifyContent: "center" },
  cancelButton: { borderWidth: 1, borderColor: colors.maroon },
  cancelText: { fontSize: 15, fontWeight: "700", color: colors.maroon },
  saveButton: { backgroundColor: colors.maroon },
  deleteConfirm: { backgroundColor: colors.red },
  saveText: { fontSize: 15, fontWeight: "700", color: colors.white },
});