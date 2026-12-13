"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { EmailFrame } from "../shared/email-frame";
import { pageHeading, pageText } from "../shared/token-classes";
import { MessageBox } from "../discounts/message-box";
import { cn } from "@/shared/utils/cn";
import { openOutboxEmail, loginUrl, type OutboxEmail } from "./campaign-client";
import { EmailKindBadge, formatDateTime } from "./campaign-format";
import { outboxTexts as texts } from "./campaign-texts";

type State =
  | { status: "loading" }
  | { status: "error" }
  | { status: "forbidden" }
  | { status: "not_found" }
  | { status: "ready"; email: OutboxEmail };

export function OutboxEmailScreen() {
  const router = useRouter();
  const { emailId } = useParams<{ emailId: string }>();
  const [state, setState] = useState<State>({ status: "loading" });

  useEffect(() => {
    let cancelled = false;
    openOutboxEmail(emailId).then((result) => {
      if (cancelled) return;
      if (result.ok) setState({ status: "ready", email: result.data });
      else if (result.error.kind === "unauthorized")
        router.push(loginUrl(`/marketing/outbox/${emailId}`));
      else if (result.error.kind === "forbidden")
        setState({ status: "forbidden" });
      else if (result.error.kind === "not_found")
        setState({ status: "not_found" });
      else setState({ status: "error" });
    });
    return () => {
      cancelled = true;
    };
  }, [emailId, router]);

  const message =
    state.status === "forbidden"
      ? texts.forbidden
      : state.status === "not_found"
        ? texts.notFound
        : state.status === "error"
          ? texts.unavailable
          : null;

  return (
    <section
      className={cn(
        pageText,
        "mx-auto flex w-full max-w-[960px] flex-col gap-[var(--space-3)] p-[var(--space-4)]",
      )}
    >
      <Link
        className="text-sm text-[var(--color-primary)] underline-offset-2 hover:underline"
        href="/marketing/outbox"
      >
        ← Outbox
      </Link>
      <h1 className={pageHeading}>
        {state.status === "ready" ? state.email.subject : "Email"}
      </h1>
      <MessageBox message={message ? { kind: "error", text: message } : null} />
      {state.status === "loading" ? <p>{texts.loading}</p> : null}

      {state.status === "ready" ? (
        <>
          <dl className="grid grid-cols-[max-content_1fr] gap-x-[var(--space-3)] gap-y-[var(--space-1)]">
            <dt className="text-[var(--color-muted)]">To</dt>
            <dd>{state.email.to}</dd>
            <dt className="text-[var(--color-muted)]">Subject</dt>
            <dd>{state.email.subject}</dd>
            <dt className="text-[var(--color-muted)]">Sent</dt>
            <dd>{formatDateTime(state.email.sentAt)}</dd>
            <dt className="text-[var(--color-muted)]">Kind</dt>
            <dd>
              <EmailKindBadge kind={state.email.kind} />
            </dd>
            {state.email.campaignId ? (
              <>
                <dt className="text-[var(--color-muted)]">Campaign</dt>
                <dd>
                  <Link
                    className="text-[var(--color-primary)] underline underline-offset-2"
                    href={`/marketing/campaigns/${state.email.campaignId}`}
                  >
                    {state.email.campaignName ?? "Campaign"}
                  </Link>
                </dd>
              </>
            ) : null}
          </dl>
          <EmailFrame
            body={state.email.body}
            htmlBody={state.email.htmlBody}
            title={`Email to ${state.email.to}`}
          />
        </>
      ) : null}
    </section>
  );
}
