import { useEffect, useState } from "react";
import { Modal, View, Text, TextInput, Pressable, ScrollView, Switch, StyleSheet } from "react-native";
import { colors, radius } from "../constants/theme";
import { sendAuth } from "../config";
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

  const [name, setName] = useState("");
  const [category, setCategory] = useState("");
  const [subCategory, setSubCategory] = useState("");
  const [description, setDescription] = useState("");
  const [price, setPrice] = useState("");
  const [stock, setStock] = useState("");
  const [isPopular, setIsPopular] = useState(false);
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
    setError(null);
  }, [visible, item]);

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

    const result = item
      ? await sendAuth("PUT", `/menu/${item.itemId}`, body, token)
      : await sendAuth("POST", "/menu", body, token);

    setSaving(false);

    if (!result.success) {
      setError(result.error?.details?.[0]?.message ?? result.error?.message ?? "Could not save.");
      return;
    }
    onSaved();
  };

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.overlay}>
        <View style={styles.card}>
          {/* Maroon title bar with white text */}
          <View style={styles.titleBar}>
            <Text style={styles.title}>{item ? `Edit ${item.itemId}` : "New Product"}</Text>
          </View>

          <ScrollView
            style={styles.scroll}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
          >
            <Text style={styles.label}>Name</Text>
            <TextInput
              style={styles.input}
              value={name}
              onChangeText={setName}
              placeholder="e.g. Zinger Burger"
              placeholderTextColor={colors.muted}
            />

            <Text style={styles.label}>Category (tap one, or type a new one)</Text>
            <View style={styles.chips}>
              {categories.map((c) => (
                <Pressable key={c} style={[styles.chip, category === c && styles.chipOn]} onPress={() => setCategory(c)}>
                  <Text style={[styles.chipText, category === c && styles.chipTextOn]}>{c}</Text>
                </Pressable>
              ))}
            </View>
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
              <Text style={styles.cancelText}>Cancel</Text>
            </Pressable>
            <Pressable style={[styles.button, styles.save, saving && { opacity: 0.6 }]} onPress={save} disabled={saving}>
              <Text style={styles.saveText}>{saving ? "Saving..." : "Save"}</Text>
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: { flex: 1, backgroundColor: "rgba(0,0,0,0.5)", alignItems: "center", justifyContent: "center", padding: 16 },
  card: {
    width: "100%",
    maxWidth: 520,
    maxHeight: "92%",
    backgroundColor: colors.cream,
    borderRadius: radius.lg,
    overflow: "hidden",
    paddingBottom: 18,
  },
  titleBar: { backgroundColor: colors.maroon, paddingHorizontal: 18, paddingVertical: 14, marginBottom: 4 },
  title: { fontSize: 20, fontWeight: "800", color: colors.white },
  scroll: { paddingHorizontal: 18 },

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
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginBottom: 8 },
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