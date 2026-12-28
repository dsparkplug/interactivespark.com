export interface Vec3 {
	x: number;
	y: number;
	z: number;
}

export function vec3(x = 0, y = 0, z = 0): Vec3 {
	return { x, y, z };
}

export function setVec3(out: Vec3, x: number, y: number, z: number): Vec3 {
	out.x = x;
	out.y = y;
	out.z = z;
	return out;
}

export function copyVec3(out: Vec3, source: Vec3): Vec3 {
	return setVec3(out, source.x, source.y, source.z);
}

export function addScaledVec3(out: Vec3, direction: Vec3, scale: number): Vec3 {
	out.x += direction.x * scale;
	out.y += direction.y * scale;
	out.z += direction.z * scale;
	return out;
}

export function subtractVec3(out: Vec3, a: Vec3, b: Vec3): Vec3 {
	return setVec3(out, a.x - b.x, a.y - b.y, a.z - b.z);
}

function lengthVec3(v: Vec3): number {
	return Math.hypot(v.x, v.y, v.z);
}

export function distanceVec3(a: Vec3, b: Vec3): number {
	return Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
}

export function normaliseVec3(out: Vec3): Vec3 {
	const length = lengthVec3(out);
	if (length > 0) {
		out.x /= length;
		out.y /= length;
		out.z /= length;
	}
	return out;
}

export function crossVec3(out: Vec3, a: Vec3, b: Vec3): Vec3 {
	return setVec3(out, a.y * b.z - a.z * b.y, a.z * b.x - a.x * b.z, a.x * b.y - a.y * b.x);
}
