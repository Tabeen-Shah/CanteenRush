import type { ImageSourcePropType } from "react-native";

// A category. parentId = null means it is a main category (Fast Food, Desi...).
// A sub-category points to its parent (Burgers -> Fast Food).
export type Category = {
  id: string;
  name: string;
  parentId: string | null;
};

export type MenuItem = {
  id: string; // the server's itemId, e.g. "CR-001"
  name: string;
  price: number;
  stock: number; // 0 = out of stock
  categoryId: string;
  isPopular: boolean;
  description?: string;
  image?: ImageSourcePropType; // the picture the staff added (comes from the server)
};

// Special id used by the "All" chip (it is not a real category)
export const ALL_ID = "all";