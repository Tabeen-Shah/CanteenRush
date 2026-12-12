import { createContext, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import type { MenuItem } from "./menuData";
import { MAX_PER_ITEM } from "../constants/limits";
import { useMenu } from "./menuStore";

// One line in the cart: the item and how many the student wants
export type CartLine = {
  item: MenuItem;
  quantity: number;
};

type CartContextValue = {
  lines: CartLine[];
  totalCount: number; // pieces that can be bought now (shown as the badge on the Cart tab)
  subtotal: number;
  total: number;
  notice: string; // e.g. "Zinger Burger is sold out." (empty = nothing to tell)
  hasSoldOut: boolean; // true while the cart holds an item that is finished
  addItem: (item: MenuItem) => void;
  increase: (itemId: string) => void;
  decrease: (itemId: string) => void; // removes the line when the quantity reaches 0
  removeItem: (itemId: string) => void; // removes the whole line at once
  removeSoldOut: () => void;
  clearNotice: () => void;
  clearCart: () => void;
};

const limitOf = (item: MenuItem) => Math.min(item.stock, MAX_PER_ITEM);

// An item with no stock left (or hidden by the staff) cannot be bought
export const isSoldOut = (line: CartLine) => line.item.stock <= 0;

const CartContext = createContext<CartContextValue | null>(null);

// Wrap the whole app with this once (in the root _layout.tsx, inside MenuProvider)
export function CartProvider({ children }: { children: ReactNode }) {
  const { items: menuItems } = useMenu();
  const [lines, setLines] = useState<CartLine[]>([]);
  const [notice, setNotice] = useState("");

  const linesRef = useRef(lines);
  linesRef.current = lines;

  // Every time the menu is loaded again, match the cart with the real stock
  useEffect(() => {
    const current = linesRef.current;
    if (menuItems.length === 0 || current.length === 0) return;

    const fresh = new Map(menuItems.map((item) => [item.id, item]));
    const messages: string[] = [];
    let changed = false;

    const next = current.map((line) => {
      const latest = fresh.get(line.item.id);
      const stock = latest ? latest.stock : 0; // not in the menu any more = not available

      if (stock <= 0) {
        if (line.item.stock > 0) messages.push(`${line.item.name} is sold out.`);
        if (line.item.stock !== 0) changed = true;
        return { item: { ...(latest ?? line.item), stock: 0 }, quantity: line.quantity };
      }

      const limit = limitOf(latest!);
      const quantity = Math.min(line.quantity, limit);
      if (quantity < line.quantity) messages.push(`Only ${limit} left of ${latest!.name}.`);
      if (quantity !== line.quantity || latest!.stock !== line.item.stock) changed = true;
      return { item: latest!, quantity };
    });

    if (changed) setLines(next);
    if (messages.length > 0) setNotice(messages.join(" "));
  }, [menuItems]);

  // Add one piece. A new item creates a line; an existing item increases its quantity.
  const addItem = (item: MenuItem) => {
    setLines((current) => {
      const existing = current.find((line) => line.item.id === item.id);

      if (!existing) {
        return item.stock > 0 ? [...current, { item, quantity: 1 }] : current;
      }
      if (existing.quantity >= limitOf(item)) return current;

      return current.map((line) =>
        line.item.id === item.id ? { ...line, quantity: line.quantity + 1 } : line
      );
    });
  };

  const increase = (itemId: string) => {
    setLines((current) =>
      current.map((line) =>
        line.item.id === itemId && line.quantity < limitOf(line.item)
          ? { ...line, quantity: line.quantity + 1 }
          : line
      )
    );
  };

  const decrease = (itemId: string) => {
    setLines((current) =>
      current
        .map((line) => (line.item.id === itemId ? { ...line, quantity: line.quantity - 1 } : line))
        .filter((line) => line.quantity > 0)
    );
  };

  const removeItem = (itemId: string) => {
    setLines((current) => current.filter((line) => line.item.id !== itemId));
  };

  const removeSoldOut = () => {
    setLines((current) => current.filter((line) => !isSoldOut(line)));
    setNotice("");
  };

  const clearCart = () => {
    setLines([]);
    setNotice("");
  };

  const value = useMemo<CartContextValue>(() => {
    const buyable = lines.filter((line) => !isSoldOut(line));
    const subtotal = buyable.reduce((sum, line) => sum + line.item.price * line.quantity, 0);
    const totalCount = buyable.reduce((sum, line) => sum + line.quantity, 0);

    return {
      lines,
      totalCount,
      subtotal,
      total: subtotal,
      notice,
      hasSoldOut: buyable.length !== lines.length,
      addItem,
      increase,
      decrease,
      removeItem,
      removeSoldOut,
      clearNotice: () => setNotice(""),
      clearCart,
    };
  }, [lines, notice]);

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

// Use this hook in any screen or component to read or change the cart
export function useCart(): CartContextValue {
  const context = useContext(CartContext);
  if (!context) throw new Error("useCart must be used inside <CartProvider>");
  return context;
}