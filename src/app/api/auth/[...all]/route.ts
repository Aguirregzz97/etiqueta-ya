import { toNextJsHandler } from "better-auth/next-js";
import { getAuth } from "@/lib/auth/server";

// A function, not the instance, so the auth (and DB) is created per request
// on first use rather than at build time.
export const { GET, POST } = toNextJsHandler((request) =>
  getAuth().handler(request),
);
