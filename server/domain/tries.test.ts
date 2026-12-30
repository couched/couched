import { expect, it } from "vitest";

import { doorAt, isShared, sameHome } from "./tries.js";

it("knows which requests are worth counting", () => {
  expect(doorAt("POST", "/_agent-native/auth/login")).toBe("login");
  expect(doorAt("GET", "/_agent-native/auth/login")).toBeNull();
  expect(doorAt("POST", "/_agent-native/actions/list-patients")).toBeNull();
});

it("tells a proxy's address from a person's", () => {
  for (const ip of [
    "127.0.0.1",
    "::1",
    "172.18.0.1",
    "::ffff:10.0.0.4",
    "192.168.1.9",
    "fd00::1",
    null,
  ])
    expect(isShared(ip), String(ip)).toBe(true);
  for (const ip of ["81.2.69.142", "172.32.0.1", "2001:db8::1"])
    expect(isShared(ip), ip).toBe(false);
});

it("counts a home's IPv6 network as one address", () => {
  expect(sameHome("2001:db8:1:2:aaaa::1")).toBe(sameHome("2001:0db8:0001:0002:ffff:1:2:3"));
  expect(sameHome("2001:db8::1")).toBe("2001:db8:0:0");
  expect(sameHome("2001:db8:1:3::1")).not.toBe(sameHome("2001:db8:1:2::1"));
  expect(sameHome("::ffff:81.2.69.142")).toBe("81.2.69.142");
});
