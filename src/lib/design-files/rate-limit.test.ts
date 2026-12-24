import { describe, expect, it } from "vitest";
import { UPLOAD_LIMITS, clientIp, uploadLimited } from "./rate-limit";

const MB = 1024 * 1024;

describe("uploadLimited", () => {
  it("allows normal use", () => {
    expect(
      uploadLimited(
        { ownerFiles: 3, ip: { files: 5, bytes: 40 * MB } },
        10 * MB,
      ),
    ).toBe(false);
  });

  it("stops one browser or account after its hourly files", () => {
    expect(
      uploadLimited({ ownerFiles: UPLOAD_LIMITS.perOwner, ip: null }, 1),
    ).toBe(true);
    expect(
      uploadLimited({ ownerFiles: UPLOAD_LIMITS.perOwner - 1, ip: null }, 1),
    ).toBe(false);
  });

  it("stops one address, by files or by size, even with new cookies", () => {
    expect(
      uploadLimited(
        { ownerFiles: 0, ip: { files: UPLOAD_LIMITS.perIp, bytes: 0 } },
        1,
      ),
    ).toBe(true);
    expect(
      uploadLimited(
        {
          ownerFiles: 0,
          ip: { files: 1, bytes: UPLOAD_LIMITS.perIpBytes - 10 * MB },
        },
        20 * MB,
      ),
    ).toBe(true);
  });

  it("without a known address only the owner limit applies", () => {
    expect(uploadLimited({ ownerFiles: 0, ip: null }, 50 * MB)).toBe(false);
  });
});

describe("clientIp", () => {
  const h = (values: Record<string, string>) => ({
    get: (name: string) => values[name] ?? null,
  });

  it("reads the platform's headers", () => {
    expect(clientIp(h({ "x-real-ip": "203.0.113.7" }))).toBe("203.0.113.7");
    expect(clientIp(h({ "x-forwarded-for": "203.0.113.7, 10.0.0.1" }))).toBe(
      "203.0.113.7",
    );
    expect(clientIp(h({}))).toBeNull();
  });

  it("ignores local and private addresses (development, tests)", () => {
    for (const ip of [
      "::1",
      "127.0.0.1",
      "::ffff:127.0.0.1",
      "10.1.2.3",
      "172.20.0.5",
      "192.168.1.10",
      "fd00::1",
    ])
      expect(clientIp(h({ "x-forwarded-for": ip })), ip).toBeNull();
    expect(clientIp(h({ "x-real-ip": "2806:2f0::1" }))).toBe("2806:2f0::1");
    expect(clientIp(h({ "x-real-ip": "172.32.0.1" }))).toBe("172.32.0.1");
  });
});
