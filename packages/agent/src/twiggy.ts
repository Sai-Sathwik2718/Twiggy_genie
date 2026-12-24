import { Client, StreamableHTTPClientTransport } from "@modelcontextprotocol/client";
import type { ToolSpec } from "./model.ts";

export type ToolResult = { ok: true; data: any } | { ok: false; error: { code: string; message: string; [k: string]: unknown } };

/** Genie's only way to reach Twiggy: the public MCP endpoint, as any other assistant would use it. */
export interface Twiggy {
  tools: { name: string; description: string; inputSchema: object }[];
  call(name: string, args: Record<string, unknown>): Promise<ToolResult>;
  close(): Promise<void>;
}

export async function connectTwiggy(mcpUrl: string, token: string): Promise<Twiggy> {
  const client = new Client({ name: "genie", version: "1.0.0" });
  await client.connect(new StreamableHTTPClientTransport(new URL(mcpUrl), { requestInit: { headers: { Authorization: `Bearer ${token}` } } }));
  const { tools } = await client.listTools();
  return {
    tools: tools.map((t) => ({ name: t.name, description: t.description ?? "", inputSchema: t.inputSchema })),
    async call(name, args) {
      const res = await client.callTool({ name, arguments: args });
      if (!res.isError) return { ok: true, data: res.structuredContent };
      const first = res.content?.[0];
      const text = first?.type === "text" ? first.text : "The call failed.";
      try {
        const { error } = JSON.parse(text);
        if (error?.code) return { ok: false, error };
      } catch { /* argument errors are plain text */ }
      return { ok: false, error: { code: "INVALID_ARGUMENTS", message: text.slice(0, 500) } };
    },
    close: () => client.close(),
  };
}

/** Code calls place_order after the user's yes, so the model is never shown it. */
const HIDDEN = new Set(["place_order"]);

const clean = (v: unknown): unknown => {
  if (Array.isArray(v)) return v.map(clean);
  if (typeof v !== "object" || v === null) return v;
  const { $schema: _schema, exclusiveMinimum: _min, additionalProperties: _extra, ...rest } = v as Record<string, unknown>;
  return Object.fromEntries(Object.entries(rest).map(([k, x]) => [k, clean(x)]));
};
/** Drops JSON Schema keywords that some model providers reject. The MCP server still validates in full. */
export const toolsForModel = (tools: Twiggy["tools"]): ToolSpec[] =>
  tools.filter((t) => !HIDDEN.has(t.name)).map((t) => ({
    name: t.name, parameters: clean(t.inputSchema) as object,
    description: t.name === "preview_order" ? "Show the user their cart as a final preview and ask whether to order. Call it when they want to check out. It ends your turn." : t.description,
  }));

const dishForModel = (d: any) => ({ dish_id: d.dish_id, name: d.name, price: d.price, spice: d.spice_level, type: d.veg_type, allergens: d.allergens, rating: d.rating, eta_min: d.eta_minutes });
const cartForModel = (c: any) => ({
  restaurant: c.restaurant && { id: c.restaurant.restaurant_id, name: c.restaurant.name },
  items: c.items.map((i: any) => ({ dish_id: i.dish_id, name: i.name, quantity: i.quantity, unit_price: i.unit_price, spice: i.spice_level })),
  total: c.total, eta_min: c.eta_minutes, warnings: c.warnings,
});

/** Only what the model needs: fewer tokens, no restaurant descriptions, and unsafe dishes by name and reason only, without an id to add. */
export function resultForModel(name: string, r: ToolResult): string {
  if (!r.ok) return JSON.stringify({ error: r.error });
  const d = r.data;
  const view = () => {
    switch (name) {
      case "search_restaurants":
        return {
          restaurants: d.restaurants.map((x: any) => ({ id: x.restaurant_id, name: x.name, cuisine: x.cuisine, rating: x.rating, dishes: x.matching_dishes.map(dishForModel) })),
          filters: d.applied_filters, left_out: d.excluded, unsafe_for_user: d.blocked_examples, notes: d.notes,
        };
      case "get_menu": {
        const unsafe = new Map<string, string>(d.dishes.filter((x: any) => !x.safe_for_user).map((x: any) => [x.name, x.unsafe_reasons.join("; ")]));
        return {
          restaurant: { id: d.restaurant.restaurant_id, name: d.restaurant.name, open: d.restaurant.is_open }, dishes: d.dishes.filter((x: any) => x.safe_for_user).map(dishForModel),
          unsafe_for_user: [...unsafe].slice(0, 8).map(([n, reason]) => ({ name: n, reason })), notes: d.notes,
        };
      }
      case "add_to_cart": case "update_cart_item": case "view_cart": return { cart: cartForModel(d) };
      case "track_order": case "cancel_order":
        return { order_id: d.order_id, status: d.status, restaurant: d.restaurant, items: d.items, total: d.total, eta_min: d.eta_minutes, placed_at: d.placed_at, can_cancel: d.can_cancel };
      // The confirmation id stays out of the model's sight.
      case "preview_order": return { shown_to_user: true, total: d.cart.total };
      // A tool added later must be given a view here before the model sees its result.
      default: return { ok: true };
    }
  };
  return JSON.stringify(view());
}

/** One line per call for the visible trace. */
export function summarize(name: string, r: ToolResult): string {
  if (!r.ok) return r.error.message.slice(0, 240);
  const d = r.data;
  switch (name) {
    case "search_restaurants": {
      const left = Object.values(d.excluded as Record<string, number>).reduce((a, b) => a + b, 0);
      return `${d.total_restaurants} restaurant${d.total_restaurants === 1 ? "" : "s"} with matches${left ? `, ${left} dishes left out` : ""}`;
    }
    case "get_menu": return `${d.restaurant.name}: ${d.dishes.filter((x: any) => x.safe_for_user).length} of ${d.dishes.length} dishes are safe for you`;
    case "add_to_cart": case "update_cart_item": case "view_cart":
      return d.items.length ? `${d.items.map((i: any) => `${i.quantity} × ${i.name}`).join(", ")}: ₹${d.total}` : "Cart is empty";
    case "preview_order": return `Preview ready: ₹${d.cart.total}`;
    default: return `Order ${d.order_id}: ${d.status}`;
  }
}
