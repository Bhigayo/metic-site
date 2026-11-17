import { createContext, useContext } from "react";
import type { CartLine } from "./cart";

export type Cart = {
  lines: CartLine[];
  add: (slug: string, size: string, qty?: number) => void;
  setQty: (slug: string, size: string, qty: number) => void;
  clear: () => void;
  open: boolean;
  setOpen: (o: boolean) => void;
};
export const CartContext = createContext<Cart | null>(null);
export const useCart = () => useContext(CartContext)!;
