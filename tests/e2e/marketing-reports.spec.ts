import { readFile } from "node:fs/promises";
import { expect, test } from "@playwright/test";
import { PrismaPg } from "@prisma/adapter-pg";
import { seedReportData } from "../../src/features/marketing/tests/report-seed";
import { PrismaClient } from "../../src/generated/prisma/client";

// Overview, ROI, charts and CSV export (MAR-31, MAR-43, MAR-47) in the browser, on seeded orders.
const manager = process.env.MANAGER_EMAIL ?? "manager@shop.test";
const password = process.env.TEST_PASSWORD ?? "story-test-password-1";
const databaseUrl = process.env.MARKETING_TEST_DATABASE_URL;

test.describe("Marketing reports", () => {
  test.skip(
    process.env.MARKETING_E2E !== "1" || !databaseUrl,
    "Requires MARKETING_E2E=1 and MARKETING_TEST_DATABASE_URL (the app's disposable local database).",
  );

  test("shows key numbers, takes a cost, updates the ROI and exports it", async ({
    page,
    baseURL,
  }) => {
    test.setTimeout(60_000);
    expect(["127.0.0.1", "localhost"]).toContain(
      new URL(databaseUrl!).hostname,
    );
    const db = new PrismaClient({
      adapter: new PrismaPg({ connectionString: databaseUrl! }),
    });
    const seed = await seedReportData(db);
    const winter = seed.campaigns.winter.id;
    try {
      const headers = { origin: baseURL ?? "" };
      const login = await page.request.post("/api/auth/sign-in/email", {
        headers,
        data: { email: manager, password },
      });
      if (login.status() === 401)
        expect(
          (
            await page.request.post("/api/auth/sign-up/email", {
              headers,
              data: {
                email: manager,
                password,
                name: "Marketing Test Manager",
              },
            })
          ).ok(),
        ).toBe(true);

      await page.goto("/marketing");
      const nav = page.getByRole("navigation", { name: "Back-office" });
      await expect(nav.locator('[aria-current="page"]')).toHaveText("Overview");
      const kpis = (
        await (await page.request.get("/api/v1/marketing/kpis")).json()
      ).data;
      await expect(
        page.getByRole("link", { name: /Campaign revenue/ }),
      ).toContainText(`${kpis.campaignRevenueLast30Days.toFixed(2)} EUR`);

      await nav.getByRole("link", { name: "Reports" }).click();
      await expect(
        page.getByText("Net revenue and cost per campaign"),
      ).toBeVisible();
      const row = page.getByRole("row").filter({
        has: page.locator(`a[href="/marketing/reports/${winter}"]`),
      });
      await expect(row).toContainText("+349.2 %");
      await expect(row).toContainText("Used for 2 of 3");

      await row.getByRole("link").click();
      await expect(page.getByText("Response to the email")).toBeVisible();
      await expect(
        page.getByText(/^Accounting data partly used/),
      ).toBeVisible();
      const cost = page.getByLabel("Campaign cost (EUR)");
      await expect(cost).toHaveValue("50.00");
      await cost.fill("abc");
      await page.getByRole("button", { name: "Save cost" }).click();
      await expect(cost).toHaveAccessibleDescription(/Enter an amount/);
      await cost.fill("112,30");
      await page.getByRole("button", { name: "Save cost" }).click();
      await expect(page.getByText("Cost saved.")).toBeVisible();
      await expect(page.getByText("+100.0 %")).toBeVisible();

      await page.goto("/marketing/reports");
      const downloading = page.waitForEvent("download");
      await page.getByRole("link", { name: "Export CSV" }).click();
      const csv = await readFile(await (await downloading).path(), "utf8");
      expect(csv.split("\r\n").find((line) => line.includes(winter))).toMatch(
        /,3,2,244\.6,10,20,224\.6,112\.3,100,"EUR"$/,
      );
    } finally {
      await seed.remove();
      await db.$disconnect();
    }
  });
});
