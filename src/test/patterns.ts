// Track titles hold characters such as parentheses, so they are escaped before they go into a pattern.
export function escapeRegExp(text: string): string {
	return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

// Matches text that holds each part in order, with anything between them.
export function partsInOrder(...parts: string[]): RegExp {
	return new RegExp(parts.map(escapeRegExp).join(".*"));
}
