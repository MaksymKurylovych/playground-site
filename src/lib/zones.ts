/**
 * Multi-zone playground projects: separate apps (any repo, any framework) served under
 * /playground/<slug> on this domain via rewrites.
 *
 * Configured with one env var, read at build time by next.config.ts:
 *   PLAYGROUND_ZONES="my-game=https://my-game.vercel.app,notes=https://notes.vercel.app"
 *
 * The zone app must serve everything under the same path (e.g. Next.js `basePath: "/playground/my-game"`,
 * Vite `base: "/playground/my-game/"`).
 */

export type Zone = { slug: string; origin: string };

const SLUG = /^[a-z0-9]+(-[a-z0-9]+)*$/;

export function parseZones(raw: string | undefined): Zone[] {
  if (!raw) return [];
  const zones: Zone[] = [];
  const seen = new Set<string>();

  for (const entry of raw.split(",")) {
    const trimmed = entry.trim();
    if (!trimmed) continue;
    const eq = trimmed.indexOf("=");
    const slug = trimmed.slice(0, eq).trim();
    const url = trimmed.slice(eq + 1).trim();

    let origin: string | null = null;
    try {
      const parsed = new URL(url);
      const isLocal = parsed.hostname === "localhost" || parsed.hostname === "127.0.0.1";
      if (parsed.protocol === "https:" || (isLocal && parsed.protocol === "http:")) origin = parsed.origin;
    } catch {}

    if (eq < 1 || !SLUG.test(slug) || !origin || seen.has(slug)) {
      console.warn(`[zones] ignoring invalid PLAYGROUND_ZONES entry: "${trimmed}"`);
      continue;
    }
    seen.add(slug);
    zones.push({ slug, origin });
  }
  return zones;
}

export function zoneRewrites(zones: Zone[]) {
  return zones.flatMap(({ slug, origin }) => [
    { source: `/playground/${slug}`, destination: `${origin}/playground/${slug}` },
    { source: `/playground/${slug}/:path*`, destination: `${origin}/playground/${slug}/:path*` },
  ]);
}

let cached: Set<string> | null = null;

/** Whether /playground/<slug> is served by another deployment (links must then be plain <a>, not <Link>). */
export function isZoneSlug(slug: string) {
  cached ??= new Set(parseZones(process.env.PLAYGROUND_ZONES).map((z) => z.slug));
  return cached.has(slug);
}
