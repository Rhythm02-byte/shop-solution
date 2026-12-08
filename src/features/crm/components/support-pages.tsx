import "server-only";

import Link from "next/link";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { AccountNav } from "@/features/admin-identity";
import { listDiscoveryOffers } from "@/features/marketplace/server";
import { ProjectHeader } from "@/shared/components/project-header";
import { Button } from "@/shared/components/ui/button";
import { Input } from "@/shared/components/ui/input";
import { Label } from "@/shared/components/ui/label";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/shared/components/ui/card";
import { resolveCrmActor, requireCrmPermission } from "../server/support.auth";
import { listUnansweredTickets } from "../server/actions/list-unanswered-tickets";
import { listSupportOrders } from "../server/support-context";
import { supportExternalIdSchema } from "../schemas/support.schema";
import { SupportError } from "../server/support.error";
import {
  getCrmCustomer,
  getSupportTicket,
  listCustomerHistory,
  listCustomerNotes,
  listCustomerTickets,
  listSupportReplies,
  searchCrmCustomers,
} from "../server/support.service";
import {
  CustomerNoteForm,
  SupportReplyForm,
  SupportTicketForm,
} from "./support-forms";
import type { SupportOrderOption } from "./support-order-picker";

function PageFrame({ children }: { children: React.ReactNode }) {
  return (
    <>
      <ProjectHeader account={<AccountNav />} />
      <main className="mx-auto max-w-6xl space-y-6 px-5 py-8 sm:px-8">
        {children}
      </main>
    </>
  );
}

function pageFailure(error: unknown, returnPath: string) {
  if (error instanceof SupportError && error.status === 401) {
    redirect(`/login?next=${encodeURIComponent(returnPath)}`);
  }
  const message =
    error instanceof SupportError
      ? error.message
      : error instanceof z.ZodError
        ? "Check the search text and reference identifiers."
        : "Unable to load support data. Please try again later.";
  return (
    <p
      role="alert"
      className="rounded-md border border-destructive p-4 text-destructive"
    >
      {message}
    </p>
  );
}

function formatTime(value: string) {
  return `${new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeStyle: "short", timeZone: "UTC" }).format(new Date(value))} UTC`;
}

async function orderThumbnails(offerItemIds: Set<string>) {
  const thumbnails = new Map<string, string>();
  if (!offerItemIds.size) return thumbnails;

  // Storefront returns the purchased variant ID. Match it against the public catalog.
  const offers = await listDiscoveryOffers("public").catch(() => []);
  for (const offer of offers) {
    for (const item of offer.items) {
      if (!offerItemIds.has(item.offerItemId)) continue;
      const url = item.images[0]?.imageUrl;
      if (
        url &&
        !url.includes("\\") &&
        /^(?:https:\/\/[^/]|\/(?!\/))/.test(url)
      ) {
        thumbnails.set(item.offerItemId, url);
      }
    }
  }
  return thumbnails;
}

export async function CrmCustomerSearch({ query }: { query?: string }) {
  let customers;
  let unanswered;
  try {
    const requestHeaders = new Headers(await headers());
    const actor = await resolveCrmActor(requestHeaders);
    requireCrmPermission(actor, "customers:read");
    unanswered = actor.permissions.has("tickets:read")
      ? await listUnansweredTickets(requestHeaders)
      : null;
    customers = query
      ? await searchCrmCustomers(requestHeaders, { q: query })
      : [];
  } catch (error) {
    return (
      <PageFrame>
        <h1 className="text-3xl font-semibold">Customer support</h1>
        {pageFailure(error, "/crm")}
      </PageFrame>
    );
  }
  return (
    <PageFrame>
      <div className="space-y-2">
        <h1 className="text-3xl font-semibold">Customer support</h1>
      </div>
      {unanswered && (
        <section aria-labelledby="unanswered-tickets" className="space-y-3">
          <h2 id="unanswered-tickets" className="text-xl font-semibold">
            Unanswered messages
          </h2>
          <Card className="overflow-hidden">
            {unanswered.length ? (
              <ul className="divide-y">
                {unanswered.map((ticket) => (
                  <li key={ticket.id}>
                    <Link
                      href={`/crm/tickets/${ticket.id}`}
                      className="block space-y-1 px-5 py-4 hover:bg-accent focus-visible:outline-offset-[-3px]"
                    >
                      <div className="flex flex-wrap items-baseline justify-between gap-x-4">
                        <span className="font-semibold">
                          {ticket.customer.displayName ?? "Unnamed customer"}
                        </span>
                        <time
                          dateTime={ticket.createdAt.toISOString()}
                          className="text-xs text-muted-foreground"
                        >
                          {formatTime(ticket.createdAt.toISOString())}
                        </time>
                      </div>
                      <p className="line-clamp-2 break-words text-sm text-muted-foreground">
                        {ticket.body}
                      </p>
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="px-5 py-4 text-sm text-muted-foreground">
                No unanswered messages.
              </p>
            )}
          </Card>
          {unanswered.length === 20 && (
            <p className="text-sm text-muted-foreground">
              Showing the 20 most recent unanswered messages.
            </p>
          )}
        </section>
      )}
      <Card>
        <CardContent className="pt-6">
          <form
            action="/crm"
            className="flex flex-col gap-3 sm:flex-row sm:items-end"
          >
            <div className="flex-1 space-y-2">
              <Label htmlFor="customer-query">Customer name or ID</Label>
              <Input
                id="customer-query"
                name="q"
                defaultValue={query}
                required
                maxLength={200}
                autoComplete="off"
                className="min-h-11"
              />
            </div>
            <Button className="min-h-11" type="submit">
              Find customer
            </Button>
          </form>
        </CardContent>
      </Card>
      {query && (
        <section aria-label="Customer results" className="space-y-3">
          <h2 className="text-xl font-semibold">Customers</h2>
          {customers.length ? (
            <ul className="space-y-3">
              {customers.map((customer) => (
                <li key={customer.customerId}>
                  <Link
                    className="inline-flex min-h-11 items-center gap-2 text-link underline"
                    href={`/crm/customers/${encodeURIComponent(customer.customerId)}`}
                  >
                    {customer.displayName ?? "Unnamed customer"}{" "}
                    <span className="break-all text-sm text-muted-foreground">
                      ({customer.customerId})
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <p>No matching customers.</p>
          )}
          <p className="text-sm text-muted-foreground">
            Showing up to 20 matching customers.
          </p>
        </section>
      )}
    </PageFrame>
  );
}

async function CustomerHistory({ customerId }: { customerId: string }) {
  let entries;
  try {
    entries = await listCustomerHistory(
      new Headers(await headers()),
      customerId,
      {},
    );
  } catch (error) {
    return (
      <section aria-label="Customer history">
        <h2 className="mb-3 text-xl font-semibold">Customer history</h2>
        {pageFailure(error, "/account/support")}
      </section>
    );
  }
  const labels = {
    "order.placed": "Order placed",
    "shipment.dispatched": "Shipment dispatched",
    "ticket.created": "Question or report recorded",
    "ticket.replied": "Staff reply",
  };
  return (
    <section aria-label="Customer history" className="space-y-3">
      <h2 className="text-xl font-semibold">Customer history</h2>
      {entries.length ? (
        <ol className="space-y-3">
          {entries.map((entry) => (
            <li
              key={entry.id}
              className="space-y-1 border-l-2 border-border pl-4"
            >
              <p className="text-sm text-muted-foreground">
                <time dateTime={entry.occurredAt}>
                  {formatTime(entry.occurredAt)}
                </time>
              </p>
              <p className="font-medium">{labels[entry.type]}</p>
              {"body" in entry ? (
                <p className="whitespace-pre-wrap break-words">{entry.body}</p>
              ) : (
                <p className="break-all text-sm">Order {entry.orderId}</p>
              )}
            </li>
          ))}
        </ol>
      ) : (
        <p>No history yet.</p>
      )}
      <p className="text-sm text-muted-foreground">
        Showing up to 20 entries, oldest first.
      </p>
    </section>
  );
}

async function InternalNotes({
  customerId,
  canWrite,
}: {
  customerId: string;
  canWrite: boolean;
}) {
  let notes;
  try {
    notes = await listCustomerNotes(
      new Headers(await headers()),
      customerId,
      {},
    );
  } catch (error) {
    return pageFailure(
      error,
      `/crm/customers/${encodeURIComponent(customerId)}`,
    );
  }
  return (
    <section aria-label="Internal customer notes" className="space-y-4">
      <h2 className="text-xl font-semibold">Internal customer notes</h2>
      {notes.length ? (
        <ul className="space-y-3">
          {notes.map((note) => (
            <li key={note.id} className="rounded-md border border-border p-3">
              <p className="whitespace-pre-wrap break-words">{note.body}</p>
              <time
                className="text-sm text-muted-foreground"
                dateTime={note.createdAt}
              >
                {formatTime(note.createdAt)}
              </time>
            </li>
          ))}
        </ul>
      ) : (
        <p>No internal notes yet.</p>
      )}
      {canWrite && <CustomerNoteForm customerId={customerId} />}
    </section>
  );
}

async function CustomerWorkspace({
  customerId,
  own,
  initialFailedAttempt,
}: {
  customerId: string;
  own: boolean;
  initialFailedAttempt?: string;
}) {
  const requestHeaders = new Headers(await headers());
  const actor = await resolveCrmActor(requestHeaders);
  const customer = await getCrmCustomer(requestHeaders, customerId);
  const tickets = await listCustomerTickets(requestHeaders, customerId, {});
  const canWrite =
    actor.customerId === customerId || actor.permissions.has("tickets:write");
  let orderOptions: SupportOrderOption[] | null = null;
  if (canWrite) {
    try {
      const orders = await listSupportOrders(customerId);
      const thumbnails = await orderThumbnails(
        new Set(
          orders.flatMap((order) =>
            order.items.slice(0, 4).map((item) => item.offerItemId),
          ),
        ),
      );
      orderOptions = orders.map((order) => {
        const items = order.items.slice(0, 4);
        const firstName = items[0]?.productName;
        return {
          id: order.orderId,
          date: formatTime(order.placedAt),
          title: firstName
            ? `${firstName}${items.length > 1 ? ", …" : ""}`
            : undefined,
          thumbnails: items.map(
            (item) => thumbnails.get(item.offerItemId) ?? null,
          ),
        };
      });
    } catch (error) {
      if (!(error instanceof SupportError)) throw error;
    }
  }
  return (
    <>
      {!own && (
        <Link href="/crm" className="text-link underline">
          Back to customer search
        </Link>
      )}
      <div className="space-y-2">
        <h1 className="text-3xl font-semibold">
          {own ? "Your support" : (customer.displayName ?? "Customer support")}
        </h1>
        {!own && (
          <p className="break-all text-sm text-muted-foreground">
            Customer {customer.customerId}
          </p>
        )}
      </div>
      <div className="grid gap-6 lg:grid-cols-2">
        <div className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>Questions and reports</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              {tickets.length ? (
                <ul className="space-y-3">
                  {tickets.map((ticket) => (
                    <li key={ticket.id}>
                      <Link
                        className="text-link underline"
                        href={`/crm/tickets/${ticket.id}`}
                      >
                        <span className="whitespace-pre-wrap break-words">
                          {ticket.body}
                        </span>
                      </Link>
                      <p className="mt-1 text-sm text-muted-foreground">
                        <time dateTime={ticket.createdAt}>
                          {formatTime(ticket.createdAt)}
                        </time>
                      </p>
                    </li>
                  ))}
                </ul>
              ) : (
                <p>No questions or reports yet.</p>
              )}
              <p className="text-sm text-muted-foreground">
                Showing up to 20 tickets, oldest first.
              </p>
            </CardContent>
          </Card>
          {canWrite && (
            <Card>
              <CardContent className="pt-6">
                <SupportTicketForm
                  key={initialFailedAttempt}
                  customerId={customerId}
                  orderOptions={orderOptions}
                  initialFailedAttempt={initialFailedAttempt}
                />
              </CardContent>
            </Card>
          )}
          {!own && actor.permissions.has("customers:read") && (
            <Card>
              <CardContent className="pt-6">
                <InternalNotes
                  customerId={customerId}
                  canWrite={actor.permissions.has("customer_notes:write")}
                />
              </CardContent>
            </Card>
          )}
        </div>
        <Card>
          <CardContent className="pt-6">
            <CustomerHistory customerId={customerId} />
          </CardContent>
        </Card>
      </div>
    </>
  );
}

export async function CrmCustomerWorkspace({
  customerId,
}: {
  customerId: string;
}) {
  let workspace;
  try {
    const actor = await resolveCrmActor(new Headers(await headers()));
    requireCrmPermission(actor, "customers:read");
    workspace = await CustomerWorkspace({ customerId, own: false });
  } catch (error) {
    workspace = pageFailure(
      error,
      `/crm/customers/${encodeURIComponent(customerId)}`,
    );
  }
  return <PageFrame>{workspace}</PageFrame>;
}

export async function OwnSupportWorkspace({
  reportType,
  attemptId,
}: {
  reportType?: string | string[];
  attemptId?: string | string[];
} = {}) {
  const attempt = supportExternalIdSchema.safeParse(attemptId);
  const failedPurchase =
    reportType === "failed_purchase" ||
    (reportType === undefined && attempt.success);
  const initialFailedAttempt = failedPurchase
    ? (attempt.data ?? "")
    : undefined;
  let returnPath = "/account/support";
  if (failedPurchase) {
    const query = new URLSearchParams({ reportType: "failed_purchase" });
    if (attempt.success) query.set("attemptId", attempt.data);
    returnPath += `?${query}`;
  }
  let actor;
  try {
    actor = await resolveCrmActor(new Headers(await headers()));
  } catch (error) {
    return <PageFrame>{pageFailure(error, returnPath)}</PageFrame>;
  }
  if (!actor.customerId) {
    return (
      <PageFrame>
        <h1 className="text-3xl font-semibold">Your support</h1>
        <p role="status">
          Your account does not have a customer profile yet. Please contact
          customer service.
        </p>
      </PageFrame>
    );
  }
  let workspace;
  try {
    workspace = await CustomerWorkspace({
      customerId: actor.customerId,
      own: true,
      initialFailedAttempt,
    });
  } catch (error) {
    workspace = pageFailure(error, returnPath);
  }
  return <PageFrame>{workspace}</PageFrame>;
}

export async function CrmTicketDetail({ ticketId }: { ticketId: string }) {
  let actor, ticket, replies;
  try {
    const requestHeaders = new Headers(await headers());
    actor = await resolveCrmActor(requestHeaders);
    ticket = await getSupportTicket(requestHeaders, ticketId);
    replies = await listSupportReplies(requestHeaders, ticketId, {});
  } catch (error) {
    return (
      <PageFrame>
        {pageFailure(error, `/crm/tickets/${encodeURIComponent(ticketId)}`)}
      </PageFrame>
    );
  }
  const staff = actor.permissions.has("tickets:reply");
  const backPath = actor.permissions.has("customers:read")
    ? `/crm/customers/${encodeURIComponent(ticket.customerId)}`
    : "/account/support";
  const content = (
    <>
      <Link href={backPath} className="text-link underline">
        Back to customer support
      </Link>
      <Card>
        <CardHeader>
          <CardTitle>
            <h1 className="text-2xl">Support question</h1>
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <p className="break-all text-sm text-muted-foreground">
            {ticket.kind === "order_question"
              ? `Order: ${ticket.orderId}`
              : `Failed attempt: ${ticket.attemptId}`}
          </p>
          <p className="whitespace-pre-wrap break-words">{ticket.body}</p>
          <time
            className="text-sm text-muted-foreground"
            dateTime={ticket.createdAt}
          >
            {formatTime(ticket.createdAt)}
          </time>
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle>
            <h2 className="text-xl">Replies</h2>
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          {replies.length ? (
            <ol className="space-y-4">
              {replies.map((reply) => (
                <li
                  key={reply.id}
                  className="rounded-md border border-border p-4"
                >
                  <p className="whitespace-pre-wrap break-words">
                    {reply.body}
                  </p>
                  <p className="mt-2 text-sm text-muted-foreground">
                    <time dateTime={reply.createdAt}>
                      {formatTime(reply.createdAt)}
                    </time>{" "}
                    · Staff reply
                  </p>
                </li>
              ))}
            </ol>
          ) : (
            <p>No replies yet.</p>
          )}
          {staff && <SupportReplyForm ticketId={ticket.id} />}
        </CardContent>
      </Card>
    </>
  );
  return <PageFrame>{content}</PageFrame>;
}
