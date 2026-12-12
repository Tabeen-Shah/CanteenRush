import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { getJson, imageUri } from "../config";
import { useAuth } from "./authStore";
import { ALL_ID, type Category, type MenuItem } from "./menuData";

// One item exactly as the backend sends it
type ServerItem = {
  itemId: string;
  name: string;
  category: string;
  subCategory: string;
  description?: string;
  imageUrl?: string; // e.g. "/uploads/menu/ab12cd.jpg"
  price: number;
  stockQty: number;
  isAvailable: boolean;
  isPopular: boolean;
};

type MenuContextValue = {
  items: MenuItem[];
  categories: Category[];
  loading: boolean;
  error: string | null;
  reload: () => Promise<void>;
  getMainCategories: () => Category[];
  getSubCategories: (parentId: string) => Category[];
  getItemsForCategory: (categoryId: string) => MenuItem[];
};

const MenuContext = createContext<MenuContextValue | null>(null);

// "Fast Food" -> "fast-food" (a safe id made from a name)
const slug = (text: string) =>
  text.trim().toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

// Converts the server items into the shape the app screens already use,
// and builds the category list from the items themselves
function buildMenu(serverItems: ServerItem[]) {
  const categories: Category[] = [];
  const items: MenuItem[] = [];
  const seen = new Set<string>();

  for (const s of serverItems) {
    const mainId = slug(s.category);
    if (!seen.has(mainId)) {
      seen.add(mainId);
      categories.push({ id: mainId, name: s.category, parentId: null });
    }

    // An item belongs to its sub-category if it has one, otherwise to the main category
    let categoryId = mainId;
    if (s.subCategory) {
      const subId = `${mainId}-${slug(s.subCategory)}`;
      if (!seen.has(subId)) {
        seen.add(subId);
        categories.push({ id: subId, name: s.subCategory, parentId: mainId });
      }
      categoryId = subId;
    }

    items.push({
      id: s.itemId,
      name: s.name,
      price: s.price,
      // An item that staff marked "not available" counts as out of stock
      stock: s.isAvailable ? s.stockQty : 0,
      categoryId,
      isPopular: s.isPopular,
      description: s.description,
      // The picture is loaded from the server; no picture = the app shows an icon
      image: s.imageUrl ? { uri: imageUri(s.imageUrl) } : undefined,
    });
  }

  return { categories, items };
}

// Wrap the app with this once (inside AuthProvider, in the root _layout.tsx)
export function MenuProvider({ children }: { children: ReactNode }) {
  const { token } = useAuth();

  const [items, setItems] = useState<MenuItem[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!token) return;

    setLoading(true);
    const result = await getJson("/menu", token);
    setLoading(false);

    if (!result.success || !result.data) {
      setError(result.error?.message ?? "Could not load the menu.");
      return;
    }

    const built = buildMenu(result.data.items as ServerItem[]);
    setItems(built.items);
    setCategories(built.categories);
    setError(null);
  }, [token]);

  // Load the menu after login; clear it after logout
  useEffect(() => {
    if (token) {
      load();
    } else {
      setItems([]);
      setCategories([]);
    }
  }, [token, load]);

  const value = useMemo<MenuContextValue>(() => {
    const getMainCategories = () => categories.filter((c) => c.parentId === null);
    const getSubCategories = (parentId: string) => categories.filter((c) => c.parentId === parentId);

    // A main category also includes the items of its sub-categories
    const getItemsForCategory = (categoryId: string) => {
      if (categoryId === ALL_ID) return items;
      const ids = [categoryId, ...getSubCategories(categoryId).map((sub) => sub.id)];
      return items.filter((item) => ids.includes(item.categoryId));
    };

    return {
      items,
      categories,
      loading,
      error,
      reload: load,
      getMainCategories,
      getSubCategories,
      getItemsForCategory,
    };
  }, [items, categories, loading, error, load]);

  return <MenuContext.Provider value={value}>{children}</MenuContext.Provider>;
}

// Use this hook in any screen to read the menu
export function useMenu(): MenuContextValue {
  const context = useContext(MenuContext);
  if (!context) throw new Error("useMenu must be used inside <MenuProvider>");
  return context;
}