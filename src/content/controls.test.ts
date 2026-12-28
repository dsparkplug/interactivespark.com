import { describe, expect, it } from "vitest";
import { InputMethod } from "@/types/InputMethod";
import { controls, controlsDescription, controlsNote } from "./controls";

describe("controlsDescription", () => {
	it("tells screen-reader users how to play a tune a gramophone offers", () => {
		expect(controlsDescription).toContain(controlsNote);
	});

	it("gives every keyboard control", () => {
		for (const { how } of controls[InputMethod.Keyboard])
			expect(controlsDescription).toContain(how);
	});

	it("leaves the mouse and touch controls to the guide", () => {
		for (const { how } of [...controls[InputMethod.Mouse], ...controls[InputMethod.Touch]])
			expect(controlsDescription).not.toContain(how);
	});
});
