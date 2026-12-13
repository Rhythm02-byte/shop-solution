"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { pageHeading, pageText } from "../shared/token-classes";
import { fetchSession } from "../discounts/discount-code-client";
import { MessageBox } from "../discounts/message-box";
import { cn } from "@/shared/utils/cn";
import { loginUrl } from "./campaign-client";
import { CampaignForm } from "./campaign-form";
import { campaignTexts as texts } from "./campaign-texts";

const NEW_PATH = "/marketing/campaigns/new";

export function NewCampaignScreen() {
  const router = useRouter();
  const [forbidden, setForbidden] = useState(false);

  useEffect(() => {
    let cancelled = false;
    fetchSession().then((session) => {
      if (cancelled || session.ok) return;
      if (session.error.kind === "unauthorized")
        router.push(loginUrl(NEW_PATH));
      else if (session.error.kind === "forbidden") setForbidden(true);
    });
    return () => {
      cancelled = true;
    };
  }, [router]);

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
      <h1 className={pageHeading}>{texts.newHeading}</h1>
      {forbidden ? (
        <MessageBox message={{ kind: "error", text: texts.forbidden }} />
      ) : (
        <CampaignForm />
      )}
    </section>
  );
}
