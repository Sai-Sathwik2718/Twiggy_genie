import type { OrderView } from "./api.ts";

export const rupees = (n: number) => `₹${n.toLocaleString("en-IN")}`;
export const plain = (s: string) => s.replaceAll("_", " ");
/** The server writes to the assistant ("the user's budget"). On screen it speaks to the person. */
export const toYou = (s: string) => s.replaceAll("the user's", "your");
export const DIET_NAMES: Record<string, string> = { veg: "Vegetarian", jain: "Jain", eggetarian: "Eggetarian", nonveg: "No diet limits" };
export const clock = (iso: string) => new Date(iso).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" });
export const day = (iso: string) => new Date(iso).toLocaleDateString("en-IN", { day: "numeric", month: "short" });

type Status = OrderView["status"];
export const STAGES: { status: Status; label: string }[] = [
  { status: "PLACED", label: "Placed" }, { status: "ACCEPTED", label: "Accepted" }, { status: "PREPARING", label: "Preparing" },
  { status: "OUT_FOR_DELIVERY", label: "On the way" }, { status: "DELIVERED", label: "Delivered" },
];
export const isActive = (o: OrderView) => o.status !== "DELIVERED" && o.status !== "CANCELLED";
