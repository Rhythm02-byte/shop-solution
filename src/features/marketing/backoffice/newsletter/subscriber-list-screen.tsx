"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { Badge } from "../ui/badge";
import { Button } from "../ui/button";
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
  secondaryButton,
} from "../shared/token-classes";
import { cn } from "@/shared/utils/cn";
import { ListPages, splitPage } from "../shared/list-pages";
import { fetchSession, loginUrl } from "../discounts/discount-code-client";
import { formatDate } from "../discounts/discount-code-format";
import { MessageBox, type Message } from "../discounts/message-box";
import {
  exportUrl,
  fetchSubscribers,
  type Subscriber,
  type SubscriberSearch,
  type SubscriberStatus,
} from "./subscriber-client";
import { subscriberTexts as texts } from "./subscriber-texts";

type ListState =
  | { status: "loading" }
  | { status: "error" }
  | { status: "forbidden" }
  | { status: "ready"; subscribers: Subscriber[]; hasNext: boolean };

const LIST_PATH = "/marketing/subscribers";

// S4 in docs/ui-spec.md: list, "Status" filter, "Search", "Export CSV".
export function SubscriberListScreen() {
  const router = useRouter();
  const [search, setSearch] = useState<SubscriberSearch>({
    status: "all",
    q: "",
  });
  const [typed, setTyped] = useState("");
  const [page, setPage] = useState(1);
  const tableRef = useRef<HTMLTableElement>(null);
  const focusTable = useRef(false);
  const [reloadKey, setReloadKey] = useState(0);
  const [state, setState] = useState<ListState>({ status: "loading" });
  const [message, setMessage] = useState<Message | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const [session, list] = await Promise.all([
        fetchSession(),
        fetchSubscribers(search, page),
      ]);
      if (cancelled) return;
      const failure = !session.ok
        ? session.error
        : !list.ok
          ? list.error
          : null;
      if (failure?.kind === "unauthorized") {
        router.push(loginUrl(LIST_PATH));
        return;
      }
      if (failure?.kind === "forbidden") {
        setState({ status: "forbidden" });
        setMessage({ kind: "error", text: texts.forbidden });
        return;
      }
      if (failure || !list.ok) {
        setState({ status: "error" });
        setMessage({ kind: "error", text: texts.unavailable });
        return;
      }
      setMessage(null);
      const { rows, hasNext } = splitPage(list.data);
      setState({ status: "ready", subscribers: rows, hasNext });
    })();
    return () => {
      cancelled = true;
    };
  }, [search, page, reloadKey, router]);

  // After "Previous" or "Next", the focus moves to the new page's table (docs/ui-spec.md section 7).
  useEffect(() => {
    if (state.status === "ready" && focusTable.current) {
      focusTable.current = false;
      tableRef.current?.focus();
    }
  }, [state]);

  // A new status or search starts again on page 1 ("Pages" in docs/ui-spec.md).
  function load(next: SubscriberSearch) {
    setState({ status: "loading" });
    if (next.status === search.status && next.q === search.q && page === 1)
      setReloadKey((key) => key + 1);
    else {
      setSearch(next);
      setPage(1);
    }
  }

  function retry() {
    setState({ status: "loading" });
    setReloadKey((key) => key + 1);
  }

  function changePage(nextPage: number) {
    setState({ status: "loading" });
    focusTable.current = true;
    setPage(nextPage);
  }

  function submitSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    load({ ...search, q: typed.trim() });
  }

  const forbidden = state.status === "forbidden";
  const filtered = search.status !== "all" || search.q !== "";

  return (
    <section
      className={cn(
        pageText,
        "mx-auto flex w-full max-w-[960px] flex-col gap-[var(--space-3)] p-[var(--space-4)]",
      )}
    >
      <div className="flex flex-wrap items-center justify-between gap-[var(--space-3)]">
        <h1 className={pageHeading}>{texts.heading}</h1>
        {forbidden ? null : (
          <a
            className={cn(
              secondaryButton,
              "inline-flex items-center no-underline",
            )}
            download
            href={exportUrl(search)}
          >
            Export CSV
          </a>
        )}
      </div>

      <MessageBox message={message}>
        {state.status === "error" ? (
          <Button className={secondaryButton} onClick={retry} type="button">
            Try again
          </Button>
        ) : null}
      </MessageBox>

      {forbidden ? null : (
        <div className="flex flex-wrap items-end gap-[var(--space-3)]">
          <form
            className="flex flex-wrap items-end gap-[var(--space-2)]"
            onSubmit={submitSearch}
            role="search"
          >
            <div className="flex flex-col gap-[var(--space-1)]">
              <label className="font-medium" htmlFor="subscriber-search">
                Search
              </label>
              <span
                className="text-sm text-[var(--color-muted)]"
                id="subscriber-search-hint"
              >
                {texts.searchHint}
              </span>
              <input
                aria-describedby="subscriber-search-hint"
                className={cn(inputBox, "w-72 max-w-full")}
                id="subscriber-search"
                onChange={(event) => setTyped(event.target.value)}
                type="search"
                value={typed}
              />
            </div>
            <Button className={secondaryButton} type="submit">
              Search
            </Button>
          </form>
          <div className="flex flex-col gap-[var(--space-1)]">
            <label className="font-medium" htmlFor="subscriber-status">
              Status
            </label>
            <select
              className={cn(inputBox, "w-auto")}
              id="subscriber-status"
              onChange={(event) =>
                load({
                  status: event.target.value as SubscriberStatus | "all",
                  q: typed.trim(),
                })
              }
              value={search.status}
            >
              <option value="all">All statuses</option>
              <option value="pending">Pending</option>
              <option value="subscribed">Subscribed</option>
              <option value="unsubscribed">Unsubscribed</option>
            </select>
          </div>
        </div>
      )}

      {state.status === "loading" ? <p>{texts.loading}</p> : null}

      {state.status === "ready" && state.subscribers.length === 0 ? (
        <p>{filtered ? texts.emptyFiltered : texts.empty}</p>
      ) : null}

      {state.status === "ready" && state.subscribers.length > 0 ? (
        <div className="overflow-x-auto">
          <Table
            className="text-[length:var(--font-size-body)] outline-none"
            ref={tableRef}
            tabIndex={-1}
          >
            <TableHeader>
              <TableRow className="border-[var(--color-border)] hover:bg-transparent">
                {["Email", "Customer", "Status", "Signed up", "Confirmed"].map(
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
              {state.subscribers.map((subscriber) => (
                <TableRow
                  className="border-[var(--color-border)] hover:bg-[var(--color-surface)]"
                  key={subscriber.id}
                >
                  <TableCell className="px-[var(--space-2)]">
                    {subscriber.email}
                  </TableCell>
                  <TableCell className="px-[var(--space-2)]">
                    {subscriber.customerId ?? texts.guest}
                  </TableCell>
                  <TableCell className="px-[var(--space-2)]">
                    <StatusBadge status={subscriber.status} />
                  </TableCell>
                  <TableCell className="px-[var(--space-2)]">
                    {formatDate(subscriber.createdAt)}
                  </TableCell>
                  <TableCell className="px-[var(--space-2)]">
                    {subscriber.consentAt
                      ? formatDate(subscriber.consentAt)
                      : texts.notYet}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      ) : null}

      {state.status === "ready" ? (
        <ListPages hasNext={state.hasNext} onChange={changePage} page={page} />
      ) : null}
    </section>
  );
}

const badge: Record<SubscriberStatus, { label: string; color: string }> = {
  pending: { label: "Pending", color: "bg-[var(--color-primary)]" },
  subscribed: { label: "Subscribed", color: "bg-[var(--color-success)]" },
  unsubscribed: { label: "Unsubscribed", color: "bg-[var(--color-muted)]" },
};

function StatusBadge({ status }: { status: SubscriberStatus }) {
  return (
    <Badge
      className={cn(
        "h-auto rounded-[var(--radius)] px-[var(--space-2)] py-[2px] text-sm font-semibold text-[var(--color-primary-contrast)]",
        badge[status].color,
      )}
    >
      {badge[status].label}
    </Badge>
  );
}
