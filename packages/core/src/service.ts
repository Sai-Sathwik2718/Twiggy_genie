import { EventEmitter } from "node:events";
import { addToCart, clearCart, updateCartItem, viewCart, type AddInput, type CartView } from "./cart.ts";
import { Catalog, type SearchInput } from "./catalog.ts";
import type { Db } from "./db.ts";
import { cancelOrder, getOrder, listOrders, placeOrder, previewOrder, type OrderOptions, type OrderView, type PreviewInput } from "./orders.ts";
import type { RequestLimits } from "./safety/guardrails.ts";
import { Simulator } from "./simulator.ts";
import type { User } from "./users.ts";

export type ShopEvent = { type: "cart"; data: CartView } | { type: "order"; data: OrderView };
export const DEFAULT_OPTIONS: OrderOptions = { confirmationTtlSeconds: 600, stageSeconds: [20, 40, 60, 80] };

/**
 * Everything a signed-in user can do. The REST routes and the MCP tools are both thin layers
 * over this class, so they cannot disagree about a rule.
 */
export class Commerce {
  readonly db: Db;
  readonly simulator: Simulator;
  private readonly options: OrderOptions;
  private readonly catalog: Catalog;
  /** Reaches the user's open tabs on this server. Running several servers would need LISTEN/NOTIFY. */
  private readonly events = new EventEmitter().setMaxListeners(0);

  constructor(db: Db, options: Partial<OrderOptions> = {}) {
    this.db = db;
    this.options = { ...DEFAULT_OPTIONS, ...options };
    this.catalog = new Catalog(db);
    this.simulator = new Simulator(db, this.options.stageSeconds, async (userId, orderId) => this.publish(userId, { type: "order", data: await getOrder(db, userId, orderId) }));
  }

  private publish(userId: string, event: ShopEvent) {
    this.events.emit(userId, event);
  }
  subscribe(userId: string, fn: (e: ShopEvent) => void): () => void {
    this.events.on(userId, fn);
    return () => void this.events.off(userId, fn);
  }
  private async cartChange(user: User, change: Promise<CartView>) {
    const cart = await change;
    this.publish(user.id, { type: "cart", data: cart });
    return cart;
  }

  search = (user: User, input: SearchInput = {}) => this.catalog.search(user, input);
  menu = (user: User, restaurantId: string, extra?: RequestLimits) => this.catalog.menu(user, restaurantId, extra);
  cart = (user: User) => viewCart(this.db, user);
  add = (user: User, input: AddInput) => this.cartChange(user, addToCart(this.db, user, input));
  updateItem = (user: User, dishId: string, quantity: number) => this.cartChange(user, updateCartItem(this.db, user, dishId, quantity));
  clear = (user: User) => this.cartChange(user, clearCart(this.db, user));
  preview = (user: User, input: PreviewInput = {}) => previewOrder(this.db, user, input, this.options);
  async place(user: User, confirmationId: string) {
    const result = await placeOrder(this.db, user, confirmationId, this.options);
    if (result.placed) {
      this.simulator.track(result.order.order_id);
      this.publish(user.id, { type: "order", data: result.order });
      await this.cartChange(user, this.cart(user));
    }
    return result;
  }
  order = (user: User, orderId?: string) => getOrder(this.db, user.id, orderId);
  orders = (user: User, limit?: number) => listOrders(this.db, user.id, limit);
  async cancel(user: User, orderId: string) {
    const order = await cancelOrder(this.db, user, orderId);
    this.publish(user.id, { type: "order", data: order });
    return order;
  }
}
