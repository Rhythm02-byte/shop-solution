import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("../server/session", () => ({
  checkMarketingManager: vi.fn(async () => ({ ok: true })),
}));
const createPromotion = vi.hoisted(() => vi.fn());
vi.mock("../server/services/promotion-service", () => ({
  createPromotion,
  deactivatePromotion: vi.fn(),
  listPromotions: vi.fn(),
  listPublicActivePromotions: vi.fn(),
  updatePromotion: vi.fn(),
  PromotionNotFoundError: class extends Error {},
}));
vi.mock("../server/services/validate-service", () => ({
  validateDiscount: vi.fn(),
}));

import { marketingMcpHandler } from "../server/mcp/handler";

async function rpc(method: string, params: Record<string, unknown> = {}) {
  const response = await marketingMcpHandler(
    new Request("http://localhost/api/mcp/marketing", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        accept: "application/json, text/event-stream",
      },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
    }),
  );
  const text = await response.text();
  const data = text.split("\n").find((line) => line.startsWith("data:"));
  return JSON.parse(data ? data.slice(5) : text);
}

const toolNames = async () =>
  (await rpc("tools/list")).result.tools
    .map((tool: { name: string }) => tool.name)
    .sort();

const newPromotion = {
  name: "create_promotion",
  arguments: {
    name: "M1",
    description: "10 % off M1",
    type: "percent",
    value: 10,
  },
};

afterEach(() => {
  vi.unstubAllEnvs();
  createPromotion.mockReset();
});

describe("Marketing MCP read-only mode", () => {
  it("offers all six tools by default", async () => {
    vi.stubEnv("MARKETING_MCP_READ_ONLY", "false");
    expect(await toolNames()).toHaveLength(6);
  });

  it.each(["true", "1", "TRUE"])(
    "offers only the reading tools when set to %s",
    async (value) => {
      vi.stubEnv("MARKETING_MCP_READ_ONLY", value);
      expect(await toolNames()).toEqual([
        "check_cart_discount",
        "list_active_promotions",
        "list_promotions",
      ]);
    },
  );

  it("refuses a writing tool that is called by name anyway", async () => {
    vi.stubEnv("MARKETING_MCP_READ_ONLY", "true");
    const answer = await rpc("tools/call", newPromotion);
    expect(answer.error ?? answer.result.isError).toBeTruthy();
    expect(createPromotion).not.toHaveBeenCalled();
  });

  it("still lets the writing tool run when read-only mode is off", async () => {
    vi.stubEnv("MARKETING_MCP_READ_ONLY", "false");
    createPromotion.mockResolvedValue({ promotionId: "p1" });
    await rpc("tools/call", newPromotion);
    expect(createPromotion).toHaveBeenCalledOnce();
  });
});
