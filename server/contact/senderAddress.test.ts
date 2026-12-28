import { describe, expect, it } from "vitest";
import { senderAddress } from "./senderAddress";

describe("senderAddress", () => {
	it("keeps a whole IPv4 address, so neighbours on one network are counted apart", () => {
		expect([senderAddress("203.0.113.7"), senderAddress("203.0.113.8")]).toEqual(["203.0.113.7", "203.0.113.8"]);
	});

	it.each([
		{ case: "a full address", address: "2001:0db8:1234:5678:9abc:def0:1234:5678" },
		{ case: "a compressed address", address: "2001:db8:1234:5678::1" },
		{ case: "a compressed address in capitals", address: "2001:DB8:1234:5678:FFFF::15" },
	])("keys $case on its /64 prefix", ({ address }) => {
		expect(senderAddress(address)).toBe("2001:db8:1234:5678::/64");
	});

	it("fills in groups compressed inside the prefix", () => {
		expect(senderAddress("2001:db8::1")).toBe("2001:db8:0:0::/64");
	});

	it.each([
		{ case: "an IPv4-mapped address", address: "::ffff:192.0.2.1" },
		{ case: "an address with two compressions", address: "2001::1::2" },
		{ case: "an address with too few groups", address: "2001:db8:1234" },
		{ case: "an address with a group that is not hex", address: "2001:db8:xyz:5678::1" },
	])("keeps $case as it is", ({ address }) => {
		expect(senderAddress(address)).toBe(address);
	});
});
