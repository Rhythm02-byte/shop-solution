import "server-only";

import { headers } from "next/headers";
import type { ReactNode } from "react";
import { Card, CardContent } from "@/shared/components/ui/card";
import { checkMarketingManager } from "../server/session";

const ACCESS_MESSAGES = {
  401: "Log in with the shared shop login to use Marketing.",
  403: "Your account needs the marketing_manager or marketing_staff role. Ask an admin to grant it on /admin/users.",
  503: "Could not check your login right now. Reload the page in a moment.",
};

/** A back-office page: heading, then the content only for people allowed to read it. */
export async function MarketingPage({
  title,
  description,
  children,
}: {
  title: string;
  description: string;
  children: () => ReactNode;
}) {
  const access = await checkMarketingManager(
    await headers(),
    "promotions:read",
  );
  return (
    <main className="mx-auto grid max-w-6xl grid-cols-[minmax(0,1fr)] gap-6 px-5 py-8 sm:px-8 sm:py-12">
      <header className="grid gap-1">
        <h1 className="text-2xl font-semibold">{title}</h1>
        <p className="text-muted-foreground">{description}</p>
      </header>
      {access.ok ? (
        children()
      ) : (
        <Card>
          <CardContent className="p-6">
            <p role="alert">{ACCESS_MESSAGES[access.status]}</p>
          </CardContent>
        </Card>
      )}
    </main>
  );
}
