import { abs, dot, float, length, max, positionWorld, select, smoothstep, uniform } from "three/tsl";
import { type Matrix4, type Node, type UniformNode, Vector3 } from "three/webgpu";
import type { DiscoverySettings } from "../config/schema";
import type { PassengerShape } from "../discoveries/shadowPassenger";
import type { SparkField } from "./SparkField";

interface CapsuleUniforms {
	a: UniformNode<"vec3", Vector3>;
	b: UniformNode<"vec3", Vector3>;
	radius: number;
}

const tiny = 1e-6;
const narrowest = 1e-4;

// How much of a light of a given radius, centred at one point, reaches another past a capsule, from 0 to 1. The shadow
// softens with the width of the cone from the point to the light where the capsule comes closest to it.
function lightPastCapsule(point: Node<"vec3">, light: Node<"vec3">, capsule: CapsuleUniforms, softness: Node<"float">): Node<"float"> {
	const fromPoint = light.sub(point);
	const along = capsule.b.sub(capsule.a);
	const offset = point.sub(capsule.a);
	const lengthSq = dot(fromPoint, fromPoint);
	const axisSq = dot(along, along);
	const cross = dot(fromPoint, along);
	const toAxis = dot(along, offset);
	const toLine = dot(fromPoint, offset);
	const denominator = max(lengthSq.mul(axisSq).sub(cross.mul(cross)), tiny);
	const first = cross.mul(toAxis).sub(toLine.mul(axisSq)).div(denominator).clamp(0, 1);
	const onAxis = cross.mul(first).add(toAxis).div(max(axisSq, tiny)).clamp(0, 1);
	const onLine = cross.mul(onAxis).sub(toLine).div(max(lengthSq, tiny)).clamp(0, 1);
	const gap = length(offset.add(fromPoint.mul(onLine)).sub(along.mul(onAxis)));
	const spread = max(softness.mul(onLine), narrowest);
	return smoothstep(float(capsule.radius).sub(spread), float(capsule.radius).add(spread), gap);
}

function lightPastDisc(
	point: Node<"vec3">,
	light: Node<"vec3">,
	centre: Node<"vec3">,
	radius: number,
	softness: Node<"float">,
): Node<"float"> {
	const rise = light.y.sub(point.y);
	const share = centre.y.sub(point.y).div(select(abs(rise).greaterThan(tiny), rise, tiny));
	const crossing = point.xz.add(light.xz.sub(point.xz).mul(share));
	const gap = length(crossing.sub(centre.xz));
	const spread = max(softness.mul(share), narrowest);
	const passing = smoothstep(float(radius).sub(spread), float(radius).add(spread), gap);
	return select(share.greaterThan(0).and(share.lessThan(1)), passing, 1);
}

// The shadow an invisible seated passenger casts in the torch, as a share of the torch's light from 1 down to
// 1 - darkness. The forest has no shadow maps, so the surfaces that catch it test the line to the torch against the
// passenger's shapes. Their positions are uniforms, set each frame in world space.
export class PassengerShadow {
	readonly softness = uniform(0.1);
	readonly darkness = uniform(0.8);
	readonly light: Node<"float">;
	private readonly _capsules: CapsuleUniforms[];
	private readonly _brim = uniform(new Vector3());
	private readonly _point = new Vector3();

	constructor(field: SparkField, shape: Readonly<PassengerShape>) {
		this._capsules = shape.capsules.map(({ radius }) => ({ a: uniform(new Vector3()), b: uniform(new Vector3()), radius }));
		const point = positionWorld;
		const torch = field.beamOrigin;
		let passing = lightPastDisc(point, torch, this._brim, shape.brim.radius, this.softness);
		for (const capsule of this._capsules)
			passing = passing.mul(lightPastCapsule(point, torch, capsule, this.softness));
		this.light = float(1).sub(this.darkness.mul(float(1).sub(passing)));
	}

	// Copies the passenger's pose, in its shelter's space, into world space.
	update(shape: Readonly<PassengerShape>, world: Readonly<Matrix4>, settings: Readonly<DiscoverySettings["shadow"]>): void {
		for (let index = 0; index < this._capsules.length; index++) {
			const uniforms = this._capsules[index];
			const capsule = shape.capsules[index];
			if (!uniforms || !capsule)
				continue;

			uniforms.a.value.copy(this._point.set(capsule.a.x, capsule.a.y, capsule.a.z).applyMatrix4(world));
			uniforms.b.value.copy(this._point.set(capsule.b.x, capsule.b.y, capsule.b.z).applyMatrix4(world));
		}
		const { centre } = shape.brim;
		this._brim.value.copy(this._point.set(centre.x, centre.y, centre.z).applyMatrix4(world));
		this.softness.value = settings.softness;
		this.darkness.value = settings.darkness;
	}
}
