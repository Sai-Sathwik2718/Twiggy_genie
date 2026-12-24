"use client";
import { MessageCircleHeart } from "lucide-react";
import { useState, type FormEvent } from "react";
import { messageOf, post, type Meta, type User } from "../lib/api.ts";
import { emptyProfile, ProfileFields } from "./Profile.tsx";
import { Button, inputClass, Problem } from "./ui.tsx";

export const Brand = () => (
  <span className="inline-flex items-center gap-2 text-lg font-semibold tracking-tight">
    <span className="inline-flex size-8 items-center justify-center rounded-xl bg-brand-600 text-white"><MessageCircleHeart className="size-4.5" aria-hidden /></span>
    Twiggy Genie
  </span>
);

export function Auth({ meta, onSignedIn }: { meta: Meta; onSignedIn: (u: User) => void }) {
  const [joining, setJoining] = useState(false);
  const [account, setAccount] = useState({ name: "", email: "", password: "" });
  const [profile, setProfile] = useState(() => emptyProfile(meta));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const { email, password } = account;
      const { user } = await post<{ user: User }>(joining ? "/auth/signup" : "/auth/login", joining ? { ...account, profile } : { email, password });
      onSignedIn(user);
    } catch (err) {
      setError(messageOf(err));
      setBusy(false);
    }
  };
  const field = (name: keyof typeof account, label: string, props: Record<string, unknown>) => (
    <label className="block">
      <span className="mb-1 block font-medium">{label}</span>
      <input className={inputClass} name={name} required value={account[name]} onChange={(e) => setAccount({ ...account, [name]: e.target.value })} {...props} />
    </label>
  );
  return (
    <main className="mx-auto grid min-h-dvh max-w-5xl content-start gap-8 px-5 py-8 lg:grid-cols-2 lg:content-center lg:items-center lg:gap-16">
      <div className={joining ? "lg:sticky lg:top-24 lg:self-start" : ""}>
        <Brand />
        <h1 className="mt-6 text-4xl leading-tight font-semibold tracking-tight text-balance lg:text-5xl">Say what you feel like eating.</h1>
        <p className="mt-3 max-w-md text-lg text-muted">Genie finds dishes that fit your diet, allergies and budget, fills your cart, and orders only after you say yes.</p>
      </div>
      <form onSubmit={submit} className="space-y-4 rounded-2xl border border-line bg-white p-5 shadow-card sm:p-6">
        <h2 className="text-xl font-semibold">{joining ? "Create your account" : "Log in"}</h2>
        {joining && field("name", "Name", { autoComplete: "name", maxLength: 80 })}
        {field("email", "Email", { type: "email", autoComplete: "email" })}
        {field("password", joining ? "Password (at least 8 characters)" : "Password", { type: "password", autoComplete: joining ? "new-password" : "current-password", ...(joining && { minLength: 8 }) })}
        {joining && <ProfileFields meta={meta} value={profile} onChange={setProfile} />}
        {error && <Problem>{error}</Problem>}
        <Button type="submit" look="primary" busy={busy} className="w-full">{joining ? "Create account" : "Log in"}</Button>
        <p className="text-center text-muted">
          {joining ? "Already have an account? " : "New to Twiggy? "}
          <button type="button" className="font-medium text-brand-700 underline underline-offset-2" onClick={() => { setJoining(!joining); setError(null); }}>{joining ? "Log in" : "Create an account"}</button>
        </p>
      </form>
    </main>
  );
}
