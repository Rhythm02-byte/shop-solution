"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import { Button } from "../ui/button";
import { Input } from "../ui/input";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "../ui/table";
import {
  inputBox,
  pageHeading,
  pageText,
  primaryButton,
  secondaryButton,
} from "../shared/token-classes";
import { MessageBox } from "../discounts/message-box";
import { cn } from "@/shared/utils/cn";
import {
  emailKinds,
  fetchOutbox,
  loginUrl,
  outboxQuery,
  type EmailKind,
  type OutboxEmailSummary,
  type OutboxFilter,
} from "./campaign-client";
import { EmailKindBadge, formatDateTime } from "./campaign-format";
import { outboxTexts as texts } from "./campaign-texts";
import { useRefetchOnVisible } from "./use-refetch-on-visible";

type ListState =
  | { status: "loading" }
  | { status: "error" }
  | { status: "forbidden" }
  | {
      status: "ready";
      emails: OutboxEmailSummary[];
      nextCursor: string | null;
      loadingMore: boolean;
      moreFailed: boolean;
    };

const OUTBOX_PATH = "/marketing/outbox";

function filterFrom(params: URLSearchParams | null): OutboxFilter {
  const kind = params?.get("kind");
  return {
    kind: emailKinds.includes(kind as EmailKind) ? (kind as EmailKind) : "all",
    campaignId: params?.get("campaignId") ?? "",
    q: params?.get("q") ?? "",
  };
}

export function OutboxScreen() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [filter, setFilter] = useState<OutboxFilter>(() =>
    filterFrom(searchParams),
  );
  const [search, setSearch] = useState(filter.q);
  const [reloadKey, setReloadKey] = useState(0);
  const [state, setState] = useState<ListState>({ status: "loading" });

  useEffect(() => {
    let cancelled = false;
    fetchOutbox(filter).then((result) => {
      if (cancelled) return;
      if (result.ok) {
        setState({
          status: "ready",
          emails: result.data.items,
          nextCursor: result.data.nextCursor,
          loadingMore: false,
          moreFailed: false,
        });
      } else if (result.error.kind === "unauthorized")
        router.push(loginUrl(`${OUTBOX_PATH}${outboxQuery(filter)}`));
      else if (result.error.kind === "forbidden")
        setState({ status: "forbidden" });
      else setState({ status: "error" });
    });
    return () => {
      cancelled = true;
    };
  }, [filter, reloadKey, router]);

  useRefetchOnVisible(
    () => setReloadKey((key) => key + 1),
    state.status !== "forbidden",
  );

  function applyFilter(next: OutboxFilter) {
    setState({ status: "loading" });
    setFilter(next);
    // Keep the address in step, so the filtered Outbox can be reloaded or shared.
    router.replace(`${OUTBOX_PATH}${outboxQuery(next)}`, { scroll: false });
  }

  function submitSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    applyFilter({ ...filter, q: search.trim() });
  }

  async function loadMore() {
    if (state.status !== "ready" || !state.nextCursor || state.loadingMore)
      return;
    const cursor = state.nextCursor;
    setState({ ...state, loadingMore: true, moreFailed: false });
    const result = await fetchOutbox(filter, cursor);
    if (!result.ok && result.error.kind === "unauthorized")
      return router.push(loginUrl(OUTBOX_PATH));
    setState((current) => {
      if (current.status !== "ready") return current;
      return result.ok
        ? {
            ...current,
            emails: [...current.emails, ...result.data.items],
            nextCursor: result.data.nextCursor,
            loadingMore: false,
          }
        : { ...current, loadingMore: false, moreFailed: true };
    });
  }

  const forbidden = state.status === "forbidden";
  const filtered =
    filter.kind !== "all" || filter.campaignId !== "" || filter.q !== "";
  const campaignName =
    state.status === "ready" && filter.campaignId
      ? state.emails.find((email) => email.campaignId === filter.campaignId)
          ?.campaignName
      : undefined;
  const message = forbidden
    ? { kind: "error" as const, text: texts.forbidden }
    : state.status === "error"
      ? { kind: "error" as const, text: texts.unavailable }
      : null;

  return (
    <section
      className={cn(
        pageText,
        "mx-auto flex w-full max-w-[1100px] flex-col gap-[var(--space-3)] p-[var(--space-4)]",
      )}
    >
      <h1 className={pageHeading}>{texts.heading}</h1>
      <p className="text-[var(--color-muted)]">{texts.intro}</p>

      <MessageBox message={message}>
        {state.status === "error" ? (
          <Button
            className={secondaryButton}
            onClick={() => {
              setState({ status: "loading" });
              setReloadKey((key) => key + 1);
            }}
            type="button"
          >
            Try again
          </Button>
        ) : null}
      </MessageBox>

      {forbidden ? null : (
        <div className="flex flex-wrap items-end gap-[var(--space-3)]">
          <div className="flex flex-col gap-[var(--space-1)]">
            <label className="font-medium" htmlFor="outbox-kind">
              Kind
            </label>
            <select
              className={cn(inputBox, "w-auto")}
              id="outbox-kind"
              onChange={(event) =>
                applyFilter({
                  ...filter,
                  kind: event.target.value as OutboxFilter["kind"],
                })
              }
              value={filter.kind}
            >
              <option value="all">All emails</option>
              <option value="confirmation">{texts.kind.confirmation}</option>
              <option value="campaign">{texts.kind.campaign}</option>
            </select>
          </div>
          <form
            className="flex flex-col gap-[var(--space-1)]"
            onSubmit={submitSearch}
            role="search"
          >
            <label className="font-medium" htmlFor="outbox-search">
              Recipient
            </label>
            <div className="flex gap-[var(--space-2)]">
              <Input
                aria-describedby="outbox-search-hint"
                className={inputBox}
                id="outbox-search"
                onChange={(event) => setSearch(event.target.value)}
                type="search"
                value={search}
              />
              <Button className={primaryButton} type="submit">
                Search
              </Button>
            </div>
            <p
              className="text-sm text-[var(--color-muted)]"
              id="outbox-search-hint"
            >
              {texts.searchHint}
            </p>
          </form>
          {filter.campaignId ? (
            <div className="flex items-center gap-[var(--space-2)] pb-[var(--space-4)]">
              <span>
                Campaign: <strong>{campaignName ?? filter.campaignId}</strong>
              </span>
              <Button
                className={cn(secondaryButton, "min-h-9 py-[var(--space-1)]")}
                onClick={() => applyFilter({ ...filter, campaignId: "" })}
                type="button"
              >
                Show all campaigns
              </Button>
            </div>
          ) : null}
        </div>
      )}

      {state.status === "loading" ? <p>{texts.loading}</p> : null}

      {state.status === "ready" && state.emails.length === 0 ? (
        <p>{filtered ? texts.emptyFiltered : texts.empty}</p>
      ) : null}

      {state.status === "ready" && state.emails.length > 0 ? (
        <>
          <Table className="text-[length:var(--font-size-body)]">
            <TableHeader>
              <TableRow className="border-[var(--color-border)] hover:bg-transparent">
                {["Sent", "Kind", "To", "Subject", "Campaign", "Opened"].map(
                  (title) => (
                    <TableHead
                      className="px-[var(--space-2)] font-semibold text-[var(--color-text)]"
                      key={title}
                      scope="col"
                    >
                      {title}
                    </TableHead>
                  ),
                )}
              </TableRow>
            </TableHeader>
            <TableBody>
              {state.emails.map((email) => (
                <TableRow
                  className="cursor-pointer border-[var(--color-border)] hover:bg-[var(--color-surface)]"
                  key={email.id}
                  onClick={() => router.push(`${OUTBOX_PATH}/${email.id}`)}
                >
                  <TableCell className="px-[var(--space-2)] whitespace-nowrap">
                    {formatDateTime(email.sentAt)}
                  </TableCell>
                  <TableCell className="px-[var(--space-2)]">
                    <EmailKindBadge kind={email.kind} />
                  </TableCell>
                  <TableCell className="px-[var(--space-2)]">
                    {email.to}
                  </TableCell>
                  <TableCell className="max-w-72 truncate px-[var(--space-2)]">
                    <Link
                      className="text-[var(--color-primary)] underline-offset-2 hover:underline"
                      href={`${OUTBOX_PATH}/${email.id}`}
                      onClick={(event) => event.stopPropagation()}
                    >
                      {email.subject}
                    </Link>
                  </TableCell>
                  <TableCell className="px-[var(--space-2)]">
                    {email.campaignId ? (
                      <Link
                        className="text-[var(--color-primary)] underline-offset-2 hover:underline"
                        href={`/marketing/campaigns/${email.campaignId}`}
                        onClick={(event) => event.stopPropagation()}
                      >
                        {email.campaignName ?? "Campaign"}
                      </Link>
                    ) : (
                      "—"
                    )}
                  </TableCell>
                  <TableCell className="px-[var(--space-2)] whitespace-nowrap">
                    {email.openedAt ? (
                      <span>✓ {formatDateTime(email.openedAt)}</span>
                    ) : (
                      "—"
                    )}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
          {state.moreFailed ? (
            <p className="text-[var(--color-error)]">{texts.unavailable}</p>
          ) : null}
          {state.nextCursor ? (
            <div>
              <Button
                className={secondaryButton}
                disabled={state.loadingMore}
                onClick={() => void loadMore()}
                type="button"
              >
                {state.loadingMore ? "Loading …" : "Load more"}
              </Button>
            </div>
          ) : null}
        </>
      ) : null}
    </section>
  );
}
