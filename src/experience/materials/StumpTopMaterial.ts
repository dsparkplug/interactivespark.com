import { float, mx_noise_float, normalize, positionGeometry, sin, smoothstep, uniform, uv, vec3 } from "three/tsl";
import { Color, MeshStandardNodeMaterial, type Node } from "three/webgpu";
import type { ExperienceConfig } from "../config/schema";
import { setColour } from "../shared/colour";
import type { TorchShare } from "../types/TorchShare";
import { instancePhase } from "./instanceSeed";

const ringCount = 14;
const ringContrast = 0.2;
// Radial checks: cracks that open as the cut wood dries.
const checkCount = 5;
const checkWidth = 0.06;
const checkDepth = 0.55;
// The outer sapwood weathers darker.
const rimFrom = 0.82;
const rimDarkening = 0.35;

// The weathered end grain on the sawn top of a stump: growth rings, wavering a little, with radial checks and a darker
// rim.
export class StumpTopMaterial extends MeshStandardNodeMaterial implements TorchShare {
	readonly woodColour = uniform(new Color());
	readonly torchShare: Node<"float">;

	constructor(torchShare: Node<"float">) {
		super({ roughness: 0.9, metalness: 0 });
		this.torchShare = torchShare;
		const out = uv().x;
		const seed = instancePhase();
		const waver = mx_noise_float(positionGeometry.mul(4).add(seed)).mul(0.04);
		const rings = sin(out.add(waver).mul(Math.PI * 2 * ringCount)).mul(ringContrast).add(1 - ringContrast);
		const around = normalize(positionGeometry.xz.add(1e-4));
		const crackNoise = mx_noise_float(vec3(around.x.mul(checkCount), around.y.mul(checkCount), out.mul(1.5).add(seed)));
		const checks = float(1).sub(smoothstep(0, checkWidth, crackNoise.abs())).mul(smoothstep(0.15, 0.5, out));
		const rim = smoothstep(rimFrom, 1, out).mul(rimDarkening);
		this.colorNode = this.woodColour.mul(rings).mul(float(1).sub(checks.mul(checkDepth))).mul(float(1).sub(rim));
	}

	sync(config: ExperienceConfig): void {
		setColour(this.woodColour.value, config.palette.stumpTop);
	}
}
