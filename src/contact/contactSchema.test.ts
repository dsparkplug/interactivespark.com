import { describe, expect, it } from "vitest";
import { contactLimits } from "./contactLimits";
import { contactFieldsSchema, linkCount } from "./contactSchema";

const fields = { message: "Hello from the forest.", replyTo: "", website: "" };

describe("contactFieldsSchema", () => {
	it("trims the message and the reply address", () => {
		const result = contactFieldsSchema.parse({ ...fields, message: "  Hello from the forest.  ", replyTo: " me@example.com " });

		expect(result).toEqual({ ...fields, replyTo: "me@example.com" });
	});

	it("counts only the characters left after trimming towards the minimum length", () => {
		expect(contactFieldsSchema.safeParse({ ...fields, message: "   Hi there   " }).success).toBe(false);
	});

	it("accepts the most links allowed and refuses one more", () => {
		const links = (count: number): string => Array.from({ length: count }, (_, index) => `https://site${index}.example`).join(" ");

		expect(contactFieldsSchema.safeParse({ ...fields, message: links(contactLimits.maxLinks) }).success).toBe(true);
		expect(contactFieldsSchema.safeParse({ ...fields, message: links(contactLimits.maxLinks + 1) }).success).toBe(false);
	});

	it("refuses a message with a terminal control character but keeps its newlines and tabs", () => {
		const lines = "Hello from the forest.\n\tI found a wombat.";

		expect(contactFieldsSchema.safeParse({ ...fields, message: lines }).success).toBe(true);
		expect(contactFieldsSchema.safeParse({ ...fields, message: `${lines}\u001B]52;c;aGk=\u0007` }).success).toBe(false);
	});

	it("accepts the most links allowed when each starts with https://www.", () => {
		const message = "See https://www.a.example and https://www.b.example for details.";

		expect(contactFieldsSchema.safeParse({ ...fields, message }).success).toBe(true);
	});

	it("refuses too many links joined by commas", () => {
		const message = "See https://a.example,https://b.example,https://c.example for details.";

		expect(contactFieldsSchema.safeParse({ ...fields, message }).success).toBe(false);
	});
});

describe("linkCount", () => {
	it("counts addresses with and without a scheme, in any case", () => {
		expect(linkCount("HTTPS://a.example then www.b.example and http://c.example")).toBe(3);
	});

	it("counts an address with both a scheme and www once", () => {
		expect(linkCount("See https://www.a.example and http://www.b.example for details.")).toBe(2);
	});

	it("counts each of several links joined by commas", () => {
		expect(linkCount("https://a.example,https://www.b.example,www.c.example,http://d.example")).toBe(4);
	});

	it("counts each of several links joined by slashes", () => {
		expect(linkCount("https://a.example/https://b.example/www.c.example")).toBe(3);
	});

	it("does not count www inside a longer word", () => {
		expect(linkCount("Awww. What a lovely forest.")).toBe(0);
	});
});
