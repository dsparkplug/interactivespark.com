import { type Color, Euler, type Matrix4, Quaternion, Vector3 } from "three/webgpu";
import { barkTreeAttribute, noTree } from "../materials/BarkMaterial";
import { instanceSeedSteps } from "../materials/instanceSeed";
import { treeSwayAttribute } from "../materials/windSway";
import { hash3 } from "../procedural/seededRandom";
import { rootNominalRadius } from "../procedural/stubShape";
import type { InstanceExtra } from "../shared/InstancedChunkLayer";
import type {
	CanopyInstance,
	ForestChunk,
	FungusInstance,
	FungusPoolInstance,
	GrassInstance,
	MushroomInstance,
	RockInstance,
	RootInstance,
	SignInstance,
	StumpInstance,
	TimberInstance,
	TreeInstance,
} from "../types/ForestChunk";

const position = new Vector3();
const scale = new Vector3();
const rotation = new Quaternion();
const euler = new Euler();

const fullTurn = Math.PI * 2;
// Positions are hashed to the millimetre.
const seedPrecision = 1000;

// A random value from 0 to 1 that depends only on where an item stands.
export function positionSeed(x: number, z: number): number {
	const hash = hash3(Math.round(x * seedPrecision), Math.round(z * seedPrecision), 0);
	return (hash >>> 8) / instanceSeedSteps;
}

export function tintColour(colour: Color, tint: number, spread: number): void {
	const brightness = 1 - spread / 2 + tint * spread;
	colour.setRGB(brightness * (1 + (tint - 0.5) * 0.08), brightness, brightness * (1 - (tint - 0.5) * 0.08));
}

function treeWidth(tree: TreeInstance): number {
	return tree.height * tree.girth;
}

function rootWidth(root: RootInstance): number {
	return root.radius / rootNominalRadius;
}

// Euler order ZXY matches treeLocalToWorld, which places canopy clusters on these trunks.
export function writeTree(tree: TreeInstance, matrix: Matrix4, colour: Color): number {
	position.set(tree.x, tree.y, tree.z);
	rotation.setFromEuler(euler.set(tree.leanX, tree.rotation, tree.leanZ, "ZXY"));
	scale.set(treeWidth(tree), tree.height, treeWidth(tree));
	matrix.compose(position, rotation, scale);
	tintColour(colour, tree.tint, 0.4);
	return positionSeed(tree.x, tree.z);
}

export const treeBark: InstanceExtra<TreeInstance> = {
	name: barkTreeAttribute,
	itemSize: 3,
	write: (tree, attribute, index) => attribute.setXYZ(index, treeWidth(tree), positionSeed(tree.x, tree.z), tree.height),
};

// A dead stub and the tree it is on, if that is known.
export interface TreeStub {
	perch: RootInstance;
	tree: TreeInstance | undefined;
}

// A stub's tree is the one recorded by the first anchor on it.
export function stubsOf(chunk: Pick<ForestChunk, "perches" | "anchors">): TreeStub[] {
	const trees = new Map<RootInstance, TreeInstance | undefined>();
	for (const { perch, tree } of chunk.anchors) {
		if (perch && !trees.has(perch))
			trees.set(perch, tree);
	}
	return chunk.perches.map((perch) => ({ perch, tree: trees.get(perch) }));
}

export function writeStub({ perch }: TreeStub, matrix: Matrix4, colour: Color): number {
	return writeRoot(perch, matrix, colour);
}

// Stubs map their bark along their length, as branches do, so the bark ignores their width. They match their tree.
export const stubBark: InstanceExtra<TreeStub> = {
	name: barkTreeAttribute,
	itemSize: 3,
	write: ({ perch, tree }, attribute, index) =>
		attribute.setXYZ(index, rootWidth(perch), tree ? positionSeed(tree.x, tree.z) : noTree, perch.length),
};

// A stump's bark runs around it by its radius, as a trunk's does by its width.
export const stumpBark: InstanceExtra<StumpInstance> = {
	name: barkTreeAttribute,
	itemSize: 3,
	write: (stump, attribute, index) => attribute.setXYZ(index, stump.radius, noTree, stump.height),
};

// Draws both a stump's bark and its sawn top.
export function writeStump(stump: StumpInstance, matrix: Matrix4, colour: Color): number {
	position.set(stump.x, stump.y, stump.z);
	rotation.setFromEuler(euler.set(0, stump.rotation, 0));
	scale.set(stump.radius, stump.height, stump.radius);
	matrix.compose(position, rotation, scale);
	tintColour(colour, stump.tint, 0.3);
	return positionSeed(stump.x, stump.z);
}

export function writeCanopy(canopy: CanopyInstance, matrix: Matrix4, colour: Color): number {
	position.set(canopy.x, canopy.y, canopy.z);
	rotation.setFromEuler(euler.set(canopy.tilt, canopy.rotation, 0, "YXZ"));
	scale.setScalar(canopy.size);
	matrix.compose(position, rotation, scale);
	tintColour(colour, canopy.tint, 0.5);
	return positionSeed(canopy.x, canopy.z);
}

// A leaf card follows its tree's sway: the tree's seed, as writeTree gives it, and the hang point's height share.
export const canopySway: InstanceExtra<CanopyInstance> = {
	name: treeSwayAttribute,
	itemSize: 2,
	write: (canopy, attribute, index) => attribute.setXY(index, positionSeed(canopy.treeX, canopy.treeZ), canopy.swayHeight),
};

export function writeRock(rock: RockInstance, matrix: Matrix4, colour: Color): number {
	position.set(rock.x, rock.y, rock.z);
	rotation.setFromEuler(euler.set(0, rock.rotation, 0));
	scale.set(rock.size, rock.size * rock.squash, rock.size);
	matrix.compose(position, rotation, scale);
	tintColour(colour, rock.tint, 0.5);
	return positionSeed(rock.x, rock.z);
}

export function writeGrass(grass: GrassInstance, matrix: Matrix4, colour: Color): number {
	position.set(grass.x, grass.y, grass.z);
	rotation.setFromEuler(euler.set(0, grass.rotation, 0));
	scale.set(grass.height * 0.9, grass.height, grass.height * 0.9);
	matrix.compose(position, rotation, scale);
	tintColour(colour, grass.tint, 0.6);
	return positionSeed(grass.x, grass.z);
}

export function writeFungus(fungus: FungusInstance, matrix: Matrix4, colour: Color): number {
	position.set(fungus.x, fungus.y, fungus.z);
	rotation.setFromEuler(euler.set(0, fungus.rotation, fungus.tilt, "YZX"));
	scale.set(fungus.size, fungus.size, fungus.size);
	matrix.compose(position, rotation, scale);
	tintColour(colour, fungus.tint, 0.3);
	return fungus.phase / fullTurn;
}

export function writeFungusPool(pool: FungusPoolInstance, matrix: Matrix4, colour: Color): number {
	position.set(pool.x, pool.y, pool.z);
	rotation.setFromEuler(euler.set(0, pool.rotation, 0));
	scale.setScalar(pool.radius);
	matrix.compose(position, rotation, scale);
	colour.setRGB(1, 1, 1);
	return pool.phase / fullTurn;
}

export function writeMushroom(mushroom: MushroomInstance, matrix: Matrix4, colour: Color): number {
	position.set(mushroom.x, mushroom.y, mushroom.z);
	rotation.setFromEuler(euler.set(mushroom.tiltX, mushroom.rotation, mushroom.tiltZ, "YXZ"));
	scale.setScalar(mushroom.height);
	matrix.compose(position, rotation, scale);
	tintColour(colour, mushroom.tint, 0.3);
	return positionSeed(mushroom.x, mushroom.z);
}

export function writeRoot(root: RootInstance, matrix: Matrix4, colour: Color): number {
	position.set(root.x, root.y, root.z);
	rotation.setFromEuler(euler.set(0, root.yaw, root.pitch, "YZX"));
	scale.set(root.length, rootWidth(root), rootWidth(root));
	matrix.compose(position, rotation, scale);
	tintColour(colour, root.tint, 0.4);
	return positionSeed(root.x, root.z);
}

// Which of the stub shapes a perch takes, from its position with the axes swapped, so the shape is unrelated to the
// instance seed writeRoot gives it.
export function stubFormOf(perch: RootInstance, formCount: number): number {
	return Math.min(formCount - 1, Math.floor(positionSeed(perch.z, perch.x) * formCount));
}

export function writeTimber(timber: TimberInstance, matrix: Matrix4, colour: Color): number {
	position.set(timber.x, timber.y, timber.z);
	rotation.setFromEuler(euler.set(timber.roll, timber.yaw, timber.pitch, "YZX"));
	scale.set(timber.length, timber.height, timber.width);
	matrix.compose(position, rotation, scale);
	tintColour(colour, timber.tint, 0.35);
	return positionSeed(timber.x, timber.z);
}

export function writeSign(sign: SignInstance, matrix: Matrix4, colour: Color): number {
	position.set(sign.x, sign.y, sign.z);
	rotation.setFromEuler(euler.set(0, sign.yaw, sign.spin, "YZX"));
	scale.set(sign.width, sign.height, sign.depth);
	matrix.compose(position, rotation, scale);
	colour.set(sign.colour);
	return positionSeed(sign.x, sign.z);
}
