// What page addresses analytics may see. Pure. Query strings can carry
// secrets (the "Ver mi pedido" link's `?t=` token opens an order anywhere)
// and are never needed for traffic numbers; order ids identify customers;
// staff pages aren't customer traffic.

/** The address to report, or null to report nothing. */
export function analyticsUrl(url: string): string | null {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return null;
  }
  const path = parsed.pathname;
  if (path === "/admin" || path.startsWith("/admin/")) return null;
  // /pedido/<id> → /pedido: how many open their order, not which order.
  const clean = path.startsWith("/pedido/") ? "/pedido" : path;
  return `${parsed.origin}${clean}`;
}
