// Pages and files anyone may open without logging in.
// Everything else needs a login (see src/proxy.ts).
const PUBLIC_EXACT = new Set(["/login", "/manifest.webmanifest", "/sw.js", "/logo.png"]);
const PUBLIC_PREFIXES = ["/icons/"];

export function isPublicPath(pathname: string): boolean {
  return PUBLIC_EXACT.has(pathname) || PUBLIC_PREFIXES.some((prefix) => pathname.startsWith(prefix));
}
