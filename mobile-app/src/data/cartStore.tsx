import { createContext, useContext, useMemo, useState, type ReactNode } from "react";
import type { MenuItem } from "./menuData";

// One line in the cart: the item and how many the student wants
export type CartLine = {
  item: MenuItem;
  quantity: number;
};

type CartContextValue = {
  lines: CartLine[];
  totalCount: number; // total number of pieces, shown as the badge on the Cart tab
  subtotal: number;
  deliveryFee: number;
  total: number;
  addItem: (item: MenuItem) => void;
  increase: (itemId: string) => void;
  decrease: (itemId: string) => void; // removes the line when the quantity reaches 0
  removeItem: (itemId: string) => void; // removes the whole line at once
  clearCart: () => void;
};

// Pickup only for now, so there is no delivery fee
const DELIVERY_FEE = 0;

const CartContext = createContext<CartContextValue | null>(null);

// Wrap the whole app with this once (in the root _layout.tsx)
export function CartProvider({ children }: { children: ReactNode }) {
  // TODO: replace this local state with the cart API after the backend is ready
  const [lines, setLines] = useState<CartLine[]>([]);

  // Add one piece. A new item creates a line; an existing item increases its quantity.
  // The quantity can never go above the available stock.
  const addItem = (item: MenuItem) => {
    setLines((current) => {
      const existing = current.find((line) => line.item.id === item.id);

      if (!existing) {
        return item.stock > 0 ? [...current, { item, quantity: 1 }] : current;
      }

      if (existing.quantity >= item.stock) return current; // no more stock

      return current.map((line) =>
        line.item.id === item.id ? { ...line, quantity: line.quantity + 1 } : line
      );
    });
  };

  const increase = (itemId: string) => {
    setLines((current) =>
      current.map((line) =>
        line.item.id === itemId && line.quantity < line.item.stock
          ? { ...line, quantity: line.quantity + 1 }
          : line
      )
    );
  };

  const decrease = (itemId: string) => {
    setLines((current) =>
      current
        .map((line) => (line.item.id === itemId ? { ...line, quantity: line.quantity - 1 } : line))
        .filter((line) => line.quantity > 0) // quantity 0 removes the line
    );
  };

  // Remove a whole line at once (used by the long-press delete in the Cart screen)
  const removeItem = (itemId: string) => {
    setLines((current) => current.filter((line) => line.item.id !== itemId));
  };

  const clearCart = () => setLines([]);

  // Totals are recalculated only when the cart changes
  const value = useMemo<CartContextValue>(() => {
    const subtotal = lines.reduce((sum, line) => sum + line.item.price * line.quantity, 0);
    const totalCount = lines.reduce((sum, line) => sum + line.quantity, 0);

    return {
      lines,
      totalCount,
      subtotal,
      deliveryFee: DELIVERY_FEE,
      total: subtotal + DELIVERY_FEE,
      addItem,
      increase,
      decrease,
      removeItem,
      clearCart,
    };
  }, [lines]);

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

// Use this hook in any screen or component to read or change the cart
export function useCart(): CartContextValue {
  const context = useContext(CartContext);
  if (!context) throw new Error("useCart must be used inside <CartProvider>");
  return context;
}