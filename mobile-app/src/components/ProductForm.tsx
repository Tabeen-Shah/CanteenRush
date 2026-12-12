import { useEffect, useState } from "react";
import {
  Modal,
  View,
  Text,
  TextInput,
  Pressable,
  ScrollView,
  Switch,
  Image,
  Platform,
  KeyboardAvoidingView,
  StyleSheet,
  useWindowDimensions,
} from "react-native";
import * as ImagePicker from "expo-image-picker";
import { Ionicons } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { colors, radius } from "../constants/theme";
import { imageUri, sendAuth, uploadAuth } from "../config";
import { useAuth } from "../data/authStore";

// One menu item exactly as the backend sends it
export type ServerItem = {
  itemId: string;
  name: string;
  category: string;
  subCategory: string;
  description?: string;
  price: number;
  stockQty: number;
  isAvailable: boolean;
  isPopular: boolean;
  imageUrl?: string; // e.g. "/uploads/menu/ab12cd.jpg"
};

type Props = {
  visible: boolean;
  item: ServerItem | null; // null = adding a new product
  categories: string[]; // existing categories, shown as quick chips
  onClose: () => void;
  onSaved: () => void;
};

export default function ProductForm({ visible, item, categories, onClose, onSaved }: Props) {
  const { token } = useAuth();
  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const sheet = width < 700; // phone: bottom sheet, laptop: centered card

  const [name, setName] = useState("");
  const [category, setCategory] = useState("");
  const [subCategory, setSubCategory] = useState("");
  const [description, setDescription] = useState("");
  const [price, setPrice] = useState("");
  const [stock, setStock] = useState("");
  const [isPopular, setIsPopular] = useState(false);
  const [pickedUri, setPickedUri] = useState<string | null>(null); // a new picture, not uploaded yet
  const [removePhoto, setRemovePhoto] = useState(false); // delete the saved picture on Save
  const [createdId, setCreatedId] = useState<string | null>(null); // set when the product was saved but the photo failed
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  // Fill the form with the item (edit) or empty it (new) each time it opens
  useEffect(() => {
    if (!visible) return;
    setName(item?.name ?? "");
    setCategory(item?.category ?? "");
    setSubCategory(item?.subCategory ?? "");
    setDescription(item?.description ?? "");
    setPrice(item ? String(item.price) : "");
    setStock(item ? String(item.stockQty) : "");
    setIsPopular(item?.isPopular ?? false);
    setPickedUri(null);
    setRemovePhoto(false);
    setCreatedId(null);
    setError(null);
  }, [visible, item]);

  // The picture shown in the preview: the new one, else the saved one
  const shownUri = pickedUri ?? (!removePhoto && item?.imageUrl ? imageUri(item.imageUrl) : null);

  const pickPhoto = async () => {
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ["images"],
      allowsEditing: true,
      aspect: [1, 1],
      quality: 0.7,
    });
    if (!result.canceled) {
      setPickedUri(result.assets[0].uri);
      setRemovePhoto(false);
    }
  };

  // Sends the picture to the server (the laptop browser and the phone need different code)
  const uploadPhoto = async (itemId: string, uri: string) => {
    const form = new FormData();
    if (Platform.OS === "web") {
      const blob = await (await fetch(uri)).blob();
      form.append("image", blob, "photo.jpg");
    } else {
      form.append("image", { uri, name: "photo.jpg", type: "image/jpeg" } as any);
    }
    return uploadAuth(`/menu/${itemId}/image`, form, token as string);
  };

  const save = async () => {
    if (saving || !token) return;

    const priceNumber = Number(price);
    const stockNumber = Number(stock);

    if (!name.trim() || !category.trim()) {
      setError("Enter the name and the category.");
      return;
    }
    if (price.trim() === "" || stock.trim() === "" || Number.isNaN(priceNumber) || Number.isNaN(stockNumber)) {
      setError("Enter a valid price and stock.");
      return;
    }

    setSaving(true);
    setError(null);

    const body = {
      name: name.trim(),
      category: category.trim(),
      subCategory: subCategory.trim(),
      description: description.trim(),
      price: priceNumber,
      stockQty: stockNumber,
      isPopular,
    };

    // 1. Save the product details (edit, or add a new one)
    const targetId = item?.itemId ?? createdId;
    const result = targetId
      ? await sendAuth("PUT", `/menu/${targetId}`, body, token)
      : await sendAuth("POST", "/menu", body, token);

    if (!result.success || !result.data) {
      setSaving(false);
      setError(result.error?.details?.[0]?.message ?? result.error?.message ?? "Could not save.");
      return;
    }
    const savedId: string = result.data.item.itemId;

    // 2. The picture (new one, or remove the old one)
    if (pickedUri) {
      const upload = await uploadPhoto(savedId, pickedUri);
      if (!upload.success) {
        setSaving(false);
        setCreatedId(savedId); // pressing Save again edits this product, it does not add a second one
        setError(`Product saved, but the photo failed: ${upload.error?.message ?? "try again."}`);
        return;
      }
    } else if (removePhoto && item?.imageUrl) {
      await sendAuth("DELETE", `/menu/${savedId}/image`, null, token);
    }

    setSaving(false);
    onSaved();
  };

  return (
    <Modal visible={visible} transparent animationType={sheet ? "slide" : "fade"} onRequestClose={onClose}>
      <KeyboardAvoidingView
        style={[styles.overlay, sheet && styles.overlaySheet]}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        <View style={[styles.card, sheet && styles.cardSheet, { paddingBottom: 18 + (sheet ? insets.bottom : 0) }]}>
          {/* Maroon title bar with white text */}
          <View style={styles.titleBar}>
            <Text style={styles.title}>{item ? `Edit ${item.itemId}` : "New Product"}</Text>
          </View>

          <ScrollView
            style={styles.scroll}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
          >
            {/* Photo */}
            <Text style={styles.label}>Photo (optional)</Text>
            <View style={styles.photoRow}>
              {shownUri ? (
                <Image source={{ uri: shownUri }} style={styles.photo} resizeMode="cover" />
              ) : (
                <View style={[styles.photo, styles.photoEmpty]}>
                  <Ionicons name="image-outline" size={28} color={colors.maroon} />
                </View>
              )}
              <View style={styles.photoButtons}>
                <Pressable style={styles.photoButton} onPress={pickPhoto}>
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
            </View>

            <Text style={styles.label}>Name</Text>
            <TextInput
              style={styles.input}
              value={name}
              onChangeText={setName}
              placeholder="e.g. Zinger Burger"
              placeholderTextColor={colors.muted}
            />

            <Text style={styles.label}>Category (tap one, or type a new one)</Text>
            {/* One sideways row of chips */}
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              style={styles.chipScroll}
              contentContainerStyle={styles.chipRow}
              keyboardShouldPersistTaps="handled"
            >
              {categories.map((c) => (
                <Pressable key={c} style={[styles.chip, category === c && styles.chipOn]} onPress={() => setCategory(c)}>
                  <Text style={[styles.chipText, category === c && styles.chipTextOn]}>{c}</Text>
                </Pressable>
              ))}
            </ScrollView>
            <TextInput
              style={styles.input}
              value={category}
              onChangeText={setCategory}
              placeholder="Category"
              placeholderTextColor={colors.muted}
            />

            <Text style={styles.label}>Sub-category (optional)</Text>
            <TextInput
              style={styles.input}
              value={subCategory}
              onChangeText={setSubCategory}
              placeholder="e.g. Burgers"
              placeholderTextColor={colors.muted}
            />

            <Text style={styles.label}>Description (optional)</Text>
            <TextInput
              style={[styles.input, styles.multiline]}
              value={description}
              onChangeText={setDescription}
              multiline
              placeholder="Short description"
              placeholderTextColor={colors.muted}
            />

            <View style={styles.row}>
              <View style={styles.half}>
                <Text style={styles.label}>Price (Rs.)</Text>
                <TextInput
                  style={styles.input}
                  value={price}
                  onChangeText={setPrice}
                  keyboardType="numeric"
                  placeholder="0"
                  placeholderTextColor={colors.muted}
                />
              </View>
              <View style={styles.half}>
                <Text style={styles.label}>Stock quantity</Text>
                <TextInput
                  style={styles.input}
                  value={stock}
                  onChangeText={setStock}
                  keyboardType="numeric"
                  placeholder="0"
                  placeholderTextColor={colors.muted}
                />
              </View>
            </View>

            <View style={styles.switchRow}>
              <Text style={styles.label}>Show in "Popular Items"</Text>
              <Switch
                value={isPopular}
                onValueChange={setIsPopular}
                trackColor={{ false: colors.border, true: colors.maroon }}
                thumbColor={colors.white}
                {...({ activeThumbColor: colors.white } as any)}
              />
            </View>

            {error && <Text style={styles.error}>{error}</Text>}
          </ScrollView>

          <View style={styles.buttons}>
            <Pressable style={[styles.button, styles.cancel]} onPress={onClose}>
              <Text style={styles.cancelText}>{createdId ? "Close" : "Cancel"}</Text>
            </Pressable>
            <Pressable style={[styles.button, styles.save, saving && { opacity: 0.6 }]} onPress={save} disabled={saving}>
              <Text style={styles.saveText}>{saving ? "Saving..." : "Save"}</Text>
            </Pressable>
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: { flex: 1, backgroundColor: "rgba(0,0,0,0.5)", alignItems: "center", justifyContent: "center", padding: 16 },
  overlaySheet: { padding: 0, justifyContent: "flex-end" },
  card: {
    width: "100%",
    maxWidth: 520,
    maxHeight: "92%",
    backgroundColor: colors.cream,
    borderRadius: radius.lg,
    overflow: "hidden",
  },
  // Phone: full width, round corners only on top
  cardSheet: {
    maxWidth: "100%",
    maxHeight: "94%",
    borderBottomLeftRadius: 0,
    borderBottomRightRadius: 0,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
  },
  titleBar: { backgroundColor: colors.maroon, paddingHorizontal: 18, paddingVertical: 14, marginBottom: 4 },
  title: { fontSize: 20, fontWeight: "800", color: colors.white },
  scroll: { paddingHorizontal: 18, flexGrow: 0 },

  label: { fontSize: 13, fontWeight: "700", color: colors.maroon, marginTop: 10, marginBottom: 6 },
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
  multiline: { minHeight: 64, textAlignVertical: "top" },

  // Photo
  photoRow: { flexDirection: "row", alignItems: "center", gap: 14 },
  photo: { width: 84, height: 84, borderRadius: radius.md },
  photoEmpty: {
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: "center",
    justifyContent: "center",
  },
  photoButtons: { flex: 1, alignItems: "flex-start", gap: 10 },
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

  // Category chips: one sideways row
  chipScroll: { flexGrow: 0, marginBottom: 8 },
  chipRow: { gap: 8, paddingRight: 8 },
  chip: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 16, borderWidth: 1, borderColor: colors.maroon },
  chipOn: { backgroundColor: colors.maroon },
  chipText: { fontSize: 13, color: colors.maroon },
  chipTextOn: { color: colors.white },

  row: { flexDirection: "row", gap: 12 },
  half: { flex: 1 },
  switchRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginTop: 6 },
  error: { color: colors.red, fontSize: 13, marginTop: 10 },

  buttons: { flexDirection: "row", gap: 12, marginTop: 14, paddingHorizontal: 18 },
  button: { flex: 1, minHeight: 46, borderRadius: radius.md, alignItems: "center", justifyContent: "center" },
  cancel: { borderWidth: 1, borderColor: colors.maroon },
  cancelText: { fontSize: 15, fontWeight: "700", color: colors.maroon },
  save: { backgroundColor: colors.maroon },
  saveText: { fontSize: 15, fontWeight: "700", color: colors.white },
});