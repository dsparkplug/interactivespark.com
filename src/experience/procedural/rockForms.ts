import { setVec3, type Vec3, vec3 } from "../shared/vec3";
import type { RockInstance } from "../types/ForestChunk";
import { createNoise2D, fbm2D } from "./noise";
import { subSeed } from "./seededRandom";

// Each rock gets one of this many shapes, generated from the world seed and drawn as separate instanced layers.
export const rockFormCount = 3;
const rockBumpiness = 0.35;
// A rock's bumps reach no more than this many times its size from its middle.
export const rockBulk = 1 + rockBumpiness;
// How far below its middle a unit rock is cut flat.
const rockFlatBase = -0.15;

// Moves a point on a unit sphere to the surface of a rock's shape.
export type RockShape = (point: Readonly<Vec3>, out: Vec3) => Vec3;

export function createRockShape(worldSeed: number, form: number): RockShape {
	const noise = createNoise2D(subSeed(worldSeed, `rock form ${form}`));
	return ({ x, y, z }, out) => {
		const bump = 1 + fbm2D(noise, x * 1.3 + z * 0.7, y * 1.3 - z * 0.5, 3) * rockBumpiness;
		return setVec3(out, x * bump, Math.max(y * bump, rockFlatBase), z * bump);
	};
}

const direction = vec3();

// The point on a rock's surface in a direction from its middle, given as an angle round it in the world, from +X
// towards +Z, and an angle up from level. Past straight up, it carries on down the far side.
export function rockSurface(rock: Readonly<RockInstance>, shape: RockShape, angle: number, elevation: number, out: Vec3): Vec3 {
	const own = angle + rock.rotation;
	setVec3(direction, Math.cos(elevation) * Math.cos(own), Math.sin(elevation), Math.cos(elevation) * Math.sin(own));
	const { x, y, z } = shape(direction, out);
	const cos = Math.cos(rock.rotation);
	const sin = Math.sin(rock.rotation);
	return setVec3(
		out,
		rock.x + (x * cos + z * sin) * rock.size,
		rock.y + y * rock.size * rock.squash,
		rock.z + (z * cos - x * sin) * rock.size,
	);
}
