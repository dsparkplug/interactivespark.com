import {
	add,
	attribute,
	mat3,
	normalLocal,
	OnObjectUpdate,
	positionLocal,
	reference,
	referenceBuffer,
	tangentLocal,
	vec4,
} from "three/tsl";
import { type Node, type NodeBuilder, type Skeleton, SkinnedMesh } from "three/webgpu";

// The types miss the element() that a reference buffer has at runtime.
interface BoneArray {
	element(index: Node): Node<"mat4">;
}

// WebGL2 guarantees uniform blocks of at least 16 KB. Larger skeletons need three's bone texture instead.
const smallestUniformBlock = 16384;
const bytesPerBone = 64;

export function fitsSkinning(skeleton: Skeleton): boolean {
	return skeleton.bones.length * bytesPerBone <= smallestUniformBlock;
}

// Skins the position, normal and tangent with one blended matrix, built once. Three's own skinning writes the normal
// as a single expression that blends the bones three times over, and some Android GPU compilers (on both WebGL and
// WebGPU) turn that into NaN, which tone mapping shows as a flat, glowing silhouette.
export function applySkinning(builder: NodeBuilder, skeleton: Skeleton): Node {
	OnObjectUpdate(({ object }) => {
		if (object instanceof SkinnedMesh)
			object.skeleton.update();
	});

	// A null object reads the mesh being drawn, so meshes sharing the material keep their own bind matrices.
	const bones = referenceBuffer("skeleton.boneMatrices", "mat4", skeleton.bones.length, null) as unknown as BoneArray;
	const index = attribute("skinIndex", "uvec4");
	const weight = attribute("skinWeight", "vec4");
	const blended = add(
		bones.element(index.x).mul(weight.x),
		bones.element(index.y).mul(weight.y),
		bones.element(index.z).mul(weight.z),
		bones.element(index.w).mul(weight.w),
	);
	const skin = reference("bindMatrixInverse", "mat4", null).mul(blended).mul(reference("bindMatrix", "mat4", null)).toVar("skinMatrix");
	const rotation = mat3(skin).toVar("skinRotation");

	positionLocal.assign(skin.mul(vec4(positionLocal, 1)).xyz);
	normalLocal.assign(rotation.mul(normalLocal));
	if (builder.geometry?.hasAttribute("tangent"))
		tangentLocal.assign(rotation.mul(tangentLocal));
	return positionLocal;
}
