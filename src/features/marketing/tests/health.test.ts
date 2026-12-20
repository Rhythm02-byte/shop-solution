import { expect, it } from "vitest";
import { marketingHealthHandler } from "../server/actions/get-health";

it("provides the original public health endpoint", async () => {
  const response = marketingHealthHandler();
  expect(response.status).toBe(200);
  expect(await response.json()).toEqual({
    data: { status: "ok", module: "marketing" },
  });
});
