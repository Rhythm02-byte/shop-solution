import "server-only";

import { ok } from "../../utils/http";
import { asManager } from "./api-handlers";
import { countRecipients } from "./list-campaigns";

// GET /campaigns/{id}/recipients/count
export function countRecipientsHandler(request: Request) {
  return asManager(request, "promotions:read", async () =>
    ok({ count: await countRecipients() }),
  );
}
