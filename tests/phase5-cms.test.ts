import test from "node:test";
import assert from "node:assert/strict";
import {
  parseFeaturedServiceIds,
  pickFeaturedServices,
} from "../lib/featured-services";
import { settingValue } from "../lib/clinic-settings";

const A = "11111111-1111-4111-8111-111111111111";
const B = "22222222-2222-4222-8222-222222222222";
const C = "33333333-3333-4333-8333-333333333333";

test("featured services keep the admin's order and fall back safely", () => {
  const services = [{ id: A }, { id: B }, { id: C }];
  assert.deepEqual(pickFeaturedServices(services, [C, A]).map((s) => s.id), [C, A]);
  assert.deepEqual(
    pickFeaturedServices(services, ["99999999-9999-4999-8999-999999999999"], 2).map((s) => s.id),
    [A, B],
    "hidden/removed ids fall back to the first services",
  );
  assert.deepEqual(pickFeaturedServices(services, []).length, 3);
});

test("featured ids: up to 12 unique UUIDs; bad stored values read as empty", () => {
  assert.deepEqual(parseFeaturedServiceIds(JSON.stringify([A, A, B])), [A, B]);
  assert.deepEqual(parseFeaturedServiceIds("not json"), []);
  assert.deepEqual(parseFeaturedServiceIds(JSON.stringify(["x"])), []);
  assert.throws(() => parseFeaturedServiceIds("nope", true));
  assert.throws(() =>
    parseFeaturedServiceIds(JSON.stringify(Array.from({ length: 13 }, () => A)), true),
  );
});

test("admin settings validate hero text and featured services", () => {
  assert.equal(settingValue("featuredServiceIds", JSON.stringify([B, A])), JSON.stringify([B, A]));
  assert.equal(settingValue("featuredServiceIds", ""), "[]", "empty is stored as an empty list");
  assert.throws(() => settingValue("featuredServiceIds", "[1,2]"));
  assert.equal(settingValue("heroTitle", "  Сайн байна уу  "), "Сайн байна уу");
  assert.throws(() => settingValue("heroTitle", "x".repeat(161)));
  assert.throws(() => settingValue("heroSubtitle", "x".repeat(601)));
});
