import { dot, float, materialMetalness, materialRoughness, mix, normalView, positionViewDirection, pow, uniform } from "three/tsl";
import { Color, type MeshStandardMaterial, MeshStandardNodeMaterial, type Node, type NodeBuilder, SkinnedMesh } from "three/webgpu";
import type { DiscoveryLight } from "../types/DiscoveryLight";
import type { TorchShare } from "../types/TorchShare";
import { applySkinning, fitsSkinning } from "./skinning";
import { sparkLight } from "./sparkLight";

// How quickly the outline fades in from the silhouette at a width of 1. The width setting divides it, so a wider
// outline fades more slowly.
const rimFalloff = 2.5;

export interface DiscoveryMaterialOptions {
	colour: string;
	roughness: number;
	metalness: number;
	// `shade` varies the glow across the surface.
	glow?: { colour: string; intensity: number; shade?: Node<"float"> };
	// Scales the torch's light across the surface, such as a shadow cast in it, leaving the outline alone.
	torchScale?: Node<"float">;
}

// Discoveries catch the spark's light along their edges, the way the concept art outlines animals in warm light.
// The rim only appears inside the light's reach, so a discovery still emerges from darkness rather than glowing.
export class DiscoveryMaterial extends MeshStandardNodeMaterial implements TorchShare {
	readonly rimStrength = uniform(0.9);
	readonly glowStrength = uniform(1);
	readonly torchShare: Node<"float">;
	private _emissive: Node<"vec3">;

	constructor(light: DiscoveryLight, options: DiscoveryMaterialOptions) {
		super({ color: new Color(options.colour), roughness: options.roughness, metalness: options.metalness });
		const field = light.field;
		this.torchShare = options.torchScale ? light.torchShare.mul(options.torchScale) : light.torchShare;
		const facing = dot(normalView, positionViewDirection).abs();
		const rim = pow(float(1).sub(facing), float(rimFalloff).div(field.rimWidth));
		const rimLight = field.rimColour.mul(rim.mul(sparkLight(field)).mul(this.rimStrength).mul(field.rimBrightness));
		// Many bought models are glossy or partly metal, which shines like plastic in the torch's beam.
		this.roughnessNode = mix(float(1), materialRoughness, field.shine);
		this.metalnessNode = materialMetalness.mul(field.shine);
		if (options.glow) {
			const { colour, intensity, shade = float(1) } = options.glow;
			this._emissive = rimLight.add(uniform(new Color(colour)).mul(intensity).mul(this.glowStrength).mul(shade));
		} else {
			this._emissive = rimLight;
		}
		this.emissiveNode = this._emissive;
	}

	// Adds a light of the surface's own, such as a fire's glow on a loaded model, to what it already gives out.
	addGlow(glow: Node<"vec3">): void {
		this._emissive = this._emissive.add(glow);
		this.emissiveNode = this._emissive;
	}

	// The same rim light over a loaded model's own colour, textures and surface settings.
	static fromStandard(light: DiscoveryLight, source: MeshStandardMaterial): DiscoveryMaterial {
		const material = new DiscoveryMaterial(light, {
			colour: `#${source.color.getHexString()}`,
			roughness: source.roughness,
			metalness: source.metalness,
		});
		material.map = source.map;
		material.normalMap = source.normalMap;
		material.normalScale.copy(source.normalScale);
		material.roughnessMap = source.roughnessMap;
		material.metalnessMap = source.metalnessMap;
		material.aoMap = source.aoMap;
		material.alphaMap = source.alphaMap;
		material.transparent = source.transparent;
		material.alphaTest = source.alphaTest;
		material.opacity = source.opacity;
		material.side = source.side;
		material.vertexColors = source.vertexColors;
		return material;
	}

	// Discovery models carry no morphs, displacement or instancing, so a skinned one needs only its skinning here.
	override setupPosition(builder: NodeBuilder): Node {
		const skeleton = builder.object instanceof SkinnedMesh ? builder.object.skeleton : null;
		return skeleton && fitsSkinning(skeleton) ? applySkinning(builder, skeleton) : super.setupPosition(builder);
	}
}
