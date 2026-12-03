import test from "node:test";
import assert from "node:assert/strict";
import { cloudinaryUrl } from "../lib/cloudinary-url";
import { imageFormat, MAX_IMAGE_BYTES, IMAGE_PURPOSES } from "../lib/cloudinary";

const SRC = "https://res.cloudinary.com/demo/image/upload/v17/bb-dental/doctors/a.webp";

test("display URLs get f_auto,q_auto and a resize", () => {
  assert.equal(
    cloudinaryUrl(SRC, { width: 96, height: 96 }),
    "https://res.cloudinary.com/demo/image/upload/f_auto,q_auto,c_fill,w_96,h_96/v17/bb-dental/doctors/a.webp",
  );
  assert.equal(
    cloudinaryUrl(SRC, { width: 1400, crop: "limit" }),
    "https://res.cloudinary.com/demo/image/upload/f_auto,q_auto,c_limit,w_1400/v17/bb-dental/doctors/a.webp",
  );
  assert.equal(
    cloudinaryUrl(SRC),
    "https://res.cloudinary.com/demo/image/upload/f_auto,q_auto/v17/bb-dental/doctors/a.webp",
  );
});

test("local fallbacks, empty values and transformed URLs are left alone", () => {
  assert.equal(cloudinaryUrl("/images/default-logo.png", { width: 64 }), "/images/default-logo.png");
  assert.equal(cloudinaryUrl(""), "");
  assert.equal(cloudinaryUrl(undefined), "");
  const once = cloudinaryUrl(SRC, { width: 64 });
  assert.equal(cloudinaryUrl(once, { width: 128 }), once, "no stacking");
  assert.equal(cloudinaryUrl("https://example.com/image/upload/x.png", { width: 10 }), "https://example.com/image/upload/x.png");
});

test("uploads accept only JPG, PNG and WEBP up to 5 MB", () => {
  assert.equal(MAX_IMAGE_BYTES, 5 * 1024 * 1024);
  const pad = (head: number[]) => new Uint8Array([...head, ...new Array(16).fill(0)]);
  assert.equal(imageFormat(pad([0xff, 0xd8, 0xff])), "jpg");
  assert.equal(imageFormat(pad([137, 80, 78, 71, 13, 10, 26, 10])), "png");
  const webp = new Uint8Array(20);
  webp.set([82, 73, 70, 70], 0);
  webp.set([87, 69, 66, 80], 8);
  assert.equal(imageFormat(webp), "webp");
  assert.throws(() => imageFormat(pad([0x47, 0x49, 0x46, 0x38])), /JPG, PNG, WEBP/);
  assert.throws(() => imageFormat(new Uint8Array(4)));
  assert.deepEqual([...IMAGE_PURPOSES].sort(), ["doctors", "hero", "logo", "services"]);
});
