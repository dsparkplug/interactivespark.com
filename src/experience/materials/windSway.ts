import { attribute, sin, vec3 } from "three/tsl";
import type { Node } from "three/webgpu";
import { treeCrossSway, treeSwaySpeed } from "../shared/treeSway";
import { seedPhase } from "./instanceSeed";
import type { SparkField } from "./SparkField";

// A second, faster sine at an unrelated rate keeps the gusts from looking periodic.
const gustHarmonicSpeed = 2.3;
const gustHarmonicPhase = 1.7;
const gustHarmonicStrength = 0.35;
// Cards flutter less across the wind than along it.
const crossFlutter = 0.5;

// A leaf card's per-instance values from its tree: the tree's instance seed and the height share of its hang point.
export const treeSwayAttribute = "treeSway";

// The grass wind's gusts at a card, from about -1.35 to 1.35.
export function gust(field: SparkField, phase: Node<"float">, speed: Node<"float">): Node<"float"> {
	const harmonic = sin(field.time.mul(speed.mul(gustHarmonicSpeed)).add(phase.mul(gustHarmonicPhase)));
	return sin(field.time.mul(speed).add(phase)).add(harmonic.mul(gustHarmonicStrength));
}

// A card's flutter in metres along the wind, with less across it.
export function flutter(distance: Node<"float">): Node<"vec3"> {
	return vec3(distance, 0, distance.mul(crossFlutter));
}

// A sway along the wind and less across it, of a distance in metres scaled by a share.
function swayBy(
	field: SparkField,
	phase: Node<"float">,
	distance: Node<"float">,
	share: Node<"float">,
	speed: Node<"float"> | number,
): Node<"vec3"> {
	const sway = sin(field.time.mul(speed).add(phase)).mul(distance).mul(share);
	return vec3(sway, 0, sway.mul(treeCrossSway));
}

// shared/treeSway.ts on the GPU: a tree's sway in world metres, along the wind and less across it.
export function windSway(field: SparkField, phase: Node<"float">, height: Node<"float">): Node<"vec3"> {
	return swayBy(field, phase, field.treeSway, height.mul(height), treeSwaySpeed);
}

// A native plant's sway of a distance in metres, at the trees' speed slowed for reduced motion.
export function plantSway(field: SparkField, phase: Node<"float">, distance: Node<"float">): Node<"vec3"> {
	return swayBy(field, phase, distance, field.plantSway, field.plantSwaySpeed);
}

// The sway of the point a leaf card hangs from, which is its tree's sway at that height.
export function hangPointSway(field: SparkField): Node<"vec3"> {
	const tree = attribute<"vec2">(treeSwayAttribute, "vec2");
	return windSway(field, seedPhase(tree.x), tree.y);
}
