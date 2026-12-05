/** "a@x.com, b@y.com" → ["a@x.com", "b@y.com"]; blanks and repeats dropped. */
export function parseEmailList(raw: string | undefined): string[] {
  const seen = new Set<string>();
  for (const part of (raw ?? "").split(",")) {
    const email = part.trim();
    if (email) seen.add(email);
  }
  return [...seen];
}
