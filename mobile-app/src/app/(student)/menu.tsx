import { useCallback, useEffect, useState } from "react";
import { View, Text, TextInput, FlatList, StyleSheet } from "react-native";
import { useFocusEffect, useLocalSearchParams } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { colors } from "../../constants/theme";
import { ALL_ID } from "../../data/menuData";
import { useMenu } from "../../data/menuStore";
import CategoryChips from "../../components/CategoryChips";
import MenuItemCard from "../../components/MenuItemCard";
import ScreenHeader from "../../components/ScreenHeader";

export default function Menu() {
  const { getItemsForCategory, getMainCategories, getSubCategories, error, reload } = useMenu();
  // Category (and optional sub-category) sent from Home chips or the drawer
  const { category, sub } = useLocalSearchParams<{ category?: string; sub?: string }>();

  const [selectedMain, setSelectedMain] = useState(ALL_ID); // Fast Food, Desi...
  const [selectedSub, setSelectedSub] = useState<string | null>(null); // Burgers, Pizza...
  const [search, setSearch] = useState("");
  const [refreshing, setRefreshing] = useState(false);

  // When another screen sends a category, select it here
  useEffect(() => {
    if (category) {
      setSelectedMain(category);
      setSelectedSub(sub ?? null);
    }
  }, [category, sub]);

  // Every time the Menu tab is opened, get the latest menu (Hidden items disappear, stock is fresh)
  useFocusEffect(
    useCallback(() => {
      reload();
    }, [reload])
  );

  // Pull down to refresh
  const onRefresh = async () => {
    setRefreshing(true);
    await reload();
    setRefreshing(false);
  };

  // Main chips: All + Fast Food + Desi + Drinks + Snacks
  const mainChips = [{ id: ALL_ID, name: "All" }, ...getMainCategories()];

  // Sub chips appear only when a main category is selected.
  // The first chip ("All") shows everything of that main category.
  const subChips =
    selectedMain === ALL_ID
      ? []
      : [{ id: selectedMain, name: "All" }, ...getSubCategories(selectedMain)];

  // The most specific selected category decides which items are shown
  const activeCategoryId = selectedSub ?? selectedMain;
  const items = getItemsForCategory(activeCategoryId).filter((item) =>
    item.name.toLowerCase().includes(search.trim().toLowerCase())
  );

  const handleMainSelect = (id: string) => {
    setSelectedMain(id);
    setSelectedSub(null); // reset the sub-category when the main one changes
  };

  const handleSubSelect = (id: string) => {
    // The "All" sub chip has the same id as the main category, so it clears the sub selection
    setSelectedSub(id === selectedMain ? null : id);
  };

  return (
    <View style={styles.screen}>
      {/* Maroon header with back arrow, title and search box */}
      <ScreenHeader title="Menu">
        <View style={styles.search}>
          <Ionicons name="search" size={20} color={colors.muted} />
          <TextInput
            style={styles.searchInput}
            placeholder="Search for food..."
            placeholderTextColor={colors.muted}
            value={search}
            onChangeText={setSearch}
            autoCorrect={false}
            maxFontSizeMultiplier={1.15}
          />
        </View>
      </ScreenHeader>

      <View style={styles.body}>
        <CategoryChips chips={mainChips} selectedId={selectedMain} onSelect={handleMainSelect} />

        {subChips.length > 0 && (
          <CategoryChips
            chips={subChips}
            selectedId={selectedSub ?? selectedMain}
            onSelect={handleSubSelect}
          />
        )}

        <FlatList
          data={items}
          keyExtractor={(item) => item.id}
          renderItem={({ item }) => <MenuItemCard item={item} />}
          refreshing={refreshing}
          onRefresh={onRefresh}
          contentContainerStyle={styles.list}
          showsVerticalScrollIndicator={false}
          ListEmptyComponent={<Text style={styles.empty}>{error ?? "No items found."}</Text>}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.maroon },

  search: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: colors.cream,
    borderRadius: 12,
    paddingHorizontal: 14,
    marginTop: 14,
  },
  searchInput: {
    flex: 1,
    minWidth: 0,
    paddingVertical: 11,
    marginLeft: 10,
    fontSize: 15,
    color: colors.maroon,
  },

  body: {
    flex: 1,
    backgroundColor: colors.cream,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    paddingTop: 12,
  },
  list: { paddingHorizontal: 16, paddingTop: 10, paddingBottom: 24 },
  empty: { textAlign: "center", color: colors.muted, marginTop: 40 },
});