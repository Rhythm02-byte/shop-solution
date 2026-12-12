"use client";
import { useState } from "react";
import { Button } from "@/shared/components/ui/button";
import type { SellerAccount } from "../types/marketplace";
import { api, errorText } from "../utils/api-client";
import { formatDate } from "../utils/money";
import { Notice } from "./form-parts";
import { ShopForm, type ShopValues } from "./shop-form";

export function ShopPanel({
  seller,
  canEdit,
  onSaved,
}: {
  seller: SellerAccount;
  canEdit: boolean;
  onSaved: (seller: SellerAccount) => void;
}) {
  const [editing, setEditing] = useState(false);
  const [status, setStatus] = useState<string | null>(null);

  async function save(values: ShopValues): Promise<string | null> {
    const changes: Partial<ShopValues> = {};
    if (values.displayName !== seller.displayName)
      changes.displayName = values.displayName;
    if (values.legalName !== seller.legalName)
      changes.legalName = values.legalName;
    if (values.contactEmail !== seller.contactEmail)
      changes.contactEmail = values.contactEmail;
    if (JSON.stringify(values.address) !== JSON.stringify(seller.address))
      changes.address = values.address;
    if (Object.keys(changes).length === 0) {
      setEditing(false);
      setStatus("Nothing changed.");
      return null;
    }
    const result = await api<SellerAccount>(
      "PATCH",
      `/sellers/${seller.sellerId}`,
      changes,
    );
    if (!result.ok) return errorText(result);
    onSaved(result.data);
    setEditing(false);
    setStatus("Shop details saved.");
    return null;
  }

  const a = seller.address;
  return (
    <section className="space-y-4" aria-labelledby="shop-heading">
      <div className="space-y-1">
        <h2 id="shop-heading" className="text-xl font-semibold">
          Shop details
        </h2>
        <p className="text-sm text-muted-foreground">
          Customers only see your shop name. The rest is for you and the
          moderators.
        </p>
      </div>
      <Notice status={status} />
      <div className="rounded-xl border bg-card p-5 sm:p-6">
        {editing ? (
          <ShopForm
            initial={seller}
            submitLabel="Save changes"
            onSubmit={save}
            onCancel={() => setEditing(false)}
          />
        ) : (
          <div className="space-y-5">
            <dl className="grid gap-x-6 gap-y-2 text-sm sm:grid-cols-[max-content_1fr]">
              <dt className="text-muted-foreground">Shop name</dt>
              <dd>{seller.displayName}</dd>
              <dt className="text-muted-foreground">Legal name</dt>
              <dd>{seller.legalName}</dd>
              <dt className="text-muted-foreground">Contact e-mail</dt>
              <dd>{seller.contactEmail}</dd>
              <dt className="text-muted-foreground">Address</dt>
              <dd>{`${a.street}, ${a.postalCode} ${a.city}, ${a.country}`}</dd>
              <dt className="text-muted-foreground">Seller since</dt>
              <dd>{formatDate(seller.createdAt)}</dd>
              <dt className="text-muted-foreground">Seller classification</dt>
              <dd>
                {seller.classification === "internal" ? "Internal" : "External"}
              </dd>
              <dt className="text-muted-foreground">Effective commission</dt>
              <dd className="tabular-nums">
                {(seller.effectiveCommissionBasisPoints / 10000).toLocaleString(
                  "en",
                  { style: "percent", maximumFractionDigits: 2 },
                )}
              </dd>
            </dl>
            {canEdit && (
              <Button
                variant="outline"
                className="min-h-11"
                onClick={() => {
                  setStatus(null);
                  setEditing(true);
                }}
              >
                Edit shop details
              </Button>
            )}
          </div>
        )}
      </div>
    </section>
  );
}
