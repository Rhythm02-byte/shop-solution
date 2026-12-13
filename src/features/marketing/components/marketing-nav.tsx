"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const LINKS = [
  { href: "/marketing/promotions", label: "Promotions" },
  { href: "/marketing/codes", label: "Discount codes" },
  { href: "/marketing/experiments", label: "A/B experiments" },
  { href: "/marketing/subscribers", label: "Subscribers" },
  { href: "/marketing/outbox", label: "Outbox" },
  { href: "/marketing/campaigns", label: "Campaigns" },
  { href: "/marketing/reports", label: "Reports" },
];

export function MarketingNav() {
  const pathname = usePathname();
  return (
    <nav aria-label="Marketing" className="border-b border-border bg-card">
      <ul className="mx-auto flex max-w-6xl flex-wrap gap-x-5 px-5 text-sm sm:px-8">
        {LINKS.map((link) => {
          const current = pathname.startsWith(link.href);
          return (
            <li key={link.href}>
              <Link
                href={link.href}
                aria-current={current ? "page" : undefined}
                className={`inline-flex min-h-11 items-center border-b-2 ${current ? "border-primary font-semibold text-link" : "border-transparent hover:underline"}`}
              >
                {link.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
