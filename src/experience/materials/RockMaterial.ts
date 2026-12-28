import {
	abs,
	cameraViewMatrix,
	mix,
	mx_noise_float,
	normalWorld,
	positionWorld,
	smoothstep,
	texture,
	uniform,
	vec3,
	vec4,
} from "three/tsl";
import { Color, MeshStandardNodeMaterial, type Node, type Texture } from "three/webgpu";
import type { ExperienceConfig } from "../config/schema";
import { setColour } from "../shared/colour";
import type { TextureTriple } from "../types/Assets";
import type { TorchShare } from "../types/TorchShare";

// How quickly the projection hands over from one side to the next as the surface turns.
const sideSharpness = 4;

// One value for each side a map is projected from, named by the world axis it looks along.
interface Sides<T> {
	x: T;
	y: T;
	z: T;
}

// Triplanar projection: the world position seen along each axis, with each side's coordinates running along the
// next two world axes in turn, which projectNormal relies on.
function sideCoordinates(scale: Node<"float">): Sides<Node<"vec2">> {
	return { x: positionWorld.yz.mul(scale), y: positionWorld.zx.mul(scale), z: positionWorld.xy.mul(scale) };
}

// How much each side contributes, from how squarely the surface faces its axis, sharpened so the hand-over is short.
function sideWeights(): Node<"vec3"> {
	const sharpened = abs(normalWorld).pow(sideSharpness);
	return sharpened.div(sharpened.x.add(sharpened.y).add(sharpened.z));
}

function sample(map: Texture, coordinates: Sides<Node<"vec2">>): Sides<Node<"vec3">> {
	return { x: texture(map, coordinates.x).rgb, y: texture(map, coordinates.y).rgb, z: texture(map, coordinates.z).rgb };
}

function blendSides(sides: Sides<Node<"vec3">>, weights: Node<"vec3">): Node<"vec3"> {
	return sides.x.mul(weights.x).add(sides.y.mul(weights.y)).add(sides.z.mul(weights.z));
}

// Weathered sandstone. Procedurally mottled with lichen-pale flecks; with photographic textures, projected from
// three sides so the rounded rocks never show a stretched seam.
export class RockMaterial extends MeshStandardNodeMaterial implements TorchShare {
	readonly rockColour = uniform(new Color());
	readonly lichenColour = uniform(new Color());
	readonly tile = uniform(1);
	readonly brightness = uniform(1);
	readonly roughnessMin = uniform(0);
	readonly normalStrength = uniform(1);
	readonly torchShare: Node<"float">;

	constructor(torchShare: Node<"float">) {
		super({ roughness: 0.95, metalness: 0 });
		this.torchShare = torchShare;
		const mottling = mx_noise_float(positionWorld.mul(2.4)).mul(0.5).add(0.5);
		const lichen = smoothstep(0.55, 0.75, mx_noise_float(positionWorld.mul(7.1).add(3.1)));
		this.colorNode = mix(this.rockColour.mul(mottling.mul(0.6).add(0.7)), this.lichenColour, lichen.mul(0.35));
	}

	applyTextures([colour, normal, packed]: TextureTriple): void {
		// Colour, the packed maps and the normal map share one projection and one set of weights, so the bumps line up
		// with the colour where the sides hand over.
		const coordinates = sideCoordinates(this.tile.reciprocal());
		const weights = sideWeights();
		const project = (map: Texture) => blendSides(sample(map, coordinates), weights);
		this.colorNode = project(colour).mul(this.brightness);
		const arm = project(packed);
		// The scanned rock is glossy enough to mirror a low moon as a bright glint along the tops facing the visitor, so
		// its roughness is lifted towards that of dry sandstone while keeping the map's variation.
		this.roughnessNode = mix(this.roughnessMin, 1, arm.g);
		this.aoNode = arm.r;
		this.normalNode = this.projectNormal(normal, coordinates, weights);
		this.needsUpdate = true;
	}

	sync(config: ExperienceConfig): void {
		setColour(this.rockColour.value, config.palette.rock);
		setColour(this.lichenColour.value, config.palette.lichen);
		this.tile.value = config.textures.rockTile;
		this.brightness.value = config.textures.rockBrightness;
		this.roughnessMin.value = config.textures.rockRoughnessMin;
		this.normalStrength.value = config.textures.normalStrength;
	}

	// A tangent-space normal map has no tangents to follow on a triplanar projection, so each side's sample is
	// turned into world space by swapping its axes and combined with the surface normal by a whiteout blend.
	private projectNormal(map: Texture, coordinates: Sides<Node<"vec2">>, weights: Node<"vec3">): Node<"vec3"> {
		const surface = normalWorld;
		const relief = vec3(this.normalStrength, this.normalStrength, 1);
		const { x, y, z } = sample(map, coordinates);
		const bumpX = x.mul(2).sub(1).mul(relief);
		const bumpY = y.mul(2).sub(1).mul(relief);
		const bumpZ = z.mul(2).sub(1).mul(relief);
		const world = blendSides({
			x: vec3(abs(bumpX.z).mul(surface.x), bumpX.x.add(surface.y), bumpX.y.add(surface.z)),
			y: vec3(bumpY.y.add(surface.x), abs(bumpY.z).mul(surface.y), bumpY.x.add(surface.z)),
			z: vec3(bumpZ.x.add(surface.x), bumpZ.y.add(surface.y), abs(bumpZ.z).mul(surface.z)),
		}, weights).normalize();
		return cameraViewMatrix.mul(vec4(world, 0)).xyz.normalize();
	}
}
