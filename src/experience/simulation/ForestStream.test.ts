import { describe, expect, it } from "vitest";
import { defaultConfig, noPlants, withConfig } from "../../test/configs";
import { activeChunks } from "../../test/forestChunks";
import { testGround } from "../../test/ground";
import { slowTestTimeout } from "../../test/timeouts";
import { generateChunk } from "../procedural/forestChunk";
import { ForestStream } from "./ForestStream";

const config = withConfig(noPlants);
const length = config.chunks.length;

// More updates than it takes to build one chunk, and enough to rebuild every chunk in the window.
const updatesPerBuild = 100;
const updatesToRebuild = updatesPerBuild * 5;

// Short chunks, one kept behind the traveller and three ahead.
const shortChunks = withConfig({ ...noPlants, chunks: { length: 20, ahead: 3, behind: 1 } });

function indices(stream: ForestStream): number[] {
	return activeChunks(stream).map((chunk) => chunk.index).sort((a, b) => a - b);
}

function slotHolding(stream: ForestStream, index: number): number | undefined {
	return Array.from({ length: stream.slotCount }, (_, slot) => slot).find((slot) => stream.chunkAt(slot)?.index === index);
}

describe("ForestStream", () => {
	it("fills the whole window at once on the first update", () => {
		const stream = new ForestStream(5, testGround(5));

		stream.update(length * 3.5, config);

		expect(indices(stream)).toEqual([2, 3, 4, 5, 6]);
	});

	it("keeps the chunks behind and ahead of the traveller that the window settings ask for", () => {
		const stream = new ForestStream(5, testGround(5));

		stream.update(45, shortChunks);

		expect(indices(stream)).toEqual([1, 2, 3, 4, 5]);
	});

	it("only ever shows chunks within the window around the traveller, each of them once", () => {
		const stream = new ForestStream(5, testGround(5));
		const { length: chunkLength, ahead, behind } = shortChunks.chunks;
		let checked = 0;

		for (let distance = 0; distance < 400; distance += 7) {
			stream.update(distance, shortChunks);
			const current = Math.floor(distance / chunkLength);
			const shown = indices(stream);
			expect(new Set(shown).size).toBe(shown.length);
			expect(shown.filter((index) => index < current - behind || index > current + ahead)).toEqual([]);
			checked += shown.length;
		}

		expect(checked).toBeGreaterThan(0);
	});

	it("hands the slot of the chunk left behind to the chunk entering ahead", () => {
		const stream = new ForestStream(5, testGround(5));
		stream.update(39, shortChunks);
		const departing = slotHolding(stream, 0);

		for (let updates = 0; updates < updatesPerBuild && slotHolding(stream, 5) === undefined; updates++)
			stream.update(41, shortChunks);

		expect(departing).toBeDefined();
		expect(slotHolding(stream, 0)).toBeUndefined();
		expect(slotHolding(stream, 5)).toBe(departing);
	});

	it("drops the chunk left behind straight away and builds the one entering ahead over several updates", () => {
		const surface = testGround(5);
		const stream = new ForestStream(5, surface);
		stream.update(length * 3.5, config);

		stream.update(length * 4.5, config);
		const first = indices(stream);
		let updates = 1;
		while (!indices(stream).includes(7) && updates < updatesPerBuild) {
			stream.update(length * 4.5, config);
			updates++;
		}

		expect(first).toEqual([3, 4, 5, 6]);
		expect(updates).toBeGreaterThan(1);
		expect(indices(stream)).toEqual([3, 4, 5, 6, 7]);
		expect(activeChunks(stream).find((chunk) => chunk.index === 7)).toEqual(generateChunk(7, 5, surface, config));
	});

	it("keeps every chunk on show when a density setting changes and rebuilds them with it one at a time", () => {
		const surface = testGround(5);
		const stream = new ForestStream(5, surface);
		const sparse = { ...config, grass: { ...config.grass, perChunk: 20 } };
		stream.update(length * 3.5, config);

		stream.update(length * 3.5, sparse);
		const shownDuringRebuild = indices(stream);
		for (let i = 0; i < updatesToRebuild; i++)
			stream.update(length * 3.5, sparse);

		expect(shownDuringRebuild).toEqual([2, 3, 4, 5, 6]);
		expect(activeChunks(stream).map((chunk) => chunk.grass.length).every((count) => count <= 20)).toBe(true);
		expect(activeChunks(stream).find((chunk) => chunk.index === 4)).toEqual(generateChunk(4, 5, surface, sparse));
	});

	it("rebuilds its chunks when the lowest the spark flies changes, because the plants keep clear of it", () => {
		const surface = testGround(5);
		const stream = new ForestStream(5, surface);
		const lowFlying = { ...defaultConfig, spark: { ...defaultConfig.spark, minHeight: 0.05 } };
		stream.update(length * 3.5, defaultConfig);

		for (let i = 0; i <= updatesToRebuild; i++)
			stream.update(length * 3.5, lowFlying);

		const active = activeChunks(stream);
		const before = (index: number) => JSON.stringify(generateChunk(index, 5, surface, defaultConfig).plants);
		const changed = active.filter(({ index, plants }) => JSON.stringify(plants) !== before(index));
		expect(changed.length).toBeGreaterThan(0);
		for (const chunk of active)
			expect(chunk).toEqual(generateChunk(chunk.index, 5, surface, lowFlying));
	}, slowTestTimeout);

	it("rebuilds its window when the number of chunks kept ahead changes", () => {
		const stream = new ForestStream(5, testGround(5));
		const farther = { ...config, chunks: { ...config.chunks, ahead: config.chunks.ahead + 1 } };
		stream.update(length * 3.5, config);

		stream.update(length * 3.5, farther);

		expect(stream.slotCount).toBe(config.chunks.behind + farther.chunks.ahead + 1);
		expect(indices(stream)).toEqual([2, 3, 4, 5, 6, 7]);
	});

	it("leaves its chunks alone when a live setting in a forest group changes", () => {
		const stream = new ForestStream(5, testGround(5));
		const swaying = { ...config, trees: { ...config.trees, swayStrength: config.trees.swayStrength * 2 } };
		stream.update(length * 3.5, config);
		const versions = Array.from({ length: stream.slotCount }, (_, slot) => stream.versionAt(slot));

		for (let i = 0; i < 20; i++)
			stream.update(length * 3.5, swaying);

		expect(Array.from({ length: stream.slotCount }, (_, slot) => stream.versionAt(slot))).toEqual(versions);
	});
});
