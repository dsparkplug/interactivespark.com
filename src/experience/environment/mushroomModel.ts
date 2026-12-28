import type { GLTF } from "three/examples/jsm/loaders/GLTFLoader.js";
import { BufferAttribute, type BufferGeometry, Mesh, type Node, type Object3D, Texture } from "three/webgpu";
import { SetupWarning } from "../../types/SetupWarning";
import { MushroomMaterial } from "../materials/MushroomMaterial";

function isMesh(object: Object3D): object is Mesh {
	return object instanceof Mesh;
}

// The model ships with quantised attributes, which are normalised integers that cannot hold the rescaled positions.
function withFloatAttributes(geometry: BufferGeometry): BufferGeometry {
	for (const [name, source] of Object.entries(geometry.attributes)) {
		if (source.array instanceof Float32Array)
			continue;

		const values = new Float32Array(source.count * source.itemSize);
		for (let i = 0; i < source.count; i++) {
			for (let component = 0; component < source.itemSize; component++)
				values[i * source.itemSize + component] = source.getComponent(i, component);
		}
		geometry.setAttribute(name, new BufferAttribute(values, source.itemSize));
	}
	return geometry;
}

export interface MushroomModel {
	geometry: BufferGeometry;
	material: MushroomMaterial;
}

// The mushroom's mesh, rescaled to stand one unit tall on the origin so an instance's scale is its height.
export function mushroomModel(gltf: GLTF, torchShare: Node<"float">): MushroomModel | null {
	gltf.scene.updateMatrixWorld(true);
	const source = gltf.scene.getObjectsByProperty("isMesh", true).find(isMesh);
	if (!source) {
		console.warn(`${SetupWarning.MushroomShape} mesh; the forest goes without mushrooms.`);
		return null;
	}

	const geometry = withFloatAttributes(source.geometry.clone()).applyMatrix4(source.matrixWorld);
	geometry.computeBoundingBox();
	const bounds = geometry.boundingBox;
	const height = bounds ? bounds.max.y - bounds.min.y : 0;
	if (!bounds || height <= 0) {
		console.warn(`${SetupWarning.MushroomShape} height; the forest goes without mushrooms.`);
		return null;
	}

	geometry.translate(-(bounds.min.x + bounds.max.x) / 2, -bounds.min.y, -(bounds.min.z + bounds.max.z) / 2);
	geometry.scale(1 / height, 1 / height, 1 / height);
	const sourceMaterial = source.material;
	const map = !Array.isArray(sourceMaterial) && "map" in sourceMaterial && sourceMaterial.map instanceof Texture
		? sourceMaterial.map
		: null;
	return { geometry, material: new MushroomMaterial(map, torchShare) };
}
