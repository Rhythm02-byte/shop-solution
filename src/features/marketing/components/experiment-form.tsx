"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/shared/components/ui/button";
import { Input } from "@/shared/components/ui/input";
import { Label } from "@/shared/components/ui/label";

const FIELDS = [
  { name: "name", label: "Name", type: "text" },
  { name: "variantA", label: "Text for variant A", type: "text" },
  { name: "variantB", label: "Text for variant B", type: "text" },
  { name: "percentA", label: "Visitors who see A (percent)", type: "number" },
];

export function ExperimentForm() {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string[]>>({});

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const element = event.currentTarget;
    const body: Record<string, string | number> = {};
    for (const [key, value] of new FormData(element))
      if (String(value).trim())
        body[key] = key === "percentA" ? Number(value) : String(value);
    setPending(true);
    setMessage(null);
    setFieldErrors({});
    try {
      const response = await fetch("/api/v1/marketing/experiments", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(body),
      });
      const payload = await response.json().catch(() => null);
      if (!response.ok) {
        setFieldErrors(payload?.error?.fieldErrors ?? {});
        setMessage(payload?.error?.message ?? "Not saved.");
        return;
      }
      element.reset();
      setMessage("Experiment created.");
      router.refresh();
    } catch {
      setMessage("Could not reach the server. Try again.");
    } finally {
      setPending(false);
    }
  }

  return (
    <form onSubmit={onSubmit} noValidate className="grid gap-4">
      {FIELDS.map((field) => (
        <div key={field.name} className="grid gap-1">
          <Label htmlFor={field.name}>{field.label}</Label>
          <Input
            id={field.name}
            name={field.name}
            type={field.type}
            defaultValue={field.name === "percentA" ? 50 : undefined}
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
      <Button type="submit" disabled={pending} className="justify-self-start">
        {pending ? "Creating…" : "Create experiment"}
      </Button>
      <p role="status" className="text-sm">
        {message}
      </p>
    </form>
  );
}
