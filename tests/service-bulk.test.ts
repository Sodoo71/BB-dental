import { test } from "node:test";
import assert from "node:assert/strict";
import { groupServiceBulkItems } from "../lib/service-bulk";

test("79 services with the same duration become one update", () => {
  const items = Array.from({ length: 79 }, (_, i) => ({ id: `s${i}`, duration: 45 }));
  const groups = groupServiceBulkItems(items);
  assert.equal(groups.length, 1);
  assert.equal(groups[0].ids.length, 79);
  assert.equal(groups[0].duration, 45);
  assert.equal(groups[0].active, undefined);
});

test("different changes stay separate; later edit of the same service wins", () => {
  const groups = groupServiceBulkItems([
    { id: "a", duration: 30 },
    { id: "b", duration: 60 },
    { id: "c", active: false },
    { id: "a", duration: 60 },
    { id: "b", active: false },
  ]);
  const byKey = Object.fromEntries(groups.map((g) => [`${g.duration}|${g.active}`, g.ids.sort()]));
  assert.deepEqual(byKey, {
    "60|undefined": ["a"],
    "60|false": ["b"],
    "undefined|false": ["c"],
  });
});
