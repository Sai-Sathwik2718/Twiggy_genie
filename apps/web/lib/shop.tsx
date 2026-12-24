"use client";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { ApiError, del, get, messageOf, post, put, type CartView, type Meta, type OrderView, type User } from "./api.ts";

export interface Addable { dish_id: string; name: string; restaurant: string }
interface Shop {
  user: User; meta: Meta; setUser: (u: User | null) => void;
  cart: CartView | null; orders: OrderView[] | null; loadError: string | null; reload: () => void;
  /** False while the live connection is down. */
  live: boolean;
  add: (dish: Addable, replace?: boolean) => Promise<void>;
  setQuantity: (dishId: string, quantity: number) => Promise<void>;
  clear: () => Promise<void>;
  cancel: (orderId: string) => Promise<void>;
  /** A dish from another restaurant, waiting for the user to agree to empty the cart. */
  conflict: Addable | null; dropConflict: () => void;
  notice: { text: string; bad: boolean } | null; notify: (text: string, bad?: boolean) => void;
}
const Context = createContext<Shop | null>(null);
export const useShop = () => useContext(Context)!;

/** The cart and orders shown everywhere. The server pushes every change, whoever made it: this page, Genie or another assistant. */
export function ShopProvider({ user, meta, setUser, children }: { user: User; meta: Meta; setUser: Shop["setUser"]; children: ReactNode }) {
  const [cart, setCart] = useState<CartView | null>(null);
  const [orders, setOrders] = useState<OrderView[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [live, setLive] = useState(true);
  const [connection, setConnection] = useState(0);
  const [conflict, setConflict] = useState<Addable | null>(null);
  const [notice, setNotice] = useState<Shop["notice"]>(null);
  const timer = useRef<number>(undefined);

  const notify = useCallback((text: string, bad = false) => {
    window.clearTimeout(timer.current);
    setNotice({ text, bad });
    timer.current = window.setTimeout(() => setNotice(null), bad ? 7000 : 3000);
  }, []);
  const putOrder = useCallback((o: OrderView) => setOrders((all) => {
    const rest = (all ?? []).filter((x) => x.order_id !== o.order_id);
    return [...rest, o].sort((a, b) => b.placed_at.localeCompare(a.placed_at));
  }), []);
  const reload = useCallback(() => {
    setLoadError(null);
    Promise.all([get<CartView>("/cart"), get<{ orders: OrderView[] }>("/orders")]).then(([c, o]) => {
      setCart(c);
      setOrders(o.orders);
    }, (err) => setLoadError(messageOf(err)));
  }, []);

  // A new budget, diet or address changes the warnings and ETA of the same cart.
  useEffect(reload, [reload, user]);
  useEffect(() => {
    const events = new EventSource("/api/events");
    let missed = connection > 0;
    events.addEventListener("ready", () => {
      setLive(true);
      if (missed) reload();
      missed = false;
    });
    events.addEventListener("cart", (e) => setCart(JSON.parse(e.data)));
    events.addEventListener("order", (e) => putOrder(JSON.parse(e.data)));
    let retry: number | undefined;
    events.onerror = () => {
      missed = true;
      setLive(false);
      // The browser gives up for good after a bad answer, such as the one a restarting server gives.
      if (events.readyState === EventSource.CLOSED) retry = window.setTimeout(() => setConnection((n) => n + 1), 5000);
    };
    return () => {
      window.clearTimeout(retry);
      events.close();
    };
  }, [user.id, connection, reload, putOrder]);

  const value = useMemo<Shop>(() => {
    const attempt = async (work: () => Promise<void>) => {
      try {
        await work();
      } catch (err) {
        notify(messageOf(err), true);
      }
    };
    return {
      user, meta, setUser, cart, orders, loadError, reload, live, conflict, dropConflict: () => setConflict(null), notice, notify,
      add: (dish, replace = false) => attempt(async () => {
        setConflict(null);
        try {
          setCart(await post<CartView>("/cart/items", { dish_id: dish.dish_id, ...(replace && { replace_cart: true }) }));
          notify(`Added ${dish.name}`);
        } catch (err) {
          if (!(err instanceof ApiError) || err.code !== "DIFFERENT_RESTAURANT") throw err;
          setConflict(dish);
        }
      }),
      setQuantity: (dishId, quantity) => attempt(async () => setCart(await put<CartView>(`/cart/items/${dishId}`, { quantity }))),
      clear: () => attempt(async () => setCart(await del<CartView>("/cart"))),
      cancel: (id) => attempt(async () => putOrder(await post<OrderView>(`/orders/${id}/cancel`))),
    };
  }, [user, meta, setUser, cart, orders, loadError, reload, live, conflict, notice, notify, putOrder]);
  return <Context value={value}>{children}</Context>;
}
