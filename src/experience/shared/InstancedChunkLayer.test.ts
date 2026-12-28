import { BoxGeometry, MeshBasicMaterial, Vector3 } from "three";
import { StorageInstancedBufferAttribute } from "three/webgpu";
import { describe, expect, it } from "vitest";
import type { ChunkSource } from "../types/ChunkSource";
import type { ForestChunk } from "../types/ForestChunk";
import { InstancedChunkLayer, instanceSeedAttribute } from "./InstancedChunkLayer";

type Item = number;

const extraAttribute = "extra";

class FakeSource implements ChunkSource {
	private readonly _chunks: (ForestChunk | null)[];
	private readonly _versions: number[];

	constructor(slots: number) {
		this._chunks = Array.from({ length: slots }, () => null);
		this._versions = Array.from({ length: slots }, () => 0);
	}

	get slotCount(): number {
		return this._chunks.length;
	}

	versionAt(slot: number): number {
		return this._versions[slot] ?? -1;
	}

	chunkAt(slot: number): ForestChunk | null {
		return this._chunks[slot] ?? null;
	}

	fill(slot: number, items: Item[]): void {
		this._chunks[slot] = { items } as unknown as ForestChunk;
		this._versions[slot] = (this._versions[slot] ?? 0) + 1;
	}
}

function select(chunk: ForestChunk): readonly Item[] {
	return (chunk as unknown as { items: Item[] }).items;
}

function layer(capacity: number): InstancedChunkLayer<Item> {
	return new InstancedChunkLayer<Item>({
		geometry: new BoxGeometry(),
		material: new MeshBasicMaterial(),
		slotCount: 3,
		capacity,
		select,
		write: (item, matrix) => {
			matrix.makeTranslation(item, 0, 0);
			return item / 100;
		},
		extra: { name: extraAttribute, itemSize: 2, write: (item, attribute, index) => attribute.setXY(index, item, -item) },
	});
}

function seeds(target: InstancedChunkLayer<Item>): Map<number, number> {
	const seed = target.mesh.geometry.getAttribute(instanceSeedAttribute);
	return new Map(drawn(target).map((item, index) => [item, seed.getX(index)]));
}

function extras(target: InstancedChunkLayer<Item>): number[][] {
	const extra = target.mesh.geometry.getAttribute(extraAttribute);
	return Array.from({ length: target.mesh.count }, (_, index) => [extra.getX(index), extra.getY(index)]);
}

function drawn(target: InstancedChunkLayer<Item>): number[] {
	const position = new Vector3();
	return Array.from({ length: target.mesh.count }, (_, index) => {
		target.mesh.getMatrixAt(index, target.mesh.matrix);
		return position.setFromMatrixPosition(target.mesh.matrix).x;
	});
}

describe("InstancedChunkLayer", () => {
	it("packs every slot's items together and draws only those", () => {
		const source = new FakeSource(3);
		const target = layer(30);
		source.fill(0, [1, 2]);
		source.fill(1, [3]);
		source.fill(2, [4, 5, 6]);

		target.sync(source);

		expect(drawn(target)).toEqual([1, 2, 3, 4, 5, 6]);
	});

	it("shifts the later slots along when a slot is refilled with a different number of items", () => {
		const source = new FakeSource(3);
		const target = layer(30);
		source.fill(0, [1, 2]);
		source.fill(1, [3]);
		source.fill(2, [4, 5, 6]);
		target.sync(source);

		source.fill(0, [7]);
		target.sync(source);

		expect(drawn(target)).toEqual([7, 3, 4, 5, 6]);
	});

	it("keeps every item's seed with it when an earlier slot is refilled", () => {
		const source = new FakeSource(3);
		const target = layer(30);
		source.fill(0, [1, 2]);
		source.fill(1, [3]);
		source.fill(2, [4, 5, 6]);
		target.sync(source);

		source.fill(0, [7]);
		target.sync(source);

		expect(seeds(target)).toEqual(new Map([7, 3, 4, 5, 6].map((item) => [item, Math.fround(item / 100)])));
	});

	it("keeps every item's extra values with it when an earlier slot is refilled", () => {
		const source = new FakeSource(3);
		const target = layer(30);
		source.fill(0, [1, 2]);
		source.fill(1, [3]);
		source.fill(2, [4, 5, 6]);
		target.sync(source);

		source.fill(0, [7]);
		target.sync(source);

		expect(extras(target)).toEqual([7, 3, 4, 5, 6].map((item) => [item, -item]));
	});

	it("keeps storage matrices on its own geometry, so disposing the layer frees them", () => {
		const target = new InstancedChunkLayer<Item>({
			geometry: new BoxGeometry(),
			material: new MeshBasicMaterial(),
			slotCount: 3,
			capacity: 30,
			select,
			write: () => 0,
			storageMatrices: true,
		});

		const geometryAttributes = Object.values(target.mesh.geometry.attributes);

		expect(target.mesh.instanceMatrix).toBeInstanceOf(StorageInstancedBufferAttribute);
		expect(geometryAttributes).toContain(target.mesh.instanceMatrix);
	});

	it("draws the base geometry's own vertices", () => {
		const base = new BoxGeometry();

		const target = new InstancedChunkLayer<Item>({
			geometry: base,
			material: new MeshBasicMaterial(),
			slotCount: 3,
			capacity: 30,
			select,
			write: () => 0,
		});

		expect(target.mesh.geometry.index).toBe(base.index);
		expect(target.mesh.geometry.getAttribute("position")).toBe(base.getAttribute("position"));
	});

	it("uploads only from the first refilled slot onwards", () => {
		const source = new FakeSource(3);
		const target = layer(30);
		source.fill(0, [1, 2]);
		source.fill(1, [3]);
		source.fill(2, [4, 5, 6]);
		target.sync(source);
		target.mesh.instanceMatrix.clearUpdateRanges();

		source.fill(2, [8, 9]);
		target.sync(source);

		expect(target.mesh.instanceMatrix.updateRanges).toEqual([{ start: 3 * 16, count: 2 * 16 }]);
	});

	it("draws what fits when the items exceed the capacity", () => {
		const source = new FakeSource(3);
		const target = layer(4);
		source.fill(0, [1, 2, 3]);
		source.fill(1, [4, 5, 6]);

		target.sync(source);

		expect(drawn(target)).toEqual([1, 2, 3, 4]);
	});

	it("keeps the later slots within the capacity when a refilled slot grows", () => {
		const source = new FakeSource(3);
		const target = layer(4);
		source.fill(0, [1, 2]);
		source.fill(1, [3, 4]);
		target.sync(source);

		source.fill(0, [5, 6, 7]);
		target.sync(source);

		expect(drawn(target)).toEqual([5, 6, 7, 3]);
	});

	it("draws the rest of a slot cut short by the capacity once an earlier slot frees room", () => {
		const source = new FakeSource(3);
		const target = layer(4);
		source.fill(0, [1, 2, 3]);
		source.fill(1, [4, 5, 6]);
		target.sync(source);

		source.fill(0, [7]);
		target.sync(source);

		expect(drawn(target)).toEqual([7, 4, 5, 6]);
	});

	it("draws a slot left empty by the capacity once an earlier slot frees room", () => {
		const source = new FakeSource(3);
		const target = layer(4);
		source.fill(0, [1, 2, 3, 4]);
		source.fill(1, [5, 6]);
		target.sync(source);

		source.fill(0, [7]);
		target.sync(source);

		expect(drawn(target)).toEqual([7, 5, 6]);
	});
});
