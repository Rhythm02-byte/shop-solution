import "server-only";

import { Button } from "@/shared/components/ui/button";
import { Card, CardContent } from "@/shared/components/ui/card";
import { Input } from "@/shared/components/ui/input";
import { Label } from "@/shared/components/ui/label";
import { subscriberFilterSchema } from "../schemas/subscriber.schema";
import { listSubscribers } from "../server/actions/list-subscribers";
import { MarketingPage } from "./marketing-page";

type Params = Record<string, string | string[] | undefined>;

/** /marketing/subscribers: filter, search and export. A plain GET form, so no client code. */
export function SubscribersScreen({ searchParams }: { searchParams: Params }) {
  return (
    <MarketingPage
      title="Subscribers"
      description="People who signed up for the newsletter. Marketing."
    >
      {() => <Subscribers searchParams={searchParams} />}
    </MarketingPage>
  );
}

async function Subscribers({ searchParams }: { searchParams: Params }) {
  const parsed = subscriberFilterSchema.safeParse(searchParams);
  const filter = parsed.success ? parsed.data : {};
  const subscribers = await listSubscribers(filter);
  const query = new URLSearchParams(
    Object.entries(filter).filter((entry): entry is [string, string] =>
      Boolean(entry[1]),
    ),
  );
  return (
    <Card>
      <CardContent className="grid gap-4 p-6">
        <form className="flex flex-wrap items-end gap-3">
          <div className="grid gap-1">
            <Label htmlFor="q">Email contains</Label>
            <Input id="q" name="q" defaultValue={filter.q} />
          </div>
          <div className="grid gap-1">
            <Label htmlFor="status">Status</Label>
            <select
              id="status"
              name="status"
              defaultValue={filter.status ?? ""}
              className="h-9 rounded-md border bg-background px-3 text-sm"
            >
              <option value="">All</option>
              <option value="pending">Pending</option>
              <option value="subscribed">Subscribed</option>
              <option value="unsubscribed">Unsubscribed</option>
            </select>
          </div>
          <Button type="submit">Filter</Button>
          <a
            className="inline-flex min-h-9 items-center text-link underline"
            href={`/api/v1/marketing/newsletter/subscribers/export?${query}`}
          >
            Export CSV
          </a>
        </form>
        {subscribers.length === 0 ? (
          <p className="text-muted-foreground">No subscribers found.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b text-muted-foreground">
                <tr>
                  {["Email", "Status", "Signed up"].map((heading) => (
                    <th key={heading} scope="col" className="py-2 font-medium">
                      {heading}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {subscribers.map((s) => (
                  <tr key={s.id} className="border-b last:border-0">
                    <td className="py-2 pr-4">{s.email}</td>
                    <td className="py-2 pr-4">{s.status}</td>
                    <td className="py-2">{s.createdAt.slice(0, 10)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
