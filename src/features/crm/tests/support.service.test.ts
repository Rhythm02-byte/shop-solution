import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { CrmActor } from "../server/support.auth";

const state = vi.hoisted(() => ({
  resolve: vi.fn(),
  customer: { findUnique: vi.fn(), findMany: vi.fn() },
  tickets: { findUnique: vi.fn(), findMany: vi.fn(), create: vi.fn() },
  replies: { findMany: vi.fn(), create: vi.fn() },
  notes: { findMany: vi.fn(), create: vi.fn() },
  events: { findMany: vi.fn() },
  listOrders: vi.fn(),
}));
vi.mock("@/server/db", () => ({
  db: {
    customer: state.customer,
    crmSupportTicket: state.tickets,
    crmSupportReply: state.replies,
    crmCustomerNote: state.notes,
    crmReceivedEvent: state.events,
    $transaction: (queries: Promise<unknown>[]) => Promise.all(queries),
  },
}));
vi.mock("../server/support.auth", async (original) => ({
  ...(await original<typeof import("../server/support.auth")>()),
  resolveCrmActor: state.resolve,
}));
vi.mock("@/features/storefront/server", () => ({
  listCustomerOrderSummaries: state.listOrders,
}));
const service = await import("../server/support.service");
const { verifyFailedPurchaseAttempt } =
  await import("../server/actions/verify-failed-purchase-attempt");
const headers = new Headers();
const ticketId = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const replyId = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const time = new Date("2026-11-30T10:00:00.000Z");
const question = {
  kind: "order_question",
  orderId: "order-1",
  body: "Where is my order?",
};
const ticket = {
  id: ticketId,
  customerId: "customer-1",
  ...question,
  attemptId: null,
  createdAt: time,
};
function actor(permissions: string[] = [], customerId?: string): CrmActor {
  return {
    userId: "staff-1",
    permissions: new Set(permissions),
    ...(customerId ? { customerId } : {}),
  };
}
function orders(customerId = "customer-1") {
  return {
    data: [
      {
        orderId: "order-1",
        customerId,
        placedAt: time.toISOString(),
        items: [],
        total: 100,
      },
    ],
  };
}
beforeEach(() => {
  vi.stubEnv("CRM_STOREFRONT_ATTEMPT_LOOKUP_URL", "");
  vi.stubEnv("CRM_STOREFRONT_ATTEMPT_LOOKUP_TOKEN", "");
  vi.clearAllMocks();
  state.resolve.mockResolvedValue(
    actor([
      "customers:read",
      "customer_notes:write",
      "tickets:read",
      "tickets:write",
      "tickets:reply",
    ]),
  );
  state.customer.findUnique.mockResolvedValue({
    id: "customer-1",
    displayName: "Ada",
  });
  state.tickets.findUnique.mockResolvedValue(ticket);
  state.tickets.findMany.mockResolvedValue([]);
  state.tickets.create.mockResolvedValue(ticket);
  state.replies.findMany.mockResolvedValue([]);
  state.replies.create.mockImplementation(async ({ data }) => ({
    ...data,
    id: replyId,
    createdAt: time,
  }));
  state.notes.findMany.mockResolvedValue([]);
  state.notes.create.mockImplementation(async ({ data }) => ({
    ...data,
    id: replyId,
    createdAt: time,
  }));
  state.events.findMany.mockResolvedValue([]);
  state.listOrders.mockResolvedValue(orders().data);
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("CRM support services", () => {
  it("persists an owned order question with the canonical customer reference", async () => {
    const saved = await service.createSupportTicket(
      headers,
      "customer-1",
      question,
    );
    expect(saved).toEqual({
      id: ticketId,
      customerId: "customer-1",
      ...question,
      createdAt: time.toISOString(),
    });
    expect(state.listOrders).toHaveBeenCalledWith("customer-1");
    expect(state.tickets.create).toHaveBeenCalledWith({
      data: { customerId: "customer-1", ...question },
    });
  });
  it("allows a bound customer to create and read only their own question", async () => {
    state.resolve.mockResolvedValue(actor([], "customer-1"));
    await service.createSupportTicket(headers, "customer-1", question);
    await expect(
      service.getSupportTicket(headers, ticketId),
    ).resolves.toMatchObject({ customerId: "customer-1" });
    await expect(
      service.listCustomerTickets(headers, "other-customer", {}),
    ).rejects.toMatchObject({ status: 403 });
  });
  it("does not accept forged author IDs or timestamps in replies", async () => {
    for (const injected of [
      { authorId: "attacker" },
      { createdAt: time.toISOString() },
    ])
      await expect(
        service.createSupportReply(headers, ticketId, {
          body: "Answer",
          ...injected,
        }),
      ).rejects.toBeInstanceOf(Error);
    expect(state.replies.create).not.toHaveBeenCalled();
  });
  it("uses the authority's author when saving a staff reply", async () => {
    const saved = await service.createSupportReply(headers, ticketId, {
      body: "  Answer  ",
    });
    expect(saved).toMatchObject({
      authorId: "staff-1",
      ticketId,
      body: "Answer",
    });
  });
  it("customers cannot answer tickets, enumerate profiles or read internal notes", async () => {
    state.resolve.mockResolvedValue(actor([], "customer-1"));
    await expect(
      service.createSupportReply(headers, ticketId, { body: "Answer" }),
    ).rejects.toMatchObject({ status: 403 });
    await expect(
      service.searchCrmCustomers(headers, { q: "Ada" }),
    ).rejects.toMatchObject({ status: 403 });
    await expect(
      service.listCustomerNotes(headers, "customer-1", {}),
    ).rejects.toMatchObject({ status: 403 });
    await expect(
      service.addCustomerNote(headers, "customer-1", { body: "Private" }),
    ).rejects.toMatchObject({ status: 403 });
  });
  it("does not provision a missing canonical customer", async () => {
    state.customer.findUnique.mockResolvedValue(null);
    await expect(
      service.createSupportTicket(headers, "missing", question),
    ).rejects.toMatchObject({ status: 404 });
    expect(state.tickets.create).not.toHaveBeenCalled();
  });
  it("rejects unknown orders without partial persistence", async () => {
    await expect(
      service.createSupportTicket(headers, "customer-1", {
        ...question,
        orderId: "unknown",
      }),
    ).rejects.toMatchObject({ status: 404 });
    expect(state.tickets.create).not.toHaveBeenCalled();
  });
  it("rejects an upstream order belonging to another customer", async () => {
    state.listOrders.mockResolvedValue(orders("other").data);
    await expect(
      service.createSupportTicket(headers, "customer-1", question),
    ).rejects.toMatchObject({ status: 502 });
    expect(state.tickets.create).not.toHaveBeenCalled();
  });
  it("saves a well-formed failed-purchase reference with verification disabled", async () => {
    const report = {
      kind: "failed_purchase",
      attemptId: "attempt-manual-123",
      body: "Out of stock",
    };
    const fetch = vi.fn();
    vi.stubGlobal("fetch", fetch);
    state.tickets.create.mockResolvedValue({
      ...ticket,
      ...report,
      orderId: null,
    });
    await expect(
      service.createSupportTicket(headers, "customer-1", report),
    ).resolves.toMatchObject(report);
    expect(state.tickets.create).toHaveBeenCalledWith({
      data: { customerId: "customer-1", ...report },
    });
    expect(fetch).not.toHaveBeenCalled();
  });
  it.each([
    {
      status: 404,
      body: { error: { code: "ATTEMPT_NOT_FOUND" } },
      expected: 404,
    },
    { status: 404, body: {}, expected: 503 },
    { status: 503, body: {}, expected: 503 },
    {
      status: 200,
      body: {
        data: { attemptId: "attempt-1", customerId: "other", status: "failed" },
      },
      expected: 404,
    },
    {
      status: 200,
      body: {
        data: {
          attemptId: "another-attempt",
          customerId: "customer-1",
          status: "failed",
        },
      },
      expected: 502,
    },
    {
      status: 200,
      body: {
        data: {
          attemptId: "attempt-1",
          customerId: "customer-1",
          status: "pending",
        },
      },
      expected: 502,
    },
  ])(
    "the planned Storefront lookup rejects an unconfirmed attempt with status $expected",
    async ({ status, body, expected }) => {
      const endpoint = "http://127.0.0.1:3111/failed-attempts";
      vi.stubEnv("CRM_STOREFRONT_ATTEMPT_LOOKUP_URL", endpoint);
      vi.stubEnv("CRM_STOREFRONT_ATTEMPT_LOOKUP_TOKEN", "test-token");
      const fetch = vi.fn().mockResolvedValue(Response.json(body, { status }));
      vi.stubGlobal("fetch", fetch);
      await expect(
        verifyFailedPurchaseAttempt("customer-1", "attempt-1"),
      ).rejects.toMatchObject({ status: expected });
      expect(fetch).toHaveBeenCalledWith(
        new URL(`${endpoint}?customerId=customer-1&attemptId=attempt-1`),
        expect.objectContaining({
          headers: {
            Accept: "application/json",
            Authorization: "Bearer test-token",
          },
        }),
      );
    },
  );
  it("reports owner outages instead of inventing orders", async () => {
    state.listOrders.mockRejectedValue(new Error("offline"));
    await expect(
      service.createSupportTicket(headers, "customer-1", question),
    ).rejects.toMatchObject({ status: 503 });
    expect(state.tickets.create).not.toHaveBeenCalled();
  });
  it("rejects duplicate owner IDs", async () => {
    state.listOrders.mockResolvedValue([...orders().data, ...orders().data]);
    await expect(
      service.createSupportTicket(headers, "customer-1", question),
    ).rejects.toMatchObject({ status: 502 });
    expect(state.tickets.create).not.toHaveBeenCalled();
  });
  it("forbids reads of another customer's ticket or replies", async () => {
    state.resolve.mockResolvedValue(actor([], "someone-else"));
    await expect(
      service.getSupportTicket(headers, ticketId),
    ).rejects.toMatchObject({ status: 403 });
    await expect(
      service.listSupportReplies(headers, ticketId, {}),
    ).rejects.toMatchObject({ status: 403 });
    expect(state.replies.findMany).not.toHaveBeenCalled();
  });
  it("preserves internal notes with an authoritative author", async () => {
    const note = await service.addCustomerNote(headers, "customer-1", {
      body: "  Staff context  ",
    });
    expect(note).toMatchObject({
      body: "Staff context",
      customerId: "customer-1",
      authorId: "staff-1",
      createdAt: time.toISOString(),
    });
  });
  it("orders equal-time sale, shipment, ticket and reply deterministically and excludes foreign events", async () => {
    state.tickets.findMany.mockResolvedValue([
      {
        ...ticket,
        replies: [
          {
            id: replyId,
            ticketId,
            authorId: "staff-1",
            body: "Answer",
            createdAt: time,
          },
        ],
      },
    ]);
    const envelope = {
      specversion: "1.0",
      source: "/test",
      time: time.toISOString(),
    };
    state.events.findMany.mockResolvedValue([
      {
        event: {
          ...envelope,
          id: "ship",
          type: "shipment.dispatched",
          data: {
            orderId: "order-1",
            shipmentId: "shipment-1",
            carrier: "Test",
            trackingNumber: "track",
          },
        },
        receivedAt: time,
      },
      {
        event: {
          ...envelope,
          id: "sale",
          time: "2026-11-30T10:05:00.000Z",
          type: "order.placed",
          data: { ...orders().data[0], items: [], total: 100 },
        },
        receivedAt: time,
      },
      {
        event: {
          ...envelope,
          id: "duplicate-sale",
          type: "order.placed",
          data: { ...orders().data[0], items: [], total: 100 },
        },
        receivedAt: time,
      },
      {
        event: {
          ...envelope,
          id: "foreign",
          type: "order.placed",
          data: { ...orders("other").data[0], items: [], total: 100 },
        },
        receivedAt: time,
      },
    ]);
    const history = await service.listCustomerHistory(
      headers,
      "customer-1",
      {},
    );
    expect(history.map((entry) => entry.type)).toEqual([
      "order.placed",
      "shipment.dispatched",
      "ticket.created",
      "ticket.replied",
    ]);
    expect(history[0]).toMatchObject({
      source: "/test",
      eventId: "sale",
      occurredAt: time.toISOString(),
    });
    expect(history.every((entry) => entry.customerId === "customer-1")).toBe(
      true,
    );
    expect(state.notes.findMany).not.toHaveBeenCalled();
  });
  it("validates strict pagination and blank input before writing", async () => {
    await expect(
      service.listCustomerTickets(headers, "customer-1", { limit: "101" }),
    ).rejects.toBeInstanceOf(Error);
    await expect(
      service.listCustomerTickets(headers, "customer-1", { extra: "field" }),
    ).rejects.toBeInstanceOf(Error);
    await expect(
      service.createSupportTicket(headers, "customer-1", {
        ...question,
        body: "  ",
      }),
    ).rejects.toBeInstanceOf(Error);
    expect(state.tickets.create).not.toHaveBeenCalled();
  });
});
