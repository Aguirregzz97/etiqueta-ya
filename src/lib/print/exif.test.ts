import { describe, expect, it } from "vitest";
import { jpegRotation } from "./exif";

/** A minimal JPEG start: SOI + an APP1 Exif block with one Orientation tag. */
function jpegWithOrientation(value: number, littleEndian = false): Uint8Array {
  const u16 = (n: number) =>
    littleEndian ? [n & 0xff, n >> 8] : [n >> 8, n & 0xff];
  const u32 = (n: number) =>
    littleEndian
      ? [n & 0xff, (n >> 8) & 0xff, (n >> 16) & 0xff, n >>> 24]
      : [n >>> 24, (n >> 16) & 0xff, (n >> 8) & 0xff, n & 0xff];
  const tiff = [
    ...(littleEndian ? [0x49, 0x49] : [0x4d, 0x4d]),
    ...u16(42),
    ...u32(8),
    ...u16(1), // one entry
    ...u16(0x0112),
    ...u16(3), // SHORT
    ...u32(1),
    ...u16(value),
    0,
    0,
    ...u32(0),
  ];
  const payload = [0x45, 0x78, 0x69, 0x66, 0, 0, ...tiff];
  const len = payload.length + 2;
  return new Uint8Array([
    0xff,
    0xd8,
    0xff,
    0xe1,
    len >> 8,
    len & 0xff,
    ...payload,
    0xff,
    0xd9,
  ]);
}

describe("jpegRotation", () => {
  it("reads the clockwise turn the photo needs", () => {
    expect(jpegRotation(jpegWithOrientation(1))).toBe(0);
    expect(jpegRotation(jpegWithOrientation(3))).toBe(180);
    expect(jpegRotation(jpegWithOrientation(6))).toBe(90);
    expect(jpegRotation(jpegWithOrientation(8))).toBe(270);
    expect(jpegRotation(jpegWithOrientation(6, true))).toBe(90);
  });
  it("is 0 without EXIF or for anything else", () => {
    expect(jpegRotation(new Uint8Array([0xff, 0xd8, 0xff, 0xd9]))).toBe(0);
    expect(jpegRotation(new Uint8Array([1, 2, 3]))).toBe(0);
  });
});
