import { Tabs } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { colors } from "../../constants/theme";
import { useCart } from "../../data/cartStore";
import { useAuth } from "../../data/authStore";
import { usePushRegistration } from "../../hooks/usePushRegistration";

// Layout for STUDENT screens only: the bottom tab bar
export default function StudentLayout() {
  const { totalCount } = useCart();
  const { token, user } = useAuth();

  // Registers this phone for push notifications after a Student logs in (does nothing on the web)
  usePushRegistration(token, user?.role);

  return (
    <Tabs
      screenOptions={{
        headerShown: false, // every screen draws its own header
        tabBarActiveTintColor: colors.orange,
        tabBarInactiveTintColor: "#D9B8BC",
        tabBarStyle: { backgroundColor: colors.maroon, borderTopWidth: 0, borderTopLeftRadius: 26, borderTopRightRadius: 26, elevation: 0 },
        tabBarLabelStyle: { fontSize: 12, fontWeight: "600" },
      }}
    >
      <Tabs.Screen
        name="home"
        options={{
          title: "Home",
          // "color as string": the tab bar types the colour as possibly null, the icon wants a plain string
          tabBarIcon: ({ color, size }) => <Ionicons name="home" size={size} color={color as string} />,
        }}
      />
      <Tabs.Screen
        name="menu"
        options={{
          title: "Menu",
          tabBarIcon: ({ color, size }) => <Ionicons name="restaurant" size={size} color={color as string} />,
        }}
      />
      <Tabs.Screen
        name="cart"
        options={{
          title: "Cart",
          // Small orange badge with the number of items in the cart (hidden when empty)
          tabBarBadge: totalCount > 0 ? totalCount : undefined,
          tabBarBadgeStyle: { backgroundColor: colors.orange, color: colors.white, fontSize: 11 },
          tabBarIcon: ({ color, size }) => <Ionicons name="cart" size={size} color={color as string} />,
        }}
      />
      <Tabs.Screen
        name="orders"
        options={{
          title: "Orders",
          tabBarIcon: ({ color, size }) => <Ionicons name="receipt" size={size} color={color as string} />,
        }}
      />
      <Tabs.Screen
        name="profile"
        options={{
          title: "Profile",
          tabBarIcon: ({ color, size }) => <Ionicons name="person" size={size} color={color as string} />,
        }}
      />
    </Tabs>
  );
}
