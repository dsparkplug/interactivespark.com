import { attribute, hash } from "three/tsl";
import type { Node } from "three/webgpu";
import { instanceSeedAttribute } from "../shared/InstancedChunkLayer";

const fullTurn = Math.PI * 2;
// A float32 holds every whole number below 2^24 exactly, so a seed of k / 2^24 scales back to k on the GPU.
export const instanceSeedSteps = 2 ** 24;

export function instanceSeed(): Node<"float"> {
	return attribute(instanceSeedAttribute, "float");
}

export function seedPhase(seed: Node<"float">): Node<"float"> {
	return seed.mul(fullTurn);
}

// A random angle for each instance, so trees, leaves and fungi sway or breathe out of step with one another.
export function instancePhase(): Node<"float"> {
	return seedPhase(instanceSeed());
}

// A second random value for a seed, from 0 to 1, independent of its phase.
export function seedChance(seed: Node<"float">, salt: number): Node<"float"> {
	return hash(seed.mul(instanceSeedSteps).add(salt));
}
