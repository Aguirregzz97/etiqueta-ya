// What the admin search box means. Pure.

export type OrderSearch =
  { kind: "number"; number: number } | { kind: "text"; pattern: string } | null;

export function parseOrderSearch(q: string | undefined): OrderSearch {
  const trimmed = q?.trim().slice(0, 100) ?? "";
  if (!trimmed) return null;
  const match = /^(?:ey-?)?(\d{1,9})$/i.exec(trimmed);
  if (match) return { kind: "number", number: Number(match[1]) };
  const escaped = trimmed.replace(/[\\%_]/g, (c) => `\\${c}`);
  return { kind: "text", pattern: `%${escaped}%` };
}
