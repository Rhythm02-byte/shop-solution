"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Button } from "../ui/button";
import {
  inputBox,
  pageHeading,
  pageText,
  primaryButton,
  secondaryButton,
} from "../shared/token-classes";
import { MessageBox, type Message } from "../discounts/message-box";
import { cn } from "@/shared/utils/cn";
import {
  fetchCampaign,
  fetchRecipientCount,
  loginUrl,
  sendCampaign,
  scheduleCampaign,
  cancelScheduledCampaign,
  type ApiFailure,
  type CampaignDetail,
} from "./campaign-client";
import { takeCampaignFlash } from "./campaign-flash";
import { CampaignForm } from "./campaign-form";
import { CampaignStatusBadge, formatDateTime } from "./campaign-format";
import { CampaignPreview } from "./campaign-preview";
import { campaignTexts as texts } from "./campaign-texts";
import {
  SendCampaignDialog,
  type RecipientCount,
} from "./send-campaign-dialog";
import { useRefetchOnVisible } from "./use-refetch-on-visible";

type ScreenState =
  | { status: "loading" }
  | { status: "error" }
  | { status: "forbidden" }
  | { status: "not_found" }
  | { status: "ready"; campaign: CampaignDetail; version: number };

type PageMessage = Message & { outboxLink?: boolean };

type SendState = {
  open: boolean;
  recipients: RecipientCount;
  submitting: boolean;
  error: string | null;
  blocked: boolean;
};

const closedSend: SendState = {
  open: false,
  recipients: { status: "loading" },
  submitting: false,
  error: null,
  blocked: false,
};

export const outboxHref = (campaignId: string) =>
  `/marketing/outbox?campaignId=${encodeURIComponent(campaignId)}`;

export function CampaignDetailScreen() {
  const router = useRouter();
  const { campaignId } = useParams<{ campaignId: string }>();
  const ownPath = `/marketing/campaigns/${campaignId}`;
  const [state, setState] = useState<ScreenState>({ status: "loading" });
  const [message, setMessage] = useState<PageMessage | null>(null);
  const [send, setSend] = useState<SendState>(closedSend);
  const [sendTime, setSendTime] = useState("");
  const [scheduleBusy, setScheduleBusy] = useState(false);
  const changingSchedule = useRef(false);
  const dirty = useRef(false);
  // Guards the irreversible send against double clicks before React re-renders the button.
  const sending = useRef(false);

  const handleFailure = useCallback(
    (error: ApiFailure) => {
      if (error.kind === "unauthorized") router.push(loginUrl(ownPath));
      else if (error.kind === "forbidden") setState({ status: "forbidden" });
      else if (error.kind === "not_found") setState({ status: "not_found" });
      else setState({ status: "error" });
    },
    [router, ownPath],
  );

  const load = useCallback(async () => {
    const result = await fetchCampaign(campaignId);
    if (!result.ok) return handleFailure(result.error);
    setState((current) => ({
      status: "ready",
      campaign: result.data,
      version: current.status === "ready" ? current.version + 1 : 0,
    }));
  }, [campaignId, handleFailure]);

  useEffect(() => {
    let cancelled = false;
    fetchCampaign(campaignId).then((result) => {
      if (cancelled) return;
      if (!result.ok) return handleFailure(result.error);
      setState({ status: "ready", campaign: result.data, version: 0 });
      const flash = takeCampaignFlash();
      if (flash) setMessage({ kind: "success", text: flash });
    });
    return () => {
      cancelled = true;
    };
  }, [campaignId, handleFailure]);

  // Back from another tab: show the current state, unless that would throw away unsaved edits.
  useRefetchOnVisible(() => {
    if (!dirty.current && !send.open && !changingSchedule.current) void load();
  }, state.status === "ready");

  const onDirtyChange = useCallback((value: boolean) => {
    dirty.current = value;
  }, []);

  const campaign = state.status === "ready" ? state.campaign : null;
  const saved = useMemo(
    () =>
      campaign
        ? {
            name: campaign.name,
            subject: campaign.subject,
            body: campaign.body,
          }
        : undefined,
    [campaign],
  );

  const isScheduled = campaign?.status === "scheduled";
  useEffect(() => {
    if (!isScheduled || scheduleBusy) return;
    let active = true;
    const interval = setInterval(async () => {
      const result = await fetchCampaign(campaignId);
      if (
        active &&
        !changingSchedule.current &&
        result.ok &&
        result.data.status !== "scheduled"
      ) {
        setState((current) => ({
          status: "ready",
          campaign: result.data,
          version: current.status === "ready" ? current.version + 1 : 0,
        }));
        setMessage(null);
      }
    }, 2000);
    return () => {
      active = false;
      clearInterval(interval);
    };
  }, [isScheduled, scheduleBusy, campaignId]);

  async function changeSchedule(cancel: boolean) {
    if (changingSchedule.current || sending.current) return;
    if (!cancel && dirty.current) {
      setMessage({
        kind: "error",
        text: "Save your changes before scheduling the campaign.",
      });
      return;
    }
    const time = new Date(sendTime + "Z");
    if (
      !cancel &&
      (!Number.isFinite(time.getTime()) || time.getTime() <= Date.now())
    ) {
      setMessage({ kind: "error", text: "Choose a future send time (UTC)." });
      return;
    }
    changingSchedule.current = true;
    setScheduleBusy(true);
    const result = cancel
      ? await cancelScheduledCampaign(campaignId)
      : await scheduleCampaign(campaignId, time.toISOString());
    if (result.ok) {
      dirty.current = false;
      setMessage({
        kind: "success",
        text: cancel
          ? "Scheduled send cancelled. Campaign returned to draft."
          : "Campaign scheduled.",
      });
      setSendTime("");
      await load();
    } else if (result.error.kind === "unauthorized") {
      router.push(loginUrl(ownPath));
    } else {
      const error = result.error;
      setMessage({
        kind: "error",
        text:
          error.kind === "conflict"
            ? error.message
            : error.kind === "invalid"
              ? (error.fieldErrors.scheduledAt?.[0] ??
                "Choose a future send time.")
              : error.kind === "forbidden"
                ? texts.forbidden
                : texts.unavailable,
      });
      if (error.kind === "conflict") await load();
    }
    changingSchedule.current = false;
    setScheduleBusy(false);
  }

  async function openSend() {
    setSend({ ...closedSend, open: true });
    const result = await fetchRecipientCount(campaignId);
    if (!result.ok && result.error.kind === "unauthorized")
      return router.push(loginUrl(ownPath));
    setSend((current) => ({
      ...current,
      recipients: result.ok
        ? { status: "ready", count: result.data.count }
        : { status: "error" },
    }));
  }

  function closeSend() {
    if (send.submitting) return;
    setSend((current) => ({ ...current, open: false }));
  }

  async function confirmSend() {
    if (sending.current) return;
    sending.current = true;
    setSend((current) => ({ ...current, submitting: true, error: null }));
    // Sent once. Never retried automatically: MAR-22 blocks a second send with 409.
    const result = await sendCampaign(campaignId);
    sending.current = false;

    if (result.ok) {
      setSend(closedSend);
      setMessage({
        kind: "success",
        text: texts.sent(result.data.recipientCount),
        outboxLink: true,
      });
      void load();
      return;
    }
    const error = result.error;
    if (error.kind === "unauthorized") return router.push(loginUrl(ownPath));
    if (error.kind === "conflict") {
      setSend((current) => ({
        ...current,
        submitting: false,
        error: texts.alreadySent,
        blocked: true,
      }));
      void load();
      return;
    }
    const text =
      error.kind === "forbidden"
        ? texts.forbidden
        : error.kind === "unprocessable" && error.message
          ? error.message
          : texts.unavailable;
    setSend((current) => ({ ...current, submitting: false, error: text }));
  }

  const heading = campaign ? campaign.name : texts.heading;

  return (
    <section
      className={cn(
        pageText,
        "mx-auto flex w-full max-w-[1200px] flex-col gap-[var(--space-3)] p-[var(--space-4)]",
      )}
    >
      <Link
        className="text-sm text-[var(--color-primary)] underline-offset-2 hover:underline"
        href="/marketing/campaigns"
      >
        ← All campaigns
      </Link>
      <div className="flex flex-wrap items-center gap-[var(--space-2)]">
        <h1 className={pageHeading}>{heading}</h1>
        {campaign ? <CampaignStatusBadge status={campaign.status} /> : null}
      </div>

      <MessageBox message={message ?? screenMessage(state)}>
        {message?.outboxLink ? (
          <Link
            className={cn(secondaryButton, "inline-flex items-center")}
            href={outboxHref(campaignId)}
          >
            View in Outbox
          </Link>
        ) : null}
        {state.status === "error" ? (
          <Button
            className={secondaryButton}
            onClick={() => {
              setState({ status: "loading" });
              void load();
            }}
            type="button"
          >
            Try again
          </Button>
        ) : null}
      </MessageBox>

      {state.status === "loading" ? <p>{texts.loadingOne}</p> : null}

      {campaign && campaign.status === "draft" && saved ? (
        <>
          <CampaignForm
            campaignId={campaign.id}
            key={state.status === "ready" ? state.version : 0}
            onDirtyChange={onDirtyChange}
            onNotEditable={() => void load()}
            onSaved={(next) => {
              setMessage({ kind: "success", text: texts.saved });
              setState((current) =>
                current.status === "ready"
                  ? {
                      ...current,
                      campaign: { ...current.campaign, ...next },
                      version: current.version + 1,
                    }
                  : current,
              );
            }}
            saved={saved}
          />
          <div className="flex flex-col gap-[var(--space-1)] border-t border-[var(--color-border)] pt-[var(--space-3)]">
            <h2 className="font-semibold">Send</h2>
            <p className="text-sm text-[var(--color-muted)]">
              Sends the saved version to every subscribed subscriber. Save your
              changes first.
            </p>
            <div>
              <Button
                className={primaryButton}
                disabled={scheduleBusy}
                onClick={() => void openSend()}
                type="button"
              >
                Send campaign
              </Button>
            </div>
          </div>
          <div className="flex flex-col gap-[var(--space-2)] border-t border-[var(--color-border)] pt-[var(--space-3)]">
            <h2 className="font-semibold">Schedule send</h2>
            <p className="text-sm text-[var(--color-muted)]">
              Schedule the saved version. Recipients are selected at send time.
              All times are UTC.
            </p>
            <div className="flex flex-wrap items-end gap-[var(--space-2)]">
              <div>
                <label className="block font-medium" htmlFor="scheduled-at">
                  Send date and time (UTC)
                </label>
                <input
                  className={cn(inputBox, "w-auto")}
                  id="scheduled-at"
                  type="datetime-local"
                  value={sendTime}
                  onChange={(event) => setSendTime(event.target.value)}
                />
              </div>
              <Button
                className={secondaryButton}
                disabled={!sendTime || scheduleBusy || send.open}
                onClick={() => void changeSchedule(false)}
                type="button"
              >
                Schedule campaign
              </Button>
            </div>
          </div>
        </>
      ) : null}

      {campaign && campaign.status !== "draft" ? (
        <SentCampaign campaign={campaign} />
      ) : null}
      {isScheduled ? (
        <div>
          <Button
            className={secondaryButton}
            disabled={scheduleBusy}
            onClick={() => void changeSchedule(true)}
            type="button"
          >
            Cancel scheduled send
          </Button>
        </div>
      ) : null}

      <SendCampaignDialog
        blocked={send.blocked}
        error={send.error}
        name={campaign?.name ?? ""}
        onCancel={closeSend}
        onConfirm={() => void confirmSend()}
        open={send.open}
        recipients={send.recipients}
        subject={campaign?.subject ?? ""}
        submitting={send.submitting}
      />
    </section>
  );
}

function screenMessage(state: ScreenState): Message | null {
  if (state.status === "forbidden")
    return { kind: "error", text: texts.forbidden };
  if (state.status === "not_found")
    return { kind: "error", text: texts.notFound };
  if (state.status === "error")
    return { kind: "error", text: texts.unavailable };
  return null;
}

/** Read-only: no edit or send for a sent (or scheduled) campaign. */
function SentCampaign({ campaign }: { campaign: CampaignDetail }) {
  return (
    <div className="flex flex-col gap-[var(--space-3)]">
      <dl className="grid grid-cols-[max-content_1fr] gap-x-[var(--space-3)] gap-y-[var(--space-1)]">
        <dt className="text-[var(--color-muted)]">Subject</dt>
        <dd>{campaign.subject}</dd>
        {campaign.scheduledAt ? (
          <>
            <dt className="text-[var(--color-muted)]">Scheduled for</dt>
            <dd>{formatDateTime(campaign.scheduledAt)}</dd>
          </>
        ) : null}
        <dt className="text-[var(--color-muted)]">Sent</dt>
        <dd>{formatDateTime(campaign.sentAt, "Not sent")}</dd>
        <dt className="text-[var(--color-muted)]">Recipients</dt>
        <dd>{campaign.recipientCount}</dd>
      </dl>
      {campaign.status === "sent" ? (
        <div>
          <Link
            className={cn(secondaryButton, "inline-flex items-center")}
            href={outboxHref(campaign.id)}
          >
            View in Outbox
          </Link>
        </div>
      ) : null}
      <CampaignPreview body={campaign.body} subject={campaign.subject} />
    </div>
  );
}
