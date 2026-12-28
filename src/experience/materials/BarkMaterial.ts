import {
	attribute,
	float,
	luminance,
	max,
	mix,
	mx_noise_float,
	normalView,
	positionLocal,
	positionView,
	positionWorld,
	select,
	smoothstep,
	step,
	texture,
	uniform,
	uv,
	varying,
	vec2,
	vec3,
} from "three/tsl";
import { Color, type DataTexture, MeshStandardNodeMaterial, type Node, type Texture } from "three/webgpu";
import type { ExperienceConfig } from "../config/schema";
import { barkAttribute } from "../environment/geometry";
import { setColour } from "../shared/colour";
import type { TextureTriple } from "../types/Assets";
import type { TorchShare } from "../types/TorchShare";
import { withSaturation } from "./colourNodes";
import { instancePhase, instanceSeed, seedChance } from "./instanceSeed";
import { ScribblePattern } from "./ScribblePattern";
import type { SparkField } from "./SparkField";
import { windSway } from "./windSway";

const roughSalt = 911;
const scribblySalt = 4177;
// About the average brightness of the smooth bark's photo, in linear light, so its detail can be kept without its tone.
const photoBrightness = 0.078;
const photoDetailMax = 1.6;
const paleRoughness = 0.8;
// The noise that patches the bark: its scale on a tree that is not a scribbly gum, and the levels between which its
// patches of old bark spread from none of a scribbly gum to all of it.
const patchinessScale = vec3(2.5, 0.6, 2.5);
const oldBarkNone = 0.7;
const oldBarkAll = -0.7;
const oldBarkEdge = 0.025;
// How far the bark's detail moves the edges of its patches, which makes them ragged.
const oldBarkRaggedness = 0.12;
// The share of a trunk's circumference, before its texture seam, over which the bark fades into the bark past it.
const seamFade = 0.2;

// Per instance, its horizontal scale, which turns a trunk's circumference in geometry units into metres, the seed of
// the tree it is or is part of, and its height or length. A stump is part of no tree, and has noTree for its seed.
export const barkTreeAttribute = "barkTree";
export const noTree = -1;

// The seed that decides a piece of bark's look: its tree's, for a trunk or a stub on it, and its own for a stump.
export function barkSeed(treeSeed: Node<"float">, ownSeed: Node<"float">): Node<"float"> {
	return select(treeSeed.greaterThanEqual(0), treeSeed, ownSeed);
}

// Bends a surface normal by a tangent-space normal map sampled at the given coordinates. three's own normal mapping
// takes its tangent frame from the uv attribute, which on a branch holds its sway height and barely changes along it,
// so the bark's bumps along a branch would be lost. The frame here comes from the coordinates the bark is sampled at.
// http://www.thetenthplanet.de/archives/1180
function bumpedNormal(coordinates: Node<"vec2">, mapped: Node<"vec3">, strength: Node<"float">): Node<"vec3"> {
	const q1Perpendicular = positionView.dFdy().cross(normalView);
	const q0Perpendicular = normalView.cross(positionView.dFdx());
	const st0 = coordinates.dFdx();
	const st1 = coordinates.dFdy();
	const tangent = q1Perpendicular.mul(st0.x).add(q0Perpendicular.mul(st1.x));
	const bitangent = q1Perpendicular.mul(st0.y).add(q0Perpendicular.mul(st1.y));
	const scale = max(tangent.dot(tangent), bitangent.dot(bitangent)).max(1e-12).inverseSqrt();
	const bump = mapped.mul(2).sub(1);
	return tangent.mul(scale.mul(bump.x).mul(strength))
		.add(bitangent.mul(scale.mul(bump.y).mul(strength)))
		.add(normalView.mul(bump.z))
		.normalize();
}

// Eucalypt bark. Procedurally, pale smooth patches where old bark has peeled, darker bark between them and faint
// vertical streaks. With photographic textures, many eucalypts' habit: rough fibrous bark on the lower trunk (the
// "stocking") with an irregular top edge, smoother bark above, and some trees rough all the way up. Some of the rest
// are scribbly gums, with pale, smooth bark from the ground up and scribbles. The bark runs up and around the trunk in
// metres, so it keeps one scale on thin and thick trees, and along each branch by its length, so a level branch is not
// one smeared stripe.
export class BarkMaterial extends MeshStandardNodeMaterial implements TorchShare {
	readonly barkLight = uniform(new Color());
	readonly barkMid = uniform(new Color());
	readonly barkDark = uniform(new Color());
	readonly patchScale = uniform(1);
	readonly tileHeight = uniform(1);
	readonly branchTileLength = uniform(1);
	readonly saturation = uniform(1);
	readonly brightness = uniform(1);
	readonly roughShare = uniform(0);
	readonly stockingHeight = uniform(0);
	readonly normalStrength = uniform(1);
	readonly scribblyShare = uniform(0);
	readonly paleBark = uniform(new Color());
	readonly freshBark = uniform(new Color());
	readonly oldBark = uniform(new Color());
	readonly oldBarkAmount = uniform(0);
	readonly patchWidth = uniform(1);
	readonly patchHeight = uniform(1);
	readonly palePhotoShare = uniform(0);
	readonly paleBumpShare = uniform(0);
	readonly scribbles = new ScribblePattern();
	readonly torchShare: Node<"float">;

	constructor(field: SparkField, torchShare: Node<"float">) {
		super({ metalness: 0 });
		this.torchShare = torchShare;

		const scaled = positionWorld.mul(vec3(this.patchScale, this.patchScale.mul(0.28), this.patchScale));
		const patches = smoothstep(-0.05, 0.12, mx_noise_float(scaled));
		const streakScale = vec3(this.patchScale.mul(3), this.patchScale.mul(0.15), this.patchScale.mul(3));
		const streaks = smoothstep(0.35, 0.8, mx_noise_float(positionWorld.mul(streakScale).add(17.3)));
		const lowerDarkening = smoothstep(0, 0.25, uv().y);
		const base = mix(this.barkMid, this.barkLight, patches);
		const streaked = mix(base, this.barkDark, streaks.mul(0.55));
		this.colorNode = mix(this.barkDark, streaked, lowerDarkening.mul(0.6).add(0.4));
		this.roughnessNode = mix(float(0.92), float(0.7), patches);

		this.positionNode = positionLocal.add(windSway(field, instancePhase(), uv().y));
	}

	// The scribbles are missing when they could not be drawn, which leaves the scribbly gums' pale bark unmarked.
	applyTextures(smooth: TextureTriple, rough: TextureTriple, scribbles: DataTexture | null): void {
		// Around a branch the bark runs out to one side and mirrors back on the other, so it keeps one scale both ways.
		// A trunk's bark runs around it in metres instead, since mirroring shows a symmetric pattern at each fold on a
		// trunk. A tile seldom fits its circumference a whole number of times, so before the seam the bark fades into
		// the bark that continues past it, which hides the join.
		const treeValues = attribute<"vec3">(barkTreeAttribute, "vec3");
		const bark = attribute(barkAttribute, "vec2");
		const isBranch = bark.x.greaterThan(0.5);
		const around = float(1).sub(uv().x.mul(2).sub(1).abs()).mul(0.5);
		const branchCoordinates = vec2(around, bark.y).div(this.branchTileLength);
		const aroundTiles = bark.y.mul(treeValues.x).div(this.tileHeight);
		const trunkCoordinates = vec2(uv().x.mul(aroundTiles), positionWorld.y.div(this.tileHeight));
		const coordinates = select(isBranch, branchCoordinates, trunkCoordinates);
		const pastSeam = select(isBranch, branchCoordinates, trunkCoordinates.sub(vec2(aroundTiles, 0)));
		const fade = select(isBranch, float(0), smoothstep(1 - seamFade, 1, uv().x));
		const sample = (map: Texture) => mix(texture(map, coordinates), texture(map, pastSeam), fade).rgb;
		// A scribbly gum is a tree that is not rough all the way up. Stubs go by the seed of their tree, so they match it.
		// Both choices are made at each vertex, where the seed is exact. A seed blended across a triangle differs a little
		// from pixel to pixel, and its hash then differs completely.
		const isRough = seedChance(barkSeed(treeValues.y, instanceSeed()), roughSalt).lessThan(this.roughShare);
		const isScribbly = treeValues.y.greaterThanEqual(0)
			.and(isRough.not())
			.and(seedChance(treeValues.y, scribblySalt).lessThan(this.scribblyShare));
		const roughTree = step(0.5, varying(select(isRough, float(1), float(0))));
		const pale = step(0.5, varying(select(isScribbly, float(1), float(0))));
		const paleScale = vec3(this.patchWidth, this.patchHeight, this.patchWidth).reciprocal();
		const patchiness = mx_noise_float(positionWorld.mul(mix(patchinessScale, paleScale, pale)));
		const ragged = patchiness.mul(0.05);
		const stocking = float(1).sub(smoothstep(
			this.stockingHeight.add(ragged).sub(0.03),
			this.stockingHeight.add(ragged).add(0.05),
			uv().y,
		));
		const roughness = max(stocking, roughTree).mul(float(1).sub(pale));

		const smoothColour = sample(smooth[0]);
		const colour = mix(smoothColour, sample(rough[0]), roughness);
		const photographed = withSaturation(colour, this.saturation).mul(this.brightness);
		// Old grey bark comes away in patches, and the smooth bark under it is mottled cream and tan. A little of the
		// photo's light and dark keeps it from looking painted.
		const detail = luminance(smoothColour).div(photoBrightness).min(photoDetailMax);
		const fresh = mix(this.freshBark, this.paleBark, smoothstep(-0.3, 0.1, patchiness));
		const oldBarkLevel = mix(float(oldBarkNone), float(oldBarkAll), this.oldBarkAmount);
		const raggedPatches = patchiness.add(detail.sub(1).mul(oldBarkRaggedness));
		const edge = raggedPatches.fwidth().max(oldBarkEdge);
		const old = smoothstep(oldBarkLevel.sub(edge), oldBarkLevel.add(edge), raggedPatches);
		// The patches are taller than they are wide, so on a branch they would be stripes across it.
		const mottled = mix(fresh, this.oldBark, select(isBranch, float(0), old));
		const unmarked = mottled.mul(mix(float(1), detail, this.palePhotoShare));
		const marks = scribbles ? this.scribbles.marks(scribbles, treeValues, pale) : null;
		const paleColour = marks ? mix(unmarked, marks.colour, marks.strength) : unmarked;
		this.colorNode = mix(photographed, paleColour, pale);
		const normal = mix(sample(smooth[1]), sample(rough[1]), roughness);
		const bumps = this.normalStrength.mul(mix(float(1), this.paleBumpShare, pale));
		this.normalNode = bumpedNormal(coordinates, normal, bumps);
		const arm = mix(sample(smooth[2]), sample(rough[2]), roughness);
		this.roughnessNode = mix(arm.g, float(paleRoughness), pale);
		this.aoNode = mix(arm.r, float(1), pale);
		this.needsUpdate = true;
	}

	sync(config: ExperienceConfig): void {
		setColour(this.barkLight.value, config.palette.barkLight);
		setColour(this.barkMid.value, config.palette.barkMid);
		setColour(this.barkDark.value, config.palette.barkDark);
		this.patchScale.value = config.trees.barkPatchScale;
		this.tileHeight.value = config.textures.barkTileHeight;
		this.branchTileLength.value = config.textures.branchBarkTileLength;
		this.saturation.value = config.textures.barkSaturation;
		this.brightness.value = config.textures.barkBrightness;
		this.roughShare.value = config.textures.roughBarkShare;
		this.stockingHeight.value = config.textures.stockingHeight;
		this.normalStrength.value = config.textures.normalStrength;
		this.scribblyShare.value = config.scribbles.share;
		setColour(this.paleBark.value, config.scribbles.barkColour);
		setColour(this.freshBark.value, config.scribbles.freshBarkColour);
		setColour(this.oldBark.value, config.scribbles.oldBarkColour);
		this.oldBarkAmount.value = config.scribbles.oldBarkAmount;
		this.patchWidth.value = config.scribbles.patchWidth;
		this.patchHeight.value = config.scribbles.patchHeight;
		this.palePhotoShare.value = config.scribbles.photoShare;
		this.paleBumpShare.value = config.scribbles.bumpShare;
		this.scribbles.sync(config.scribbles);
	}
}
