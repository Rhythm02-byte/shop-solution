import "server-only";

import { auth } from "@/server/auth";
import { ok } from "../../utils/http";
import { asManager } from "./api-handlers";

// GET /me: who is using the back office.
export function getSessionHandler(request: Request) {
  return asManager(request, "promotions:read", async () => {
    const session = await auth.api.getSession({ headers: request.headers });
    return ok({
      name: session?.user.name ?? "Marketing Manager",
      roles: ["marketing_manager"],
    });
  });
}
