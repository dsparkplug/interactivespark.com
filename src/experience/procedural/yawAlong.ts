// The turn about the vertical that points local +X along the direction (dx, dz).
export function yawAlong(dx: number, dz: number): number {
	return Math.atan2(-dz, dx);
}

export function facingTowards(fromX: number, fromZ: number, toX: number, toZ: number): number {
	return yawAlong(toX - fromX, toZ - fromZ);
}
