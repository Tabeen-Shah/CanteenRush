import { Stack } from "expo-router";
import { AuthProvider } from "../data/authStore";
import { MenuProvider } from "../data/menuStore";
import { CartProvider } from "../data/cartStore";

// Root layout: no default header; shared login state, menu and cart for every screen
export default function RootLayout() {
  return (
    <AuthProvider>
      <MenuProvider>
        <CartProvider>
          <Stack screenOptions={{ headerShown: false }} />
        </CartProvider>
      </MenuProvider>
    </AuthProvider>
  );
}