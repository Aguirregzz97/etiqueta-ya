// Sign-in outcomes travel back to the page as ?auth=<notice>; <AuthNotice>
// shows the message and strips the param.

export type AuthNotice = "error" | "required";
export const AUTH_NOTICE_PARAM = "auth";
const NOTICES: readonly AuthNotice[] = ["error", "required"];

// Any base works: only the path, query and hash are kept.
const BASE = "http://x";

function relative(url: URL): string {
  return `${url.pathname}${url.search}${url.hash}`;
}

export function withAuthNotice(href: string, notice: AuthNotice): string {
  const url = new URL(href, BASE);
  url.searchParams.set(AUTH_NOTICE_PARAM, notice);
  return relative(url);
}

export function readAuthNotice(search: string): AuthNotice | null {
  const value = new URLSearchParams(search).get(AUTH_NOTICE_PARAM);
  return NOTICES.find((notice) => notice === value) ?? null;
}

export function withoutAuthNotice(href: string): string {
  const url = new URL(href, BASE);
  url.searchParams.delete(AUTH_NOTICE_PARAM);
  return relative(url);
}
