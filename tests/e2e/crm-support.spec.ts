import "dotenv/config";
import { randomBytes, randomUUID } from "node:crypto";
import {
  expect,
  test,
  request as playwrightRequest,
  type APIRequestContext,
  type APIResponse,
  type Browser,
  type BrowserContext,
} from "@playwright/test";
import { PrismaClient } from "../../src/generated/prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import { crmTestDatabase, resetCrm } from "../../scripts/reset-crm.mjs";

const baseURL = "http://127.0.0.1:3110";
const testDatabase = crmTestDatabase(
  process.env.CRM_TEST_DATABASE_URL,
  process.env.DATABASE_URL ?? "postgresql://shop:shop@localhost:5432/shop",
);
const db = new PrismaClient({
  adapter: new PrismaPg({ connectionString: testDatabase }),
});

type Account = {
  userId: string;
  customerId?: string;
  state: Awaited<ReturnType<APIRequestContext["storageState"]>>;
  email: string;
  password: string;
};
let customer: Account;
let staff: Account;
let unbound: Account;
let customerOrderId: string;
let staffOrderId: string;
const catalogId = `crm-e2e-${randomUUID()}`;
const createdUsers: string[] = [];
const contexts: BrowserContext[] = [];
const origin = { Origin: baseURL };
const customerPath = (id: string) => `/api/v1/crm/customers/${id}`;

async function signUp(name: string, bindCustomer: boolean): Promise<Account> {
  const api = await playwrightRequest.newContext({ baseURL });
  const email = `crm-${randomUUID()}@test.local`;
  const password = randomBytes(24).toString("base64url");
  try {
    const response = await api.post("/api/auth/sign-up/email", {
      headers: origin,
      data: { name, email, password },
    });
    expect(response.status(), "Native Better Auth sign-up must succeed").toBe(
      200,
    );
    const user = await db.user.findUniqueOrThrow({ where: { email } });
    createdUsers.push(user.id);
    const profile = bindCustomer
      ? await db.customer.create({
          data: { userId: user.id, displayName: name },
        })
      : undefined;
    return {
      userId: user.id,
      ...(profile ? { customerId: profile.id } : {}),
      state: await api.storageState(),
      email,
      password,
    };
  } finally {
    await api.dispose();
  }
}

async function seedCatalog() {
  await db.category.create({
    data: { id: catalogId, slug: catalogId, name: "Support test products" },
  });
  await db.seller.create({
    data: {
      id: catalogId,
      displayName: "Support test seller",
      legalName: "Support test seller",
      contactEmail: `${catalogId}@test.local`,
      street: "Example Street 1",
      postalCode: "94469",
      city: "Deggendorf",
      country: "DE",
      status: "ACTIVE",
    },
  });
  await db.product.create({
    data: {
      id: catalogId,
      categoryId: catalogId,
      name: "M1 Wireless Mouse",
      description: "Test catalog item",
      status: "ACTIVE",
      variants: {
        create: { id: catalogId, code: "default", label: "Default" },
      },
    },
  });
  await db.offer.create({
    data: {
      id: catalogId,
      productId: catalogId,
      sellerId: catalogId,
      status: "ACTIVE",
    },
  });
  await db.offerItem.create({
    data: {
      id: catalogId,
      offerId: catalogId,
      productId: catalogId,
      productVariantId: catalogId,
      priceMinor: 2500,
      currency: "EUR",
      inventory: { create: { onHand: 10 } },
    },
  });
}

async function checkout(account: Account): Promise<string> {
  const api = await playwrightRequest.newContext({
    baseURL,
    storageState: account.state,
  });
  try {
    const response = await api.post("/api/v1/storefront/orders", {
      headers: origin,
      data: {
        items: [{ productId: catalogId, offerItemId: catalogId, quantity: 1 }],
        shippingAddress: {
          recipientName: "Support test buyer",
          street: "Example Street 1",
          postalCode: "94469",
          city: "Deggendorf",
          country: "DE",
        },
        shippingMethodCode: "STANDARD",
        paymentMethod: "demo",
      },
    });
    expect(response.status(), "Storefront must persist the order").toBe(201);
    const { data } = await response.json();
    expect(data).toMatchObject({
      customerId: account.customerId,
      persisted: true,
    });
    return data.orderId;
  } finally {
    await api.dispose();
  }
}

async function accountContext(browser: Browser, account: Account) {
  const context = await browser.newContext({
    baseURL,
    storageState: account.state,
    recordVideo: { dir: "test-results/crm/videos" },
    viewport: { width: 1280, height: 900 },
  });
  contexts.push(context);
  return context;
}

async function createQuestion(api: APIRequestContext, body: string) {
  const response = await api.post(
    `${customerPath(customer.customerId!)}/tickets`,
    {
      headers: origin,
      data: {
        kind: "order_question",
        orderId: customerOrderId,
        body,
      },
    },
  );
  expect(response.status()).toBe(201);
  return (await response.json()).data as { id: string; customerId: string };
}

async function seedShipment() {
  const source = `/crm-native-e2e/${randomUUID()}`;
  const shipment = {
    specversion: "1.0",
    source,
    id: "shipment",
    type: "shipment.dispatched",
    time: new Date().toISOString(),
    data: {
      orderId: customerOrderId,
      shipmentId: "fixture-shipment",
      carrier: "Fixture",
      trackingNumber: "fixture-tracking",
    },
  };
  await db.crmReceivedEvent.create({
    data: { source, eventId: shipment.id, event: shipment },
  });
  await expect(
    db.crmReceivedEvent.create({
      data: { source, eventId: shipment.id, event: shipment },
    }),
  ).rejects.toMatchObject({ code: "P2002" });
  expect(await db.crmReceivedEvent.count({ where: { source } })).toBe(1);
}

test.beforeAll(async () => {
  await db.$connect();
  customer = await signUp("CRM native Ada", true);
  staff = await signUp("CRM native staff", true);
  unbound = await signUp("CRM unbound account", false);
  await db.userRole.create({
    data: { userId: staff.userId, roleId: "crm_staff" },
  });
  await seedCatalog();
  customerOrderId = await checkout(customer);
  staffOrderId = await checkout(staff);
});

test.beforeEach(async () => {
  await resetCrm(testDatabase);
  // Restore this test fixture's role if another test removed it. No production
  // operation or reset provisions a user, customer or grant.
  await db.userRole.upsert({
    where: { userId_roleId: { userId: staff.userId, roleId: "crm_staff" } },
    create: { userId: staff.userId, roleId: "crm_staff" },
    update: {},
  });
});

test.afterEach(async () => {
  await Promise.all(contexts.splice(0).map((context) => context.close()));
});

test.afterAll(async () => {
  try {
    await resetCrm(testDatabase);
    const customers = { userId: { in: createdUsers } };
    const orders = await db.order.findMany({
      where: { customer: customers },
      select: { id: true },
    });
    const orderId = { in: orders.map((order) => order.id) };
    const order = { id: orderId };
    await db.payment.deleteMany({ where: { order } });
    await db.orderDiscountAllocation.deleteMany({ where: { orderId } });
    await db.orderDiscount.deleteMany({ where: { order } });
    await db.orderLine.deleteMany({ where: { order } });
    await db.orderAddress.deleteMany({ where: { order } });
    await db.order.deleteMany({ where: order });
    await db.cartItem.deleteMany({ where: { cart: { customer: customers } } });
    await db.cart.deleteMany({ where: { customer: customers } });
    await db.inventoryBalance.deleteMany({ where: { offerItemId: catalogId } });
    await db.offerItem.deleteMany({ where: { id: catalogId } });
    await db.offer.deleteMany({ where: { id: catalogId } });
    await db.productVariant.deleteMany({ where: { id: catalogId } });
    await db.product.deleteMany({ where: { id: catalogId } });
    await db.seller.deleteMany({ where: { id: catalogId } });
    await db.category.deleteMany({ where: { id: catalogId } });
    await db.customer.deleteMany({ where: { userId: { in: createdUsers } } });
    await db.user.deleteMany({ where: { id: { in: createdUsers } } });
  } finally {
    await db.$disconnect();
  }
});

test("native customer question, staff reply and private notes survive owning-API reads", async ({
  browser,
}, testInfo) => {
  const customerContext = await accountContext(browser, customer);
  const customerPage = await customerContext.newPage();
  const question = `Native CRM question ${randomUUID()}`;
  const reply = `Native staff reply ${randomUUID()}`;
  const note = `Internal CRM note ${randomUUID()}`;
  await customerPage.goto("/account/support");
  await expect(
    customerPage.getByRole("heading", { name: "Your support", exact: true }),
  ).toBeVisible();
  await customerPage
    .getByRole("combobox", { name: "Order", exact: true })
    .click();
  const orderOptions = customerPage.getByRole("option");
  await expect(orderOptions).toHaveCount(1);
  await orderOptions.filter({ hasText: "M1 Wireless Mouse" }).click();
  await customerPage.getByLabel("Question or report").fill(question);
  await customerPage
    .getByRole("button", { name: "Save question or report" })
    .click();
  await expect(
    customerPage.getByRole("status").filter({ hasText: "Question saved." }),
  ).toBeVisible();
  const readTickets = await customerContext.request.get(
    `${customerPath(customer.customerId!)}/tickets`,
  );
  expect(readTickets.status()).toBe(200);
  expect(readTickets.headers()["cache-control"]).toContain("no-store");
  const tickets = (await readTickets.json()).data;
  expect(tickets).toHaveLength(1);
  expect(tickets[0]).toMatchObject({
    customerId: customer.customerId,
    orderId: customerOrderId,
    body: question,
  });
  const ticketId = tickets[0].id as string;

  const staffContext = await accountContext(browser, staff);
  const staffPage = await staffContext.newPage();
  await staffPage.goto("/crm");
  const queue = staffPage.getByRole("region", { name: "Unanswered messages" });
  await expect(
    queue.getByRole("link").filter({ hasText: question }),
  ).toBeVisible();
  await staffPage.getByLabel("Customer name or ID").fill(customer.customerId!);
  await staffPage.getByRole("button", { name: "Find customer" }).click();
  await staffPage
    .getByRole("region", { name: "Customer results" })
    .getByRole("link")
    .click();
  await staffPage.getByLabel("Internal note").fill(note);
  await staffPage.getByRole("button", { name: "Save internal note" }).click();
  await expect(
    staffPage.getByRole("status").filter({ hasText: "Internal note saved." }),
  ).toBeVisible();
  await staffPage.getByRole("link", { name: question, exact: true }).click();
  await staffPage.getByLabel("Reply", { exact: true }).fill(reply);
  await staffPage
    .getByRole("button", { name: "Save reply", exact: true })
    .click();
  await expect(
    staffPage.getByRole("status").filter({ hasText: "Reply saved." }),
  ).toBeVisible();
  await staffPage.reload();
  await expect(staffPage.getByText(reply, { exact: true })).toBeVisible();
  await staffPage.goto("/crm");
  await expect(
    queue.getByRole("link").filter({ hasText: question }),
  ).toHaveCount(0);
  await staffPage.goto(`/crm/customers/${customer.customerId}`);
  const staffHistory = staffPage.getByRole("region", {
    name: "Customer history",
  });
  await expect(staffHistory.getByRole("listitem")).toHaveText([
    /Order placed/,
    new RegExp(question),
    new RegExp(reply),
  ]);

  const readReplies = await customerContext.request.get(
    `/api/v1/crm/tickets/${ticketId}/replies`,
  );
  expect(readReplies.status()).toBe(200);
  expect((await readReplies.json()).data).toMatchObject([
    { ticketId, authorId: staff.userId, body: reply },
  ]);
  const readHistory = await customerContext.request.get(
    `${customerPath(customer.customerId!)}/timeline`,
  );
  expect(readHistory.status()).toBe(200);
  const history = (await readHistory.json()).data;
  expect(history[0]).toMatchObject({
    orderId: customerOrderId,
    source: "/storefront/orders",
    eventId: customerOrderId,
  });
  expect(history.map((entry: { type: string }) => entry.type)).toEqual([
    "order.placed",
    "ticket.created",
    "ticket.replied",
  ]);
  expect(
    history.every(
      (entry: { customerId: string }) =>
        entry.customerId === customer.customerId,
    ),
  ).toBe(true);
  expect(JSON.stringify(history)).not.toContain(note);
  expect(
    (
      await customerContext.request.get(
        `${customerPath(customer.customerId!)}/notes`,
      )
    ).status(),
  ).toBe(403);
  await customerPage.goto(`/crm/tickets/${ticketId}`);
  await expect(customerPage.getByText(reply, { exact: true })).toBeVisible();
  await expect(customerPage.getByLabel("Reply", { exact: true })).toHaveCount(
    0,
  );
  await customerPage.goto("/account/support");
  await expect(
    customerPage
      .getByRole("region", { name: "Customer history" })
      .getByText(reply, { exact: true }),
  ).toBeVisible();
  await expect(customerPage.getByText(note, { exact: true })).toHaveCount(0);
  await customerPage.screenshot({
    path: testInfo.outputPath("native-support-desktop.png"),
    fullPage: true,
  });
  await customerPage.setViewportSize({ width: 390, height: 844 });
  await expect(
    customerPage.getByRole("heading", { name: "Your support", exact: true }),
  ).toBeVisible();
  expect(
    await customerPage.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true);
  await customerPage.screenshot({
    path: testInfo.outputPath("native-support-mobile.png"),
    fullPage: true,
  });
});

test("native sessions enforce customer isolation, staff-only operations and same origin", async ({
  browser,
  request,
}) => {
  const ownContext = await accountContext(browser, customer);
  const foreignContext = await accountContext(browser, staff);
  const ticket = await createQuestion(
    foreignContext.request,
    "Customer isolation check",
  );
  expect(
    (
      await foreignContext.request.get(
        `${customerPath(customer.customerId!)}/tickets`,
      )
    ).status(),
  ).toBe(200);
  await db.userRole.delete({
    where: { userId_roleId: { userId: staff.userId, roleId: "crm_staff" } },
  });
  for (const path of [
    `${customerPath(customer.customerId!)}/tickets`,
    `${customerPath(customer.customerId!)}/timeline`,
    `/api/v1/crm/tickets/${ticket.id}`,
    `/api/v1/crm/tickets/${ticket.id}/replies`,
  ])
    expect((await foreignContext.request.get(path)).status()).toBe(403);
  expect(
    (
      await ownContext.request.post(
        `/api/v1/crm/tickets/${ticket.id}/replies`,
        { headers: origin, data: { body: "Forged staff reply" } },
      )
    ).status(),
  ).toBe(403);
  expect(
    (
      await ownContext.request.post(
        `${customerPath(customer.customerId!)}/notes`,
        { headers: origin, data: { body: "Forged internal note" } },
      )
    ).status(),
  ).toBe(403);
  expect(
    (await ownContext.request.get("/api/v1/crm/customers?q=CRM")).status(),
  ).toBe(403);
  expect(
    (
      await ownContext.request.post(
        `${customerPath(customer.customerId!)}/tickets`,
        {
          headers: { Origin: "https://attacker.test" },
          data: {
            kind: "order_question",
            orderId: customerOrderId,
            body: "Cross-origin write",
          },
        },
      )
    ).status(),
  ).toBe(403);
  expect(
    (
      await request.get(`${customerPath(customer.customerId!)}/tickets`)
    ).status(),
  ).toBe(401);
  expect(await db.crmSupportTicket.count()).toBe(1);
  expect(await db.crmSupportReply.count()).toBe(0);
  expect(await db.crmCustomerNote.count()).toBe(0);
});

test("unknown orders, foreign orders and malformed attempt references are rejected", async ({
  browser,
}) => {
  const context = await accountContext(browser, customer);
  const unknown = await context.request.post(
    `${customerPath(customer.customerId!)}/tickets`,
    {
      headers: origin,
      data: {
        kind: "order_question",
        orderId: "unknown-order",
        body: "Unknown order",
      },
    },
  );
  expect(unknown.status()).toBe(404);
  const foreignOrder = await context.request.post(
    `${customerPath(customer.customerId!)}/tickets`,
    {
      headers: origin,
      data: {
        kind: "order_question",
        orderId: staffOrderId,
        body: "Another customer's order",
      },
    },
  );
  expect(foreignOrder.status()).toBe(404);
  const failedAttempt = await context.request.post(
    `${customerPath(customer.customerId!)}/tickets`,
    {
      headers: origin,
      data: {
        kind: "failed_purchase",
        attemptId: "invalid reference",
        body: "Insufficient M1 stock",
      },
    },
  );
  expect(failedAttempt.status()).toBe(400);
  expect(await db.crmSupportTicket.count()).toBe(0);
});

test("Storefront links prefill the report and an unverified reference can be saved and answered", async ({
  browser,
  request,
}) => {
  const buyer = await accountContext(browser, customer);
  const demo = await buyer.request.get(
    "/api/v1/storefront/orders/failed-attempt",
  );
  expect(demo.status()).toBe(200);
  const { data } = await demo.json();
  const { supportUrl, attemptId } = data;
  expect(supportUrl).toBe(
    `/account/support?reportType=failed_purchase&attemptId=${attemptId}`,
  );
  const anonymous = await request.get(supportUrl, { maxRedirects: 0 });
  expect(anonymous.status()).toBe(307);
  const login = new URL(anonymous.headers().location, baseURL);
  expect(login.pathname).toBe("/login");
  expect(login.searchParams.get("next")).toBe(supportUrl);

  const page = await buyer.newPage();
  await page.goto(supportUrl);
  await expect(page.getByLabel("Report type")).toHaveValue("failed_purchase");
  await expect(page.getByLabel("Failed attempt reference")).toHaveValue(
    attemptId,
  );
  const submit = page.getByRole("button", { name: "Save question or report" });
  const question = "The checkout was rejected";
  await page.getByLabel("Question or report").fill(question);
  const foreign = await buyer.request.post(
    `${customerPath(staff.customerId!)}/tickets`,
    {
      headers: origin,
      data: { kind: "failed_purchase", attemptId, body: question },
    },
  );
  expect(foreign.status()).toBe(403);
  expect(await db.crmSupportTicket.count()).toBe(0);

  await submit.click();
  await expect(
    page.getByRole("status").filter({ hasText: "Question saved." }),
  ).toBeVisible();
  const saved = await db.crmSupportTicket.findFirstOrThrow();
  expect(saved).toMatchObject({
    customerId: customer.customerId,
    attemptId,
    kind: "failed_purchase",
    orderId: null,
    body: question,
  });

  const staffContext = await accountContext(browser, staff);
  const reply = "We checked your failed checkout.";
  const response = await staffContext.request.post(
    `/api/v1/crm/tickets/${saved.id}/replies`,
    { headers: origin, data: { body: reply } },
  );
  expect(response.status()).toBe(201);
  await page.goto("/account/support");
  await expect(
    page
      .getByRole("region", { name: "Customer history" })
      .getByText(reply, { exact: true }),
  ).toBeVisible();
});

test("missing native customer binding is explicit and never provisions a profile", async ({
  browser,
}) => {
  const context = await accountContext(browser, unbound);
  const page = await context.newPage();
  await page.goto("/account/support");
  await expect(
    page
      .getByRole("status")
      .filter({ hasText: "does not have a customer profile yet" }),
  ).toBeVisible();
  await expect(page.getByLabel("Question or report")).toHaveCount(0);
  expect(await db.customer.count({ where: { userId: unbound.userId } })).toBe(
    0,
  );
  expect(
    (
      await context.request.get(`${customerPath(customer.customerId!)}/tickets`)
    ).status(),
  ).toBe(403);
});

test("native session revocation denies the very next CRM request", async ({
  browser,
}) => {
  const context = await accountContext(browser, customer);
  // Obtain a separate native session so revocation does not invalidate another
  // test's in-memory setup session. Credentials never enter test artifacts.
  const signIn = await context.request.post("/api/auth/sign-in/email", {
    headers: origin,
    data: { email: customer.email, password: customer.password },
  });
  expect(signIn.status()).toBe(200);
  expect(
    (
      await context.request.get(`${customerPath(customer.customerId!)}/tickets`)
    ).status(),
  ).toBe(200);
  const nativeSessions = await db.session.findMany({
    where: { userId: customer.userId },
    orderBy: { createdAt: "desc" },
  });
  expect(nativeSessions.length).toBeGreaterThan(1);
  // Sign-in used the newly created session, whose token is never printed.
  await db.session.delete({ where: { id: nativeSessions[0].id } });
  expect(
    (
      await context.request.get(`${customerPath(customer.customerId!)}/tickets`)
    ).status(),
  ).toBe(401);
  const page = await context.newPage();
  await page.goto("/account/support");
  await expect(page).toHaveURL(/\/login\?next=/);
});

test("CRM reset twice preserves shared users, customers, roles and migration history", async ({
  browser,
}) => {
  const context = await accountContext(browser, staff);
  const ticket = await createQuestion(
    context.request,
    "Reset persistence check",
  );
  expect(
    (
      await context.request.post(`/api/v1/crm/tickets/${ticket.id}/replies`, {
        headers: origin,
        data: { body: "Reset reply" },
      })
    ).status(),
  ).toBe(201);
  expect(
    (
      await context.request.post(
        `${customerPath(customer.customerId!)}/notes`,
        { headers: origin, data: { body: "Reset internal note" } },
      )
    ).status(),
  ).toBe(201);
  await seedShipment();
  const before = {
    users: await db.user.count(),
    customers: await db.customer.count(),
    roles: await db.role.count(),
    grants: await db.rolePermission.count(),
    migrations: await db.$queryRaw<
      { count: bigint }[]
    >`SELECT count(*) AS count FROM "_prisma_migrations"`,
  };
  for (let iteration = 0; iteration < 2; iteration++) {
    await resetCrm(testDatabase);
    expect(await db.crmSupportTicket.count()).toBe(0);
    expect(await db.crmSupportReply.count()).toBe(0);
    expect(await db.crmCustomerNote.count()).toBe(0);
    expect(await db.crmReceivedEvent.count()).toBe(0);
    expect(await db.user.count()).toBe(before.users);
    expect(await db.customer.count()).toBe(before.customers);
    expect(await db.role.count()).toBe(before.roles);
    expect(await db.rolePermission.count()).toBe(before.grants);
    expect(
      await db.$queryRaw<
        { count: bigint }[]
      >`SELECT count(*) AS count FROM "_prisma_migrations"`,
    ).toEqual(before.migrations);
  }
});

async function mcpCall(
  api: APIRequestContext,
  method: string,
  params?: unknown,
  withOrigin = true,
) {
  return api.post("/api/mcp/crm", {
    headers: {
      Accept: "application/json, text/event-stream",
      "mcp-protocol-version": "2025-06-18",
      ...(withOrigin ? origin : {}),
    },
    data: {
      jsonrpc: "2.0",
      id: 1,
      method,
      ...(params === undefined ? {} : { params }),
    },
  });
}

async function mcpBody(response: APIResponse) {
  const body = await response.text();
  if (response.headers()["content-type"]?.includes("text/event-stream")) {
    const line = body
      .split(/\r?\n/)
      .find((value) => value.startsWith("data: "));
    if (!line) throw new Error("MCP did not return a data event.");
    return JSON.parse(line.slice(6));
  }
  return JSON.parse(body);
}

test("native MCP discovery and tool calls preserve customer scope and reject unauthenticated or originless requests", async ({
  browser,
  request,
}) => {
  const context = await accountContext(browser, customer);
  const ticket = await createQuestion(
    context.request,
    "Native MCP owning-record check",
  );
  // The context carries the actual native cookie from sign-up. No model
  // argument, test output or persisted trace contains its credential value.
  const discovery = await mcpCall(context.request, "tools/list");
  expect(discovery.status()).toBe(200);
  expect(discovery.headers()["cache-control"]).toBe("private, no-store");
  const names = (await mcpBody(discovery)).result.tools.map(
    (tool: { name: string }) => tool.name,
  );
  expect(names).toContain("get_customer");
  expect(names).toContain("list_tickets");

  const profile = await mcpCall(context.request, "tools/call", {
    name: "get_customer",
    arguments: { customerId: customer.customerId },
  });
  expect(profile.status()).toBe(200);
  const profileBody = await mcpBody(profile);
  expect(profileBody.result.isError).not.toBe(true);
  expect(JSON.parse(profileBody.result.content[0].text)).toEqual({
    data: { customerId: customer.customerId, displayName: "CRM native Ada" },
  });
  const tickets = await mcpCall(context.request, "tools/call", {
    name: "list_tickets",
    arguments: { customerId: customer.customerId },
  });
  expect(tickets.status()).toBe(200);
  const ticketBody = await mcpBody(tickets);
  expect(ticketBody.result.isError).not.toBe(true);
  const records = JSON.parse(ticketBody.result.content[0].text).data;
  expect(records).toHaveLength(1);
  expect(records[0]).toMatchObject({
    id: ticket.id,
    customerId: customer.customerId,
  });

  for (const name of ["get_customer", "list_tickets"]) {
    const denied = await mcpCall(context.request, "tools/call", {
      name,
      arguments: { customerId: staff.customerId },
    });
    expect(denied.status()).toBe(200);
    const result = (await mcpBody(denied)).result;
    expect(result.isError).toBe(true);
    expect(JSON.parse(result.content[0].text)).toMatchObject({
      error: { status: 403, code: "FORBIDDEN" },
    });
  }
  expect((await mcpCall(request, "tools/list")).status()).toBe(401);
  expect(
    (await mcpCall(context.request, "tools/list", undefined, false)).status(),
  ).toBe(403);
  expect(await db.crmSupportTicket.count()).toBe(1);
});
