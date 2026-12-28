import { type Color, Euler, type Matrix4, Quaternion, Vector3 } from "three/webgpu";
import { packPlantImage, plantPieceAttribute } from "../materials/PlantMaterial";
import { plantStemAttribute } from "../materials/PlantStemMaterial";
import { imageHalfWidth } from "../procedural/plantForms";
import type { InstanceExtra } from "../shared/InstancedChunkLayer";
import { PlantImage } from "../types/Assets";
import type { PlantClump, PlantFrond, PlantSpray, PlantStem } from "../types/Plants";
import { positionSeed, tintColour } from "./instanceWriters";

const position = new Vector3();
const scale = new Vector3();
const rotation = new Quaternion();
const euler = new Euler();

const pieceSize = 4;
const leafTint = 0.35;
const stemTint = 0.3;

export function writeClump(clump: PlantClump, matrix: Matrix4, colour: Color): number {
	const width = imageHalfWidth(clump.image) * 2 * clump.height;
	position.set(clump.x, clump.y, clump.z);
	rotation.setFromEuler(euler.set(0, clump.rotation, 0));
	scale.set(width, clump.height, width);
	matrix.compose(position, rotation, scale);
	tintColour(colour, clump.tint, leafTint);
	return positionSeed(clump.x, clump.z);
}

// A clump stands on the ground, so only its flutter moves it.
export const clumpPiece: InstanceExtra<PlantClump> = {
	name: plantPieceAttribute,
	itemSize: pieceSize,
	write: ({ image, wind }, attribute, index) => attribute.setXYZW(index, packPlantImage(image, imageHalfWidth(image)), wind, 0, 0),
};

const frondHalfWidth = imageHalfWidth(PlantImage.Bracken);

export function writeFrond(frond: PlantFrond, matrix: Matrix4, colour: Color): number {
	position.set(frond.x, frond.y, frond.z);
	rotation.setFromEuler(euler.set(0, frond.yaw, 0));
	scale.set(frond.reach, frond.height, frond.width * frondHalfWidth * 2);
	matrix.compose(position, rotation, scale);
	tintColour(colour, frond.tint, leafTint);
	return positionSeed(frond.x + frond.yaw, frond.z);
}

// A frond grows straight from the ground, so only its flutter moves it.
export const frondPiece: InstanceExtra<PlantFrond> = {
	name: plantPieceAttribute,
	itemSize: pieceSize,
	write: ({ wind }, attribute, index) =>
		attribute.setXYZW(index, packPlantImage(PlantImage.Bracken, frondHalfWidth), wind, 0, 0),
};

export function writeSpray(spray: PlantSpray, matrix: Matrix4, colour: Color): number {
	position.set(spray.x, spray.y, spray.z);
	rotation.setFromEuler(euler.set(spray.roll, spray.yaw, spray.pitch, "YZX"));
	scale.set(spray.size, spray.size, spray.size * imageHalfWidth(spray.image) * 2);
	matrix.compose(position, rotation, scale);
	tintColour(colour, spray.tint, leafTint);
	return positionSeed(spray.x + spray.yaw, spray.z);
}

// A spray's base moves with the point on the stem where it joins.
export const sprayPiece: InstanceExtra<PlantSpray> = {
	name: plantPieceAttribute,
	itemSize: pieceSize,
	write: ({ image, wind, sway }, attribute, index) =>
		attribute.setXYZW(index, packPlantImage(image, imageHalfWidth(image)), wind, sway.phase, sway.distance),
};

export function writePlantStem(stem: PlantStem, matrix: Matrix4, colour: Color): number {
	position.set(stem.x, stem.y, stem.z);
	rotation.setFromEuler(euler.set(0, stem.yaw, stem.pitch, "YZX"));
	scale.set(stem.length, stem.radius, stem.radius);
	matrix.compose(position, rotation, scale);
	tintColour(colour, stem.tint, stemTint);
	return positionSeed(stem.x, stem.z);
}

export const plantStemSway: InstanceExtra<PlantStem> = {
	name: plantStemAttribute,
	itemSize: 3,
	write: ({ sway, tipSway }, attribute, index) => attribute.setXYZ(index, sway.phase, sway.distance, tipSway),
};
