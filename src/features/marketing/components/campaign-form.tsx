"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/shared/components/ui/button";
import { Input } from "@/shared/components/ui/input";
import { Label } from "@/shared/components/ui/label";

const API = "/api/v1/marketing/campaigns";

async function call(url: string, method: string, body?: unknown) {
  const response = await fetch(url, {
    method,
    headers: { "content-type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  }).catch(() => null);
  const payload = await response?.json().catch(() => null);
  if (!response?.ok) {
    const fields = Object.entries(payload?.error?.fieldErrors ?? {});
    throw new Error(
      fields.map(([name, texts]) => `${name}: ${texts}`).join(" ") ||
        payload?.error?.message ||
        "Could not reach the server. Try again.",
    );
  }
  return payload.data;
}

function useAction() {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState("");
  async function run(work: () => Promise<string>) {
    setPending(true);
    setMessage("");
    try {
      setMessage(await work());
      router.refresh();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "It did not work.");
    } finally {
      setPending(false);
    }
  }
  return { pending, message, run };
}

/** Create a campaign, or edit a draft when `campaign` is given. */
export function CampaignForm({
  campaign,
}: {
  campaign?: { id: string; name: string; subject: string; body: string };
}) {
  const { pending, message, run } = useAction();
  const [name, setName] = useState(campaign?.name ?? "");
  const [subject, setSubject] = useState(campaign?.subject ?? "");
  const [body, setBody] = useState(campaign?.body ?? "");
  const [brief, setBrief] = useState("");

  function save(event: FormEvent) {
    event.preventDefault();
    run(async () => {
      const input = { name, subject, body };
      if (campaign) {
        await call(`${API}/${campaign.id}`, "PATCH", input);
        return "Saved.";
      }
      await call(API, "POST", input);
      setName("");
      setSubject("");
      setBody("");
      return "Draft created.";
    });
  }

  const suggest = () =>
    run(async () => {
      const draft = await call(`${API}/ai-draft`, "POST", { brief });
      setSubject(draft.subject);
      setBody(draft.body);
      return "Suggestion filled in. Check it before you save.";
    });

  return (
    <form onSubmit={save} noValidate className="grid gap-4">
      <div className="flex flex-wrap items-end gap-3">
        <div className="grid min-w-60 flex-1 gap-1">
          <Label htmlFor="brief">What is the email about? (for AI)</Label>
          <Input
            id="brief"
            value={brief}
            onChange={(e) => setBrief(e.target.value)}
          />
        </div>
        <Button
          type="button"
          variant="outline"
          onClick={suggest}
          disabled={pending || !brief.trim()}
        >
          Suggest text
        </Button>
      </div>
      <div className="grid gap-1">
        <Label htmlFor="name">Campaign name</Label>
        <Input
          id="name"
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
      </div>
      <div className="grid gap-1">
        <Label htmlFor="subject">Email subject</Label>
        <Input
          id="subject"
          value={subject}
          onChange={(e) => setSubject(e.target.value)}
        />
      </div>
      <div className="grid gap-1">
        <Label htmlFor="body">Email text</Label>
        <textarea
          id="body"
          rows={6}
          value={body}
          onChange={(e) => setBody(e.target.value)}
          className="rounded-md border bg-background p-3 text-sm"
        />
      </div>
      <Button type="submit" disabled={pending} className="justify-self-start">
        {campaign ? "Save changes" : "Create draft"}
      </Button>
      <p role="status" className="text-sm">
        {message}
      </p>
    </form>
  );
}

export function CampaignActions({
  id,
  status,
}: {
  id: string;
  status: "draft" | "scheduled" | "sent";
}) {
  const { pending, message, run } = useAction();
  const [when, setWhen] = useState("");
  return (
    <div className="grid gap-3">
      <div className="flex flex-wrap items-end gap-3">
        {status === "draft" && (
          <>
            <Button
              disabled={pending}
              onClick={() =>
                run(async () => {
                  const sent = await call(`${API}/${id}/send`, "POST");
                  return `Sent to ${sent.recipientCount} subscribers.`;
                })
              }
            >
              Send now
            </Button>
            <div className="grid gap-1">
              <Label htmlFor="when">Or send at</Label>
              <Input
                id="when"
                type="datetime-local"
                value={when}
                onChange={(e) => setWhen(e.target.value)}
              />
            </div>
            <Button
              variant="outline"
              disabled={pending || !when}
              onClick={() =>
                run(async () => {
                  await call(`${API}/${id}/schedule`, "POST", {
                    scheduledAt: new Date(when).toISOString(),
                  });
                  return "Scheduled.";
                })
              }
            >
              Schedule
            </Button>
          </>
        )}
        {status === "scheduled" && (
          <Button
            variant="outline"
            disabled={pending}
            onClick={() =>
              run(async () => {
                await call(`${API}/${id}/schedule`, "DELETE");
                return "Schedule cancelled.";
              })
            }
          >
            Cancel schedule
          </Button>
        )}
      </div>
      <p role="status" className="text-sm">
        {message}
      </p>
    </div>
  );
}

export function SendDueButton() {
  const { pending, message, run } = useAction();
  return (
    <div className="flex flex-wrap items-center gap-3">
      <Button
        variant="outline"
        disabled={pending}
        onClick={() =>
          run(async () => {
            const sent = await call(`${API}/send-due`, "POST");
            return `${sent.length} due campaigns sent.`;
          })
        }
      >
        Send due campaigns
      </Button>
      <span role="status" className="text-sm">
        {message}
      </span>
    </div>
  );
}
