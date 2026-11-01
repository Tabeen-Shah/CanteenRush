import type { ImageSourcePropType } from "react-native";

// A category. parentId = null means it is a main category (Fast Food, Desi...).
// A sub-category points to its parent (Burgers -> Fast Food).
export type Category = {
  id: string;
  name: string;
  parentId: string | null;
};

export type MenuItem = {
  id: string; // the server's itemId, e.g. "M-001"
  name: string;
  price: number;
  stock: number; // 0 = out of stock
  categoryId: string;
  isPopular: boolean;
  image?: ImageSourcePropType; // add real photos later with require(...)
};

// Special id used by the "All" chip (it is not a real category)
export const ALL_ID = "all";

// ===== PROMO DEALS =====
export type Promo = {
  id: string;
  title: string;
  subtitle: string;
  image?: ImageSourcePropType; // add a real photo later with require(...)
};

// DUMMY DATA: canteen deals. Add or remove items here and the slider updates itself.
export const promos: Promo[] = [
  { id: "1", title: "Fresh Food\nBetter Mood", subtitle: "Order now, pick up fast" },
  { id: "2", title: "Combo Deal\nSave 20%", subtitle: "Burger + Fries + Drink" },
  { id: "3", title: "Desi Special\nBiryani Day", subtitle: "Every Friday at the canteen" },
];