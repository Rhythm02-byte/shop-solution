import "server-only";

import { Card, CardContent } from "@/shared/components/ui/card";
import { listOutboxEmails } from "../server/actions/list-outbox-emails";
import { MarketingPage } from "./marketing-page";

/** /marketing/outbox: the emails Marketing stored instead of sending. */
export function OutboxScreen() {
  return (
    <MarketingPage
      title="Outbox"
      description="Emails are stored here, not sent. The newest 50. Marketing."
    >
      {() => <Outbox />}
    </MarketingPage>
  );
}

async function Outbox() {
  const emails = await listOutboxEmails({ limit: 50 });
  if (emails.length === 0)
    return <p className="text-muted-foreground">No emails yet.</p>;
  return (
    <div className="grid gap-3">
      {emails.map((email) => (
        <Card key={email.id}>
          <CardContent className="p-4 text-sm">
            <details>
              <summary className="cursor-pointer">
                <span className="font-medium">{email.subject}</span> to{" "}
                {email.to}, {email.sentAt.slice(0, 10)}
              </summary>
              <p className="mt-3 break-words whitespace-pre-wrap">
                {email.body}
              </p>
            </details>
          </CardContent>
        </Card>
      ))}
    </div>
  );
}
