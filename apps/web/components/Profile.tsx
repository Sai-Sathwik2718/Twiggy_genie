"use client";
import { Check, Copy, Plug } from "lucide-react";
import { useState, type FormEvent } from "react";
import { messageOf, post, put, type Meta, type ProfileInput, type User } from "../lib/api.ts";
import { DIET_NAMES, plain } from "../lib/format.ts";
import { useShop } from "../lib/shop.tsx";
import { Button, Dialog, inputClass, Problem } from "./ui.tsx";

export function emptyProfile(meta: Meta): ProfileInput {
  const [city, areas] = Object.entries(meta.cities)[0]!;
  return { diet: "nonveg", allergens: [], city, area: areas[0]!, address: "", budget: null };
}
/** The server stores one address line that ends in "area, city". */
function fromUser(u: User): ProfileInput {
  const parts = u.address.split(", ");
  return { diet: u.diet, allergens: u.allergens, city: u.city, area: parts.at(-2) ?? "", address: parts.slice(0, -2).join(", "), budget: u.budget };
}

export function ProfileFields({ meta, value: v, onChange }: { meta: Meta; value: ProfileInput; onChange: (p: ProfileInput) => void }) {
  const set = (part: Partial<ProfileInput>) => onChange({ ...v, ...part });
  const others = v.allergens.filter((a) => !meta.allergens.includes(a));
  const [other, setOther] = useState(others.map(plain).join(", "));
  const chip = "inline-flex min-h-9 cursor-pointer items-center rounded-full border border-line px-3.5 has-checked:border-brand-600 has-checked:bg-brand-50 has-checked:font-medium has-checked:text-brand-700 has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-brand-600";
  return (
    <>
      <fieldset>
        <legend className="mb-1.5 font-medium">Diet</legend>
        <div className="flex flex-wrap gap-2">
          {meta.diets.map((d) => (
            <label key={d} className={chip}><input type="radio" name="diet" className="sr-only" checked={v.diet === d} onChange={() => set({ diet: d })} />{DIET_NAMES[d] ?? d}</label>
          ))}
        </div>
      </fieldset>
      <fieldset>
        <legend className="mb-1.5 font-medium">Allergies</legend>
        <div className="flex flex-wrap gap-2">
          {meta.allergens.map((a) => (
            <label key={a} className={chip}>
              <input type="checkbox" className="sr-only" checked={v.allergens.includes(a)} onChange={(e) => set({ allergens: e.target.checked ? [...v.allergens, a] : v.allergens.filter((x) => x !== a) })} />
              <span className="first-letter:uppercase">{plain(a)}</span>
            </label>
          ))}
        </div>
        <label className="mt-2.5 block">
          <span className="mb-1 block text-muted">Anything else, separated by commas</span>
          <input className={inputClass} value={other} maxLength={120} placeholder="mustard, sesame" onChange={(e) => {
            setOther(e.target.value);
            set({ allergens: [...v.allergens.filter((a) => meta.allergens.includes(a)), ...e.target.value.split(",").map((s) => s.trim()).filter(Boolean)] });
          }} />
        </label>
        {others.length > 0 && <p className="mt-1.5 text-nonveg">Menus here don't label {others.map(plain).join(", ")}, so Twiggy can only warn you about it, not filter it out.</p>}
      </fieldset>
      <div className="grid grid-cols-2 gap-3">
        <label className="block">
          <span className="mb-1 block font-medium">City</span>
          <select className={inputClass} value={v.city} onChange={(e) => set({ city: e.target.value, area: meta.cities[e.target.value]![0]! })}>{Object.keys(meta.cities).map((c) => <option key={c}>{c}</option>)}</select>
        </label>
        <label className="block">
          <span className="mb-1 block font-medium">Area</span>
          <select className={inputClass} value={v.area} onChange={(e) => set({ area: e.target.value })}>{meta.cities[v.city]!.map((a) => <option key={a}>{a}</option>)}</select>
        </label>
      </div>
      <label className="block">
        <span className="mb-1 block font-medium">Flat and street</span>
        <input className={inputClass} value={v.address} maxLength={150} autoComplete="street-address" placeholder="12, 4th Cross" onChange={(e) => set({ address: e.target.value })} />
      </label>
      <label className="block">
        <span className="mb-1 block font-medium">Budget per order in ₹ (optional)</span>
        <input className={inputClass} type="number" min={1} max={1000000} step={1} inputMode="numeric" value={v.budget ?? ""} placeholder="500" onChange={(e) => set({ budget: e.target.value ? Number(e.target.value) : null })} />
        <span className="mt-1 block text-muted">Above it, you are asked twice before an order is placed.</span>
      </label>
    </>
  );
}

export function ProfileDialog({ onClose }: { onClose: () => void }) {
  const { user, meta, setUser, notify } = useShop();
  const [profile, setProfile] = useState(() => fromUser(user));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const save = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      setUser((await put<{ user: User }>("/me", profile)).user);
      notify("Profile saved");
      onClose();
    } catch (err) {
      setError(messageOf(err));
      setBusy(false);
    }
  };
  return (
    <Dialog title="Your profile" onClose={onClose}>
      <form onSubmit={save} className="space-y-4">
        <ProfileFields meta={meta} value={profile} onChange={setProfile} />
        {error && <Problem>{error}</Problem>}
        <Button type="submit" look="primary" busy={busy} className="w-full">Save profile</Button>
      </form>
      <Connect />
    </Dialog>
  );
}

function Connect() {
  const { setUser, notify } = useShop();
  const [token, setToken] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const run = (work: () => Promise<void>) => () => void work().catch((err) => notify(messageOf(err), true));
  const url = `${window.location.origin}/mcp`;
  return (
    <section className="mt-6 border-t border-line pt-5">
      <h3 className="flex items-center gap-2 font-semibold"><Plug className="size-4.5 text-brand-600" aria-hidden />Use another assistant</h3>
      <p className="mt-1 text-muted">Connect Cursor or any MCP client to order from your account. It follows the same diet, allergy and confirmation rules.</p>
      <dl className="mt-3 space-y-2 rounded-xl bg-canvas p-3">
        <div><dt className="text-muted">Server address</dt><dd className="font-mono text-sm break-all">{url}</dd></div>
        {token && <div><dt className="text-muted">Token, shown once. Treat it like a password.</dt><dd className="max-h-24 overflow-y-auto font-mono text-sm break-all">{token}</dd></div>}
      </dl>
      <div className="mt-3 flex flex-wrap gap-2">
        {token ? (
          <Button onClick={run(async () => { await navigator.clipboard.writeText(token); setCopied(true); })}>{copied ? <Check className="size-4" aria-hidden /> : <Copy className="size-4" aria-hidden />}{copied ? "Copied" : "Copy token"}</Button>
        ) : (
          <Button look="soft" onClick={run(async () => setToken((await post<{ token: string }>("/me/mcp-token")).token))}>Create a token</Button>
        )}
        <Button onClick={run(async () => { await post("/auth/revoke-all"); setUser(null); })}>Log out everywhere</Button>
      </div>
      <p className="mt-2 text-muted">Logging out everywhere also cancels every token you created.</p>
    </section>
  );
}
