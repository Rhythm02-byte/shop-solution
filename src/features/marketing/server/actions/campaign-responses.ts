import "server-only";

import { fail } from "../../utils/http";

export const notFound = () =>
  fail(404, "campaign_not_found", "Campaign not found.");
export const notDraft = () =>
  fail(409, "not_sendable", "Only a draft campaign can be sent.");
export const notEditable = () =>
  fail(409, "not_editable", "Only a draft campaign can be edited.");
export const notSchedulable = () =>
  fail(409, "not_schedulable", "Only a draft campaign can be scheduled.");

export type IdContext = { params: Promise<{ id: string }> };
