import { abs, atan, float, frontFacing, length, max, min, mix, mx_noise_float, positionGeometry, select, smoothstep, step, uniform, uv, vec2, vec3 } from "three/tsl";
import { type BufferGeometry, Color, DoubleSide, type Group, Mesh, type Node } from "three/webgpu";
import { DiscoveryMaterial } from "../../materials/DiscoveryMaterial";
import type { DiscoveryLight } from "../../types/DiscoveryLight";
import { shelterHeight, windowAngle, windowHigh, windowLow, windowRadius } from "../shelterLayout";
import { createBench, createBenchLegs, createShellInside, createShellOutside, createWindowPanels } from "./busShelterGeometry";

const creamColour = "#cfc3a6";
const lichenColour = "#7d8466";
const fibreglassColour = "#c8601c";
const motifColour = "#f0e2c0";
const steelColour = "#7f8486";
// The hole is cut a little inside the window's outline, so the sides of the slot, which lie on it, are kept.
const windowCut = windowRadius - 0.003;
const lichenHeight = 0.6;

// Sandblasted exposed aggregate, weathered: speckled with pebbles, streaked where rain runs down from the top, and
// greyed with lichen near the ground.
function concreteColour(): Node<"vec3"> {
	const p = positionGeometry;
	const grain = mx_noise_float(p.mul(60)).mul(0.07);
	const pebbles = smoothstep(0.3, 0.55, mx_noise_float(p.mul(24).add(7.3))).mul(0.14);
	const around = atan(p.z, p.x).mul(16);
	const streakNoise = mx_noise_float(vec3(around, p.y.mul(0.7), 2.1));
	const streaks = smoothstep(0.05, 0.6, streakNoise).mul(smoothstep(0.4, shelterHeight, p.y)).mul(0.22);
	const blotches = mx_noise_float(p.mul(2.5)).mul(0.08);
	const tone = float(0.95).add(grain).sub(pebbles).sub(streaks).add(blotches);
	const lichen = float(1).sub(smoothstep(0, lichenHeight, p.y.add(mx_noise_float(p.mul(3)).mul(0.25))))
		.mul(smoothstep(-0.1, 0.4, mx_noise_float(p.mul(5.5).add(3.7))));
	return mix(uniform(new Color(creamColour)).mul(tone), uniform(new Color(lichenColour)).mul(tone), lichen.mul(0.7));
}

// Zero inside the slot cut through each side of the wall, so the alpha test leaves a hole there.
function windowMask(): Node<"float"> {
	const p = positionGeometry;
	const around = atan(abs(p.z), p.x).sub(windowAngle).mul(length(p.xz));
	const up = p.y.sub(p.y.clamp(windowLow, windowHigh));
	return step(windowCut, length(vec2(around, up)));
}

function roundedBox(at: Node<"vec2">, centre: readonly [number, number], half: readonly [number, number], round: number): Node<"float"> {
	const d = abs(at.sub(vec2(...centre))).sub(vec2(half[0] - round, half[1] - round));
	return length(max(d, 0)).add(min(max(d.x, d.y), 0)).sub(round);
}

// A plain bus in pale reflective paint, standing in for the service motif without copying any operator's mark.
function busMotif(): Node<"float"> {
	const at = uv();
	const bodyShape = roundedBox(at, [0.5, 0.53], [0.3, 0.14], 0.04);
	const windows = roundedBox(at, [0.5, 0.58], [0.24, 0.04], 0.01);
	const wheels = min(length(at.sub(vec2(0.33, 0.39))), length(at.sub(vec2(0.67, 0.39)))).sub(0.065);
	const painted = float(1).sub(step(0, min(bodyShape, wheels)));
	return painted.mul(step(0, windows)).mul(select(frontFacing, 1, 0));
}

function concreteMaterial(light: DiscoveryLight, torchScale?: Node<"float">): DiscoveryMaterial {
	const material = new DiscoveryMaterial(light, { colour: creamColour, roughness: 0.95, metalness: 0, torchScale });
	material.colorNode = concreteColour();
	material.opacityNode = windowMask();
	material.alphaTest = 0.5;
	return material;
}

// Clem Cummings's concrete bus shelter, with its opening along +X. Every scene uses the same shelter, and one that
// casts something into the torch on the inside passes a node that scales the torch there.
export class BusShelter {
	private readonly _geometries: BufferGeometry[] = [];
	private readonly _materials: DiscoveryMaterial[] = [];

	constructor(group: Group, light: DiscoveryLight, inside?: Node<"float">) {
		const outsideMaterial = this.track(concreteMaterial(light));
		const insideMaterial = this.track(concreteMaterial(light, inside));
		const bench = this.track(new DiscoveryMaterial(light, {
			colour: fibreglassColour,
			roughness: 0.6,
			metalness: 0,
			torchScale: inside,
		}));
		bench.side = DoubleSide;
		const legs = this.track(new DiscoveryMaterial(light, { colour: steelColour, roughness: 0.5, metalness: 0.3, torchScale: inside }));
		const panel = this.track(new DiscoveryMaterial(light, { colour: fibreglassColour, roughness: 0.6, metalness: 0 }));
		panel.colorNode = mix(uniform(new Color(fibreglassColour)), uniform(new Color(motifColour)), busMotif());
		panel.side = DoubleSide;
		group.add(
			new Mesh(this.geometry(createShellOutside()), outsideMaterial),
			new Mesh(this.geometry(createShellInside()), insideMaterial),
			new Mesh(this.geometry(createBench()), bench),
			new Mesh(this.geometry(createBenchLegs()), legs),
			new Mesh(this.geometry(createWindowPanels()), panel),
		);
	}

	dispose(): void {
		for (const geometry of this._geometries)
			geometry.dispose();
		for (const material of this._materials)
			material.dispose();
	}

	private geometry(geometry: BufferGeometry): BufferGeometry {
		this._geometries.push(geometry);
		return geometry;
	}

	private track(material: DiscoveryMaterial): DiscoveryMaterial {
		this._materials.push(material);
		return material;
	}
}
