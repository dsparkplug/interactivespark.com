// The plant atlas build's checks on its sources, kept here so they can be tested.
import type { PlantBounds } from "./plantImages.ts";

// Each source fills a square cell, so a source of any other shape would be read with the wrong number of rows.
export function squareSize(file: string, width: number, height: number): number {
	if (width !== height)
		throw new Error(`The plant image ${file} is ${width} by ${height} pixels, but it must be square.`);
	return width;
}

// A plant with nothing visible has no size, and would give its card a negative width.
export function visiblePlant(name: string, bounds: PlantBounds, cutoff: number): PlantBounds {
	if (bounds.right <= bounds.left)
		throw new Error(`Nothing in the plant image ${name} is visible at the cut-off of ${cutoff}.`);
	return bounds;
}

export function checkAtlasRoom(plants: number, columns: number, rows: number): void {
	const cells = columns * rows;
	if (plants > cells)
		throw new Error(`The plant atlas has ${columns} columns and ${rows} rows, so it holds at most ${cells} plants, but there are ${plants}.`);
}
