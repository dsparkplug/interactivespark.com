// Settings repeated under each name of a group, such as each discovery species, are described once with "*" in place
// of the name.
export function describeSetting(descriptions: Readonly<Record<string, string>>, path: readonly string[]): string | undefined {
	const exact = descriptions[path.join(".")];
	if (exact !== undefined || path.length < 3)
		return exact;

	return descriptions[[...path.slice(0, -2), "*", path[path.length - 1]].join(".")];
}
