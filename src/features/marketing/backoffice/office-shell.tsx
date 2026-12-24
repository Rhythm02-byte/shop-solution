"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  BadgePercent,
  BarChart3,
  FlaskConical,
  Inbox,
  LayoutDashboard,
  Mail,
  Ticket,
  Users,
} from "lucide-react";
import "./tokens.css";

const NAVIGATION = [
  { label: "Overview", href: "/marketing", icon: LayoutDashboard },
  { label: "Discount codes", href: "/marketing/codes", icon: Ticket },
  { label: "Promotions", href: "/marketing/promotions", icon: BadgePercent },
  { label: "Subscribers", href: "/marketing/subscribers", icon: Users },
  { label: "Campaigns", href: "/marketing/campaigns", icon: Mail },
  { label: "Outbox", href: "/marketing/outbox", icon: Inbox },
  { label: "Reports", href: "/marketing/reports", icon: BarChart3 },
  {
    label: "A/B experiments",
    href: "/marketing/experiments",
    icon: FlaskConical,
  },
];

export function OfficeShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  // The experiment demo is a product page for visitors, not part of the back office.
  if (pathname.includes("/demo/")) return children;
  return (
    <div className="marketing-office md:flex md:min-h-[calc(100vh-4rem)]">
      <aside className="border-b border-border bg-card md:sticky md:top-0 md:h-screen md:w-64 md:shrink-0 md:border-r md:border-b-0">
        <div className="flex items-center justify-between border-b border-border px-5 py-5">
          <div>
            <p className="text-xs font-semibold tracking-[0.14em] text-link uppercase">
              Marketing
            </p>
            <p className="mt-1 text-sm font-semibold">Back-office</p>
          </div>
          <span
            aria-hidden="true"
            className="grid size-9 place-items-center bg-primary text-sm font-semibold text-primary-foreground"
          >
            M
          </span>
        </div>
        <nav
          aria-label="Back-office"
          className="flex gap-1 overflow-x-auto p-3 md:flex-col md:py-5"
        >
          {NAVIGATION.map(({ label, href, icon: Icon }) => {
            // Every page is below /marketing, so the overview matches only itself.
            const active =
              pathname === href ||
              (href !== "/marketing" && pathname.startsWith(`${href}/`));
            return (
              <Link
                key={href}
                href={href}
                aria-current={active ? "page" : undefined}
                className={`flex min-h-11 shrink-0 items-center gap-3 border-l-2 px-3 text-sm font-medium ${active ? "border-primary bg-accent text-accent-foreground" : "border-transparent text-muted-foreground hover:bg-muted hover:text-foreground"}`}
              >
                <Icon aria-hidden="true" size={17} strokeWidth={1.8} />
                {label}
              </Link>
            );
          })}
        </nav>
      </aside>
      <div className="min-w-0 flex-1">{children}</div>
    </div>
  );
}
