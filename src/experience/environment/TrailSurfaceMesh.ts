import { BufferAttribute, BufferGeometry, type Material, Mesh } from "three/webgpu";
import { createTrailSection, type GroundSurface } from "../procedural/GroundSurface";
import { besideSample, type TrailSample } from "../procedural/TrailCurve";
import type { TrailRange } from "../types/TrailRange";

const behind = 20;
const ahead = 90;
const lift = 0.015;
const minimumAdvance = 1;
const uploadedAttributes = ["position", "normal", "uv", "trailU", "trailS"];

// A strip of finely spaced vertices laid along the trail around the traveller, wide enough to cover the tread and
// its shoulders. The open ground grid is far too coarse to show a tread under a metre wide, so this draws the trail
// itself, carrying trail coordinates for the tread pattern. Rows sit at fixed distances along the trail and each is
// stored in a ring at its row number modulo the row count, so as the traveller moves on only the new rows are worked
// out and uploaded. The index buffer runs twice round the ring, so the strip is always one contiguous draw range.
export class TrailSurfaceMesh {
	readonly mesh: Mesh<BufferGeometry, Material>;
	readonly covered: TrailRange = { from: 0, to: 0 };
	private readonly _ground: GroundSurface;
	private readonly _rows: number;
	private readonly _columns: number;
	private readonly _rowSpacing: number;
	private readonly _section = createTrailSection();
	private readonly _point: TrailSample = { x: 0, z: 0, heading: 0 };
	private readonly _positions: Float32Array;
	private readonly _normals: Float32Array;
	private readonly _uvs: Float32Array;
	private readonly _trailU: Float32Array;
	private readonly _trailS: Float32Array;
	private readonly _touched: Uint8Array;
	private _firstRow = Number.NaN;

	constructor(ground: GroundSurface, material: Material, rowSpacing: number, columns: number) {
		this._ground = ground;
		this._rowSpacing = rowSpacing;
		this._columns = columns;
		this._rows = Math.ceil((behind + ahead) / rowSpacing) + 1;

		const count = this._rows * (columns + 1);
		this._positions = new Float32Array(count * 3);
		this._normals = new Float32Array(count * 3);
		this._uvs = new Float32Array(count * 2);
		this._trailU = new Float32Array(count);
		this._trailS = new Float32Array(count);
		this._touched = new Uint8Array(this._rows);
		const geometry = new BufferGeometry();
		geometry.setAttribute("position", new BufferAttribute(this._positions, 3));
		geometry.setAttribute("normal", new BufferAttribute(this._normals, 3));
		geometry.setAttribute("uv", new BufferAttribute(this._uvs, 2));
		geometry.setAttribute("trailU", new BufferAttribute(this._trailU, 1));
		geometry.setAttribute("trailS", new BufferAttribute(this._trailS, 1));

		const indices: number[] = [];
		for (let segment = 0; segment < this._rows * 2; segment++) {
			const row = segment % this._rows;
			const next = (segment + 1) % this._rows;
			for (let column = 0; column < columns; column++) {
				const a = row * (columns + 1) + column;
				const b = next * (columns + 1) + column;
				indices.push(a, a + 1, b, b, a + 1, b + 1);
			}
		}
		geometry.setIndex(indices);
		geometry.setDrawRange(0, 0);
		this.mesh = new Mesh(geometry, material);
		this.mesh.frustumCulled = false;
		// WebGPU warns about an indexed draw of no indices, so the strip stays hidden until it is first built.
		this.mesh.visible = false;
	}

	follow(travelled: number): void {
		const firstRow = Math.max(0, Math.floor((travelled - behind) / this._rowSpacing));
		if (firstRow === this._firstRow)
			return;

		const shift = firstRow - this._firstRow;
		if (shift > 0 && shift * this._rowSpacing < minimumAdvance)
			return;

		const previous = this._firstRow;
		const lastRow = firstRow + this._rows - 1;
		this._firstRow = firstRow;
		this.covered.from = firstRow * this._rowSpacing;
		this.covered.to = lastRow * this._rowSpacing;
		this._touched.fill(0);
		for (let row = firstRow; row <= lastRow; row++) {
			if (Number.isNaN(previous) || row < previous || row >= previous + this._rows) {
				this.buildRow(row);
				this.touch(row - 1);
				this.touch(row);
				this.touch(row + 1);
			}
		}
		this.touch(firstRow);
		this.touch(lastRow);
		for (let row = firstRow; row <= lastRow; row++) {
			if (this._touched[this.slot(row)])
				this.buildNormals(row);
		}

		this.upload();
		const indicesPerRow = this._columns * 6;
		this.mesh.geometry.setDrawRange(this.slot(firstRow) * indicesPerRow, (this._rows - 1) * indicesPerRow);
		this.mesh.visible = true;
	}

	dispose(): void {
		this.mesh.geometry.dispose();
	}

	private slot(row: number): number {
		return row % this._rows;
	}

	private touch(row: number): void {
		if (row >= this._firstRow && row < this._firstRow + this._rows)
			this._touched[this.slot(row)] = 1;
	}

	// Uploads each run of touched rows in the ring as one range per attribute.
	private upload(): void {
		const stride = this._columns + 1;
		const geometry = this.mesh.geometry;
		for (const name of uploadedAttributes) {
			const attribute = geometry.getAttribute(name);
			if (!(attribute instanceof BufferAttribute))
				continue;

			let run = -1;
			for (let slot = 0; slot <= this._rows; slot++) {
				const touched = slot < this._rows && this._touched[slot] === 1;
				if (touched && run < 0)
					run = slot;
				if (!touched && run >= 0) {
					attribute.addUpdateRange(run * stride * attribute.itemSize, (slot - run) * stride * attribute.itemSize);
					run = -1;
				}
			}
			attribute.needsUpdate = true;
		}
	}

	private buildRow(row: number): void {
		const settings = this._ground.profile.settings;
		const reach = settings.width / 2 + settings.edgeSoftness + settings.shoulder;
		const along = row * this._rowSpacing;
		const section = this._ground.prepareSection(along, this._section);
		for (let column = 0; column <= this._columns; column++) {
			const index = this.slot(row) * (this._columns + 1) + column;
			const lateral = -reach + (2 * reach * column) / this._columns;
			const { x, z } = besideSample(section, lateral, this._point);
			this._positions[index * 3] = x;
			this._positions[index * 3 + 1] = this._ground.heightInSection(section, lateral, x, z) + lift;
			this._positions[index * 3 + 2] = z;
			this._uvs[index * 2] = x;
			this._uvs[index * 2 + 1] = -z;
			this._trailU[index] = lateral;
			this._trailS[index] = along;
		}
	}

	// Normals from the neighbouring vertices across and along the trail, with the strip's end rows using themselves
	// in place of the missing neighbour.
	private buildNormals(row: number): void {
		const stride = this._columns + 1;
		const positions = this._positions;
		const current = this.slot(row);
		const previous = this.slot(Math.max(this._firstRow, row - 1));
		const next = this.slot(Math.min(this._firstRow + this._rows - 1, row + 1));
		for (let column = 0; column <= this._columns; column++) {
			const left = (current * stride + Math.max(0, column - 1)) * 3;
			const right = (current * stride + Math.min(this._columns, column + 1)) * 3;
			const back = (previous * stride + column) * 3;
			const front = (next * stride + column) * 3;
			const acrossX = (positions[right] ?? 0) - (positions[left] ?? 0);
			const acrossY = (positions[right + 1] ?? 0) - (positions[left + 1] ?? 0);
			const acrossZ = (positions[right + 2] ?? 0) - (positions[left + 2] ?? 0);
			const alongX = (positions[front] ?? 0) - (positions[back] ?? 0);
			const alongY = (positions[front + 1] ?? 0) - (positions[back + 1] ?? 0);
			const alongZ = (positions[front + 2] ?? 0) - (positions[back + 2] ?? 0);
			const normalX = acrossY * alongZ - acrossZ * alongY;
			const normalY = acrossZ * alongX - acrossX * alongZ;
			const normalZ = acrossX * alongY - acrossY * alongX;
			const length = Math.hypot(normalX, normalY, normalZ) || 1;
			const index = (current * stride + column) * 3;
			this._normals[index] = normalX / length;
			this._normals[index + 1] = normalY / length;
			this._normals[index + 2] = normalZ / length;
		}
	}
}
