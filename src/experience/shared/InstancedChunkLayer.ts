import {
	BufferGeometry,
	Color,
	InstancedBufferAttribute,
	InstancedMesh,
	type Material,
	Matrix4,
	StorageInstancedBufferAttribute,
} from "three/webgpu";
import type { ChunkSource } from "../types/ChunkSource";
import type { ForestChunk } from "../types/ForestChunk";

// Writes an item's matrix and colour, and returns a random value from 0 to 1 that belongs to the item, so the shader
// can vary it in a way that stays with the item wherever it is packed.
export type InstanceWriter<T> = (item: T, matrix: Matrix4, colour: Color) => number;

// More values per instance, under their own attribute name, for a shader that needs more than the seed.
export interface InstanceExtra<T> {
	name: string;
	itemSize: number;
	write: (item: T, attribute: InstancedBufferAttribute, index: number) => void;
}

export interface InstancedChunkLayerOptions<T> {
	geometry: BufferGeometry;
	material: Material;
	slotCount: number;
	capacity: number;
	select: (chunk: ForestChunk) => readonly T[];
	write: InstanceWriter<T>;
	storageMatrices?: boolean;
	extra?: InstanceExtra<T>;
}

export const instanceSeedAttribute = "instanceSeed";
const storageMatricesAttribute = "instanceMatrixStorage";
const matrixSize = 16;

interface PackedAttribute {
	readonly attribute: InstancedBufferAttribute;
	readonly aside: Float32Array;
}

// One InstancedMesh shared by every active chunk. The instances are packed slot after slot and only the packed
// count is drawn, so spare capacity costs memory but no vertex work. When the forest stream refills a slot, that
// slot is rewritten and the slots after it shift along, and only that stretch is marked for upload. On WebGPU the
// matrices go in a storage buffer, because three binds a smaller ordinary matrix array as a uniform buffer and uploads
// all of it every frame. The layer draws its own geometry, which shares the base geometry's vertices, so that
// disposing it frees the per-instance buffers three makes for this mesh alone.
export class InstancedChunkLayer<T> {
	readonly mesh: InstancedMesh;
	private readonly _geometry: BufferGeometry;
	private readonly _capacity: number;
	private readonly _select: (chunk: ForestChunk) => readonly T[];
	private readonly _write: InstanceWriter<T>;
	private readonly _versions: number[];
	private readonly _counts: number[];
	private readonly _dirty: boolean[];
	private readonly _truncated: boolean[];
	private readonly _instanceColours: InstancedBufferAttribute;
	private readonly _seeds: InstancedBufferAttribute;
	private readonly _extra: InstanceExtra<T> | undefined;
	private readonly _extraValues: InstancedBufferAttribute | undefined;
	private readonly _packed: PackedAttribute[];
	private readonly _matrix = new Matrix4();
	private readonly _colour = new Color();

	constructor(options: InstancedChunkLayerOptions<T>) {
		const { geometry, material, slotCount, capacity, select, write, storageMatrices = false, extra } = options;
		this._capacity = Math.max(1, capacity);
		this._select = select;
		this._write = write;
		this._versions = Array.from({ length: slotCount }, () => -1);
		this._counts = Array.from({ length: slotCount }, () => 0);
		this._dirty = Array.from({ length: slotCount }, () => false);
		this._truncated = Array.from({ length: slotCount }, () => false);
		this._seeds = new InstancedBufferAttribute(new Float32Array(this._capacity), 1);
		this._geometry = sharingVertices(geometry);
		this._geometry.setAttribute(instanceSeedAttribute, this._seeds);
		this._extra = extra;
		if (extra) {
			this._extraValues = new InstancedBufferAttribute(new Float32Array(this._capacity * extra.itemSize), extra.itemSize);
			this._geometry.setAttribute(extra.name, this._extraValues);
		}
		this.mesh = new InstancedMesh(this._geometry, material, this._capacity);
		if (storageMatrices) {
			this.mesh.instanceMatrix = new StorageInstancedBufferAttribute(new Float32Array(this._capacity * matrixSize), matrixSize);
			// No shader reads it from the geometry, but three frees a storage buffer only through a geometry's dispose.
			this._geometry.setAttribute(storageMatricesAttribute, this.mesh.instanceMatrix);
		}
		this._instanceColours = new InstancedBufferAttribute(new Float32Array(this._capacity * 3).fill(1), 3);
		this.mesh.instanceColor = this._instanceColours;
		this.mesh.count = 0;
		this.mesh.frustumCulled = false;
		const packed = [this.mesh.instanceMatrix, this._instanceColours, this._seeds];
		if (this._extraValues)
			packed.push(this._extraValues);
		this._packed = packed.map((attribute) => ({
			attribute,
			aside: new Float32Array(attribute.array.length),
		}));
	}

	sync(stream: ChunkSource): void {
		const slots = Math.min(stream.slotCount, this._versions.length);
		let first = -1;
		for (let slot = 0; slot < slots; slot++) {
			const version = stream.versionAt(slot);
			this._dirty[slot] = version !== this._versions[slot];
			if (!this._dirty[slot])
				continue;

			this._versions[slot] = version;
			if (first < 0)
				first = slot;
		}
		if (first < 0)
			return;

		let start = 0;
		for (let slot = 0; slot < first; slot++)
			start += this._counts[slot] ?? 0;

		// Slots after the first refilled one may move, so what follows is copied aside before it is overwritten.
		const end = this.mesh.count;
		for (const { attribute, aside } of this._packed)
			aside.set(attribute.array.subarray(start * attribute.itemSize, end * attribute.itemSize));
		let read = 0;
		let write = start;
		for (let slot = first; slot < slots; slot++) {
			const previous = this._counts[slot] ?? 0;
			let count: number;
			// A slot that the capacity cut short is filled again, because an earlier slot may have made room for it.
			if (this._dirty[slot] || this._truncated[slot]) {
				count = this.fillSlot(slot, write, stream.chunkAt(slot));
			} else {
				count = Math.min(previous, this._capacity - write);
				this._truncated[slot] = count < previous;
				for (const { attribute, aside } of this._packed) {
					const size = attribute.itemSize;
					attribute.array.set(aside.subarray(read * size, (read + count) * size), write * size);
				}
			}
			this._counts[slot] = count;
			read += previous;
			write += count;
		}

		this.mesh.count = write;
		if (write === start)
			return;

		for (const { attribute } of this._packed) {
			attribute.addUpdateRange(start * attribute.itemSize, (write - start) * attribute.itemSize);
			attribute.needsUpdate = true;
		}
	}

	dispose(): void {
		this.mesh.dispose();
		this._geometry.dispose();
	}

	// Writes a chunk's items from the given instance onwards and returns how many fitted.
	private fillSlot(slot: number, base: number, chunk: ForestChunk | null): number {
		const items = chunk ? this._select(chunk) : [];
		const end = Math.min(base + items.length, this._capacity);
		let index = base;
		for (const item of items) {
			if (index === end)
				break;

			this._colour.setRGB(1, 1, 1);
			const seed = this._write(item, this._matrix, this._colour);
			this.mesh.setMatrixAt(index, this._matrix);
			this.mesh.setColorAt(index, this._colour);
			this._seeds.setX(index, seed);
			if (this._extra && this._extraValues)
				this._extra.write(item, this._extraValues, index);
			index++;
		}
		this._truncated[slot] = end - base < items.length;
		return end - base;
	}
}

function sharingVertices(base: BufferGeometry): BufferGeometry {
	const geometry = new BufferGeometry();
	geometry.setIndex(base.index);
	for (const [name, attribute] of Object.entries(base.attributes))
		geometry.setAttribute(name, attribute);
	for (const group of base.groups)
		geometry.addGroup(group.start, group.count, group.materialIndex);
	geometry.setDrawRange(base.drawRange.start, base.drawRange.count);
	return geometry;
}
