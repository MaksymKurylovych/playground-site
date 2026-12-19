import type { AccessMode } from "@/lib/types";

export type AccessDecision = "allowed" | "login-required" | "forbidden";

/**
 * UI-level mirror of the SQL function public.can_access_project().
 * Postgres RLS is the real enforcement; this only decides what to render.
 */
export function decideAccess(input: {
  accessMode: AccessMode;
  isSignedIn: boolean;
  isAdmin: boolean;
  isMember: boolean;
}): AccessDecision {
  if (input.isAdmin || input.accessMode === "public") return "allowed";
  if (!input.isSignedIn) return "login-required";
  if (input.accessMode === "auth") return "allowed";
  return input.isMember ? "allowed" : "forbidden";
}

/** Only allow same-site relative redirects (prevents open-redirects via ?next=). */
export function safeNext(next: string | null | undefined, fallback = "/"): string {
  if (!next || !next.startsWith("/") || /[\\\u0000-\u001f\u007f]/.test(next)) return fallback;
  const base = "http://same-origin.invalid";
  let url: URL;
  try {
    url = new URL(next, base);
  } catch {
    return fallback;
  }
  if (url.origin !== base) return fallback;
  return url.pathname + url.search + url.hash;
}
