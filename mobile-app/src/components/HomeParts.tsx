import { useEffect, useRef, useState } from "react";
import {
  View,
  Text,
  Image,
  FlatList,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  useWindowDimensions,
} from "react-native";
import Animated, {
  Easing,
  FadeInDown,
  FadeInLeft,
  FadeOut,
  interpolate,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";
import { Ionicons } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { colors } from "../constants/theme";
import { ALL_ID, promos } from "../data/menuData";
import { useMenu } from "../data/menuStore";
import PromoBanner from "./PromoBanner";

// ===== PROMO SLIDER =====

const SIDE_MARGIN = 16;
const AUTO_SLIDE_MS = 4000;

// Sliding promo banners with dots. It also moves to the next banner by itself.
export function PromoSlider() {
  const { width: screenWidth } = useWindowDimensions();
  const slideWidth = screenWidth - SIDE_MARGIN * 2;

  const listRef = useRef<FlatList>(null);
  const activeRef = useRef(0); // current index, readable inside the timer
  const [active, setActive] = useState(0); // current index, used to draw the dots

  const goTo = (index: number) => {
    activeRef.current = index;
    setActive(index);
  };

  // Auto-slide to the next banner, and go back to the first after the last
  useEffect(() => {
    if (promos.length < 2) return;

    const timer = setInterval(() => {
      const next = (activeRef.current + 1) % promos.length;
      listRef.current?.scrollToIndex({ index: next, animated: true });
      goTo(next);
    }, AUTO_SLIDE_MS);

    return () => clearInterval(timer); // stop the timer when the screen closes
  }, []);

  return (
    <View style={{ width: slideWidth, marginHorizontal: SIDE_MARGIN }}>
      <FlatList
        ref={listRef}
        data={promos}
        keyExtractor={(promo) => promo.id}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        getItemLayout={(_, index) => ({ length: slideWidth, offset: slideWidth * index, index })}
        // When the user swipes by hand, update the dots
        onMomentumScrollEnd={(event) => {
          goTo(Math.round(event.nativeEvent.contentOffset.x / slideWidth));
        }}
        renderItem={({ item }) => (
          <View style={{ width: slideWidth }}>
            <PromoBanner title={item.title} subtitle={item.subtitle} image={item.image} />
          </View>
        )}
      />

      <View style={styles.dots}>
        {promos.map((promo, index) => (
          <View key={promo.id} style={[styles.dot, index === active && styles.dotActive]} />
        ))}
      </View>
    </View>
  );
}

// ===== CATEGORY DRAWER =====

// Icon for each main category. Categories added later by staff get a default icon.
const CATEGORY_ICONS: Record<string, keyof typeof Ionicons.glyphMap> = {
  "fast-food": "fast-food-outline",
  desi: "restaurant-outline",
  drinks: "cafe-outline",
  snacks: "nutrition-outline",
};
const DEFAULT_ICON: keyof typeof Ionicons.glyphMap = "grid-outline";

// Gap between the floating card and the screen edges
const CARD_GAP = 10;

type MainRowProps = {
  name: string;
  icon: keyof typeof Ionicons.glyphMap;
  expanded: boolean;
  onPress: () => void;
};

// One main category row. The arrow rotates smoothly when the row opens or closes.
function MainRow({ name, icon, expanded, onPress }: MainRowProps) {
  const rotation = useSharedValue(0);

  useEffect(() => {
    rotation.value = withTiming(expanded ? 1 : 0, { duration: 220 });
  }, [expanded]);

  const arrowStyle = useAnimatedStyle(() => ({
    transform: [{ rotate: `${interpolate(rotation.value, [0, 1], [0, 180])}deg` }],
  }));

  return (
    <Pressable style={[styles.mainRow, expanded && styles.mainRowActive]} onPress={onPress}>
      {/* Orange bar on the left of the open category */}
      {expanded && <View style={styles.activeBar} />}

      <View style={styles.iconCircle}>
        <Ionicons name={icon} size={20} color={colors.orangeLight} />
      </View>
      <Text style={styles.mainText}>{name}</Text>

      <Animated.View style={arrowStyle}>
        <Ionicons name="chevron-down" size={20} color={colors.cream} />
      </Animated.View>
    </Pressable>
  );
}

type DrawerProps = {
  visible: boolean;
  name: string; // student name shown in the greeting
  onClose: () => void;
  // mainId = Fast Food / Desi..., subId = Burgers / Pizza... (optional)
  onSelect: (mainId: string, subId?: string) => void;
};

// Floating side card opened by the hamburger button: main categories that expand into sub-categories
export function CategoryDrawer({ visible, name, onClose, onSelect }: DrawerProps) {
  const insets = useSafeAreaInsets();
    const { getMainCategories, getSubCategories } = useMenu();
  const { width } = useWindowDimensions();
  const panelWidth = width * 0.8;

  // Which main category is currently expanded (only one at a time)
  const [expandedId, setExpandedId] = useState<string | null>(null);

  // "mounted" keeps the Modal on screen until the closing animation has finished
  const [mounted, setMounted] = useState(false);

  // 0 = closed, 1 = fully open
  const progress = useSharedValue(0);

  useEffect(() => {
    if (visible) {
      setMounted(true);
      progress.value = withTiming(1, { duration: 320, easing: Easing.out(Easing.cubic) });
      return;
    }

    // Slide out first, then remove the Modal
    progress.value = withTiming(0, { duration: 220, easing: Easing.in(Easing.cubic) });
    const timer = setTimeout(() => setMounted(false), 230);
    return () => clearTimeout(timer);
  }, [visible]);

  // The card slides fully out of the screen (including its left gap)
  const panelStyle = useAnimatedStyle(() => ({
    transform: [
      { translateX: interpolate(progress.value, [0, 1], [-(panelWidth + CARD_GAP), 0]) },
    ],
  }));

  const backdropStyle = useAnimatedStyle(() => ({
    opacity: progress.value,
  }));

  const toggle = (id: string) => setExpandedId((current) => (current === id ? null : id));

  return (
    <Modal visible={mounted} transparent animationType="none" onRequestClose={onClose}>
      <View style={styles.overlay}>
        {/* Dark area behind the card; tapping it closes the drawer */}
        <Animated.View style={[styles.backdrop, backdropStyle]}>
          <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />
        </Animated.View>

        {/* Floating card: gaps on top, bottom and left, all corners rounded */}
        <Animated.View
          style={[
            styles.panel,
            {
              width: panelWidth,
              top: insets.top + CARD_GAP,
              bottom: insets.bottom + CARD_GAP,
            },
            panelStyle,
          ]}
        >
          {/* Close button sits alone in the top-right corner of the card */}
          <Pressable onPress={onClose} hitSlop={12} style={styles.closeButton}>
            <Ionicons name="close" size={20} color={colors.cream} />
          </Pressable>

          {/* Top: logo and greeting */}
          <View style={styles.topRow}>
            <Image
              source={require("../../assets/images/cr-logo-splash.png")}
              style={styles.logo}
              resizeMode="contain"
            />
            <View style={styles.helloBox}>
              <Text style={styles.hello}>Hello, {name} 👋</Text>
              <Text style={styles.helloSub}>What are you craving?</Text>
            </View>
          </View>

          {/* Small orange accent line under the header */}
          <View style={styles.accentLine} />

          <Text style={styles.sectionLabel}>CATEGORIES</Text>

          <ScrollView showsVerticalScrollIndicator={false}>
            {/* Show everything */}
            <Animated.View entering={FadeInLeft.delay(100).duration(300)}>
              <Pressable style={styles.mainRow} onPress={() => onSelect(ALL_ID)}>
                <View style={styles.iconCircle}>
                  <Ionicons name="apps-outline" size={20} color={colors.orangeLight} />
                </View>
                <Text style={styles.mainText}>All Items</Text>
              </Pressable>
            </Animated.View>

            {getMainCategories().map((main, index) => {
              const expanded = expandedId === main.id;
              return (
                // Each row glides in from the left, one after another
                <Animated.View
                  key={main.id}
                  entering={FadeInLeft.delay(160 + index * 60).duration(300)}
                >
                  <MainRow
                    name={main.name}
                    icon={CATEGORY_ICONS[main.id] ?? DEFAULT_ICON}
                    expanded={expanded}
                    onPress={() => toggle(main.id)}
                  />

                  {expanded && (
                    <View style={styles.subList}>
                      {/* First option opens the whole main category */}
                      <Animated.View entering={FadeInDown.duration(220)} exiting={FadeOut.duration(100)}>
                        <Pressable style={styles.subRow} onPress={() => onSelect(main.id)}>
                          <Text style={styles.subText}>All {main.name}</Text>
                        </Pressable>
                      </Animated.View>

                      {getSubCategories(main.id).map((sub, subIndex) => (
                        <Animated.View
                          key={sub.id}
                          entering={FadeInDown.delay((subIndex + 1) * 50).duration(220)}
                          exiting={FadeOut.duration(100)}
                        >
                          <Pressable style={styles.subRow} onPress={() => onSelect(main.id, sub.id)}>
                            <Text style={styles.subText}>{sub.name}</Text>
                          </Pressable>
                        </Animated.View>
                      ))}
                    </View>
                  )}
                </Animated.View>
              );
            })}
          </ScrollView>
        </Animated.View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  // Slider
  dots: { flexDirection: "row", justifyContent: "center", marginTop: 8, gap: 6 },
  dot: { width: 7, height: 7, borderRadius: 4, backgroundColor: colors.border },
  dotActive: { width: 20, backgroundColor: colors.maroon },

  // Drawer
  overlay: { flex: 1 },
  backdrop: { ...StyleSheet.absoluteFill, backgroundColor: "rgba(0,0,0,0.5)" },

  // Floating maroon card: soft shadow and a barely visible cream edge, no orange border
  panel: {
    position: "absolute",
    left: CARD_GAP,
    backgroundColor: colors.maroon,
    borderRadius: 24,
    paddingHorizontal: 18,
    paddingTop: 20,
    paddingBottom: 12,
    borderWidth: 1,
    borderColor: "rgba(255,248,240,0.12)",
    shadowColor: "#000",
    shadowOffset: { width: 4, height: 8 },
    shadowOpacity: 0.35,
    shadowRadius: 16,
    elevation: 16,
    overflow: "hidden",
  },

  // Round close button in the top-right corner of the card
  closeButton: {
    position: "absolute",
    top: 12,
    right: 12,
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: "rgba(255,255,255,0.12)",
    alignItems: "center",
    justifyContent: "center",
    zIndex: 2,
  },

  topRow: {
    flexDirection: "row",
    alignItems: "center",
    marginTop: 30,
    marginBottom: 14,
  },
  logo: { width: 46, height: 46, marginRight: 10 },
  helloBox: { flex: 1 },
  hello: { fontSize: 18, fontWeight: "800", color: colors.white },
  helloSub: { fontSize: 13, color: colors.orangeLight, marginTop: 2 },

  // Short orange line: the only "decoration" in orange besides the icons
  accentLine: {
    width: 40,
    height: 3,
    borderRadius: 2,
    backgroundColor: colors.orange,
    marginBottom: 16,
  },

  sectionLabel: {
    fontSize: 12,
    fontWeight: "700",
    letterSpacing: 1.5,
    color: "rgba(255,248,240,0.55)",
    marginBottom: 6,
  },

  mainRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 12,
    paddingHorizontal: 8,
    borderRadius: 14,
    borderBottomWidth: 1,
    borderBottomColor: "rgba(255,248,240,0.12)",
  },
  mainRowActive: { backgroundColor: "rgba(255,255,255,0.08)" },
  activeBar: {
    position: "absolute",
    left: 0,
    top: 10,
    bottom: 10,
    width: 3,
    borderRadius: 2,
    backgroundColor: colors.orange,
  },
  iconCircle: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: "rgba(255,255,255,0.1)",
    alignItems: "center",
    justifyContent: "center",
    marginRight: 12,
  },
  mainText: { flex: 1, fontSize: 17, fontWeight: "700", color: colors.cream },

  subList: { paddingLeft: 30, paddingBottom: 6 },
  subRow: { paddingVertical: 10, paddingLeft: 14 },
  subText: { fontSize: 15, color: colors.orangeLight },
});