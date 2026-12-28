import { abs, attribute, clamp, exp, float, max, mx_noise_float, positionWorld, smoothstep, uniform, vec2 } from "three/tsl";
import type { Node } from "three/webgpu";
import type { SingletrackSettings } from "../procedural/TrailProfile";

export interface SurfaceMask {
	dirt: Node<"float">;
	shade: Node<"float">;
}

const edgeBlend = 0.03;
const secondLineGap = 0.2;
const secondLineStrength = 0.5;

function riderLine(across: Node<"float">, centre: Node<"float">, width: Node<"float">): Node<"float"> {
	const offset = across.sub(centre).div(width);
	return exp(offset.mul(offset).negate());
}

// The look of a ridden singletrack, drawn on the trail surface mesh from its trail coordinates: a packed dirt tread
// whose edge wanders, a darker worn line where most wheels run with a fainter second line beside it, the packed
// centre a little darker than the margins, and leaf litter drifting in from the edges.
export class TreadPattern {
	readonly halfWidth = uniform(1);
	readonly edgeWander = uniform(0);
	readonly lineWander = uniform(0);
	readonly lineWidth = uniform(1);
	readonly lineDarkness = uniform(0);
	readonly packedDarkness = uniform(0);
	readonly edgeLitter = uniform(0);

	surface(): SurfaceMask {
		const along = attribute<"float">("trailS", "float");
		const lateral = attribute<"float">("trailU", "float");
		const across = abs(lateral);

		const wobble = mx_noise_float(vec2(along.mul(0.9), float(3.1))).add(mx_noise_float(vec2(along.mul(4.3), float(7.7))).mul(0.4));
		const half = this.halfWidth.add(wobble.mul(this.edgeWander));
		const tread = float(1).sub(smoothstep(half.sub(edgeBlend), half.add(edgeBlend), across));

		const centre = mx_noise_float(vec2(along.mul(0.22), float(11.3))).mul(this.lineWander);
		const second = centre.add(mx_noise_float(vec2(along.mul(0.5), float(5.9))).sign().mul(secondLineGap));
		const lines = riderLine(lateral, centre, this.lineWidth).add(riderLine(lateral, second, this.lineWidth).mul(secondLineStrength));

		const margin = smoothstep(half.mul(0.45), half, across);
		const drifts = smoothstep(-0.2, 0.5, mx_noise_float(vec2(along.mul(1.7), lateral.mul(6))));
		const scattered = smoothstep(0.55, 0.8, mx_noise_float(positionWorld.xz.mul(9))).mul(0.5);
		const litter = max(margin.mul(drifts), scattered).mul(this.edgeLitter);

		const packed = clamp(float(1).sub(across.div(half)), 0, 1).mul(this.packedDarkness);
		const shade = float(1).sub(packed.add(lines.mul(this.lineDarkness)).mul(tread));
		return { dirt: tread.mul(float(1).sub(litter)), shade };
	}

	sync(settings: SingletrackSettings): void {
		this.halfWidth.value = settings.width / 2;
		this.edgeWander.value = settings.edgeWander;
		this.lineWander.value = settings.lineWander;
		this.lineWidth.value = settings.lineWidth;
		this.lineDarkness.value = settings.lineDarkness;
		this.packedDarkness.value = settings.packedDarkness;
		this.edgeLitter.value = settings.edgeLitter;
	}
}
