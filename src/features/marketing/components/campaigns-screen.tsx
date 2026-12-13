import "server-only";

import Link from "next/link";
import { notFound } from "next/navigation";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/shared/components/ui/card";
import { getCampaign } from "../server/actions/get-campaign";
import { listCampaigns } from "../server/actions/list-campaigns";
import { CampaignActions, CampaignForm, SendDueButton } from "./campaign-form";
import { MarketingPage } from "./marketing-page";

export function CampaignsScreen() {
  return (
    <MarketingPage
      title="Campaigns"
      description="One email to all subscribers. Marketing."
    >
      {() => <Campaigns />}
    </MarketingPage>
  );
}

async function Campaigns() {
  const campaigns = await listCampaigns();
  return (
    <>
      <Card>
        <CardHeader>
          <CardTitle>New campaign</CardTitle>
        </CardHeader>
        <CardContent>
          <CampaignForm />
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle>All campaigns</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-3 text-sm">
          <SendDueButton />
          {campaigns.length === 0 && (
            <p className="text-muted-foreground">No campaigns yet.</p>
          )}
          <ul className="grid gap-2">
            {campaigns.map((c) => (
              <li key={c.id}>
                <Link
                  className="text-link underline"
                  href={`/marketing/campaigns/${c.id}`}
                >
                  {c.name}
                </Link>{" "}
                ({c.status})
              </li>
            ))}
          </ul>
        </CardContent>
      </Card>
    </>
  );
}

export function CampaignScreen({ id }: { id: string }) {
  return (
    <MarketingPage title="Campaign" description="Edit, send or schedule.">
      {() => <Campaign id={id} />}
    </MarketingPage>
  );
}

async function Campaign({ id }: { id: string }) {
  const campaign = await getCampaign(id);
  if (!campaign) notFound();
  return (
    <Card>
      <CardHeader>
        <CardTitle>{campaign.name}</CardTitle>
      </CardHeader>
      <CardContent className="grid gap-4 text-sm">
        <p>
          Status: {campaign.status}. Subscribers now: {campaign.recipientCount}.
          Campaign ID: <code>{campaign.id}</code>
        </p>
        <CampaignActions id={campaign.id} status={campaign.status} />
        {campaign.status === "draft" ? (
          <CampaignForm campaign={campaign} />
        ) : (
          <>
            <p className="font-medium">{campaign.subject}</p>
            <p className="whitespace-pre-wrap">{campaign.body}</p>
          </>
        )}
      </CardContent>
    </Card>
  );
}
