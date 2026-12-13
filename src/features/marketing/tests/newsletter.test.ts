import { beforeEach, describe, expect, it, vi } from "vitest";
import { resolveShopCustomer } from "@/features/admin-identity/server";
import { Prisma } from "@/generated/prisma/client";
import { db } from "@/server/db";
import {
  confirmNewsletterHandler,
  listOutboxEmailsHandler,
  subscribeNewsletterHandler,
  subscribeToNewsletter,
  unsubscribeNewsletterHandler,
} from "../server";
import { checkMarketingManager } from "../server/session";
import {
  buildConfirmationEmail,
  buildConfirmLink,
  buildUnsubscribeLink,
} from "../utils/newsletter-email";
import { parseNewsletterOutcome } from "../utils/newsletter-result";

// Newsletter sign-up with double opt-in: /api/v1/marketing/newsletter/* in api/openapi.yaml.

vi.mock("@/features/admin-identity/server", () => ({
  resolveShopCustomer: vi.fn(),
}));
vi.mock("../server/session", () => ({ checkMarketingManager: vi.fn() }));
vi.mock("@/server/db", () => ({
  db: {
    newsletterSubscriber: {
      findUnique: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
      updateMany: vi.fn(),
    },
    marketingOutboxEmail: { create: vi.fn(), findMany: vi.fn() },
    $transaction: vi.fn(),
  },
}));

const subscriber = (
  status: "pending" | "subscribed" | "unsubscribed",
  extra: Record<string, unknown> = {},
) =>
  ({
    id: "sub-1",
    email: "anna@example.com",
    customerId: null,
    status,
    token: "tok_old",
    consentAt: null,
    unsubscribedAt: null,
    createdAt: new Date("2026-12-01T00:00:00.000Z"),
    updatedAt: new Date("2026-12-01T00:00:00.000Z"),
    ...extra,
  }) as never;

const post = (payload: unknown) =>
  new Request("http://localhost/api/v1/marketing/newsletter/subscribe", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: typeof payload === "string" ? payload : JSON.stringify(payload),
  });
const get = (path: string) =>
  new Request(`http://localhost/api/v1/marketing/newsletter${path}`);
const json = async (response: Response) => ({
  status: response.status,
  body: await response.json(),
});
const redirectOutcome = (response: Response) =>
  new URL(response.headers.get("location")!).searchParams.get("outcome");

beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(resolveShopCustomer).mockResolvedValue({ kind: "anonymous" });
  vi.mocked(db.newsletterSubscriber.findUnique).mockResolvedValue(null);
});

describe("POST /newsletter/subscribe", () => {
  it("a new guest email becomes a pending subscriber with a confirmation email (202)", async () => {
    const { status, body } = await json(
      await subscribeNewsletterHandler(post({ email: "  Anna@Example.com " })),
    );
    expect(status).toBe(202);
    expect(body).toEqual({ data: { status: "pending" } });

    const { data } = vi.mocked(db.newsletterSubscriber.create).mock.calls[0][0];
    expect(data).toMatchObject({ email: "anna@example.com", customerId: null });
    const email = (data.emails as { create: Record<string, string> }).create;
    expect(email).toMatchObject({
      kind: "confirmation",
      to: "anna@example.com",
    });
    expect(email.body).toContain(
      buildConfirmLink("http://localhost:3000", data.token),
    );
  });

  it("links a signed-in customer from the session, never from the body", async () => {
    vi.mocked(resolveShopCustomer).mockResolvedValue({
      kind: "authenticated",
      customerId: "cust-42",
    } as never);
    await subscribeNewsletterHandler(post({ email: "anna@example.com" }));
    expect(
      vi.mocked(db.newsletterSubscriber.create).mock.calls[0][0].data,
    ).toMatchObject({ customerId: "cust-42" });

    const { status } = await subscribeNewsletterHandler(
      post({ email: "anna@example.com", customerId: "someone-else" }),
    );
    expect(status).toBe(400);
  });

  it("still subscribes as a guest when the login cannot be checked", async () => {
    vi.mocked(resolveShopCustomer).mockResolvedValue({ kind: "unavailable" });
    const { status } = await subscribeNewsletterHandler(
      post({ email: "anna@example.com" }),
    );
    expect(status).toBe(202);
  });

  it.each([
    ["not an email", { email: "anna" }],
    ["no email", {}],
    ["broken JSON", "{"],
  ])(
    "answers 400 invalid_input for %s and writes nothing",
    async (_, payload) => {
      const { status, body } = await json(
        await subscribeNewsletterHandler(post(payload)),
      );
      expect(status).toBe(400);
      expect(body.error.code).toBe("invalid_input");
      expect(db.newsletterSubscriber.create).not.toHaveBeenCalled();
    },
  );

  it("a pending email stays pending and gets no second email", async () => {
    vi.mocked(db.newsletterSubscriber.findUnique).mockResolvedValue(
      subscriber("pending"),
    );
    expect(
      await subscribeToNewsletter({ email: "anna@example.com" }, new Headers()),
    ).toEqual({ status: "pending" });
    expect(db.newsletterSubscriber.create).not.toHaveBeenCalled();
    expect(db.$transaction).not.toHaveBeenCalled();
  });

  it("a subscribed email stays subscribed and gets no new email", async () => {
    vi.mocked(db.newsletterSubscriber.findUnique).mockResolvedValue(
      subscriber("subscribed"),
    );
    expect(
      await subscribeToNewsletter({ email: "anna@example.com" }, new Headers()),
    ).toEqual({ status: "subscribed" });
    expect(db.$transaction).not.toHaveBeenCalled();
  });

  it("an unsubscribed email starts double opt-in again with a new token", async () => {
    vi.mocked(db.newsletterSubscriber.findUnique).mockResolvedValue(
      subscriber("unsubscribed"),
    );
    expect(
      await subscribeToNewsletter({ email: "anna@example.com" }, new Headers()),
    ).toEqual({ status: "pending" });
    const { data } = vi.mocked(db.newsletterSubscriber.update).mock.calls[0][0];
    expect(data).toMatchObject({ status: "pending", unsubscribedAt: null });
    expect(data.token).not.toBe("tok_old");
    expect(db.marketingOutboxEmail.create).toHaveBeenCalledTimes(1);
    expect(db.$transaction).toHaveBeenCalledTimes(1);
  });

  it("two requests for the same new email at once end with one subscriber", async () => {
    vi.mocked(db.newsletterSubscriber.create).mockRejectedValue(
      new Prisma.PrismaClientKnownRequestError("Unique constraint failed", {
        code: "P2002",
        clientVersion: "test",
      }),
    );
    vi.mocked(db.newsletterSubscriber.findUnique)
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce(subscriber("pending"));
    expect(
      await subscribeToNewsletter({ email: "anna@example.com" }, new Headers()),
    ).toEqual({ status: "pending" });
  });
});

describe("GET /newsletter/confirm and /newsletter/unsubscribe", () => {
  it("confirms a pending subscriber and redirects to the result page (303)", async () => {
    vi.mocked(db.newsletterSubscriber.updateMany).mockResolvedValue({
      count: 1,
    });
    const response = await confirmNewsletterHandler(
      get("/confirm?token=tok_1"),
    );
    expect(response.status).toBe(303);
    expect(new URL(response.headers.get("location")!).pathname).toBe(
      "/newsletter/result",
    );
    expect(redirectOutcome(response)).toBe("confirmed");
    expect(db.newsletterSubscriber.updateMany).toHaveBeenCalledWith({
      where: { token: "tok_1", status: "pending" },
      data: { status: "subscribed", consentAt: expect.any(Date) },
    });
  });

  it("a used, unknown or missing confirm token shows 'invalid'", async () => {
    vi.mocked(db.newsletterSubscriber.updateMany).mockResolvedValue({
      count: 0,
    });
    expect(
      redirectOutcome(await confirmNewsletterHandler(get("/confirm?token=x"))),
    ).toBe("invalid");
    expect(
      redirectOutcome(await confirmNewsletterHandler(get("/confirm"))),
    ).toBe("invalid");
  });

  it("unsubscribes, and a second click still answers 'unsubscribed'", async () => {
    vi.mocked(db.newsletterSubscriber.updateMany)
      .mockResolvedValueOnce({ count: 1 })
      .mockResolvedValueOnce({ count: 0 });
    vi.mocked(db.newsletterSubscriber.findUnique).mockResolvedValue({
      id: "sub-1",
    } as never);
    for (let click = 0; click < 2; click++) {
      expect(
        redirectOutcome(
          await unsubscribeNewsletterHandler(get("/unsubscribe?token=tok_1")),
        ),
      ).toBe("unsubscribed");
    }
  });

  it("an unknown unsubscribe token shows 'invalid'", async () => {
    vi.mocked(db.newsletterSubscriber.updateMany).mockResolvedValue({
      count: 0,
    });
    expect(
      redirectOutcome(
        await unsubscribeNewsletterHandler(get("/unsubscribe?token=nope")),
      ),
    ).toBe("invalid");
  });
});

describe("GET /newsletter/outbox", () => {
  it.each([
    [401, "unauthorized"],
    [403, "forbidden"],
  ] as const)("is %i for a non-manager", async (code, errorCode) => {
    vi.mocked(checkMarketingManager).mockResolvedValue({
      ok: false,
      status: code,
    });
    const { status, body } = await json(
      await listOutboxEmailsHandler(get("/outbox")),
    );
    expect(status).toBe(code);
    expect(body.error.code).toBe(errorCode);
    expect(db.marketingOutboxEmail.findMany).not.toHaveBeenCalled();
  });

  it("lists stored emails newest first for a manager", async () => {
    vi.mocked(checkMarketingManager).mockResolvedValue({ ok: true });
    vi.mocked(db.marketingOutboxEmail.findMany).mockResolvedValue([
      {
        id: "mail-1",
        kind: "confirmation",
        to: "anna@example.com",
        subject: "Please confirm",
        body: "…",
        subscriberId: "sub-1",
        campaignId: null,
        openedAt: null,
        sentAt: new Date("2026-12-09T10:00:00.000Z"),
      },
    ]);
    const { status, body } = await json(
      await listOutboxEmailsHandler(get("/outbox?limit=5")),
    );
    expect(status).toBe(200);
    expect(body.data[0]).toMatchObject({
      id: "mail-1",
      sentAt: "2026-12-09T10:00:00.000Z",
    });
    expect(db.marketingOutboxEmail.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ take: 5 }),
    );
  });
});

describe("email content and result page", () => {
  it("the confirmation email holds the confirm and the unsubscribe link", () => {
    const { body } = buildConfirmationEmail("https://shop.example", "tok_1");
    expect(body).toContain(
      "https://shop.example/api/v1/marketing/newsletter/confirm?token=tok_1",
    );
    expect(body).toContain(
      buildUnsubscribeLink("https://shop.example", "tok_1"),
    );
  });

  it("an unknown outcome on the result page is shown as 'invalid'", () => {
    expect(parseNewsletterOutcome("confirmed")).toBe("confirmed");
    expect(parseNewsletterOutcome("hacked")).toBe("invalid");
    expect(parseNewsletterOutcome(undefined)).toBe("invalid");
  });
});
