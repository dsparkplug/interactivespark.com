import type { Vec3 } from "../experience/shared/vec3";
import type { PlantColumn } from "../experience/types/Plants";

// Whether a straight line passes through a column, whose ends are flat. It shares nothing with the grid that keeps
// plants out of views, so a mistake there cannot hide itself.
export function lineCrossesColumn(from: Readonly<Vec3>, to: Readonly<Vec3>, column: Readonly<PlantColumn>): boolean {
	const dx = to.x - from.x;
	const dz = to.z - from.z;
	const lengthSquared = dx * dx + dz * dz;
	const nearest = ((column.x - from.x) * dx + (column.z - from.z) * dz) / lengthSquared;
	const missed = (column.x - from.x - dx * nearest) ** 2 + (column.z - from.z - dz * nearest) ** 2;
	if (missed >= column.radius ** 2)
		return false;

	const halfChord = Math.sqrt((column.radius ** 2 - missed) / lengthSquared);
	const enter = Math.max(0, nearest - halfChord);
	const leave = Math.min(1, nearest + halfChord);
	if (enter >= leave)
		return false;

	const atEnter = from.y + (to.y - from.y) * enter;
	const atLeave = from.y + (to.y - from.y) * leave;
	return Math.min(atEnter, atLeave) < column.high && Math.max(atEnter, atLeave) > column.low;
}
