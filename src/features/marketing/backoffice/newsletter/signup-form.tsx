"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { Button } from "@/shared/components/ui/button";
import { subscribe } from "../newsletter/subscriber-client";
import { signupTexts as texts } from "../newsletter/subscriber-texts";

// Checked before sending (docs/ui-spec.md 6.4); the API checks again.
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function checkEmail(value: string): string | null {
  const email = value.trim();
  if (!email) return texts.emailRequired;
  return EMAIL.test(email) ? null : texts.emailInvalid;
}

type Done = { status: "pending" | "subscribed"; email: string };

// S5 in docs/ui-spec.md: the embeddable signup form.
export function SignupForm() {
  const [email, setEmail] = useState("");
  const [fieldError, setFieldError] = useState<string | null>(null);
  const [serviceError, setServiceError] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [done, setDone] = useState<Done | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const doneRef = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    if (done) doneRef.current?.focus();
  }, [done]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting) return;
    const error = checkEmail(email);
    setFieldError(error);
    setServiceError(false);
    if (error) {
      inputRef.current?.focus();
      return;
    }

    setSubmitting(true);
    const result = await subscribe(email.trim());
    setSubmitting(false);
    if (result.ok) {
      setDone({
        status: result.data.status,
        email: email.trim().toLowerCase(),
      });
    } else if (result.error.kind === "invalid") {
      setFieldError(texts.emailInvalid);
      inputRef.current?.focus();
    } else {
      setServiceError(true);
    }
  }

  if (done) {
    const pending = done.status === "pending";
    return (
      <section className="flex flex-col gap-3">
        <h1
          className={"text-2xl font-semibold outline-none"}
          ref={doneRef}
          tabIndex={-1}
        >
          {pending ? texts.pendingHeading : texts.subscribedHeading}
        </h1>
        <p>
          {pending
            ? texts.pendingText(done.email)
            : texts.subscribedText(done.email)}
        </p>
      </section>
    );
  }

  return (
    <section className="flex flex-col gap-4">
      <div className="flex flex-col gap-1">
        <h1 className="text-2xl font-semibold">{texts.heading}</h1>
        <p>{texts.intro}</p>
      </div>
      {serviceError ? (
        <p
          role="alert"
          className="rounded-md border border-destructive bg-card p-3 text-destructive"
        >
          {texts.unavailable}
        </p>
      ) : null}
      <form className="flex flex-col gap-3" noValidate onSubmit={submit}>
        <label className="font-medium" htmlFor="signup-email">
          {texts.label}
        </label>
        <div className="flex flex-wrap items-start gap-3">
          <div className="flex min-w-0 flex-1 flex-col gap-1">
            <input
              aria-describedby={fieldError ? "signup-email-error" : undefined}
              aria-invalid={fieldError ? true : undefined}
              autoComplete="email"
              className={
                "w-full min-w-48 rounded-md border border-input bg-background px-3 py-2 focus-visible:outline-ring"
              }
              id="signup-email"
              onChange={(event) => setEmail(event.target.value)}
              ref={inputRef}
              type="email"
              value={email}
            />
            {fieldError ? (
              <p className="text-destructive" id="signup-email-error">
                <span className="sr-only">Error: </span>
                {fieldError}
              </p>
            ) : null}
          </div>
          <Button disabled={submitting} type="submit">
            {submitting ? texts.submitting : texts.button}
          </Button>
        </div>
      </form>
    </section>
  );
}
