import { BufferGeometry, Float32BufferAttribute } from "three/webgpu";
import { createNoise2D, fbm2D, type Noise2D } from "../procedural/noise";
import { SeededRandom, subSeed } from "../procedural/seededRandom";
import { degreesToRadians } from "../shared/math";
import { smoothstep } from "../shared/smoothstep";
import { setVec3, type Vec3 } from "../shared/vec3";

const segments = 320;
const baseDepth = 45;
// The hills' noise is sampled on a circle 14 noise units round, which sets how many hills the ring holds.
const aroundRadius = 14 / (Math.PI * 2);

export interface RidgeOptions {
	seed: number;
	radius: number;
	height: number;
	escarpment: number;
}

// A ring of skyline around the viewer. Rolling forested hills come from fractal noise; an escarpment adds
// flat-topped mesas with near-vertical cliffs, like the sandstone walls in the concept art. uv.y runs 0 at the
// hidden base to 1 at the skyline.
export function createRidgeGeometry(options: RidgeOptions): BufferGeometry {
	const hills = createNoise2D(options.seed);
	const mesas = createNoise2D(subSeed(options.seed, "mesas"));
	const positions: number[] = [];
	const uvs: number[] = [];
	const indices: number[] = [];
	// The noise is sampled on a circle, so the ring closes on itself without a step where it joins.
	const around = (noise: Noise2D, angle: number, scale: number, octaves: number) =>
		fbm2D(noise, Math.cos(angle) * aroundRadius * scale, Math.sin(angle) * aroundRadius * scale, octaves);

	for (let i = 0; i <= segments; i++) {
		const angle = (i / segments) * Math.PI * 2;
		const hill = (around(hills, angle, 1, 4) * 0.5 + 0.5) * options.height;
		const plateau = smoothstep(0.04, 0.22, around(mesas, angle, 0.35, 3));
		const mesa = plateau * options.escarpment * (0.86 + around(hills, angle, 2.3, 3) * 0.14);
		const top = Math.max(hill, mesa) * 0.6 + hill * 0.4;
		const x = Math.sin(angle) * options.radius;
		const z = -Math.cos(angle) * options.radius;
		positions.push(x, -baseDepth, z, x, top, z);
		uvs.push(i / segments, 0, i / segments, 1);
	}

	for (let i = 0; i < segments; i++) {
		const a = i * 2;
		indices.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
	}

	const geometry = new BufferGeometry();
	geometry.setAttribute("position", new Float32BufferAttribute(positions, 3));
	geometry.setAttribute("uv", new Float32BufferAttribute(uvs, 2));
	geometry.setIndex(indices);
	return geometry;
}

// Random directions on the upper sky, with a per-star brightness in the fourth component.
export function createStarField(seed: number, count: number, radius: number): Float32Array {
	const random = new SeededRandom(seed);
	const stars = new Float32Array(count * 4);
	for (let i = 0; i < count; i++) {
		const azimuth = random.range(0, Math.PI * 2);
		const elevation = Math.asin(random.range(0.02, 1));
		stars[i * 4] = Math.cos(elevation) * Math.sin(azimuth) * radius;
		stars[i * 4 + 1] = Math.sin(elevation) * radius;
		stars[i * 4 + 2] = -Math.cos(elevation) * Math.cos(azimuth) * radius;
		stars[i * 4 + 3] = Math.pow(random.next(), 3);
	}
	return stars;
}

export function moonDirection(azimuthDegrees: number, elevationDegrees: number, out: Vec3): Vec3 {
	const azimuth = degreesToRadians(azimuthDegrees);
	const elevation = degreesToRadians(elevationDegrees);
	return setVec3(out, Math.sin(azimuth) * Math.cos(elevation), Math.sin(elevation), -Math.cos(azimuth) * Math.cos(elevation));
}
