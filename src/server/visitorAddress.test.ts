import { describe, expect, it } from "vitest";
import { visitorNetwork } from "./visitorAddress";

describe("visitorNetwork", () => {
  it.each([
    ["203.0.113.7", "203.0.113.7"],
    [" 203.0.113.7 ", "203.0.113.7"],
  ])("keeps the IPv4 address %j", (raw, expected) => {
    expect(visitorNetwork(raw)).toBe(expected);
  });

  it.each([
    ["2001:0db8:0001:0002:0003:0004:0005:0006", "2001:db8:1:2::/64"],
    ["2001:DB8:1:2:ffff::9", "2001:db8:1:2::/64"],
    ["2001:db8:1:2::", "2001:db8:1:2::/64"],
    ["2001:db8::1", "2001:db8:0:0::/64"],
    ["2001:db8:1:2:3:4:192.0.2.1", "2001:db8:1:2::/64"],
    ["1::4:5:6:7:192.0.2.1", "1:0:4:5::/64"],
    ["::1", "0:0:0:0::/64"],
  ])("reduces %s to its /64", (raw, expected) => {
    expect(visitorNetwork(raw)).toBe(expected);
  });

  it.each(["::ffff:203.0.113.7", "::FFFF:cb00:7107", "0:0:0:0:0:ffff:cb00:7107", "0000:0000:0000:0000:0000:ffff:203.0.113.7"])(
    "unwraps %s to IPv4",
    (raw) => {
      expect(visitorNetwork(raw)).toBe("203.0.113.7");
    },
  );

  it.each([null, "", "unknown", "203.0.113", "203.0.113.256", "203.0.113.7, 198.51.100.9", "2001:db8::1::2", "12345::1", "[2001:db8::1]", "fe80::1%eth0"])(
    "has no network for %j",
    (raw) => {
      expect(visitorNetwork(raw)).toBeNull();
    },
  );
});
