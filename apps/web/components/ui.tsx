"use client";
import { AlertCircle, Flame, Loader2, X, type LucideIcon } from "lucide-react";
import { useEffect, useId, useRef, type ButtonHTMLAttributes, type ReactNode } from "react";
import { plain } from "../lib/format.ts";

const LOOKS = {
  primary: "bg-brand-600 text-white hover:bg-brand-700",
  soft: "bg-brand-50 text-brand-700 hover:bg-brand-100",
  plain: "border border-line bg-white text-ink hover:border-muted/50",
};
export function Button({ look = "plain", busy = false, className = "", children, ...rest }: ButtonHTMLAttributes<HTMLButtonElement> & { look?: keyof typeof LOOKS; busy?: boolean }) {
  return (
    <button type="button" {...rest} disabled={rest.disabled || busy} className={`inline-flex min-h-10 items-center justify-center gap-2 rounded-xl px-4 font-medium transition-colors disabled:opacity-50 ${LOOKS[look]} ${className}`}>
      {busy && <Loader2 className="size-4 animate-spin" aria-hidden />}
      {children}
    </button>
  );
}
export function IconButton({ icon: Icon, label, className = "", ...rest }: ButtonHTMLAttributes<HTMLButtonElement> & { icon: LucideIcon; label: string }) {
  return (
    <button type="button" aria-label={label} title={label} {...rest} className={`inline-flex size-9 shrink-0 items-center justify-center rounded-lg text-muted transition-colors hover:bg-brand-50 hover:text-ink disabled:opacity-40 ${className}`}>
      <Icon className="size-4.5" aria-hidden />
    </button>
  );
}

/** The browser's own dialog keeps focus inside, closes on Esc and returns focus afterwards. */
export function Dialog({ title, onClose, wide = false, children }: { title: string; onClose: () => void; wide?: boolean; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  const id = useId();
  useEffect(() => {
    const d = ref.current!;
    d.showModal();
    return () => d.close();
  }, []);
  return (
    <dialog ref={ref} onCancel={onClose} onClick={(e) => e.target === e.currentTarget && onClose()} aria-labelledby={id}
      className={`max-h-[92dvh] w-[calc(100%-1.5rem)] overflow-hidden rounded-2xl bg-white text-ink shadow-card backdrop:bg-ink/40 ${wide ? "max-w-3xl" : "max-w-lg"}`}>
      <div className="flex max-h-[92dvh] flex-col">
        <header className="flex items-center justify-between gap-3 border-b border-line py-3 pr-3 pl-5">
          <h2 id={id} className="text-lg font-semibold">{title}</h2>
          <IconButton icon={X} label="Close" onClick={onClose} />
        </header>
        <div className="overflow-y-auto p-5">{children}</div>
      </div>
    </dialog>
  );
}

const VEG = { veg: ["border-veg", "bg-veg", "Vegetarian"], egg: ["border-egg", "bg-egg", "Contains egg"], nonveg: ["border-nonveg", "bg-nonveg", "Non-vegetarian"] } as const;
/** The square-and-dot mark that food packaging in India carries. */
export function VegMark({ type }: { type: keyof typeof VEG }) {
  const [border, dot, label] = VEG[type];
  return (
    <span role="img" aria-label={label} title={label} className={`inline-flex size-4 shrink-0 items-center justify-center rounded-[3px] border-[1.5px] ${border}`}>
      <span className={`size-1.5 rounded-full ${dot}`} />
    </span>
  );
}
export function Spice({ level }: { level: number }) {
  if (!level) return <span>Not spicy</span>;
  return <span className="inline-flex items-center gap-0.5"><Flame className="size-3.5 text-brand-600" aria-hidden />Spice {level}/5</span>;
}
export const Allergens = ({ list }: { list: string[] }) => <span>{list.length ? `Contains ${list.map(plain).join(", ")}` : "No labelled allergens"}</span>;

export function Problem({ children, retry }: { children: ReactNode; retry?: () => void }) {
  return (
    <div role="alert" className="flex items-start gap-2.5 rounded-xl border border-nonveg/25 bg-nonveg/5 p-3">
      <AlertCircle className="mt-0.5 size-4.5 shrink-0 text-nonveg" aria-hidden />
      <div className="min-w-0 flex-1">{children}</div>
      {retry && <button type="button" onClick={retry} className="shrink-0 font-medium text-brand-700 underline underline-offset-2">Try again</button>}
    </div>
  );
}
export function Empty({ icon: Icon, title, children }: { icon: LucideIcon; title: string; children?: ReactNode }) {
  return (
    <div className="flex flex-col items-center px-6 py-12 text-center">
      <Icon className="mb-3 size-8 text-brand-500" strokeWidth={1.5} aria-hidden />
      <p className="font-semibold">{title}</p>
      {children && <div className="mt-1 max-w-xs text-muted">{children}</div>}
    </div>
  );
}
export const Loading = ({ children }: { children: ReactNode }) => (
  <p role="status" className="flex items-center justify-center gap-2 py-10 text-muted"><Loader2 className="size-4.5 animate-spin" aria-hidden />{children}</p>
);
export const inputClass = "min-h-10 w-full rounded-xl border border-line bg-white px-3 placeholder:text-muted/70 focus:border-brand-500";
