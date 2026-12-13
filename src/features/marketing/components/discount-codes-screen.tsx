import "server-only";

import { headers } from "next/headers";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/shared/components/ui/card";
import { listDiscountCodes } from "../server/actions/list-discount-codes";
import { checkMarketingManager } from "../server/session";
import { DeactivatePromotionButton } from "./deactivate-promotion-button";
import { DiscountCodeForm } from "./discount-code-form";

const ACCESS_MESSAGES = {
  401: "Log in with the shared shop login to manage discount codes.",
  403: "Your account needs the marketing_manager or marketing_staff role. Ask an admin to grant it on /admin/users.",
  503: "Could not check your login right now. Reload the page in a moment.",
};

const HEADINGS = ["Code", "Discount", "Period", "Used", "Status"];

const day = new Intl.DateTimeFormat("en-GB", {
  dateStyle: "medium",
  timeZone: "Europe/Berlin",
});

/** /marketing/codes: create, list and deactivate discount codes. */
export async function DiscountCodesScreen() {
  const access = await checkMarketingManager(
    await headers(),
    "promotions:read",
  );
  return (
    <main className="mx-auto grid max-w-6xl grid-cols-[minmax(0,1fr)] gap-6 px-5 py-8 sm:px-8 sm:py-12">
      <header className="grid gap-1">
        <h1 className="text-2xl font-semibold">Discount codes</h1>
        <p className="text-muted-foreground">
          Codes customers type at checkout. Marketing.
        </p>
      </header>
      {!access.ok ? (
        <Card>
          <CardContent className="p-6">
            <p role="alert">{ACCESS_MESSAGES[access.status]}</p>
          </CardContent>
        </Card>
      ) : (
        <Codes />
      )}
    </main>
  );
}

async function Codes() {
  const codes = await listDiscountCodes({});
  return (
    <>
      <Card>
        <CardHeader>
          <CardTitle>New code</CardTitle>
        </CardHeader>
        <CardContent>
          <DiscountCodeForm />
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle>All codes</CardTitle>
        </CardHeader>
        <CardContent>
          {codes.length === 0 ? (
            <p className="text-muted-foreground">
              No discount codes yet. Create one above.
            </p>
          ) : (
            <div
              role="region"
              aria-label="Discount codes table"
              tabIndex={0}
              className="relative overflow-x-auto rounded-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
            >
              <table className="w-full min-w-[640px] text-left text-sm">
                <thead className="border-b text-muted-foreground">
                  <tr>
                    {HEADINGS.map((heading) => (
                      <th
                        key={heading}
                        scope="col"
                        className="py-2 pr-4 font-medium"
                      >
                        {heading}
                      </th>
                    ))}
                    <th scope="col" className="py-2 font-medium">
                      <span className="sr-only">Actions</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {codes.map((code) => (
                    <tr key={code.id} className="border-b last:border-0">
                      <td className="py-2 pr-4 font-medium">{code.code}</td>
                      <td className="py-2 pr-4 tabular-nums">
                        {code.type === "percent"
                          ? `${code.value} %`
                          : `${code.value.toFixed(2)} EUR`}
                      </td>
                      <td className="py-2 pr-4">
                        {day.format(new Date(code.validFrom))} –{" "}
                        {code.validTo
                          ? day.format(new Date(code.validTo))
                          : "open end"}
                      </td>
                      <td className="py-2 pr-4 tabular-nums">
                        {code.uses}
                        {code.maxUses === null ? "" : ` of ${code.maxUses}`}
                      </td>
                      <td className="py-2 pr-4">
                        {code.active ? "Active" : "Inactive"}
                      </td>
                      <td className="py-2">
                        {code.active && (
                          <DeactivatePromotionButton
                            promotionId={code.id}
                            name={code.code}
                            basePath="/api/v1/marketing/discounts/codes"
                          />
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>
    </>
  );
}
