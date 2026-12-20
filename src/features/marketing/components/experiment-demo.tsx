"use client";

import { useEffect, useState } from "react";
import { Button } from "@/shared/components/ui/button";

function visitorId() {
  const key = "marketing-visitor-id";
  const stored = localStorage.getItem(key);
  if (stored) return stored;
  const created = crypto.randomUUID();
  localStorage.setItem(key, created);
  return created;
}

/** A demo product page: shows the visitor's variant and records "Add to cart" as the conversion. */
export function ExperimentDemo({ experimentId }: { experimentId: string }) {
  const base = `/api/v1/marketing/experiments/${encodeURIComponent(experimentId)}`;
  const [shown, setShown] = useState<{ variant: string; text: string } | null>(
    null,
  );
  const [message, setMessage] = useState("Loading…");

  useEffect(() => {
    fetch(`${base}/assignment?visitorId=${visitorId()}`)
      .then(async (response) => {
        if (response.status === 429)
          return setMessage("Too many requests. Try again shortly.");
        if (response.status === 404)
          return setMessage("This experiment was not found.");
        if (!response.ok)
          return setMessage("Could not reach the server. Reload the page.");
        setShown((await response.json()).data);
        setMessage("");
      })
      .catch(() => setMessage("Could not reach the server. Reload the page."));
  }, [base]);

  async function addToCart() {
    const response = await fetch(`${base}/conversions`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ visitorId: visitorId() }),
    }).catch(() => null);
    setMessage(response?.ok ? "Added to cart." : "Could not add. Try again.");
  }

  return (
    <main className="mx-auto grid max-w-xl gap-4 px-5 py-12">
      <h1 className="text-2xl font-semibold">Demo product</h1>
      {shown && (
        <>
          <p data-variant={shown.variant}>{shown.text}</p>
          <Button onClick={addToCart} className="justify-self-start">
            Add to cart
          </Button>
        </>
      )}
      <p role="status">{message}</p>
    </main>
  );
}
