import { describe, expect, it } from "vitest";
import { escapeControlCharacters, hasControlCharacter } from "./controlCharacters";

describe("hasControlCharacter", () => {
	it.each([
		{ case: "escape", text: "a\u001B[2Jb" },
		{ case: "bell", text: "a\u0007b" },
		{ case: "carriage return", text: "a\rb" },
		{ case: "delete", text: "a\u007Fb" },
		{ case: "a C1 control", text: "a\u009Db" },
	])("finds $case", ({ text }) => {
		expect(hasControlCharacter(text)).toBe(true);
	});

	it("allows newlines, tabs and ordinary text", () => {
		expect(hasControlCharacter("Line one\n\tLine two, with é and 🦘")).toBe(false);
	});

	it("gives the same answer when asked twice", () => {
		expect([hasControlCharacter("a\u0007b"), hasControlCharacter("a\u0007b")]).toEqual([true, true]);
	});
});

describe("escapeControlCharacters", () => {
	it("writes each control character as a visible escape and keeps newlines and tabs", () => {
		expect(escapeControlCharacters("\u001B]52;c;aGk=\u0007\nnext\tline")).toBe("\\u001B]52;c;aGk=\\u0007\nnext\tline");
	});
});
