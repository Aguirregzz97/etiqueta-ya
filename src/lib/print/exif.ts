// The clockwise turn a JPEG's EXIF orientation asks for, as browsers apply it
// in the customer's preview (phones save photos sideways plus this tag).
// Only plain turns (1, 3, 6, 8); mirrored orientations count as unturned.
// Pure.

export type Turn = 0 | 90 | 180 | 270;

const TURNS: Record<number, Turn> = { 1: 0, 3: 180, 6: 90, 8: 270 };

export function jpegRotation(bytes: Uint8Array): Turn {
  try {
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    if (view.getUint16(0) !== 0xffd8) return 0;
    let offset = 2;
    while (offset + 4 <= view.byteLength) {
      const marker = view.getUint16(offset);
      const size = view.getUint16(offset + 2);
      // SOS: image data starts, no more metadata.
      if (marker === 0xffda) return 0;
      if (marker === 0xffe1 && view.getUint32(offset + 4) === 0x45786966) {
        const tiff = offset + 10;
        const little = view.getUint16(tiff) === 0x4949;
        const u16 = (at: number) => view.getUint16(at, little);
        const u32 = (at: number) => view.getUint32(at, little);
        const ifd = tiff + u32(tiff + 4);
        const entries = u16(ifd);
        for (let i = 0; i < entries; i++) {
          const entry = ifd + 2 + i * 12;
          if (u16(entry) === 0x0112) return TURNS[u16(entry + 8)] ?? 0;
        }
        return 0;
      }
      offset += 2 + size;
    }
  } catch {
    // Truncated or odd files: treat as unturned.
  }
  return 0;
}
