import type { PlantColumn } from "../types/Plants";

export interface GridArea {
	minX: number;
	minZ: number;
	maxX: number;
	maxZ: number;
}

// One end of a swath: its middle, half its width, and the heights it runs between.
export interface SwathEnd {
	x: number;
	z: number;
	halfWidth: number;
	low: number;
	high: number;
}

const cellSize = 0.2;
// A cell counts as soon as any of it is covered, which its middle shows from this far off.
const cellReach = cellSize * Math.SQRT1_2;
const bandHeight = 0.25;
const topBand = 31;

// The bits of the bands that a range of heights above the floor touches. Heights above the top band count as the top
// band, so that something high up is still kept clear, at the cost of keeping clear the top band beneath it too.
function bandsBetween(low: number, high: number): number {
	const first = Math.min(topBand, Math.max(0, Math.floor(low / bandHeight)));
	const last = Math.min(topBand, Math.floor(high / bandHeight));
	if (last < 0 || first > last)
		return 0;
	return ((2 << last) - 1) & ~((1 << first) - 1);
}

// The space that plants must keep out of, as a grid of small cells seen from above. Each cell holds one bit for each
// quarter of a metre of height above the floor, so a plant can stand under or over something. Marking covers every cell
// that a shape touches and checking looks at every cell that a column touches, so an overlap is never missed.
export class KeepClearGrid {
	private readonly _minX: number;
	private readonly _minZ: number;
	private readonly _columns: number;
	private readonly _rows: number;
	private readonly _floor: number;
	private readonly _cells: Int32Array;

	constructor(area: Readonly<GridArea>, floor: number) {
		this._minX = area.minX;
		this._minZ = area.minZ;
		this._columns = Math.ceil((area.maxX - area.minX) / cellSize);
		this._rows = Math.ceil((area.maxZ - area.minZ) / cellSize);
		this._floor = floor;
		this._cells = new Int32Array(this._columns * this._rows);
	}

	markColumn({ x, z, radius, low, high }: Readonly<PlantColumn>): void {
		const bands = bandsBetween(low - this._floor, high - this._floor);
		const reach = radius + cellReach;
		const firstRow = Math.max(0, this.rowOf(z - reach));
		const lastRow = Math.min(this._rows - 1, this.rowOf(z + reach));
		for (let row = firstRow; row <= lastRow; row++) {
			const across = reach * reach - (this.rowMiddle(row) - z) ** 2;
			if (across >= 0)
				this.markRow(row, x - Math.sqrt(across), x + Math.sqrt(across), bands);
		}
	}

	// Marks a straight swath whose width and heights change evenly from one end to the other. It is filled a line of
	// cells at a time across whichever way it mostly runs, so it has no gaps.
	markSwath(from: Readonly<SwathEnd>, to: Readonly<SwathEnd>): void {
		const dx = to.x - from.x;
		const dz = to.z - from.z;
		const length = Math.sqrt(dx * dx + dz * dz);
		if (length === 0)
			return;

		const alongX = Math.abs(dx) >= Math.abs(dz);
		const run = alongX ? dx : dz;
		const start = alongX ? from.x : from.z;
		const origin = alongX ? this._minX : this._minZ;
		const lineCount = alongX ? this._columns : this._rows;
		const stretch = length / Math.abs(run);
		// A swath that crosses the lines at a slant has corners beyond its ends, and each line meets a longer stretch of
		// it, from one edge to the other. The line takes the widest part and the whole range of heights on that stretch.
		const drift = Math.abs(alongX ? dz : dx);
		const widest = Math.max(from.halfWidth, to.halfWidth) + cellReach;
		const corner = widest * drift / length;
		const first = Math.max(0, Math.floor((Math.min(start, start + run) - corner - origin) / cellSize));
		const last = Math.min(lineCount - 1, Math.floor((Math.max(start, start + run) + corner - origin) / cellSize));
		const halfStretch = (cellSize / 2 + widest * drift / length * stretch) / Math.abs(run);
		const rise = Math.max(Math.abs(to.low - from.low), Math.abs(to.high - from.high)) * halfStretch;
		const spread = Math.abs(to.halfWidth - from.halfWidth) * halfStretch;
		for (let line = first; line <= last; line++) {
			const t = Math.min(1, Math.max(0, (origin + (line + 0.5) * cellSize - start) / run));
			const reach = (from.halfWidth + (to.halfWidth - from.halfWidth) * t + spread + cellReach) * stretch;
			const low = from.low + (to.low - from.low) * t - rise - this._floor;
			const high = from.high + (to.high - from.high) * t + rise - this._floor;
			const bands = bandsBetween(low, high);
			if (alongX)
				this.markLine(line, from.z + dz * t, reach, bands);
			else
				this.markRow(line, from.x + dx * t - reach, from.x + dx * t + reach, bands);
		}
	}

	// Whether a column keeps out of everything marked. Anything outside the grid counts as marked, because nothing is
	// known about it.
	isClear({ x, z, radius, low, high }: Readonly<PlantColumn>): boolean {
		const bands = bandsBetween(low - this._floor, high - this._floor);
		const reach = radius + cellReach;
		const firstRow = this.rowOf(z - reach);
		const lastRow = this.rowOf(z + reach);
		const firstColumn = this.columnOf(x - reach);
		const lastColumn = this.columnOf(x + reach);
		if (firstRow < 0 || firstColumn < 0 || lastRow >= this._rows || lastColumn >= this._columns)
			return false;

		for (let row = firstRow; row <= lastRow; row++) {
			const offset = this.rowMiddle(row) - z;
			for (let column = firstColumn; column <= lastColumn; column++) {
				const across = this._minX + (column + 0.5) * cellSize - x;
				if (across * across + offset * offset <= reach * reach && ((this._cells[row * this._columns + column] ?? 0) & bands) !== 0)
					return false;
			}
		}
		return true;
	}

	private columnOf(x: number): number {
		return Math.floor((x - this._minX) / cellSize);
	}

	private rowOf(z: number): number {
		return Math.floor((z - this._minZ) / cellSize);
	}

	private rowMiddle(row: number): number {
		return this._minZ + (row + 0.5) * cellSize;
	}

	private markRow(row: number, fromX: number, toX: number, bands: number): void {
		const cells = this._cells;
		const last = row * this._columns + Math.min(this._columns - 1, this.columnOf(toX));
		for (let cell = row * this._columns + Math.max(0, this.columnOf(fromX)); cell <= last; cell++)
			cells[cell] = (cells[cell] ?? 0) | bands;
	}

	private markLine(column: number, z: number, reach: number, bands: number): void {
		const cells = this._cells;
		const last = Math.min(this._rows - 1, this.rowOf(z + reach)) * this._columns + column;
		for (let cell = Math.max(0, this.rowOf(z - reach)) * this._columns + column; cell <= last; cell += this._columns)
			cells[cell] = (cells[cell] ?? 0) | bands;
	}
}
