// Node cannot import a TypeScript enum, so the scripts that run on Node read an enum's members from its source.
function sourceEnumMembers(source: string, name: string): Map<string, string> {
	const body = new RegExp(`export enum ${name} \\{([^}]*)\\}`).exec(source)?.[1];
	const members = new Map([...(body ?? "").matchAll(/(\w+)\s*=\s*"([^"]+)"/g)].map((match) => [match[1] ?? "", match[2] ?? ""]));
	if (members.size === 0)
		throw new Error(`Could not read the values of the enum ${name}. Update sourceEnumMembers in build/sourceEnum.ts if its declaration has changed.`);

	return members;
}

export function sourceEnumValues(source: string, name: string): string[] {
	return [...sourceEnumMembers(source, name).values()];
}

export function sourceEnumValue(source: string, name: string, member: string): string {
	const value = sourceEnumMembers(source, name).get(member);
	if (value === undefined)
		throw new Error(`The enum ${name} has no member ${member}.`);

	return value;
}
