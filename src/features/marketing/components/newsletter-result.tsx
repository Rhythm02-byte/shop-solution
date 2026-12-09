import Link from "next/link";
import { Button } from "@/shared/components/ui/button";
import {
  newsletterResultTexts,
  parseNewsletterOutcome,
} from "../utils/newsletter-result";

// Public page after the confirm or unsubscribe link in a newsletter email. No login.
export function NewsletterResult({
  outcome,
}: {
  outcome: string | string[] | undefined;
}) {
  const { heading, text } =
    newsletterResultTexts[parseNewsletterOutcome(outcome)];

  return (
    <main className="mx-auto grid max-w-xl gap-4 px-5 py-12 sm:px-8">
      <section
        role="status"
        className="grid gap-4 rounded-xl border bg-card p-6"
      >
        <h1 className="font-display text-2xl font-semibold">{heading}</h1>
        <p className="text-muted-foreground">{text}</p>
        <p>
          <Button asChild>
            <Link href="/">Continue shopping</Link>
          </Button>
        </p>
      </section>
    </main>
  );
}
