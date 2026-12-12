import { useCallback, useEffect, useRef, useState } from "react";
import { View, FlatList, StyleSheet, useWindowDimensions } from "react-native";
import { useFocusEffect } from "expo-router";
import { colors } from "../constants/theme";
import { getJson, imageUri } from "../config";
import { useAuth } from "../data/authStore";
import type { ServerPromo } from "../data/promoData";
import PromoBanner from "./PromoBanner";

const SIDE_MARGIN = 16;
const AUTO_SLIDE_MS = 4000;

// Sliding banners with dots. The deals come from the server (the staff adds them).
// It also moves to the next banner by itself. No deals = nothing is shown.
export default function PromoSlider() {
  const { token } = useAuth();
  const { width: screenWidth } = useWindowDimensions();
  const slideWidth = Math.min(screenWidth, 700) - SIDE_MARGIN * 2;

  const [promos, setPromos] = useState<ServerPromo[]>([]);
  const listRef = useRef<FlatList>(null);
  const activeRef = useRef(0); // current index, readable inside the timer
  const [active, setActive] = useState(0); // current index, used to draw the dots

  const goTo = (index: number) => {
    activeRef.current = index;
    setActive(index);
  };

  // Every time Home is opened, get the latest deals
  useFocusEffect(
    useCallback(() => {
      if (!token) return;
      getJson("/promos", token).then((result) => {
        if (result.success && result.data) {
          setPromos(result.data.promos as ServerPromo[]);
          goTo(0);
        }
      });
    }, [token])
  );

  // Auto-slide to the next banner, and go back to the first after the last
  useEffect(() => {
    if (promos.length < 2) return;
    const timer = setInterval(() => {
      const next = (activeRef.current + 1) % promos.length;
      listRef.current?.scrollToIndex({ index: next, animated: true });
      goTo(next);
    }, AUTO_SLIDE_MS);
    return () => clearInterval(timer);
  }, [promos.length]);

  if (promos.length === 0) return null;

  return (
    <View style={{ width: slideWidth, marginHorizontal: SIDE_MARGIN, alignSelf: "center" }}>
      <FlatList
        ref={listRef}
        data={promos}
        keyExtractor={(promo) => promo._id}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        getItemLayout={(_, index) => ({ length: slideWidth, offset: slideWidth * index, index })}
        onMomentumScrollEnd={(event) => goTo(Math.round(event.nativeEvent.contentOffset.x / slideWidth))}
        renderItem={({ item }) => (
          <View style={{ width: slideWidth }}>
            <PromoBanner
              title={item.title}
              subtitle={item.subtitle}
              image={item.imageUrl ? { uri: imageUri(item.imageUrl) } : undefined}
            />
          </View>
        )}
      />

      {promos.length > 1 && (
        <View style={styles.dots}>
          {promos.map((promo, index) => (
            <View key={promo._id} style={[styles.dot, index === active && styles.dotActive]} />
          ))}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  dots: { flexDirection: "row", justifyContent: "center", marginTop: 8, gap: 6 },
  dot: { width: 7, height: 7, borderRadius: 4, backgroundColor: colors.border },
  dotActive: { width: 20, backgroundColor: colors.maroon },
});