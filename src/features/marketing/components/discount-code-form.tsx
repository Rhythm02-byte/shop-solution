"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/shared/components/ui/button";
import { Input } from "@/shared/components/ui/input";
import { Label } from "@/shared/components/ui/label";

type FieldErrors = Record<string, string[]>;

const FIELDS = [
  { name: "code", label: "Code", type: "text", hint: "For example WELCOME10" },
  { name: "value", label: "Value (percent or EUR)", type: "number" },
  { name: "validFrom", label: "Starts (empty: now)", type: "datetime-local" },
  { name: "validTo", label: "Ends (empty: no end)", type: "datetime-local" },
  { name: "minOrderTotal", label: "Minimum order (EUR)", type: "number" },
  { name: "maxUses", label: "Total uses", type: "number" },
  { name: "maxUsesPerCustomer", label: "Uses per customer", type: "number" },
  { name: "productIds", label: "Product IDs, comma separated", type: "text" },
  { name: "categoryIds", label: "Category IDs, comma separated", type: "text" },
  { name: "campaignId", label: "Campaign ID (optional)", type: "text" },
];

export function DiscountCodeForm() {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const element = event.currentTarget;
    const form = new FormData(element);
    const text = (name: string) => String(form.get(name) ?? "").trim();
    const number = (name: string) =>
      text(name) === "" ? undefined : Number(text(name));
    const date = (name: string) =>
      text(name) ? new Date(text(name)).toISOString() : undefined;
    const ids = (name: string) =>
      text(name)
        .split(",")
        .map((id) => id.trim())
        .filter(Boolean);
    setPending(true);
    setMessage(null);
    setFieldErrors({});
    try {
      const response = await fetch("/api/v1/marketing/discounts/codes", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          code: text("code"),
          type: text("type"),
          value: number("value"),
          validFrom: date("validFrom"),
          validTo: date("validTo"),
          minOrderTotal: number("minOrderTotal"),
          maxUses: number("maxUses"),
          maxUsesPerCustomer: number("maxUsesPerCustomer"),
          productIds: ids("productIds"),
          categoryIds: ids("categoryIds"),
          campaignId: text("campaignId") || undefined,
        }),
      });
      const payload = await response.json().catch(() => null);
      if (!response.ok) {
        setFieldErrors(payload?.error?.fieldErrors ?? {});
        setMessage(payload?.error?.message ?? "The code was not saved.");
        return;
      }
      element.reset();
      setMessage(`Code ${payload.data.code} created.`);
      router.refresh();
    } catch {
      setMessage("Could not reach the server. Try again.");
    } finally {
      setPending(false);
    }
  }

  return (
    <form onSubmit={onSubmit} noValidate className="grid gap-4 sm:grid-cols-2">
      <div className="grid gap-1">
        <Label htmlFor="type">Type</Label>
        <select
          id="type"
          name="type"
          className="h-9 rounded-md border bg-background px-3 text-sm"
        >
          <option value="percent">Percent</option>
          <option value="fixed">Fixed amount (EUR)</option>
        </select>
      </div>
      {FIELDS.map((field) => (
        <div key={field.name} className="grid gap-1">
          <Label htmlFor={field.name}>{field.label}</Label>
          <Input
            id={field.name}
            name={field.name}
            type={field.type}
            placeholder={field.hint}
            aria-invalid={Boolean(fieldErrors[field.name])}
            aria-describedby={
              fieldErrors[field.name] ? `${field.name}-error` : undefined
            }
          />
          {fieldErrors[field.name] && (
            <p id={`${field.name}-error`} className="text-sm text-destructive">
              {fieldErrors[field.name].join(" ")}
            </p>
          )}
        </div>
      ))}
      <div className="grid gap-2 sm:col-span-2">
        <Button type="submit" disabled={pending} className="justify-self-start">
          {pending ? "Creating…" : "Create code"}
        </Button>
        <p role="status" className="text-sm">
          {message}
        </p>
      </div>
    </form>
  );
}
