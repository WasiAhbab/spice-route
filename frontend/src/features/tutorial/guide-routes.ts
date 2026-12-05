export function guidePage(path: string) {
  if (path.startsWith("/feedback/order/")) return "/feedback/order/*";
  if (/^\/feedback\/[^/]+\/preview$/.test(path)) return "/feedback/*/preview";
  if (path.startsWith("/feedback/")) return "/feedback/*";
  if (path.startsWith("/menu/")) return "/menu/*";
  if (path.startsWith("/order/")) return "/order/*";
  return path;
}
