import type { GLTF } from "three/examples/jsm/loaders/GLTFLoader.js";
import {
	Bone,
	Box3,
	BoxGeometry,
	Float32BufferAttribute,
	Group,
	Mesh,
	MeshBasicMaterial,
	MeshStandardMaterial,
	type Object3D,
	Skeleton,
	SkinnedMesh,
	Uint16BufferAttribute,
	Vector3,
} from "three/webgpu";
import { describe, expect, it, vi } from "vitest";
import { discoveryLight } from "../../../test/discoveryLight";
import { frame } from "../../../test/frames";
import { boxModel, gltfOf, skinnedModel } from "../../../test/gltf";
import { visualFrame } from "../../../test/visualFrame";
import { DiscoveryMaterial } from "../../materials/DiscoveryMaterial";
import { vec3 } from "../../shared/vec3";
import { ModelAxis, ModelDimension } from "../../types/Assets";
import { DiscoveryType, ModelOrientation } from "../../types/Discovery";
import type { VisualFrame } from "./DiscoveryVisual";
import { GltfDiscoveryModel, type GltfModelOptions } from "./GltfDiscoveryModel";

const slope = { heightAt: (x: number, z: number) => 0.3 * x - 0.2 * z };

// A skinned snake lying along +X: a root, two forebody bones and a head, with a body mesh bound to the root.
function snakeModel(): GLTF {
	const scene = new Group();
	const root = new Bone();
	const bones = [root];
	for (const name of ["Front1", "Front2", "Head"]) {
		const bone = new Bone();
		bone.name = name;
		bone.position.x = bones.length === 1 ? 0.1 : 0.2;
		bones.at(-1)?.add(bone);
		bones.push(bone);
	}
	const geometry = new BoxGeometry(0.6, 0.05, 0.05).translate(0.3, 0.025, 0);
	const vertices = geometry.getAttribute("position").count;
	geometry.setAttribute("skinIndex", new Uint16BufferAttribute(new Uint16Array(vertices * 4), 4));
	geometry.setAttribute("skinWeight", new Float32BufferAttribute(Array.from({ length: vertices }, () => [1, 0, 0, 0]).flat(), 4));
	const mesh = new SkinnedMesh(geometry, new MeshStandardMaterial());
	mesh.add(root);
	mesh.bind(new Skeleton(bones));
	scene.add(mesh);
	return gltfOf(scene);
}

function meshes(model: GltfDiscoveryModel): Object3D[] {
	return model.group.getObjectsByProperty("isMesh", true);
}

const standing: GltfModelOptions = { size: 1, dimension: ModelDimension.Height, orientation: ModelOrientation.Profile };

function placed(options: GltfModelOptions, y: number): GltfDiscoveryModel {
	const model = new GltfDiscoveryModel(boxModel(), options, 1, discoveryLight(DiscoveryType.Kangaroo));
	model.group.position.set(1, y, 2);
	model.group.rotation.y = 0.7;
	model.group.updateWorldMatrix(true, true);
	return model;
}

function baseHeight(model: GltfDiscoveryModel): number {
	model.group.updateWorldMatrix(true, true);
	return new Box3().setFromObject(model.group).min.y;
}

const snake: GltfModelOptions = {
	size: 0.6,
	dimension: ModelDimension.Length,
	orientation: ModelOrientation.Profile,
	rim: 0.3,
	threat: {
		head: "Head",
		lift: [{ bone: "Front1", share: 0.4 }, { bone: "Front2", share: -0.4 }],
		turn: [{ bone: "Front2", share: 0.4 }],
		tongue: { mouth: [0.55, 0.03, 0], length: 0.05, colour: "#000000" },
	},
};

function visualAt(time: number, overrides: Partial<VisualFrame>): VisualFrame {
	return visualFrame({ time, motionTime: time, camera: vec3(0.3, 1, 3), spark: vec3(0.4, 0.2, -2), roused: 1, ...overrides });
}

// Runs the model for some seconds from a time, and returns the time it reached.
function run(model: GltfDiscoveryModel, from: number, seconds: number, overrides: Partial<VisualFrame>): number {
	let time = from;
	for (; time < from + seconds; time += frame)
		model.update(visualAt(time, overrides));
	return time;
}

function headPosition(model: GltfDiscoveryModel): Vector3 {
	model.group.updateMatrixWorld(true);
	return model.group.getObjectByName("Head")?.getWorldPosition(new Vector3()) ?? new Vector3(Number.NaN);
}

// The snake with a coded idle that turns its forebody, and no threat display.
const swaying: GltfModelOptions = {
	...snake,
	threat: undefined,
	idle: [{ bone: "Front1", axis: ModelAxis.Up, amplitude: 0.3, speed: 2 }],
};

// The largest distance the head moves in one frame over some seconds of animation.
function largestStep(model: GltfDiscoveryModel, from: number, seconds: number): number {
	let largest = 0;
	let last = headPosition(model);
	for (let time = from; time < from + seconds; time += frame) {
		model.update(visualAt(time, {}));
		const next = headPosition(model);
		largest = Math.max(largest, next.distanceTo(last));
		last = next;
	}
	return largest;
}

const far = { roused: 0 };
const close = { roused: 1 };
const dark = { animate: false, roused: 0 };

describe("GltfDiscoveryModel", () => {
	it("records the body it is fitted to, measured from the spot its feet stand on", () => {
		const perched = { ...standing, size: 0.4, footHeight: 0.25 };

		const { body } = new GltfDiscoveryModel(boxModel(), perched, 1, discoveryLight(DiscoveryType.Frogmouth));

		expect(body.bottom).toBeCloseTo(-0.1, 6);
		expect(body.top).toBeCloseTo(0.3, 6);
		expect(body.side).toBeCloseTo(0.2, 6);
	});

	it("stands a model forward of its middle by its foot offset", () => {
		const perched = { ...standing, footForward: 0.1 };

		const { group } = new GltfDiscoveryModel(boxModel(), perched, 1, discoveryLight(DiscoveryType.CrimsonRosella));
		const centre = new Box3().setFromObject(group).getCenter(new Vector3());

		expect(centre.x).toBeCloseTo(-0.1, 6);
		expect(centre.z).toBeCloseTo(0, 6);
	});

	it("leaves a model up a tree where it was placed rather than pulling it down to the ground", () => {
		const koala = placed({ size: 0.7, dimension: ModelDimension.Height, orientation: ModelOrientation.Anchor }, 3);

		koala.settle(slope);

		expect(baseHeight(koala)).toBeCloseTo(3);
	});

	it("lifts a model with a footing to the ground beneath it", () => {
		const bike = placed({ size: 1.85, dimension: ModelDimension.Length, orientation: ModelOrientation.AgainstTree, footing: 1.2 }, 0);

		bike.settle(slope);

		const centre = bike.group.children[0]?.getWorldPosition(bike.group.position.clone());
		expect(centre?.y).toBeCloseTo(slope.heightAt(centre?.x ?? 0, centre?.z ?? 0), 2);
		expect(centre?.y).not.toBeCloseTo(0);
	});

	it("leaves a model without a skeleton to be culled like any other mesh", () => {
		const model = new GltfDiscoveryModel(boxModel(), standing, 1, discoveryLight(DiscoveryType.Kangaroo));

		expect(meshes(model).map((mesh) => mesh.frustumCulled)).toEqual([true]);
	});

	it("never culls a skinned model, whose animation can carry it outside its first bounds", () => {
		const model = new GltfDiscoveryModel(skinnedModel(), standing, 1, discoveryLight(DiscoveryType.Kangaroo));

		expect(meshes(model).map((mesh) => mesh.frustumCulled)).toEqual([false]);
	});

	it("warns in development when a configured bone is missing", () => {
		const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);

		new GltfDiscoveryModel(
			boxModel(),
			{ ...standing, glow: { bone: "Head", offset: [0, 0, 0], colour: "#ffffff", size: 0.1, intensity: 1 } },
			1,
			discoveryLight(DiscoveryType.Kangaroo),
		);

		expect(warn).toHaveBeenCalledWith("The model has no bone named Head.");
	});

	it("warns in development when its animation clip is missing", () => {
		const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);

		new GltfDiscoveryModel(boxModel(), { ...standing, animation: "idle" }, 1, discoveryLight(DiscoveryType.Hiker));

		expect(warn).toHaveBeenCalledWith("The model has no animation clip named idle.");
	});

	it("warns in development when a mesh keeps a material the torch cannot light", () => {
		const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
		const scene = new Group();
		scene.add(new Mesh(new BoxGeometry(1, 1, 1), new MeshBasicMaterial()));

		new GltfDiscoveryModel(gltfOf(scene), standing, 1, discoveryLight(DiscoveryType.Kangaroo));

		expect(warn).toHaveBeenCalledWith("The model keeps a MeshBasicMaterial, which the torch and the darkness do not reach.");
	});

	it("converts every material of a multi-material mesh in place, so its geometry groups keep their materials", () => {
		vi.spyOn(console, "warn").mockImplementation(() => undefined);
		const unlit = new MeshBasicMaterial();
		const scene = new Group();
		scene.add(new Mesh(new BoxGeometry(1, 1, 1), [unlit, new MeshStandardMaterial()]));

		const model = new GltfDiscoveryModel(gltfOf(scene), standing, 1, discoveryLight(DiscoveryType.Kangaroo));

		const [mesh] = meshes(model);
		const materials: unknown = mesh instanceof Mesh ? mesh.material : null;
		expect(materials).toEqual([unlit, expect.any(DiscoveryMaterial)]);
		expect(Array.isArray(materials) && materials[0]).toBe(unlit);
	});

	it("holds its threat display still when motion is 0, however close the spark comes", () => {
		const model = new GltfDiscoveryModel(snakeModel(), snake, 1, discoveryLight(DiscoveryType.RedBellyBlackSnake));
		run(model, 0, frame, far);
		const rest = headPosition(model);

		run(model, frame, 3, { ...close, motion: 0 });

		expect(headPosition(model).distanceTo(rest)).toBeLessThan(1e-9);
	});

	it("reappears at rest when it is placed again after rearing", () => {
		const model = new GltfDiscoveryModel(snakeModel(), snake, 1, discoveryLight(DiscoveryType.RedBellyBlackSnake));
		run(model, 0, frame, far);
		const rest = headPosition(model);
		const time = run(model, frame, 3, close);
		const reared = headPosition(model);

		model.settle({ heightAt: () => 0 });
		run(model, time + 60, frame, dark);

		expect(reared.distanceTo(rest)).toBeGreaterThan(0.01);
		expect(headPosition(model).distanceTo(rest)).toBeLessThan(1e-9);
	});

	it("keeps lowering a roused display in darkness, so it is at rest when next seen", () => {
		const model = new GltfDiscoveryModel(snakeModel(), snake, 1, discoveryLight(DiscoveryType.RedBellyBlackSnake));
		run(model, 0, frame, far);
		const rest = headPosition(model);
		const time = run(model, frame, 3, close);

		run(model, time, 20, dark);

		expect(headPosition(model).distanceTo(rest)).toBeLessThan(1e-3);
	});

	it("resumes a coded idle from the pose it held in the dark, without a jump", () => {
		const model = new GltfDiscoveryModel(snakeModel(), swaying, 1, discoveryLight(DiscoveryType.RedBellyBlackSnake));
		const time = run(model, 0, 1, {});
		const animating = largestStep(model, time, 1);
		const held = headPosition(model);

		const resumed = run(model, time + 1, 3.7, dark);
		model.update(visualAt(resumed, {}));

		expect(headPosition(model).distanceTo(held)).toBeLessThan(animating * 1.5);
	});

	it("runs a coded idle at the pace of motion, at its full size", () => {
		const full = new GltfDiscoveryModel(snakeModel(), swaying, 1, discoveryLight(DiscoveryType.RedBellyBlackSnake));
		const slowed = new GltfDiscoveryModel(snakeModel(), swaying, 1, discoveryLight(DiscoveryType.RedBellyBlackSnake));

		run(full, 0, 1, {});
		run(slowed, 0, 2, { motion: 0.5 });

		expect(headPosition(slowed).distanceTo(headPosition(full))).toBeLessThan(0.01);
	});

	it("outlines its tongue as lightly as its body", () => {
		const model = new GltfDiscoveryModel(snakeModel(), snake, 1, discoveryLight(DiscoveryType.RedBellyBlackSnake));

		const rims = model.group.getObjectsByProperty("isMesh", true)
			.map((mesh) => (mesh instanceof Mesh && mesh.material instanceof DiscoveryMaterial ? mesh.material.rimStrength.value : null));

		expect(rims).toEqual([0.3, 0.3]);
	});

	it("tips a model with a footing across to follow a slope along Z", () => {
		const model = new GltfDiscoveryModel(boxModel(), { ...standing, footingAcross: 0.5 }, 1, discoveryLight(DiscoveryType.Kangaroo));
		model.group.position.set(1, 0, 2);
		model.group.updateWorldMatrix(true, true);

		model.settle(slope);

		expect(model.group.children[0]?.rotation.x).toBeCloseTo(Math.atan(0.2), 3);
	});
});
