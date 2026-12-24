import { untrackedAllergens, type Diet } from "@twiggy/core";

/** Everything about money, consent and order state is written here from server data, so the model cannot misstate it. */

const rupees = (n: number) => `₹${n.toLocaleString("en-IN")}`;
const nice = (a: string) => a.replace(/_/g, " ");
const DIET: Record<Diet, string> = { veg: "vegetarian", jain: "Jain", eggetarian: "eggetarian", nonveg: "no diet limits" };
const list = (items: string[]) => (items.length < 2 ? items.join("") : `${items.slice(0, -1).join(", ")} and ${items.at(-1)}`);

const PREVIEW_TITLE = "Your order from";
/** The model tends to copy an old preview into its reply. The real one follows, so the copy is cut. */
export const withoutPreviewCopy = (text: string) => text.split(new RegExp(`\\**${PREVIEW_TITLE}`))[0]!.trim();
/** In the history a preview is one short note, which also saves tokens. */
export const shortenPreview = (reply: string) => {
  const [before, preview] = reply.split(`**${PREVIEW_TITLE} `);
  const total = preview && /\*\*Total (₹[\d,]+)\*\*/.exec(preview)?.[1];
  return total ? `${before}(Twiggy showed the preview, total ${total}, and asked the user whether to order.)` : reply;
};

export const ORDER_QUESTION = "**Would you like me to place this order?**";

/** What was checked, what could not be, and whether a second yes will be needed. */
export function previewNotes(p: any, diet: Diet, avoiding: string[]): string[] {
  const unknown = untrackedAllergens(avoiding);
  const known = avoiding.filter((a) => !unknown.includes(a));
  const checks = [...(diet === "nonveg" ? [] : [`every dish fits a ${DIET[diet]} diet`]), ...(known.length ? [`none is labelled with ${list(known.map(nice))}`] : [])];
  // The server only knows the profile's allergens; this also covers ones stated in the chat.
  const warnings = [...p.cart.warnings.filter((w: string) => !w.startsWith("Twiggy has no data on")), ...(unknown.length ? [`Twiggy has no data on ${list(unknown.map(nice))}, so I can't verify that. Please check with the restaurant.`] : [])];
  return [
    ...(checks.length ? [`Checked: ${checks.join(", and ")}.`] : []),
    ...warnings.map((w: string) => `⚠️ ${w.replace("the user's", "your")}`),
    ...(p.requires_second_confirmation ? [`Because ${list(p.second_confirmation_reasons).replaceAll("the user's", "your")}, I'll ask you once more after your first yes.`] : []),
  ];
}

export function sayPreview(p: any, notes: string[]): string {
  const { cart } = p;
  return [
    `**${PREVIEW_TITLE} ${cart.restaurant.name}**`,
    ...cart.items.map((i: any) => `- ${i.quantity} × ${i.name}: ${rupees(i.unit_price)} each, ${rupees(i.line_total)}`),
    "",
    `Subtotal ${rupees(cart.subtotal)} · Delivery ${cart.delivery_fee ? rupees(cart.delivery_fee) : "free"} · **Total ${rupees(cart.total)}**`,
    `Arrives in about ${cart.eta_minutes} minutes at ${p.delivery_address}.`,
    ...notes,
    "",
    ORDER_QUESTION,
  ].join("\n");
}

export const saySecondQuestion = (e: any) =>
  `Just to be sure, because ${list(e.reasons).replaceAll("the user's", "your")}: nothing has been ordered yet.\n\n**Do you still want me to place this ${rupees(e.total)} order?**`;

export const sayPlaced = (o: any) =>
  `**Order placed!** ${o.order_id} from ${o.restaurant.name}, ${rupees(o.total)}, arriving in about ${o.eta_minutes} minutes.\n\nAsk me to track it any time. You can cancel until the kitchen starts preparing it.`;

export const sayNotOrdered = () => "No problem, I haven't ordered anything. Your cart is still here. What would you like to change?";
export const MODEL_DOWN = "Sorry, I can't reach my language model right now. Nothing was ordered, and your cart is as shown. Please try again in a moment.";
export const NO_ALTERNATIVE = "I don't have a checked suggestion yet. Tell me a dish or cuisine you like and I'll look for it.";
export const GAVE_UP = "Sorry, I couldn't finish that. Nothing was ordered. Could you tell me the dish or cuisine you want in a few words?";
