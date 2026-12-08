import "server-only";

import { z } from "zod";
import {
  createSupportTicketSchema,
  supportExternalIdSchema,
  supportMessageSchema,
} from "../../schemas/support.schema";
import {
  addCustomerNote,
  createSupportReply,
  createSupportTicket,
  getCrmCustomer,
  getSupportTicket,
  listCustomerHistory,
  listCustomerNotes,
  listCustomerTickets,
  listSupportReplies,
  searchCrmCustomers,
} from "../support.service";
import { supportFailure } from "../support.http";

type ToolResult = {
  content: { type: "text"; text: string }[];
  isError?: boolean;
};

function defineTool<Schema extends z.ZodType>(
  schema: Schema,
  description: string,
  readOnly: boolean,
  run: (input: z.output<Schema>) => Promise<unknown>,
) {
  return {
    schema,
    description,
    readOnly,
    async run(input: unknown): Promise<ToolResult> {
      try {
        const data = await run(schema.parse(input));
        return { content: [{ type: "text", text: JSON.stringify({ data }) }] };
      } catch (error) {
        const { status, ...failure } = supportFailure(error);
        return {
          content: [
            {
              type: "text",
              text: JSON.stringify({ error: { ...failure, status } }),
            },
          ],
          isError: true,
        };
      }
    },
  };
}

const paginationFields = {
  limit: z.number().int().min(1).max(100).optional(),
  offset: z.number().int().min(0).max(2147483647).optional(),
};
function pagination(input: { limit?: number; offset?: number }) {
  return {
    ...(input.limit === undefined ? {} : { limit: String(input.limit) }),
    ...(input.offset === undefined ? {} : { offset: String(input.offset) }),
  };
}
const customerQuery = z.strictObject({
  customerId: supportExternalIdSchema,
  ...paginationFields,
});
const ticketQuery = z.strictObject({ ticketId: z.uuid(), ...paginationFields });

// Each HTTP request receives its own tools and header snapshot. Model arguments
// never carry the actor, session or grant; the services authorize every call.
export function createCrmTools(headers: Headers) {
  const requestHeaders = new Headers(headers);
  return {
    search_customers: defineTool(
      z.strictObject({
        q: z.string().trim().min(1).max(200),
        ...paginationFields,
      }),
      "Find existing canonical customers by name or ID. Staff customers:read permission required. Read-only; never creates customers.",
      true,
      ({ q, ...query }) =>
        searchCrmCustomers(requestHeaders, { q, ...pagination(query) }),
    ),
    get_customer: defineTool(
      z.strictObject({ customerId: supportExternalIdSchema }),
      "Read a canonical customer profile. Requires the customer's own binding or staff customers:read permission.",
      true,
      ({ customerId }) => getCrmCustomer(requestHeaders, customerId),
    ),
    list_tickets: defineTool(
      customerQuery,
      "List a customer's questions and reports, oldest first. Own bound customer or staff tickets:read permission only.",
      true,
      ({ customerId, ...query }) =>
        listCustomerTickets(requestHeaders, customerId, pagination(query)),
    ),
    get_ticket: defineTool(
      z.strictObject({ ticketId: z.uuid() }),
      "Read an existing ticket by its returned UUID. Own bound customer or staff tickets:read permission only.",
      true,
      ({ ticketId }) => getSupportTicket(requestHeaders, ticketId),
    ),
    create_ticket: defineTool(
      z.strictObject({
        customerId: supportExternalIdSchema,
        ticket: createSupportTicketSchema,
      }),
      "Save a question linked to a verified order or a failed-purchase report with the supplied attempt reference. CRM currently records failed-purchase references without verifying them. ticket is {kind:'order_question',orderId,body} or {kind:'failed_purchase',attemptId,body}. Never invent references or retry an uncertain write; read existing tickets first.",
      false,
      ({ customerId, ticket }) =>
        createSupportTicket(requestHeaders, customerId, ticket),
    ),
    list_replies: defineTool(
      ticketQuery,
      "List customer-visible staff replies to an accessible ticket, oldest first. Own bound customer or staff tickets:read permission only.",
      true,
      ({ ticketId, ...query }) =>
        listSupportReplies(requestHeaders, ticketId, pagination(query)),
    ),
    create_reply: defineTool(
      z.strictObject({ ticketId: z.uuid(), body: supportMessageSchema }),
      "Save a customer-visible staff reply to an existing ticket. Requires live tickets:reply permission. Author comes only from the native session. Never retry an uncertain write without reading replies first.",
      false,
      ({ ticketId, body }) =>
        createSupportReply(requestHeaders, ticketId, { body }),
    ),
    get_customer_history: defineTool(
      customerQuery,
      "Read chronological sale, shipment, question and staff-reply history for an accessible customer. Internal notes are excluded. Owner dependency failures remain errors.",
      true,
      ({ customerId, ...query }) =>
        listCustomerHistory(requestHeaders, customerId, pagination(query)),
    ),
    list_customer_notes: defineTool(
      customerQuery,
      "Read internal customer notes. Staff customers:read permission required; these notes are not customer-visible support replies.",
      true,
      ({ customerId, ...query }) =>
        listCustomerNotes(requestHeaders, customerId, pagination(query)),
    ),
    add_customer_note: defineTool(
      z.strictObject({
        customerId: supportExternalIdSchema,
        body: supportMessageSchema,
      }),
      "Save an internal customer note. Staff customer_notes:write permission required. Author comes from the native session. Does not send email or reply to the customer.",
      false,
      ({ customerId, body }) =>
        addCustomerNote(requestHeaders, customerId, { body }),
    ),
  };
}
