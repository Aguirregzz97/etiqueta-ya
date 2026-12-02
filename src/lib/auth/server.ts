import "server-only";
import { headers } from "next/headers";
import { getDb } from "@/lib/db";
import * as schema from "@/lib/db/schema";
import { createAuth, type Auth } from "./options";

let auth: Auth | undefined;

/** The Better Auth instance, created on first use (builds need no secrets). */
export function getAuth(): Auth {
  auth ??= createAuth(getDb(), schema);
  return auth;
}

export type Session = Auth["$Infer"]["Session"];

/**
 * The signed-in user's session for this request, or null. A session that
 * can't be loaded (database down, missing config) counts as signed out.
 */
export async function getSession(): Promise<Session | null> {
  try {
    return await getAuth().api.getSession({ headers: await headers() });
  } catch (error) {
    console.error("auth: could not load the session", error);
    return null;
  }
}
