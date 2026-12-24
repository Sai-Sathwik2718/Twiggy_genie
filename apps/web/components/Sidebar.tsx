"use client";
import { LogOut, MessageSquarePlus, Pencil, Search } from "lucide-react";
import { messageOf, post } from "../lib/api.ts";
import { clock, day, DIET_NAMES, plain, rupees } from "../lib/format.ts";
import { useShop } from "../lib/shop.tsx";
import type { Genie } from "../lib/useGenie.ts";
import { Brand } from "./Auth.tsx";
import { IconButton, Problem } from "./ui.tsx";

export function Sidebar({ genie, view, go, editProfile }: { genie: Genie; view: "genie" | "browse"; go: (v: "genie" | "browse") => void; editProfile: () => void }) {
  const { user, setUser, notify } = useShop();
  const today = day(new Date().toISOString());
  const nav = (active: boolean) => `flex w-full min-h-10 items-center gap-2.5 rounded-xl px-3 text-left font-medium transition-colors disabled:opacity-50 ${active ? "bg-brand-50 text-brand-700" : "hover:bg-canvas"}`;
  const limits = [DIET_NAMES[user.diet], ...user.allergens.map((a) => `no ${plain(a)}`), ...(user.budget ? [`up to ${rupees(user.budget)}`] : [])];
  return (
    <>
      <div className="px-4 pt-4 pb-3"><Brand /></div>
      <nav className="space-y-1 px-2">
        <button type="button" className={nav(view === "genie" && !genie.id && !genie.turns.length)} disabled={genie.busy} onClick={() => { genie.fresh(); go("genie"); }}><MessageSquarePlus className="size-4.5" aria-hidden />New chat</button>
        <button type="button" className={nav(view === "browse")} onClick={() => go("browse")}><Search className="size-4.5" aria-hidden />Browse restaurants</button>
      </nav>
      <div className="mt-4 min-h-0 flex-1 overflow-y-auto px-2">
        <h2 className="px-3 pb-1 text-muted">Your chats</h2>
        {genie.error ? <Problem retry={() => void genie.refresh()}>{genie.error}</Problem> : genie.chats?.length === 0 && <p className="px-3 py-2 text-muted">Chats with Genie are kept here.</p>}
        <ul>
          {genie.chats?.map((c) => (
            <li key={c.id}>
              <button type="button" disabled={genie.busy} aria-current={view === "genie" && c.id === genie.id} onClick={() => { void genie.open(c.id); go("genie"); }}
                className={`flex w-full items-baseline gap-2 rounded-xl px-3 py-2 text-left disabled:opacity-50 ${view === "genie" && c.id === genie.id ? "bg-brand-50" : "hover:bg-canvas"}`}>
                <span className="min-w-0 flex-1 truncate">{c.title}</span>
                <time className="shrink-0 text-sm text-muted" dateTime={c.updated_at}>{day(c.updated_at) === today ? clock(c.updated_at) : day(c.updated_at)}</time>
              </button>
            </li>
          ))}
        </ul>
      </div>
      <div className="border-t border-line p-3">
        <div className="flex items-center gap-1">
          <p className="min-w-0 flex-1 truncate pl-1 font-medium">{user.name}</p>
          <IconButton icon={Pencil} label="Edit profile" onClick={editProfile} />
          <IconButton icon={LogOut} label="Log out" onClick={() => void post("/auth/logout").then(() => setUser(null), (err) => notify(messageOf(err), true))} />
        </div>
        <p className="pl-1 text-muted first-letter:uppercase">{limits.join(", ")}</p>
        <p className="truncate pl-1 text-muted" title={user.address}>{user.address}</p>
      </div>
    </>
  );
}
