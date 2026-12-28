import { type BufferGeometry, DoubleSide, Mesh, MeshBasicMaterial, Raycaster, Vector3 } from "three";
import { describe, expect, it } from "vitest";
import { defaultConfig } from "../../../test/configs";
import { SeededRandom } from "../../procedural/seededRandom";
import { tentLength } from "../tentLayout";
import {
	createBeddingGeometry,
	createCanvasGeometry,
	createGroundsheetGeometry,
	createRopeGeometry,
	createTimberGeometry,
	ridgeHeight,
	tentHalfWidth,
} from "./tentGeometry";

const seed = 1;
const material = new MeshBasicMaterial({ side: DoubleSide });

function firstHit(geometry: BufferGeometry, from: Vector3, towards: Vector3): Vector3 | undefined {
	const direction = new Vector3().subVectors(towards, from).normalize();
	return new Raycaster(from, direction).intersectObject(new Mesh(geometry, material))[0]?.point;
}

function roofHeight(geometry: BufferGeometry, x: number, z: number): number {
	return firstHit(geometry, new Vector3(x, 5, z), new Vector3(x, 0, z))?.y ?? Number.NaN;
}

describe("tent geometry", () => {
	it("keeps every part, its pegs and ropes included, inside the footprint that placement keeps clear", () => {
		const parts = [
			createCanvasGeometry(seed),
			createTimberGeometry(new SeededRandom(seed)),
			createRopeGeometry(),
			createGroundsheetGeometry(),
			createBeddingGeometry(),
		];

		const reaches = parts.map((part) => {
			const position = part.getAttribute("position");
			return Math.max(...Array.from({ length: position.count }, (_, i) => Math.hypot(position.getX(i), position.getZ(i))));
		});

		expect(Math.max(...reaches)).toBeLessThanOrEqual(defaultConfig.discoveries.types.tent.footprint);
	});

	it("hangs the ridge lower between the poles than at them", () => {
		const canvas = createCanvasGeometry(seed);

		const middle = roofHeight(canvas, 0, 0.01);
		const ends = [-1, 1].map((end) => roofHeight(canvas, end * (tentLength / 2 - 0.02), 0.01));

		expect(Math.min(...ends)).toBeLessThanOrEqual(ridgeHeight);
		expect(middle).toBeLessThan(Math.min(...ends) - 0.05);
	});

	it("opens the door and closes the back", () => {
		const canvas = createCanvasGeometry(seed);
		const inside = new Vector3(0, 0.4, 0.1);

		const throughDoor = firstHit(canvas, inside, new Vector3(5, 0.4, 0.1));
		const throughBack = firstHit(canvas, inside, new Vector3(-5, 0.4, 0.1));

		expect(throughDoor).toBeUndefined();
		expect(throughBack?.x).toBeLessThanOrEqual(-tentLength / 2 + 0.05);
	});

	it("faces the front of the roof, walls and back out of the tent", () => {
		const canvas = createCanvasGeometry(seed);
		const centre = new Vector3(0.1, 0.5, 0.1);
		const outside = [
			new Vector3(0.1, 2, 2),
			new Vector3(0.1, 2, -2),
			new Vector3(0.1, 0.1, tentHalfWidth * 3),
			new Vector3(0.1, 0.1, -tentHalfWidth * 3),
			new Vector3(-4, 0.5, 0.1),
		];

		const facing = outside.map((from) => {
			const direction = new Vector3().subVectors(centre, from).normalize();
			const hit = new Raycaster(from, direction).intersectObject(new Mesh(canvas, material))[0];
			return hit?.face?.normal.dot(direction) ?? Number.NaN;
		});

		for (const towards of facing)
			expect(towards).toBeLessThan(0);
	});
});
