import { Box3, type Object3D, PerspectiveCamera, Vector3 } from "three/webgpu";
import { describe, expect, it, vi } from "vitest";
import { defaultConfig } from "../../test/configs";
import { AssetLibrary } from "../assets/AssetLibrary";
import type { ModelContext } from "../discoveries/models/DiscoveryVisual";
import { SparkField } from "../materials/SparkField";
import { DiscoveryType } from "../types/Discovery";
import { PreviewStage } from "./PreviewStage";

const visualName = "preview-visual";

// Every model is a one-metre box in a group named so the test can count the copies on the stage, except the frogmouth,
// which is a skinned box centred on its origin that the real model class moves up to stand on its feet.
vi.mock("../discoveries/models/registry", async () => {
	const { BoxGeometry, Group, Mesh, MeshBasicMaterial } = await import("three/webgpu");
	const { skinnedModel } = await import("../../test/gltf");
	const { GltfDiscoveryModel } = await import("../discoveries/models/GltfDiscoveryModel");
	const { ModelDimension } = await import("../types/Assets");
	const { DiscoveryType, ModelOrientation } = await import("../types/Discovery");
	return {
		discoveryVariantCount: () => 1,
		createDiscoveryVisual: (type: DiscoveryType, _variant: number, { light }: ModelContext) => {
			if (type === DiscoveryType.Frogmouth) {
				const standing = { size: 1, dimension: ModelDimension.Height, orientation: ModelOrientation.Front };
				return new GltfDiscoveryModel(skinnedModel(), standing, 1, light);
			}

			const group = new Group();
			group.name = visualName;
			group.add(new Mesh(new BoxGeometry(1, 1, 1), new MeshBasicMaterial()));
			return {
				group,
				orientation: ModelOrientation.Profile,
				body: { bottom: 0, top: 1, side: 0.5 },
				update: () => undefined,
				dispose: () => undefined,
			};
		},
	};
});

const options = { scales: [1, 2], eyeshine: true, threat: false };

function placedCopies(stage: PreviewStage): number {
	return stage.group.getObjectsByProperty("name", visualName).length;
}

function drawStage(stage: PreviewStage, time: number, camera = new PerspectiveCamera()): void {
	stage.update(new SparkField(), new AssetLibrary(512, () => defaultConfig.downloads), defaultConfig, camera, time);
}

// Updates the matrices as the renderer does before it draws, so the bounds are those of the models on screen.
function drawnBounds(stage: PreviewStage): Box3 {
	stage.group.updateMatrixWorld(true);
	const bounds = new Box3();
	stage.group.getObjectsByProperty("isSkinnedMesh", true).forEach((mesh: Object3D) => bounds.expandByObject(mesh, true));
	return bounds;
}

function cornersOf({ min, max }: Box3): Vector3[] {
	return [min.x, max.x].flatMap((x) => [min.y, max.y].flatMap((y) => [min.z, max.z].map((z) => new Vector3(x, y, z))));
}

describe("PreviewStage", () => {
	it("removes its models when disposed", () => {
		const stage = new PreviewStage([DiscoveryType.Kangaroo], options, defaultConfig.discoveries);
		stage.markReady(DiscoveryType.Kangaroo, 0);
		drawStage(stage, 0);

		stage.dispose();

		expect(placedCopies(stage)).toBe(0);
	});

	it("places each model once again when reused after being disposed", () => {
		const stage = new PreviewStage([DiscoveryType.Kangaroo], options, defaultConfig.discoveries);
		stage.markReady(DiscoveryType.Kangaroo, 0);
		drawStage(stage, 0);

		stage.dispose();
		drawStage(stage, 0.1);

		expect(placedCopies(stage)).toBe(options.scales.length);
	});

	it.each([{ scales: [1] }, { scales: [1, 2] }])("centres a skinned species in view and fits all of it at scales $scales", ({ scales }) => {
		// Arrange
		const stage = new PreviewStage([DiscoveryType.Frogmouth], { ...options, scales }, defaultConfig.discoveries);
		const camera = new PerspectiveCamera();
		stage.markReady(DiscoveryType.Frogmouth, 0);

		// Act
		drawStage(stage, 0, camera);

		// Assert
		camera.updateMatrixWorld();
		const bounds = drawnBounds(stage);
		const centre = bounds.getCenter(new Vector3()).project(camera);
		expect(centre.x).toBeCloseTo(0);
		expect(centre.y).toBeCloseTo(0);
		const reach = cornersOf(bounds).map((corner) => corner.project(camera)).map(({ x, y }) => Math.max(Math.abs(x), Math.abs(y)));
		expect(Math.max(...reach)).toBeLessThan(1);
	});
});
