import "server-only";

import { fail } from "../../utils/http";

export const notFound = () =>
  fail(404, "campaign_not_found", "Campaign not found.");
export const notDraft = () =>
  fail(409, "campaign_not_draft", "Only a draft campaign can do this.");

export type IdContext = { params: Promise<{ id: string }> };
