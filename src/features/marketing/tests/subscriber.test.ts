import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
const session = vi.hoisted(() => vi.fn());
vi.mock("../server/session", () => ({ checkMarketingManager: session }));
const db = vi.hoisted(() => ({ newsletterSubscriber: { findMany: vi.fn() } }));
vi.mock("@/server/db", () => ({ db }));

import {
  exportSubscribersHandler,
  listSubscribersHandler,
} from "../server/actions/list-subscribers";
import { subscribersToCsv } from "../utils/subscriber-csv";

const url = "http://localhost/api/v1/marketing/newsletter/subscribers";
const row = {
  id: "s1",
  email: "ana@shop.test",
  status: "subscribed",
  token: "secret-token",
  consentAt: new Date("2026-12-01T00:00:00Z"),
  createdAt: new Date("2026-12-01T00:00:00Z"),
};

beforeEach(() => {
  vi.resetAllMocks();
  session.mockResolvedValue({ ok: true });
  db.newsletterSubscriber.findMany.mockResolvedValue([row]);
});

describe("subscriber list", () => {
  it("filters by status and searches the email, without tokens", async () => {
    const response = await listSubscribersHandler(
      new Request(`${url}?status=subscribed&q=ANA`),
    );
    expect(await response.text()).not.toContain("secret-token");
    expect(db.newsletterSubscriber.findMany.mock.calls[0][0].where).toEqual({
      status: "subscribed",
      OR: [
        { email: { contains: "ANA", mode: "insensitive" } },
        { customerId: { contains: "ANA" } },
      ],
    });
  });

  it("exports a CSV file", async () => {
    const response = await exportSubscribersHandler(new Request(url));
    expect(response.headers.get("content-type")).toContain("text/csv");
    expect(await response.text()).toContain('"ana@shop.test","subscribed"');
  });

  it("rejects invalid status filters on both the list and the export", async () => {
    const request = new Request(`${url}?status=invalid`);
    expect((await listSubscribersHandler(request)).status).toBe(400);
    expect((await exportSubscribersHandler(request)).status).toBe(400);
    expect(db.newsletterSubscriber.findMany).not.toHaveBeenCalled();
  });

  it("does not let an email become a spreadsheet formula", () => {
    const csv = subscribersToCsv([
      {
        email: "=1+1@shop.test",
        status: "pending",
        consentAt: null,
        createdAt: "x",
      },
    ]);
    expect(csv).toContain('"\'=1+1@shop.test"');
  });

  it("needs a login", async () => {
    session.mockResolvedValue({ ok: false, status: 401 });
    expect((await exportSubscribersHandler(new Request(url))).status).toBe(401);
    expect(db.newsletterSubscriber.findMany).not.toHaveBeenCalled();
  });
});
