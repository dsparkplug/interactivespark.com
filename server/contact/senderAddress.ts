const hexGroup = /^[0-9a-f]{1,4}$/;
const prefixGroups = 4;
const allGroups = 8;

// The first four groups of an IPv6 address, written out in full, or null when it is malformed.
function ipv6Prefix(address: string): string[] | null {
	const halves = address.toLowerCase().split("::");
	if (halves.length > 2)
		return null;

	const groups = (text: string | undefined): string[] => text ? text.split(":") : [];
	const head = groups(halves[0]);
	const tail = groups(halves[1]);
	const missing = allGroups - head.length - tail.length;
	if (halves.length === 1 ? missing !== 0 : missing < 1)
		return null;

	const prefix = [...head, ...Array<string>(missing).fill("0"), ...tail].slice(0, prefixGroups);
	if (!prefix.every((group) => hexGroup.test(group)))
		return null;
	return prefix.map((group) => Number.parseInt(group, 16).toString(16));
}

// An IPv6 host normally holds a whole /64 and can change the rest of its address freely, so its limit covers the /64.
// An IPv4 address, one with an IPv4 address inside it, or a malformed one is counted as it is.
export function senderAddress(address: string): string {
	if (!address.includes(":") || address.includes("."))
		return address;

	const prefix = ipv6Prefix(address);
	return prefix === null ? address : `${prefix.join(":")}::/64`;
}
