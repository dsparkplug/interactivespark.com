import { mix, mx_noise_float, normalMap, positionWorld, sin, smoothstep, texture, uniform, uv, vec2, vec3 } from "three/tsl";
import { Color, CylinderGeometry, Mesh, type Node } from "three/webgpu";
import { withSaturation } from "../../materials/colourNodes";
import { DiscoveryMaterial } from "../../materials/DiscoveryMaterial";
import { discDistance } from "../../materials/softDisc";
import type { SeededRandom } from "../../procedural/seededRandom";
import type { TextureTriple } from "../../types/Assets";
import type { DiscoveryLight } from "../../types/DiscoveryLight";

export const stumpHeight = 0.4;
const topRadius = 0.24;
const baseRadius = 0.27;
const radialSegments = 32;
const heightSegments = 6;
const fluteCount = 7;
const fluteDepth = 0.05;
const knobbliness = 0.025;
const rootCount = 5;
const rootFlare = 0.4;
const rootHeight = 0.16;
const sawnSlope = 0.025;
const barkRepeat = 0.9;
const barkSaturation = 0.75;
const barkBrightness = 0.3;
const barkRelief = 3;
const rimStrength = 0.35;
const ringCount = 13;
const barkRim = 0.88;

function proceduralBark(): Node<"vec3"> {
	const furrows = smoothstep(0.15, 0.75, mx_noise_float(positionWorld.mul(vec3(22, 2.2, 22))));
	return mix(uniform(new Color("#3a2c20")), uniform(new Color("#16100b")), furrows);
}

// Growth rings drawn on the sawn top, wobbling a little as real rings do, inside a dark rim of bark.
function endGrain(): Node<"vec3"> {
	const fromCentre = discDistance();
	const wobble = mx_noise_float(vec3(uv().x.mul(5), uv().y.mul(5), 0)).mul(0.06);
	const rings = sin(fromCentre.add(wobble).mul(ringCount * Math.PI * 2)).mul(0.5).add(0.5);
	const wood = mix(uniform(new Color("#6e5236")), uniform(new Color("#43301e")), rings.mul(0.7));
	return mix(wood, uniform(new Color("#1a130d")), smoothstep(barkRim - 0.04, barkRim, fromCentre));
}

// Reshapes the plain cylinder into a trunk: shallow ridges running up the bark, small knobbly bumps, roots flaring out
// at the base and a sawn top that is not quite level. It works from each vertex's position alone, so the duplicate
// vertices along the top edge, shared by the side and the cut face, stay together.
function shapeTrunk(geometry: CylinderGeometry, random: SeededRandom): void {
	const flutePhase = random.range(0, Math.PI * 2);
	const rootPhase = random.range(0, Math.PI * 2);
	const knobPhase = random.range(0, Math.PI * 2);
	const slopeAngle = random.range(0, Math.PI * 2);
	const position = geometry.getAttribute("position");
	for (let i = 0; i < position.count; i++) {
		const x = position.getX(i);
		const y = position.getY(i);
		const z = position.getZ(i);
		const angle = Math.atan2(z, x);
		const low = Math.max(0, 1 - y / rootHeight);
		const roots = Math.pow(Math.max(0, Math.sin(angle * rootCount + rootPhase)), 3) * rootFlare * low * low;
		const knobs = Math.sin(angle * 13 + y * 23 + knobPhase) * Math.sin(angle * 5 - y * 17) * knobbliness;
		const spread = 1 + Math.sin(angle * fluteCount + flutePhase) * fluteDepth + knobs + roots;
		const across = (x * Math.cos(slopeAngle) + z * Math.sin(slopeAngle)) / topRadius;
		position.setXYZ(i, x * spread, y + across * sawnSlope * (y / stumpHeight), z * spread);
	}
	geometry.computeVertexNormals();
}

// A sawn-off eucalypt stump: the trees' rough bark around the side and growth rings on the cut top, kept dark and only
// faintly rim-lit so whatever stands on it catches the eye. The bark photographs are applied as it is built, since the
// Music discovery waits for them, and the side is shaded procedurally without them.
export class TreeStump {
	readonly mesh: Mesh;
	private readonly _geometry = new CylinderGeometry(topRadius, baseRadius, stumpHeight, radialSegments, heightSegments);
	private readonly _bark: DiscoveryMaterial;
	private readonly _endGrain: DiscoveryMaterial;

	constructor(random: SeededRandom, light: DiscoveryLight, bark: TextureTriple | undefined) {
		this._geometry.translate(0, stumpHeight / 2, 0);
		shapeTrunk(this._geometry, random);
		this._bark = new DiscoveryMaterial(light, { colour: "#4a3a2a", roughness: 0.95, metalness: 0 });
		this._bark.colorNode = proceduralBark();
		this._bark.rimStrength.value = rimStrength;
		this._endGrain = new DiscoveryMaterial(light, { colour: "#a07a4e", roughness: 0.85, metalness: 0 });
		this._endGrain.colorNode = endGrain();
		this._endGrain.rimStrength.value = rimStrength;
		this.mesh = new Mesh(this._geometry, [this._bark, this._endGrain, this._endGrain]);
		if (bark)
			this.applyBark(bark);
	}

	dispose(): void {
		this._geometry.dispose();
		this._bark.dispose();
		this._endGrain.dispose();
	}

	// Whole repeats around the trunk, so the texture meets itself without a seam.
	private applyBark(bark: TextureTriple): void {
		const around = Math.max(1, Math.round((Math.PI * (topRadius + baseRadius)) / barkRepeat));
		const coordinates = vec2(uv().x.mul(around), uv().y.mul(stumpHeight / barkRepeat));
		const colour = texture(bark[0], coordinates).rgb;
		this._bark.colorNode = withSaturation(colour, barkSaturation).mul(barkBrightness);
		this._bark.normalNode = normalMap(texture(bark[1], coordinates).rgb, vec2(barkRelief, barkRelief));
		const arm = texture(bark[2], coordinates);
		this._bark.roughnessNode = arm.g;
		this._bark.aoNode = arm.r;
	}
}
