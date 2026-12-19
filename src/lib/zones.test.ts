import { test } from "node:test";
import assert from "node:assert/strict";
import { parseZones, zoneRewrites } from "./zones.ts";

test("parseZones reads slug=origin pairs and normalizes to the origin", () => {
  assert.deepEqual(parseZones(" my-game=https://my-game.vercel.app/some/path , notes=http://localhost:3001 "), [
    { slug: "my-game", origin: "https://my-game.vercel.app" },
    { slug: "notes", origin: "http://localhost:3001" },
  ]);
  assert.deepEqual(parseZones(undefined), []);
});

test("parseZones skips invalid, insecure and duplicate entries", () => {
  const zones = parseZones(
    "Bad Slug=https://a.dev,x=http://insecure.dev,y=not-a-url,=https://b.dev,ok=https://c.dev,ok=https://d.dev",
  );
  assert.deepEqual(zones, [{ slug: "ok", origin: "https://c.dev" }]);
});

test("zoneRewrites maps the zone root and every sub-path", () => {
  assert.deepEqual(zoneRewrites([{ slug: "g", origin: "https://g.dev" }]), [
    { source: "/playground/g", destination: "https://g.dev/playground/g" },
    { source: "/playground/g/:path*", destination: "https://g.dev/playground/g/:path*" },
  ]);
});
