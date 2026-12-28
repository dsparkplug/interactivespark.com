import type { GLTF } from "three/examples/jsm/loaders/GLTFLoader.js";
import {
	Bone,
	BufferGeometry,
	Float32BufferAttribute,
	Group,
	Matrix4,
	Mesh,
	MeshStandardMaterial,
	type Object3D,
	Skeleton,
	SkinnedMesh,
	Uint16BufferAttribute,
	Vector3,
} from "three/webgpu";
import { describe, expect, it } from "vitest";
import { defaultConfig, withConfig } from "../../../test/configs";
import { modelContext } from "../../../test/discoveryLight";
import { generateBareChunk } from "../../../test/forestChunks";
import { gltfOf } from "../../../test/gltf";
import { testGround } from "../../../test/ground";
import { visualFrame } from "../../../test/visualFrame";
import { silkThreadAttribute } from "../../materials/SilkMaterial";
import { toWebSpace } from "../../procedural/webSite";
import { vec3 } from "../../shared/vec3";
import { DiscoveryType } from "../../types/Discovery";
import type { WebSite } from "../../types/WebSite";
import type { DiscoveryVisual } from "./DiscoveryVisual";
import { createOrbWeaver } from "./orbWeaver";
import { plantSpiderFeet, spiderFeet } from "./spiderStance";

const floorHeight = 0.02;
const kneeHeight = 0.25;
// Where each leg's foot points, in degrees from straight ahead, and how high above the ground it starts.
const legs = [
	{ number: 1, angle: 20, height: floorHeight },
	{ number: 2, angle: 55, height: 0.06 },
	{ number: 3, angle: 95, height: 0.04 },
	{ number: 4, angle: 150, height: 0.26 },
];

// A spider with the real model's bones, facing +Z as it does, and a mesh of one triangle for each leg that reaches its
// foot's tip.
function spiderModel(): GLTF {
	const thorax = new Bone();
	thorax.name = "Thorax";
	const head = new Bone();
	head.name = "Head";
	thorax.add(head);
	const bones: Bone[] = [thorax];
	const tips: Vector3[] = [];
	for (const [side, sign] of [["Left", 1], ["Right", -1]] as const) {
		for (const { number, angle, height } of legs) {
			const turn = (angle * Math.PI) / 180;
			const out = new Vector3(Math.sin(turn) * sign, 0, Math.cos(turn));
			const leg = new Bone();
			const shin = new Bone();
			const foot = new Bone();
			leg.name = `${side}Leg${number}`;
			shin.name = `${side}Shin${number}`;
			foot.name = `${side}Foot${number}`;
			const knee = out.clone().multiplyScalar(0.2).setY(kneeHeight);
			const ankle = out.clone().multiplyScalar(0.35).setY((kneeHeight + height) / 2);
			shin.position.copy(knee);
			foot.position.copy(ankle).sub(knee);
			thorax.add(leg);
			leg.add(shin);
			shin.add(foot);
			bones.push(leg, shin, foot);
			tips.push(out.clone().multiplyScalar(0.5).setY(height));
		}
	}

	const geometry = new BufferGeometry();
	const footOf = (index: number): number => 3 + index * 3;
	geometry.setAttribute("position", new Float32BufferAttribute(tips.flatMap(({ x, y, z }) => [x, y, z, x * 0.99, y, z, 0, 0.1, 0]), 3));
	geometry.setAttribute("normal", new Float32BufferAttribute(tips.flatMap(() => [0, 1, 0, 0, 1, 0, 0, 1, 0]), 3));
	geometry.setAttribute("skinIndex", new Uint16BufferAttribute(
		tips.flatMap((_, index) => [footOf(index), 0, 0, 0, footOf(index), 0, 0, 0, 0, 0, 0, 0]),
		4,
	));
	geometry.setAttribute("skinWeight", new Float32BufferAttribute(tips.flatMap(() => [1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0]), 4));

	const scene = new Group();
	const mesh = new SkinnedMesh(geometry, new MeshStandardMaterial());
	scene.add(thorax, mesh);
	scene.updateMatrixWorld(true);
	mesh.bind(new Skeleton(bones), new Matrix4());
	return gltfOf(scene);
}

function orbWeaver(): DiscoveryVisual {
	return createOrbWeaver(spiderModel(), 1, modelContext(DiscoveryType.GardenOrbWeaver));
}

function isMesh(object: Object3D): object is Mesh {
	return object instanceof Mesh;
}

function webMesh(visual: DiscoveryVisual): Mesh {
	let found: Mesh | undefined;
	visual.group.traverse((object) => {
		if (isMesh(object) && object.geometry.hasAttribute(silkThreadAttribute))
			found = object;
	});
	if (!found)
		throw new Error("The spider has no web.");

	return found;
}

function firstWeb(): WebSite {
	const web = generateBareChunk(2, 11, testGround(23), defaultConfig).anchors.find((anchor) => anchor.web)?.web;
	if (!web)
		throw new Error("No web was placed.");

	return web;
}

// Places a spider on a web as DiscoveryStage does.
function place(visual: DiscoveryVisual, web: WebSite, scale: number, settings = defaultConfig.discoveries): void {
	visual.group.position.set(web.hub.x, web.hub.y, web.hub.z);
	visual.group.rotation.set(0, web.facing, 0);
	visual.group.scale.setScalar(scale);
	visual.hang?.(web, scale, settings.web);
	visual.settle({ heightAt: () => 0 });
	visual.update(visualFrame({ settings }));
	visual.group.updateMatrixWorld(true);
}

describe("plantSpiderFeet", () => {
	it("levels all eight feet with the lowest, even under a turned and scaled parent", () => {
		const { scene } = spiderModel();
		const parent = new Group();
		parent.rotation.y = 1.2;
		parent.scale.setScalar(0.3);
		parent.add(scene);

		plantSpiderFeet(scene);

		const feet = spiderFeet(parent);
		expect(feet).toHaveLength(8);
		for (const foot of feet)
			expect(foot.y).toBeCloseTo(floorHeight, 5);
	});
});

describe("OrbWeaver", () => {
	it.each([0.9, 1, 1.1])("rests its feet on the web at scale %d", (scale) => {
		const web = firstWeb();
		const visual = orbWeaver();

		place(visual, web, scale);

		const spider = visual.group.children[0]?.children[0];
		if (!spider)
			throw new Error("The spider is missing.");

		for (const foot of spiderFeet(spider)) {
			const { x, y, z } = spider.localToWorld(foot);
			expect(toWebSpace(web, vec3(x, y, z), vec3()).x).toBeCloseTo(0, 5);
		}
	});

	it("hangs head down, with its back out of the side the web faces", () => {
		const web = firstWeb();
		const visual = orbWeaver();

		place(visual, web, 1);

		const spider = visual.group.children[0]?.children[0];
		const turned = spider?.matrixWorld ?? new Matrix4();
		const head = new Vector3(1, 0, 0).transformDirection(turned);
		const back = new Vector3(0, 1, 0).transformDirection(turned);
		expect(head.y).toBeCloseTo(-1);
		expect(back.x).toBeCloseTo(Math.cos(web.facing));
		expect(back.z).toBeCloseTo(-Math.sin(web.facing));
	});

	it.each([0.9, 1.1])("keeps the web tied to its supports at scale %d", (scale) => {
		const web = firstWeb();
		const visual = orbWeaver();

		place(visual, web, scale);

		const mesh = webMesh(visual);
		const position = mesh.geometry.getAttribute("position");
		const corners = Array.from({ length: position.count }, (_, corner) =>
			new Vector3().fromBufferAttribute(position, corner).applyMatrix4(mesh.matrixWorld));
		for (const { x, y, z } of web.ends)
			expect(Math.min(...corners.map((corner) => corner.distanceTo(new Vector3(x, y, z))))).toBeLessThan(1e-4);
	});

	it("moves the spider with the middle of the web, and the same distance at any scale", () => {
		const settings = withConfig({ discoveries: { web: { swayDistance: 0.05, swaySpeed: 1 } } }).discoveries;
		const web = firstWeb();

		for (const scale of [0.5, 1, 2]) {
			const visual = orbWeaver();
			place(visual, web, scale, settings);
			visual.update(visualFrame({ motionTime: 1.5, settings }));
			visual.group.updateMatrixWorld(true);

			const resting = visual.group.children[0]?.getWorldPosition(new Vector3()) ?? new Vector3();
			const moved = toWebSpace(web, vec3(resting.x, resting.y, resting.z), vec3()).x;
			const material = webMesh(visual).material as unknown as { swell: { value: number } };
			expect(Math.abs(moved)).toBeGreaterThan(0.01);
			expect(Math.abs(moved)).toBeLessThanOrEqual(0.05);
			expect(moved).toBeCloseTo(material.swell.value);
		}
	});

	it("measures the spider's body rather than its web", () => {
		const { body } = orbWeaver();

		expect((body?.top ?? 0) - (body?.bottom ?? 0)).toBeLessThan(0.2);
		expect(body?.bottom).toBeLessThan(0);
	});

	it("hangs a web of its own until it is placed on one, so its material compiles and the preview shows it", () => {
		const visual = orbWeaver();

		visual.update(visualFrame());

		expect(webMesh(visual).geometry.drawRange.count).toBeGreaterThan(0);
		expect(webMesh(visual).visible).toBe(true);
	});
});
