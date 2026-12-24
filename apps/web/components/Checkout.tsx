"use client";
import { useCallback, useEffect, useState } from "react";
import { ApiError, messageOf, post, type OrderPreview, type OrderView } from "../lib/api.ts";
import { rupees, toYou } from "../lib/format.ts";
import { useShop } from "../lib/shop.tsx";
import { Summary } from "./Summary.tsx";
import { Button, Dialog, Loading, Problem } from "./ui.tsx";

/** Checkout without Genie. It follows the same rule: the server previews, the user confirms that exact preview. */
export function Checkout({ onClose }: { onClose: () => void }) {
  const { notify } = useShop();
  const [preview, setPreview] = useState<OrderPreview | null>(null);
  const [second, setSecond] = useState<{ confirmation_id: string; reasons: string[] } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const load = useCallback(() => {
    setPreview(null);
    setSecond(null);
    setError(null);
    post<OrderPreview>("/orders/preview").then(setPreview, (err) => setError(messageOf(err)));
  }, []);
  useEffect(load, [load]);

  const order = async (confirmation_id: string) => {
    setBusy(true);
    try {
      const placed = await post<OrderView>("/orders", { confirmation_id });
      notify(`Order ${placed.order_id} placed`);
      onClose();
    } catch (err) {
      if (err instanceof ApiError && err.code === "SECOND_CONFIRMATION_REQUIRED") setSecond(err.details as unknown as typeof second);
      else setError(messageOf(err));
      setBusy(false);
    }
  };
  if (error) return <Dialog title="Not ordered" onClose={onClose}><Problem retry={load}>{toYou(error)}</Problem></Dialog>;
  if (!preview) return <Dialog title="Check your order" onClose={onClose}><Loading>Checking your cart</Loading></Dialog>;
  const { cart } = preview;
  if (second) return (
    <Dialog title="Still want this order?" onClose={onClose}>
      <p>Nothing has been ordered yet. You are asked again because {toYou(second.reasons.join(" and "))}.</p>
      <div className="mt-5 flex flex-wrap gap-2">
        <Button look="primary" busy={busy} onClick={() => void order(second.confirmation_id)}>Yes, order for {rupees(cart.total)}</Button>
        <Button onClick={onClose}>No, go back</Button>
      </div>
    </Dialog>
  );
  return (
    <Dialog title="Check your order" onClose={onClose}>
      <Summary cart={cart} address={preview.delivery_address} notes={cart.warnings.map(toYou)} />
      <div className="mt-5 flex flex-wrap gap-2">
        <Button look="primary" busy={busy} onClick={() => void order(preview.confirmation_id)}>{preview.requires_second_confirmation ? "Continue" : `Place order for ${rupees(cart.total)}`}</Button>
        <Button onClick={onClose}>Not yet</Button>
      </div>
    </Dialog>
  );
}
