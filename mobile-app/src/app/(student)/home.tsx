import { useCallback, useState } from "react";
import { View, Text, Image, Pressable, ScrollView, StyleSheet } from "react-native";
import { useFocusEffect, useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useAuth } from "../../data/authStore";
import { colors } from "../../constants/theme";
import { ALL_ID } from "../../data/menuData";
import { useMenu } from "../../data/menuStore";
import CategoryChips from "../../components/CategoryChips";
import MenuItemCard from "../../components/MenuItemCard";
import PromoSlider from "../../components/PromoSlider";
import { CategoryDrawer } from "../../components/HomeParts";

// Greeting changes with the time of day
const getGreeting = () => {
  const hour = new Date().getHours();
  if (hour < 12) return "Good Morning,";
  if (hour < 17) return "Good Afternoon,";
  return "Good Evening,";
};

export default function Home() {
  const router = useRouter();
  const { user } = useAuth();
  const { items: menuItems, getMainCategories, reload } = useMenu();
  // First name of the logged-in student (for example "Tabeen" from "Tabeen Shah")
  const studentName = user?.name.split(" ")[0] ?? "Student";
  const insets = useSafeAreaInsets();
  const [drawerOpen, setDrawerOpen] = useState(false);

  // Every time Home is opened, get the latest menu (what the staff changed shows up)
  useFocusEffect(
    useCallback(() => {
      reload();
    }, [reload])
  );

  // All + main categories, shown as chips
  const chips = [{ id: ALL_ID, name: "All" }, ...getMainCategories()];
  const popularItems = menuItems.filter((item) => item.isPopular);

  // Open the Menu tab, optionally with a category (and sub-category) already selected
  const openMenu = (categoryId?: string, subId?: string) => {
    const params: Record<string, string> = {};
    if (categoryId) params.category = categoryId;
    if (subId) params.sub = subId;
    router.push({ pathname: "/menu", params });
  };

  return (
    <View style={styles.screen}>
      {/* Maroon header: menu button, app logo and name, greeting, search */}
      <View style={[styles.header, { paddingTop: insets.top + 8 }]}>
        <View style={styles.topRow}>
          <Pressable hitSlop={10} onPress={() => setDrawerOpen(true)}>
            <Ionicons name="menu" size={28} color={colors.white} />
          </Pressable>

          {/* App logo and name */}
          <View style={styles.brandRow}>
            <Image
              source={require("../../../assets/images/cr-logo-splash.png")}
              style={styles.brandLogo}
              resizeMode="contain"
            />
            <Text style={styles.brand}>
              Canteen<Text style={styles.brandRush}>Rush</Text>
            </Text>
          </View>

          <Pressable hitSlop={10} onPress={() => router.push("/notifications")}>
            <Ionicons name="notifications-outline" size={24} color={colors.white} />
          </Pressable>
        </View>

        <Text style={styles.greeting}>{getGreeting()}</Text>
        <Text style={styles.name}>{studentName}!</Text>

        {/* Tapping the search bar opens the Menu tab */}
        <Pressable style={styles.search} onPress={() => openMenu()}>
          <Ionicons name="search" size={20} color={colors.muted} />
          <Text style={styles.searchText}>Search for food...</Text>
        </Pressable>
      </View>

      {/* Cream body with rounded top corners */}
      <ScrollView
        style={styles.body}
        contentContainerStyle={styles.bodyContent}
        showsVerticalScrollIndicator={false}
      >
        <PromoSlider />

        <View style={styles.chipsWrap}>
          <CategoryChips chips={chips} selectedId={ALL_ID} onSelect={(id) => openMenu(id)} />
        </View>

        <View style={styles.sectionRow}>
          <Text style={styles.sectionTitle}>Popular Items</Text>
          <Pressable onPress={() => openMenu()}>
            <Text style={styles.viewAll}>View All</Text>
          </Pressable>
        </View>

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.popularRow}
        >
          {popularItems.map((item) => (
            <MenuItemCard key={item.id} item={item} layout="tile" />
          ))}
        </ScrollView>
      </ScrollView>

      {/* Categories drawer opened by the hamburger button */}
      <CategoryDrawer
        visible={drawerOpen}
        name={studentName}
        onClose={() => setDrawerOpen(false)}
        onSelect={(mainId, subId) => {
          setDrawerOpen(false);
          openMenu(mainId, subId);
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.maroon },

  header: { paddingHorizontal: 20, paddingBottom: 20 },
  topRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },

  brandRow: { flexDirection: "row", alignItems: "center" },
  brandLogo: { width: 57, height: 54, marginRight: 8, marginVertical: -10 },
  brand: { fontSize: 20, fontWeight: "800", color: colors.white },
  brandRush: { color: colors.orange },

  greeting: { fontSize: 15, color: colors.cream, marginTop: 16 },
  name: { fontSize: 26, fontWeight: "800", color: colors.white },

  search: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: colors.cream,
    borderRadius: 12,
    paddingHorizontal: 14,
    minHeight: 46,
    marginTop: 16,
  },
  searchText: { marginLeft: 10, fontSize: 15, color: colors.muted },

  body: {
    flex: 1,
    backgroundColor: colors.cream,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
  },
  bodyContent: { paddingTop: 16, paddingBottom: 24 },
  chipsWrap: { marginTop: 8 },

  sectionRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: 16,
    marginTop: 16,
    marginBottom: 10,
  },
  sectionTitle: { fontSize: 18, fontWeight: "800", color: colors.maroon },
  viewAll: { fontSize: 14, fontWeight: "700", color: colors.orangeDark },

  popularRow: { paddingHorizontal: 16 },
});