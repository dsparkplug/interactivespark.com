import { type BufferGeometry, Color, Matrix4, Vector3 } from "three/webgpu";
import { describe, expect, it } from "vitest";
import { defaultConfig } from "../../test/configs";
import { testGround } from "../../test/ground";
import { slowTestTimeout } from "../../test/timeouts";
import { rollTowards } from "../procedural/coralPea";
import { type BareChunks, generateChunk } from "../procedural/forestChunk";
import { growBracken, type GrownPlant, growSheOak, growShrub } from "../procedural/plantForms";
import { plantCapacity } from "../procedural/plants";
import { SeededRandom } from "../procedural/seededRandom";
import type { InstanceWriter } from "../shared/InstancedChunkLayer";
import { vec3 } from "../shared/vec3";
import { PlantImage } from "../types/Assets";
import { CardAnchor } from "../types/CardAnchor";
import { PlantLayer, type PlantLayers } from "../types/Plants";
import { createCrossedCardsGeometry } from "./geometry";
import { createFrondGeometry, createPlantStemGeometry, createSprayGeometry } from "./plantGeometry";
import { writeClump, writeFrond, writePlantStem, writeSpray } from "./plantWriters";

const matrix = new Matrix4();
const base = vec3(3, 2, -4);

// Every point an item is drawn with, before it moves.
function drawnPoints<T>(geometry: BufferGeometry, item: T, write: InstanceWriter<T>): Vector3[] {
	write(item, matrix, new Color());
	const position = geometry.getAttribute("position");
	return Array.from({ length: position.count }, (_, i) =>
		new Vector3(position.getX(i), position.getY(i), position.getZ(i)).applyMatrix4(matrix));
}

function allPoints(plant: PlantLayers): Vector3[] {
	const clump = createCrossedCardsGeometry(CardAnchor.Base);
	const frond = createFrondGeometry();
	const spray = createSprayGeometry();
	const stem = createPlantStemGeometry();
	return [
		...plant.clumps.flatMap((item) => drawnPoints(clump, item, writeClump)),
		...plant.fronds.flatMap((item) => drawnPoints(frond, item, writeFrond)),
		...plant.sprays.flatMap((item) => drawnPoints(spray, item, writeSpray)),
		...plant.stems.flatMap((item) => drawnPoints(stem, item, writePlantStem)),
	];
}

// How far a drawn point is outside the nearest of a plant's columns.
function outside({ columns }: GrownPlant, point: Vector3): number {
	return Math.min(...columns.map(({ x, z, radius, low, high }) => Math.max(
		Math.hypot(point.x - x, point.z - z) - radius,
		low - point.y,
		point.y - high,
	)));
}

const shrub = {
	flowers: PlantImage.SilverWattle,
	leaves: PlantImage.SilverWattleLeaves,
	stems: 4,
	spraysPerStem: 4,
	spraySize: 0.34,
	stemRadius: 0.006,
	spread: 0.2,
	sway: 0.05,
};

describe("What a plant draws", () => {
	it.each([
		["bracken", (random: SeededRandom) => growBracken(random, base, 1, { min: 5, max: 7 }, 0.4)],
		["a shrub", (random: SeededRandom) => growShrub(random, base, 3, shrub, true, 0.4)],
		["a she-oak", (random: SeededRandom) => growSheOak(random, base, 5, 0.6)],
	] as const)("stays inside the columns that keep everything clear of %s", (_name, grow) => {
		for (let seed = 0; seed < 10; seed++) {
			const plant = grow(new SeededRandom(seed));

			// Below the ground, where the feet of stems are buried, there is nothing to keep clear of.
			const furthest = Math.max(...allPoints(plant).filter((point) => point.y > base.y).map((point) => outside(plant, point)));

			expect(furthest).toBeLessThan(0.02);
		}
	});

	it("never needs more pieces than there is room for", () => {
		for (const seed of [1, 7]) {
			const ground = testGround(seed);
			const bareChunks: BareChunks = new Map();
			for (let index = 0; index < 5; index++) {
				const { plants } = generateChunk(index, seed, ground, defaultConfig, bareChunks);
				for (const layer of Object.values(PlantLayer))
					expect(plants[layer].length).toBeLessThanOrEqual(plantCapacity(layer, defaultConfig.plants));
			}
		}
	}, slowTestTimeout);
});

describe("A frond", () => {
	it("rises from the ground, arches over and keeps the leaf's proportions", () => {
		const geometry = createFrondGeometry();
		const position = geometry.getAttribute("position");
		const heights = Array.from({ length: position.count }, (_, i) => position.getY(i));
		const tip = Math.max(...Array.from({ length: position.count }, (_, i) => position.getX(i)));

		expect(Math.min(...heights)).toBeCloseTo(0, 1);
		expect(Math.max(...heights)).toBeGreaterThan(0.75);
		expect(tip).toBeCloseTo(1, 1);
	});
});

describe("A spray", () => {
	it("grows from its base, where its texture starts, in the direction it is turned", () => {
		const spray = {
			image: PlantImage.TeaTree,
			x: 1,
			y: 2,
			z: 3,
			yaw: 0.7,
			pitch: 0.4,
			roll: 0.3,
			size: 0.5,
			tint: 0.5,
			wind: 0,
			sway: { phase: 0, distance: 0 },
		};

		writeSpray(spray, matrix, new Color());

		const foot = new Vector3(0, 0, 0).applyMatrix4(matrix);
		const tip = new Vector3(1, 0, 0).applyMatrix4(matrix).sub(foot).divideScalar(spray.size);
		expect(foot.toArray()).toEqual([1, 2, 3]);
		expect(tip.x).toBeCloseTo(Math.cos(spray.pitch) * Math.cos(spray.yaw));
		expect(tip.y).toBeCloseTo(Math.sin(spray.pitch));
		expect(tip.z).toBeCloseTo(-Math.cos(spray.pitch) * Math.sin(spray.yaw));
	});
});

describe("rollTowards", () => {
	it("turns a spray's face towards the surface's outside, whichever way it grows", () => {
		const random = new SeededRandom(6);
		for (let i = 0; i < 30; i++) {
			const outward = new Vector3(random.range(-1, 1), random.range(-1, 1), random.range(-1, 1)).normalize();
			const yaw = random.range(-3, 3);
			const pitch = random.range(-1.3, 1.3);
			const growing = new Vector3(Math.cos(pitch) * Math.cos(yaw), Math.sin(pitch), -Math.cos(pitch) * Math.sin(yaw));
			const reachable = outward.clone().addScaledVector(growing, -outward.dot(growing)).normalize();
			const roll = rollTowards(yaw, pitch, outward);
			const spray = { image: PlantImage.CoralPea, x: 0, y: 0, z: 0, yaw, pitch, roll, size: 1, tint: 0, wind: 0 };

			writeSpray({ ...spray, sway: { phase: 0, distance: 0 } }, matrix, new Color());

			const face = new Vector3(0, 1, 0).applyMatrix4(matrix).normalize();
			expect(face.dot(reachable)).toBeCloseTo(1, 5);
		}
	});
});

describe("A stem", () => {
	it("starts the next length exactly where the last one ends, and as thick", () => {
		const { stems } = growSheOak(new SeededRandom(2), base, 5, 0.6);
		const [first, second] = stems;

		expect(first && second).toBeDefined();
		if (!first || !second)
			return;

		writePlantStem(first, matrix, new Color());
		const end = new Vector3(1, 0, 0).applyMatrix4(matrix);
		const rim = new Vector3(1, createPlantStemGeometry().getAttribute("position").getY(7), 0).applyMatrix4(matrix);
		expect(end.x).toBeCloseTo(second.x, 5);
		expect(end.y).toBeCloseTo(second.y, 5);
		expect(end.z).toBeCloseTo(second.z, 5);
		expect(rim.distanceTo(end)).toBeCloseTo(second.radius, 5);
	});
});
