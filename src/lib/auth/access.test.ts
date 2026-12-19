import { test } from "node:test";
import assert from "node:assert/strict";
import { safeNext } from "./access.ts";

test("safeNext keeps same-site paths", () => {
  assert.equal(safeNext("/playground/todo?x=1#a"), "/playground/todo?x=1#a");
  assert.equal(safeNext(null), "/");
});

test("safeNext rejects external redirects", () => {
  for (const evil of ["//evil.example", "/\\evil.example", "/\t/evil.example", "/\n/evil.example", "https://evil.example", "evil"]) {
    assert.equal(safeNext(evil, "/fallback"), "/fallback", JSON.stringify(evil));
  }
});
