import { ok } from "../../utils/http";

export function marketingHealthHandler() {
  return ok({ status: "ok", module: "marketing" });
}
