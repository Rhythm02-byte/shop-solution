import "server-only";

import Link from "next/link";
import { headers } from "next/headers";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/shared/components/ui/card";
import { listExperiments } from "../server/actions/list-experiments";
import { checkMarketingManager } from "../server/session";
import { ExperimentForm } from "./experiment-form";

const ACCESS_MESSAGES = {
  401: "Log in with the shared shop login to manage experiments.",
  403: "Your account needs the marketing_manager or marketing_staff role. Ask an admin to grant it on /admin/users.",
  503: "Could not check your login right now. Reload the page in a moment.",
};

/** /marketing/experiments: create experiments and read their results. */
export async function ExperimentsScreen() {
  const access = await checkMarketingManager(
    await headers(),
    "promotions:read",
  );
  return (
    <main className="mx-auto grid max-w-4xl gap-6 px-5 py-8 sm:px-8 sm:py-12">
      <header className="grid gap-1">
        <h1 className="text-2xl font-semibold">A/B experiments</h1>
        <p className="text-muted-foreground">
          Show two texts and count which one leads to more carts. Marketing.
        </p>
      </header>
      {!access.ok ? (
        <Card>
          <CardContent className="p-6">
            <p role="alert">{ACCESS_MESSAGES[access.status]}</p>
          </CardContent>
        </Card>
      ) : (
        <Experiments />
      )}
    </main>
  );
}

async function Experiments() {
  const experiments = await listExperiments();
  return (
    <>
      <Card>
        <CardHeader>
          <CardTitle>New experiment</CardTitle>
        </CardHeader>
        <CardContent>
          <ExperimentForm />
        </CardContent>
      </Card>
      {experiments.length === 0 && (
        <p className="text-muted-foreground">No experiments yet.</p>
      )}
      {experiments.map((experiment) => (
        <Card key={experiment.id}>
          <CardHeader>
            <CardTitle>{experiment.name}</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-3 text-sm">
            <Link
              className="underline"
              href={`/marketing/experiments/demo/${experiment.id}`}
            >
              Open the demo product page
            </Link>
            <table className="w-full text-left">
              <thead className="border-b text-muted-foreground">
                <tr>
                  {["Variant", "Visitors", "Conversions", "Rate"].map((h) => (
                    <th key={h} scope="col" className="py-2 font-medium">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="tabular-nums">
                {experiment.results.map((r) => (
                  <tr key={r.variant} className="border-b last:border-0">
                    <td className="py-2">{r.variant}</td>
                    <td className="py-2">{r.visitors}</td>
                    <td className="py-2">{r.conversions}</td>
                    <td className="py-2">
                      {(r.conversionRate * 100).toFixed(1)} %
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </CardContent>
        </Card>
      ))}
    </>
  );
}
