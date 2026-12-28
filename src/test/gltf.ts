import type { GLTF } from "three/examples/jsm/loaders/GLTFLoader.js";
import {
	AnimationClip,
	Bone,
	BoxGeometry,
	Float32BufferAttribute,
	Group,
	Mesh,
	MeshStandardMaterial,
	type Object3D,
	Skeleton,
	SkinnedMesh,
	Uint16BufferAttribute,
} from "three/webgpu";

// A loaded model holding only the given scene, with no animations.
export function gltfOf(scene: Group): GLTF {
	return { scene, scenes: [scene], animations: [], cameras: [], asset: {}, parser: {}, userData: {} } as unknown as GLTF;
}

// A loaded model of a one-metre box.
export function boxModel(): GLTF {
	const scene = new Group();
	scene.add(new Mesh(new BoxGeometry(1, 1, 1), new MeshStandardMaterial()));
	return gltfOf(scene);
}

// A loaded model of a one-metre box skinned to a single bone.
export function skinnedModel(): GLTF {
	const scene = new Group();
	const bone = new Bone();
	const geometry = new BoxGeometry(1, 1, 1);
	const vertices = geometry.getAttribute("position").count;
	geometry.setAttribute("skinIndex", new Uint16BufferAttribute(new Uint16Array(vertices * 4), 4));
	geometry.setAttribute("skinWeight", new Float32BufferAttribute(Array.from({ length: vertices }, () => [1, 0, 0, 0]).flat(), 4));
	const mesh = new SkinnedMesh(geometry, new MeshStandardMaterial());
	mesh.add(bone);
	mesh.bind(new Skeleton([bone]));
	scene.add(mesh);
	return gltfOf(scene);
}

// A model root that grows any bone a part asks for, as a chain, so eyes, glows, tongues and idle motions are all built
// and hung where they would be on the real model. A clone keeps the class, so the copy each model makes grows bones too.
class EveryBone extends Group {
	private _last: Object3D = this;

	// Overridden rather than getObjectByName, because a search that starts above this root reaches it only here.
	override getObjectByProperty(property: string, value: unknown): Object3D | undefined {
		const found = super.getObjectByProperty(property, value);
		if (found || property !== "name")
			return found;

		const bone = new Bone();
		bone.name = String(value);
		bone.position.x = 0.1;
		this._last.add(bone);
		this._last = bone;
		return bone;
	}
}

// A loaded model of a one-metre box with every bone the code asks for and an empty clip of each name.
export function completeModel(clipNames: readonly string[]): GLTF {
	const scene = new EveryBone();
	scene.add(...boxModel().scene.children);
	return { ...gltfOf(scene), animations: clipNames.map((name) => new AnimationClip(name, 1, [])) };
}
