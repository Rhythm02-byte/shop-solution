"use client";

import { useState } from "react";
import { z } from "zod";
import { Button } from "@/shared/components/ui/button";
import { Input } from "@/shared/components/ui/input";
import { fromMinor, money, round2, sum, toJson } from "../utils/money";

// Same sample cart and CloudEvents envelope as the team repository's demo.
// The shared checkout persists orders, so only a saved order can affect usage or attribution.
const preset = [
  {
    productId: "p-1",
    categoryId: "cat-kitchen",
    name: "Coffee mug",
    unitPrice: 12.5,
    quantity: 2,
  },
  {
    productId: "p-2",
    categoryId: "cat-apparel",
    name: "T-shirt",
    unitPrice: 29.95,
    quantity: 1,
  },
  {
    productId: "p-3",
    categoryId: "cat-accessories",
    name: "Sticker pack",
    unitPrice: 3,
    quantity: 4,
  },
];
const validationSchema = z.object({
  valid: z.boolean(),
  reasonCode: z.string().optional(),
  discountTotal: z.number(),
  shippingDiscount: z.number(),
  appliedBy: z.enum(["code", "promotion"]).nullable(),
  items: z.array(z.object({ productId: z.string(), discount: z.number() })),
});
type Validation = z.infer<typeof validationSchema>;
type Exchange = { request: unknown; response: unknown; status: number };

export function DemoCheckout({ initialToken }: { initialToken: string }) {
  const [lines, setLines] = useState(preset);
  const [code, setCode] = useState("");
  const [customerId, setCustomerId] = useState("");
  const [token, setToken] = useState(initialToken);
  const [orderId, setOrderId] = useState("");
  const [result, setResult] = useState<Validation | null>(null);
  const [exchange, setExchange] = useState<Exchange | null>(null);
  const [lastEvent, setLastEvent] = useState<object | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  const subtotal = sum(
    lines.map((line) => round2(money(line.unitPrice).mul(line.quantity))),
  );
  const shipping = fromMinor(490);
  const total = subtotal
    .plus(shipping)
    .minus(result?.discountTotal ?? 0)
    .minus(result?.shippingDiscount ?? 0);
  const euros = (value: number) => value.toFixed(2) + " EUR";

  async function post(path: string, body: unknown) {
    setBusy(true);
    setMessage("");
    try {
      const response = await fetch("/api/v1/marketing" + path, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(body),
        cache: "no-store",
      });
      const json: unknown = await response.json();
      setExchange({ request: body, response: json, status: response.status });
      if (!response.ok)
        setMessage("Request rejected (HTTP " + response.status + ").");
      return response.ok ? json : null;
    } catch {
      setMessage("Could not reach Marketing. Try again.");
      return null;
    } finally {
      setBusy(false);
    }
  }

  async function validate() {
    setResult(null);
    const input = {
      ...(code.trim() ? { code: code.trim() } : {}),
      ...(customerId.trim() ? { customerId: customerId.trim() } : {}),
      ...(token.trim() ? { attributionToken: token.trim() } : {}),
      currency: "EUR",
      shippingCost: 4.9,
      items: lines
        .filter((line) => line.quantity > 0)
        .map(({ productId, categoryId, unitPrice, quantity }) => ({
          productId,
          categoryId,
          unitPrice,
          quantity,
        })),
    };
    const response = await post("/discounts/validate", input);
    const parsed = z.object({ data: validationSchema }).safeParse(response);
    if (parsed.success) setResult(parsed.data.data);
  }

  async function sendEvent(type: "order.placed" | "order.cancelled") {
    const event = {
      specversion: "1.0",
      type,
      source: "/marketing/demo-checkout",
      id: crypto.randomUUID(),
      time: new Date().toISOString(),
      data: {
        orderId: orderId.trim(),
        ...(token.trim() ? { attributionToken: token.trim() } : {}),
      },
    };
    setLastEvent(event);
    if (await post("/events", event))
      setMessage("Event accepted (202). Metrics reflect the saved order.");
  }

  return (
    <main className="mx-auto grid max-w-4xl gap-6 p-6">
      <div>
        <h1 className="text-2xl font-semibold">Marketing demo checkout</h1>
        <p className="mt-2 text-muted-foreground">
          Test discount validation on a sample cart and deliver events for a
          saved test order. The demo does not create shop orders.
        </p>
      </div>
      <section className="grid gap-4 rounded-lg border border-border bg-card p-5">
        <h2 className="text-lg font-semibold">Cart</h2>
        {lines.map((line, index) => (
          <div
            key={line.productId}
            className="flex items-center justify-between gap-4"
          >
            <div>
              <p className="font-medium">{line.name}</p>
              <p className="text-sm text-muted-foreground">
                {euros(line.unitPrice)} each{" "}
                {result
                  ? " / discount " +
                    euros(
                      result.items.find(
                        (item) => item.productId === line.productId,
                      )?.discount ?? 0,
                    )
                  : ""}
              </p>
            </div>
            <Input
              aria-label={line.name + " quantity"}
              className="w-24"
              type="number"
              min={0}
              max={100}
              value={line.quantity}
              onChange={(event) => {
                const quantity = Math.min(
                  100,
                  Math.max(0, Math.trunc(Number(event.target.value) || 0)),
                );
                setLines((current) =>
                  current.map((item, i) =>
                    i === index ? { ...item, quantity } : item,
                  ),
                );
                setResult(null);
              }}
            />
          </div>
        ))}
        <label className="grid gap-1 text-sm font-medium">
          Customer ID (optional)
          <Input
            value={customerId}
            onChange={(e) => {
              setCustomerId(e.target.value);
              setResult(null);
            }}
          />
        </label>
        <label className="grid gap-1 text-sm font-medium">
          Campaign token (optional)
          <Input
            value={token}
            onChange={(e) => {
              setToken(e.target.value);
              setResult(null);
            }}
          />
        </label>
        <label className="grid gap-1 text-sm font-medium">
          Discount code
          <Input
            value={code}
            onChange={(e) => {
              setCode(e.target.value);
              setResult(null);
            }}
          />
        </label>
        <Button
          className="justify-self-start"
          disabled={busy || lines.every((line) => line.quantity === 0)}
          onClick={validate}
        >
          Apply
        </Button>
        <p role="status">
          {result
            ? result.valid
              ? result.appliedBy
                ? "Applied: " + result.appliedBy
                : "No discount applied."
              : "Code rejected: " + result.reasonCode
            : null}
        </p>
        <dl className="grid gap-2 text-sm">
          <div className="flex justify-between">
            <dt>Subtotal</dt>
            <dd>{euros(toJson(subtotal))}</dd>
          </div>
          <div className="flex justify-between">
            <dt>Shipping</dt>
            <dd>4.90 EUR</dd>
          </div>
          <div className="flex justify-between">
            <dt>Discount</dt>
            <dd>{euros(result?.discountTotal ?? 0)}</dd>
          </div>
          <div className="flex justify-between">
            <dt>Shipping discount</dt>
            <dd>{euros(result?.shippingDiscount ?? 0)}</dd>
          </div>
          <div className="flex justify-between border-t border-border pt-2 font-semibold">
            <dt>Total</dt>
            <dd>{euros(toJson(total))}</dd>
          </div>
        </dl>
      </section>
      <section className="grid gap-4 rounded-lg border border-border bg-card p-5">
        <h2 className="text-lg font-semibold">Order event</h2>
        <label className="grid gap-1 text-sm font-medium">
          Saved test order ID
          <Input value={orderId} onChange={(e) => setOrderId(e.target.value)} />
        </label>
        <div className="flex flex-wrap gap-2">
          <Button
            disabled={busy || !orderId.trim()}
            onClick={() => sendEvent("order.placed")}
          >
            Send placed event
          </Button>
          <Button
            variant="outline"
            disabled={busy || !orderId.trim()}
            onClick={() => sendEvent("order.cancelled")}
          >
            Send cancelled event
          </Button>
          <Button
            variant="outline"
            disabled={busy || !lastEvent}
            onClick={async () => {
              if (lastEvent && (await post("/events", lastEvent)))
                setMessage("Repeated event accepted (202).");
            }}
          >
            Resend same event
          </Button>
        </div>
        <p role="status">{message}</p>
      </section>
      <details className="rounded-lg border border-border bg-card p-4">
        <summary className="cursor-pointer font-medium">Developer view</summary>
        <pre className="mt-3 overflow-x-auto whitespace-pre-wrap break-all text-xs">
          {exchange
            ? JSON.stringify(exchange, null, 2)
            : "No request sent yet."}
        </pre>
      </details>
    </main>
  );
}
