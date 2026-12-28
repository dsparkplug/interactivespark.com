import { setVec3, type Vec3 } from "../shared/vec3";
import type { RootInstance } from "../types/ForestChunk";

// The thickness, in metres, that root and stub geometry is built at. An instance's radius over this is how much it is
// thickened across its length.
export const rootNominalRadius = 0.05;

// The share of a stub's length out from the trunk where an animal sits on it. The stub's mesh tapers only this far.
export const perchSeat = 0.65;

// A stub is drawn with this many sides around it.
export const stubSides = 8;

// Side twigs leave a stub no nearer the trunk than this share of its length, and reach no further from its centreline
// than this many times its radius.
export const twigsFrom = 0.25;
export const twigReach = 7;

// A stub's centreline in its geometry space, from its thick end (t = 0) to its broken end (t = 1): unit length along
// X, with a gentle hump and one sideways bend. The stub geometry and perch placement both follow it.
export function stubCentre(t: number, out: Vec3): Vec3 {
	return setVec3(out, t - 0.5, Math.sin(Math.PI * t) * 0.02, Math.sin(t * 4.2) * 0.025);
}

// A stub's radius in its geometry space, tapering as far as the seat and closing to a blunt, broken end.
export function stubRadius(t: number): number {
	return rootNominalRadius * (1 - 0.65 * Math.min(t, perchSeat)) * Math.sqrt(Math.max(0, 1 - t ** 30));
}

// The top of a stub's wood at a share of its length, in metres from the straight axis between its ends: x is 0, y is
// up square to the axis and z is to the side, before the stub is pitched and turned.
export function stubTop(t: number, radius: number, out: Vec3): Vec3 {
	const width = radius / rootNominalRadius;
	stubCentre(t, out);
	return setVec3(out, 0, (out.y + stubRadius(t)) * width, out.z * width);
}

// A point on a placed stub's drawn centreline, from the trunk (t = 0) to its broken end (t = 1).
export function stubPoint(stub: Readonly<RootInstance>, t: number, out: Vec3): Vec3 {
	const width = stub.radius / rootNominalRadius;
	const { x, y, z } = stubCentre(t, out);
	const level = x * stub.length * Math.cos(stub.pitch) - y * width * Math.sin(stub.pitch);
	return setVec3(
		out,
		stub.x + level * Math.cos(stub.yaw) + z * width * Math.sin(stub.yaw),
		stub.y + x * stub.length * Math.sin(stub.pitch) + y * width * Math.cos(stub.pitch),
		stub.z - level * Math.sin(stub.yaw) + z * width * Math.cos(stub.yaw),
	);
}
