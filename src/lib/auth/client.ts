import { createAuthClient } from "better-auth/react";

// Same-origin: the handler lives at /api/auth on this site.
export const { signIn, signOut, useSession } = createAuthClient();
