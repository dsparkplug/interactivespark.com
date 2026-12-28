import { describe, expect, it } from "vitest";
import { RingBuffer } from "./RingBuffer";

describe("RingBuffer", () => {
	it("returns items oldest first", () => {
		const buffer = new RingBuffer(3, () => ({ value: 0 }));

		for (const value of [1, 2])
			buffer.push().value = value;

		expect([buffer.get(0).value, buffer.get(1).value]).toEqual([1, 2]);
	});

	it("overwrites the oldest slot when full, reusing the same objects", () => {
		const buffer = new RingBuffer(3, () => ({ value: 0 }));
		const first = buffer.push();
		first.value = 1;
		buffer.push().value = 2;
		buffer.push().value = 3;

		const reused = buffer.push();
		reused.value = 4;

		expect(reused).toBe(first);
		expect(buffer.size).toBe(3);
		expect([0, 1, 2].map((i) => buffer.get(i).value)).toEqual([2, 3, 4]);
	});

	it("drops the oldest items", () => {
		const buffer = new RingBuffer(4, () => ({ value: 0 }));
		for (const value of [1, 2, 3])
			buffer.push().value = value;

		buffer.dropOldest(2);

		expect(buffer.size).toBe(1);
		expect(buffer.get(0).value).toBe(3);
		expect(buffer.newest()?.value).toBe(3);
	});

	it("rejects an invalid capacity and out-of-range reads", () => {
		const buffer = new RingBuffer(2, () => ({ value: 0 }));

		expect(() => new RingBuffer(0, () => 0)).toThrow(RangeError);
		expect(() => buffer.get(0)).toThrow(RangeError);
	});
});
