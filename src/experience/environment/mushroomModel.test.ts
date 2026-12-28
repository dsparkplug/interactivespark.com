import { BoxGeometry, Group, Mesh, MeshStandardMaterial, Texture } from "three/webgpu";
import { describe, expect, it, vi } from "vitest";
import { gltfOf } from "../../test/gltf";
import { SparkField } from "../materials/SparkField";
import { mushroomModel } from "./mushroomModel";

const torchShare = new SparkField().mushroomTorchShare;

describe("mushroomModel", () => {
	it("rescales the mesh to stand one unit tall, centred on the origin, and keeps its texture", () => {
		const map = new Texture();
		const scene = new Group();
		const mesh = new Mesh(new BoxGeometry(0.2, 0.5, 0.2), new MeshStandardMaterial({ map }));
		mesh.position.set(3, 2, -1);
		scene.add(mesh);

		const model = mushroomModel(gltfOf(scene), torchShare);
		model?.geometry.computeBoundingBox();
		const bounds = model?.geometry.boundingBox;

		expect(bounds?.min.y).toBeCloseTo(0);
		expect(bounds?.max.y).toBeCloseTo(1);
		expect(((bounds?.min.x ?? 1) + (bounds?.max.x ?? 1)) / 2).toBeCloseTo(0);
		expect(model?.material.map).toBe(map);
	});

	it("gives its material the share of the torch it is given", () => {
		const scene = new Group();
		scene.add(new Mesh(new BoxGeometry(0.2, 0.5, 0.2), new MeshStandardMaterial()));

		const model = mushroomModel(gltfOf(scene), torchShare);

		expect(model?.material.torchShare).toBe(torchShare);
	});

	it("gives up on a model without a mesh, and says why", () => {
		const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);

		const model = mushroomModel(gltfOf(new Group()), torchShare);

		expect(model).toBeNull();
		expect(warn).toHaveBeenCalledWith(expect.stringMatching(/no mesh/));
	});

	it("gives up on a flat model, and says why", () => {
		const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
		const scene = new Group();
		scene.add(new Mesh(new BoxGeometry(1, 0, 1), new MeshStandardMaterial()));

		const model = mushroomModel(gltfOf(scene), torchShare);

		expect(model).toBeNull();
		expect(warn).toHaveBeenCalledWith(expect.stringMatching(/no height/));
	});
});
