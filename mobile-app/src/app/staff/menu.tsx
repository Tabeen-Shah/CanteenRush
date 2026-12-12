import { useCallback, useEffect, useMemo, useState } from "react";
import {
  View,
  Text,
  Pressable,
  ScrollView,
  Switch,
  Modal,
  Image,
  ActivityIndicator,
  StyleSheet,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { colors, radius } from "../../constants/theme";
import { getJson, imageUri, sendAuth } from "../../config";
import { useAuth } from "../../data/authStore";
import { useColumns } from "../../hooks/useColumns";
import ScreenHeader from "../../components/ScreenHeader";
import ProductForm, { type ServerItem } from "../../components/ProductForm";
import { LOW_STOCK_LEVEL } from "../../constants/limits";

const LOW_STOCK = LOW_STOCK_LEVEL; // at or below this number the stock is shown in red
const ALL = "__ALL__";
const LOW = "__LOW__";

export default function ManageMenu() {
  const { token } = useAuth();
  const { width, columns } = useColumns();

  // Every card gets the same width, so the cards never stretch or overlap
  const cellWidth = `${100 / columns}%` as `${number}%`;

  const [items, setItems] = useState<ServerItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState<{ text: string; ok: boolean } | null>(null);
  const [selected, setSelected] = useState<string>(ALL); // ALL, LOW or a category name
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<ServerItem | null>(null);
  const [deleting, setDeleting] = useState<ServerItem | null>(null);

  const load = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    const result = await getJson("/menu", token);
    setLoading(false);
    if (!result.success || !result.data) {
      setMessage({ text: result.error?.message ?? "Could not load the menu.", ok: false });
      return;
    }
    setItems(result.data.items as ServerItem[]);
  }, [token]);

  useEffect(() => {
    load();
  }, [load]);

  const categories = useMemo(() => [...new Set(items.map((i) => i.category))], [items]);
  const lowItems = useMemo(() => items.filter((i) => i.stockQty <= LOW_STOCK), [items]);

  // If the selected category disappeared (last item deleted), go back to All
  useEffect(() => {
    if (selected !== ALL && selected !== LOW && !categories.includes(selected)) setSelected(ALL);
  }, [categories, selected]);

  // Build the sections: [{ title, groups: [{ sub, items }] }]
  const sections = useMemo(() => {
    if (selected === LOW) {
      return [{ title: "Low Stock", groups: [{ sub: "", items: lowItems }] }];
    }
    const cats = selected === ALL ? categories : [selected];
    return cats.map((cat) => {
      const inCat = items.filter((i) => i.category === cat);
      const subs = [...new Set(inCat.map((i) => i.subCategory || ""))];
      return {
        title: cat,
        groups: subs.map((sub) => ({ sub, items: inCat.filter((i) => (i.subCategory || "") === sub) })),
      };
    });
  }, [selected, items, categories, lowItems]);

  const openNew = () => {
    setEditing(null);
    setFormOpen(true);
  };
  const openEdit = (item: ServerItem) => {
    setEditing(item);
    setFormOpen(true);
  };
  const handleSaved = () => {
    setFormOpen(false);
    setMessage({ text: editing ? "Product updated." : "Product added.", ok: true });
    load();
  };

  const toggleAvailable = async (item: ServerItem, value: boolean) => {
    if (!token) return;
    const result = await sendAuth("PATCH", `/menu/${item.itemId}/availability`, { isAvailable: value }, token);
    if (!result.success) {
      setMessage({ text: result.error?.message ?? "Could not change it.", ok: false });
      return;
    }
    setItems((cur) => cur.map((i) => (i.itemId === item.itemId ? { ...i, isAvailable: value } : i)));
  };

  const confirmDelete = async () => {
    if (!deleting || !token) return;
    const result = await sendAuth("DELETE", `/menu/${deleting.itemId}`, null, token);
    setDeleting(null);
    if (!result.success) {
      setMessage({ text: result.error?.message ?? "Could not delete it.", ok: false });
      return;
    }
    setMessage({ text: "Product deleted.", ok: true });
    load();
  };

  // One product card
  const renderCard = (item: ServerItem) => {
    const low = item.stockQty <= LOW_STOCK;
    const stockText = item.stockQty <= 0 ? "Out of stock" : `${item.stockQty} left`;
    return (
      <View key={item.itemId} style={{ width: cellWidth, padding: 6 }}>
        <View style={[styles.card, !item.isAvailable && styles.cardHidden]}>
          <View style={styles.cardTop}>
            {/* Small picture (only when the staff added one) */}
            {item.imageUrl ? (
              <Image source={{ uri: imageUri(item.imageUrl) }} style={styles.thumb} resizeMode="cover" />
            ) : null}
            <View style={styles.cardInfo}>
              <Text style={styles.name} numberOfLines={1}>{item.name}</Text>
              <Text style={styles.meta}>{item.itemId}</Text>
              <Text style={styles.price}>Rs. {item.price}</Text>
              <Text style={[styles.stock, low && styles.stockLow]}>{stockText}</Text>
              {!item.isAvailable && <Text style={styles.hiddenNote}>Students cannot see this item.</Text>}
            </View>
            <View style={styles.switchBox}>
              <Switch
                value={item.isAvailable}
                onValueChange={(v) => toggleAvailable(item, v)}
                trackColor={{ false: colors.border, true: colors.maroon }}
                thumbColor={colors.white}
                {...({ activeThumbColor: colors.white } as any)}
              />
              <Text style={styles.switchLabel}>{item.isAvailable ? "Available" : "Hidden"}</Text>
            </View>
          </View>
          <View style={styles.actions}>
            <Pressable style={styles.actionButton} onPress={() => openEdit(item)}>
              <Ionicons name="create-outline" size={18} color={colors.maroon} />
              <Text style={styles.actionText}>Edit</Text>
            </Pressable>
            <Pressable style={[styles.actionButton, styles.deleteButton]} onPress={() => setDeleting(item)}>
              <Ionicons name="trash-outline" size={18} color={colors.red} />
              <Text style={[styles.actionText, { color: colors.red }]}>Delete</Text>
            </Pressable>
          </View>
        </View>
      </View>
    );
  };

  const chip = (key: string, label: string, isLow = false) => {
    const on = selected === key;
    const tone = isLow ? colors.red : colors.maroon;
    return (
      <Pressable
        key={key}
        onPress={() => setSelected(key)}
        style={[styles.chip, { borderColor: tone }, on && { backgroundColor: tone }]}
      >
        <Text style={[styles.chipText, { color: on ? colors.white : tone }]}>{label}</Text>
      </Pressable>
    );
  };

  return (
    <View style={styles.screen}>
      <ScreenHeader title="Manage Menu" />

      {/* overflow hidden: cards are clipped by the rounded corners and never overlap the header */}
      <View style={styles.body}>
        {/* Category chips on the left, "New Product" always visible on the right */}
        <View style={styles.topBar}>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            style={styles.chipScroll}
            contentContainerStyle={styles.chipRow}
          >
            {chip(ALL, `All (${items.length})`)}
            {chip(LOW, `Low Stock (${lowItems.length})`, true)}
            {categories.map((c) => chip(c, `${c} (${items.filter((i) => i.category === c).length})`))}
          </ScrollView>

          <Pressable style={styles.addButton} onPress={openNew}>
            <Ionicons name="add" size={20} color={colors.white} />
            <Text style={styles.addText}>{width >= 700 ? "New Product" : "New"}</Text>
          </Pressable>
        </View>

        <ScrollView contentContainerStyle={styles.content}>
          {message && (
            <Text style={[styles.message, { color: message.ok ? colors.maroon : colors.red }]}>{message.text}</Text>
          )}
          {loading && <ActivityIndicator color={colors.maroon} style={{ marginTop: 30 }} />}
          {!loading && items.length === 0 && <Text style={styles.empty}>No products yet. Tap "New Product".</Text>}
          {!loading && selected === LOW && lowItems.length === 0 && (
            <Text style={styles.empty}>Nothing is low on stock.</Text>
          )}

          {sections.map((section) => (
            <View key={section.title} style={{ marginBottom: 18 }}>
              <Text style={[styles.sectionTitle, selected === LOW && { color: colors.red }]}>{section.title}</Text>
              {section.groups.map((group) => (
                <View key={group.sub || "_"}>
                  {group.sub ? <Text style={styles.subTitle}>{group.sub}</Text> : null}
                  <View style={styles.grid}>{group.items.map(renderCard)}</View>
                </View>
              ))}
            </View>
          ))}
        </ScrollView>
      </View>

      <ProductForm
        visible={formOpen}
        item={editing}
        categories={categories}
        onClose={() => setFormOpen(false)}
        onSaved={handleSaved}
      />

      <Modal visible={!!deleting} transparent animationType="fade" onRequestClose={() => setDeleting(null)}>
        <View style={styles.overlay}>
          <View style={styles.dialog}>
            <Text style={styles.dialogTitle}>Delete product?</Text>
            <Text style={styles.dialogText}>{deleting?.name} will be removed from the menu.</Text>
            <View style={styles.dialogRow}>
              <Pressable style={[styles.dialogButton, styles.cancelButton]} onPress={() => setDeleting(null)}>
                <Text style={styles.cancelText}>Cancel</Text>
              </Pressable>
              <Pressable style={[styles.dialogButton, styles.confirmButton]} onPress={confirmDelete}>
                <Text style={styles.confirmText}>Delete</Text>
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

  // Chips (scroll sideways) and the New Product button in one row
  topBar: { flexDirection: "row", alignItems: "center", paddingTop: 14, paddingBottom: 4, paddingRight: 16 },
  chipScroll: { flex: 1 },
  chipRow: { paddingHorizontal: 16, gap: 8 },
  chip: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: 20, borderWidth: 1.5 },
  chipText: { fontSize: 14, fontWeight: "700" },

  addButton: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: colors.maroon,
    borderRadius: radius.md,
    paddingHorizontal: 14,
    paddingVertical: 9,
    marginLeft: 8,
    gap: 4,
  },
  addText: { fontSize: 14, fontWeight: "700", color: colors.white },

  // The content stays in the middle and never gets wider than 1200
  content: { padding: 16, width: "100%", maxWidth: 1200, alignSelf: "center" },
  message: { fontSize: 14, fontWeight: "600", marginBottom: 8 },
  empty: { textAlign: "center", color: colors.muted, marginTop: 40 },

  sectionTitle: {
    fontSize: 19,
    fontWeight: "800",
    color: colors.maroon,
    marginBottom: 6,
    paddingBottom: 4,
    borderBottomWidth: 2,
    borderBottomColor: colors.orange,
  },
  subTitle: { fontSize: 14, fontWeight: "700", color: colors.muted, marginTop: 8, marginBottom: 2 },

  // Each card sits in a cell of equal width (the cell has a little padding for the gap)
  grid: { flexDirection: "row", flexWrap: "wrap", marginHorizontal: -6, marginTop: 4 },
  card: {
    backgroundColor: colors.white,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 12,
  },
  cardHidden: { opacity: 0.75 },
  cardTop: { flexDirection: "row", alignItems: "flex-start" },
  thumb: { width: 56, height: 56, borderRadius: 12, marginRight: 10 },
  cardInfo: { flex: 1, minWidth: 0 },
  name: { fontSize: 16, fontWeight: "700", color: colors.text },
  meta: { fontSize: 12, color: colors.muted, marginTop: 2 },
  price: { fontSize: 14, fontWeight: "700", color: colors.maroon, marginTop: 4 },
  stock: { fontSize: 13, fontWeight: "600", color: colors.muted, marginTop: 2 },
  stockLow: { color: colors.red },
  hiddenNote: { fontSize: 12, color: colors.muted, marginTop: 4 },
  switchBox: { alignItems: "center", marginLeft: 8 },
  switchLabel: { fontSize: 11, color: colors.muted, marginTop: 2 },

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
  deleteButton: { borderColor: colors.red },
  actionText: { fontSize: 14, fontWeight: "700", color: colors.maroon },

  overlay: { flex: 1, backgroundColor: "rgba(0,0,0,0.5)", alignItems: "center", justifyContent: "center", padding: 20 },
  dialog: { width: "100%", maxWidth: 380, backgroundColor: colors.cream, borderRadius: radius.lg, padding: 20 },
  dialogTitle: { fontSize: 18, fontWeight: "800", color: colors.maroon },
  dialogText: { fontSize: 14, color: colors.text, marginTop: 8 },
  dialogRow: { flexDirection: "row", gap: 12, marginTop: 18 },
  dialogButton: { flex: 1, minHeight: 44, borderRadius: radius.md, alignItems: "center", justifyContent: "center" },
  cancelButton: { borderWidth: 1, borderColor: colors.maroon },
  cancelText: { fontSize: 15, fontWeight: "700", color: colors.maroon },
  confirmButton: { backgroundColor: colors.red },
  confirmText: { fontSize: 15, fontWeight: "700", color: colors.white },
});
