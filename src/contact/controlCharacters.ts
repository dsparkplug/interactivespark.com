// Shared by the browser, the Pages Function and the scripts that print messages, so it imports by relative path only.

// C0 and C1 control characters, and DEL, other than newline and tab. A terminal acts on them when they are printed.
const controlCharacters = /(?![\n\t])\p{Cc}/gu;

export function hasControlCharacter(text: string): boolean {
	return text.search(controlCharacters) !== -1;
}

export function escapeControlCharacters(text: string): string {
	return text.replace(controlCharacters, (character) => `\\u${character.charCodeAt(0).toString(16).toUpperCase().padStart(4, "0")}`);
}
