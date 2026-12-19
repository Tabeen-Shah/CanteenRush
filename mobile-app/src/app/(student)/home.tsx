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
import AboutPanel from "../../components/AboutPanel";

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
  const [aboutOpen, setAboutOpen] = useState(false);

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
          {/* Left: menu button, then the app logo and name */}
          <View style={styles.leftGroup}>
            <Pressable hitSlop={10} onPress={() => setDrawerOpen(true)}>
              <Ionicons name="menu" size={28} color={colors.white} />
            </Pressable>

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
          </View>

          {/* Right: About and notifications */}
          <View style={styles.rightGroup}>
            <Pressable hitSlop={10} onPress={() => setAboutOpen(true)} style={styles.aboutButton}>
              <Ionicons name="information-circle-outline" size={25} color={colors.white} />
            </Pressable>
            <Pressable hitSlop={10} onPress={() => router.push("/notifications")}>
              <Ionicons name="notifications-outline" size={24} color={colors.white} />
            </Pressable>
          </View>
        </View>

        {/* Greeting on the left, university and department logos on the right */}
        <View style={styles.greetRow}>
          <View>
            <Text style={styles.greeting}>{getGreeting()}</Text>
            <Text style={styles.name}>{studentName}!</Text>
          </View>
        </View>

        {/* Tapping the search bar opens the Menu tab */}
        <Pressable style={styles.search} onPress={() => openMenu()}>
          <Ionicons name="search" size={20} color={colors.maroon} />
          <Text style={styles.searchText}>Search for food...</Text>
          <Ionicons name="options-outline" size={22} color={colors.maroon} />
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

      {/* About the app and the developer, opened by the info icon */}
      <AboutPanel visible={aboutOpen} onClose={() => setAboutOpen(false)} />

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
  leftGroup: { flexDirection: "row", alignItems: "center" },
  rightGroup: { flexDirection: "row", alignItems: "center" },
  aboutButton: { marginRight: 14 },

  brandRow: { flexDirection: "row", alignItems: "center", marginLeft: 12 },
  brandLogo: { width: 57, height: 54, marginRight: 8, marginVertical: -10 },
  brand: { fontSize: 20, fontWeight: "800", color: colors.white },
  brandRush: { color: colors.orange },

  greetRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginTop: 16 },
  logoPill: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: colors.cream,
    borderRadius: 16,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  ptutLogo: { width: 30, height: 30, marginRight: 6 },
  astcLogo: { width: 42, height: 29 },

  greeting: { fontSize: 15, color: colors.cream },
  name: { fontSize: 26, fontWeight: "800", color: colors.white },

  search: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: colors.cream,
    borderRadius: 28,
    paddingHorizontal: 18,
    minHeight: 52,
    marginTop: 16,
    shadowColor: "#000",
    shadowOpacity: 0.18,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
    elevation: 5,
  },
  searchText: { flex: 1, marginLeft: 10, fontSize: 15, color: colors.muted },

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

  // Extra space above and below, so the shadow of the cards is not cut off
  popularRow: { paddingHorizontal: 16, paddingTop: 4, paddingBottom: 18 },
});