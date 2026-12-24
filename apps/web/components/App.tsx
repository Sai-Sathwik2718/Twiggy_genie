"use client";
import { Menu as MenuIcon, ShoppingBag, UtensilsCrossed } from "lucide-react";
import { useCallback, useEffect, useState, type ReactNode } from "react";
import { ApiError, get, messageOf, type Meta, type User } from "../lib/api.ts";
import { isActive, rupees } from "../lib/format.ts";
import { ShopProvider, useShop } from "../lib/shop.tsx";
import { useGenie } from "../lib/useGenie.ts";
import { Auth, Brand } from "./Auth.tsx";
import { Browse } from "./Browse.tsx";
import { Chat } from "./Chat.tsx";
import { Checkout } from "./Checkout.tsx";
import { MenuDialog } from "./Food.tsx";
import { ProfileDialog } from "./Profile.tsx";
import { RightPanel } from "./RightPanel.tsx";
import { Sidebar } from "./Sidebar.tsx";
import { Button, Dialog, IconButton, Loading, Problem } from "./ui.tsx";

export function App() {
  const [meta, setMeta] = useState<Meta | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [error, setError] = useState<string | null>(null);
  const load = useCallback(async () => {
    setError(null);
    try {
      const m = await get<Meta>("/meta");
      try {
        setUser((await get<{ user: User }>("/me")).user);
      } catch (err) {
        if (!(err instanceof ApiError && err.status === 401)) throw err;
      }
      setMeta(m);
    } catch (err) {
      setError(messageOf(err));
    }
  }, []);
  useEffect(() => {
    void load();
    const signedOut = () => setUser(null);
    window.addEventListener("twiggy:signed-out", signedOut);
    return () => window.removeEventListener("twiggy:signed-out", signedOut);
  }, [load]);

  if (!meta) return <main className="mx-auto max-w-md px-5 pt-24">{error ? <Problem retry={() => void load()}>{error}</Problem> : <Loading>Opening Twiggy</Loading>}</main>;
  if (!user) return <Auth meta={meta} onSignedIn={setUser} />;
  return <ShopProvider key={user.id} user={user} meta={meta} setUser={setUser}><Shell /></ShopProvider>;
}

export type Panel = "cart" | "orders";
function Shell() {
  const { cart, orders, notice, conflict, dropConflict, add } = useShop();
  const genie = useGenie();
  const [view, setView] = useState<"genie" | "browse">("genie");
  const [panel, setPanel] = useState<Panel>("cart");
  const [drawer, setDrawer] = useState<"left" | "right" | null>(null);
  const [dialog, setDialog] = useState<"profile" | "checkout" | { menu: string } | null>(null);
  const close = () => setDialog(null);
  const items = cart?.items.reduce((n, i) => n + i.quantity, 0) ?? 0;

  // A new order moves the right panel to its tracker, whoever placed it.
  const newest = orders?.[0];
  const newestId = newest && isActive(newest) ? newest.order_id : undefined;
  useEffect(() => {
    if (newestId) setPanel("orders");
  }, [newestId]);
  useEffect(() => {
    if (items) setPanel("cart");
  }, [items]);
  useEffect(() => {
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setDrawer(null);
    window.addEventListener("keydown", esc);
    return () => window.removeEventListener("keydown", esc);
  }, []);

  return (
    <div className="flex h-dvh flex-col">
      <header className="flex items-center justify-between border-b border-line bg-white px-3 py-2 xl:hidden">
        <IconButton icon={MenuIcon} label="Chats and profile" onClick={() => setDrawer("left")} />
        <Brand />
        <button type="button" onClick={() => setDrawer("right")} aria-label={`Cart, ${items} items`} className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-brand-50 lg:invisible px-2.5 font-medium text-brand-700">
          <ShoppingBag className="size-4.5" aria-hidden />{items > 0 && rupees(cart!.total)}
        </button>
      </header>
      <div className="flex min-h-0 flex-1">
        <Drawer side="left" open={drawer === "left"} onClose={() => setDrawer(null)}>
          <Sidebar genie={genie} view={view} go={(v) => { setView(v); setDrawer(null); }} editProfile={() => setDialog("profile")} />
        </Drawer>
        <main className="flex min-w-0 flex-1 flex-col">
          {view === "genie" ? <Chat genie={genie} openMenu={(menu) => setDialog({ menu })} browse={() => setView("browse")} /> : <Browse openMenu={(menu) => setDialog({ menu })} />}
        </main>
        <Drawer side="right" open={drawer === "right"} onClose={() => setDrawer(null)}>
          <RightPanel panel={panel} setPanel={setPanel} checkout={() => setDialog("checkout")} />
        </Drawer>
      </div>

      {dialog === "profile" && <ProfileDialog onClose={close} />}
      {dialog === "checkout" && <Checkout onClose={close} />}
      {dialog !== null && typeof dialog === "object" && <MenuDialog id={dialog.menu} onClose={close} />}
      {conflict && (
        <Dialog title="Start a new cart?" onClose={dropConflict}>
          <p>Your cart has dishes from {cart?.restaurant?.name}. One order comes from one restaurant, so adding {conflict.name} from {conflict.restaurant} empties it first.</p>
          <div className="mt-5 flex flex-wrap gap-2">
            <Button look="primary" onClick={() => void add(conflict, true)}><UtensilsCrossed className="size-4" aria-hidden />Empty it and add</Button>
            <Button onClick={dropConflict}>Keep my cart</Button>
          </div>
        </Dialog>
      )}
      <Notice notice={notice} />
    </div>
  );
}

function Notice({ notice }: { notice: { text: string; bad: boolean } | null }) {
  // A popover is drawn above open dialogs, which otherwise cover everything.
  return (
    <div role="status" className="pointer-events-none fixed inset-x-0 bottom-24 z-50 flex justify-center px-4">
      {notice && <p popover="manual" ref={(el) => void (el && !el.matches(":popover-open") && el.showPopover())} className={`inset-auto bottom-24 left-1/2 max-w-md -translate-x-1/2 rounded-xl px-4 py-2.5 text-white shadow-card ${notice.bad ? "bg-nonveg" : "bg-ink"}`}>{notice.text}</p>}
    </div>
  );
}

function Drawer({ side, open, onClose, children }: { side: "left" | "right"; open: boolean; onClose: () => void; children: ReactNode }) {
  // The cart matters more than the history, so it gets its fixed column first.
  const fixed = side === "left" ? "xl:static xl:z-auto xl:flex xl:w-68" : "lg:static lg:z-auto lg:flex lg:w-88";
  return (
    <>
      {open && <div className={`fixed inset-0 z-20 bg-ink/40 ${side === "left" ? "xl:hidden" : "lg:hidden"}`} onClick={onClose} />}
      <aside aria-label={side === "left" ? "Chats and profile" : "Cart and orders"}
        className={`${open ? "fixed inset-y-0 z-30 flex w-[min(22rem,88vw)] shadow-card" : "hidden"} ${side === "left" ? "left-0 border-r" : "right-0 border-l"} shrink-0 flex-col border-line bg-white ${fixed}`}>
        {children}
      </aside>
    </>
  );
}
