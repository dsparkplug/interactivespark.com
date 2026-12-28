import { describe, expect, it } from "vitest";
import { LoadingWork } from "./LoadingWork";

describe("LoadingWork", () => {
	it("reports nothing pending when no work has been added", () => {
		const work = new LoadingWork();

		expect(work.pending).toBe(0);
	});

	it("adds up what every source currently reports", () => {
		const work = new LoadingWork();
		let models = 3;
		work.add(() => models);
		work.add(() => 1);

		models = 1;

		expect(work.pending).toBe(2);
	});

	it("stops counting a source once it is removed", () => {
		const work = new LoadingWork();
		const remove = work.add(() => 4);
		work.add(() => 1);

		remove();

		expect(work.pending).toBe(1);
	});
});
