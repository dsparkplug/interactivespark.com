import {
	abs,
	attribute,
	cos,
	cross,
	faceDirection,
	float,
	hash,
	instancedBufferAttribute,
	instanceIndex,
	length,
	max,
	mix,
	normalize,
	select,
	sign,
	sin,
	smoothstep,
	step,
	transformNormalToView,
	uniform,
	varying,
	vec3,
} from "three/tsl";
import { BufferGeometry, Color, DoubleSide, Float32BufferAttribute, InstancedBufferAttribute, Mesh, type Node, Vector3 } from "three/webgpu";
import { type DiscoverySettings, mothLimit } from "../../config/schema";
import { DiscoveryMaterial } from "../../materials/DiscoveryMaterial";
import { wingPattern } from "../../materials/mothWing";
import type { DiscoveryLight } from "../../types/DiscoveryLight";
import { flyingSpan, layMothRests, mothSpan, peelTime } from "../bogongMoths";

type MothSettings = DiscoverySettings["moths"];

const mothColour = "#3f3024";
// Each moth's head, tail and wing tips, in spans: along the body, then out to the side, folded flat over its back at
// rest and then spread in flight.
const corners = [
	0.25, 0, 0.2, 0,
	-0.25, 0, -0.18, 0,
	-0.25, -0.14, -0.08, -0.5,
	-0.25, 0.14, -0.08, 0.5,
];
const triangles = [0, 2, 1, 0, 1, 3];
// How far ahead the path is sampled to find the way a moth is flying.
const headingStep = 0.04;
// Every moth flies out through this point in the shelter's mouth, give or take a spread, on its way to the spark.
const mouth = vec3(0.55, 1.55, 0);
const mouthSpread = vec3(0.5, 0.5, 1.2);
// The cloud round the spark: how much each moth's circle varies in size, tilts, rises and falls, and wanders.
const radiusLeast = 0.45;
const radiusRange = 0.75;
const tiltRange = 0.4;
const riseShare = 0.8;
const wanderShare = 0.25;
const contraryShare = 0.35;
const streamWidth = 1.2;
const openTime = 0.25;
const flickerRamp = 0.3;
const flickerOpen = 0.45;
const flickerBeat = 0.6;
const flightBeat = 0.9;
const fadeFrom = 0.6;
// Each moth wanders along each axis by two waves out of step, in radians a second. Noise would wander as well, but it
// made this the slowest shader in the forest to compile.
const wanderSlow = vec3(1.7, 1.9, 2.3);
const wanderFast = vec3(2.9, 3.1, 2.7);
const waveShare = 0.25;

function seeded(offset: number): Node<"float"> {
	return hash(instanceIndex.add(offset));
}

// Bogong moths packed on the inside of a bus shelter, which stir, swarm round the spark and stream away. Each moth's
// whole flight is a function of the scene's clock, worked out in the vertex shader, so they need no compute pass and
// draw the same on the WebGL2 fallback. Everything is in the shelter's own space.
export class MothSwarm {
	readonly mesh: Mesh;
	readonly clock = uniform(0);
	readonly leaveAt = uniform(0);
	readonly spark = uniform(new Vector3());
	readonly camera = uniform(new Vector3());
	readonly leaveFrom = uniform(new Vector3());
	readonly leaveDirection = uniform(new Vector3(1, 0, 0));
	private readonly _flickerTime = uniform(0);
	private readonly _rippleTime = uniform(0);
	private readonly _flyTime = uniform(1);
	private readonly _circleRadius = uniform(1);
	private readonly _circleSpeed = uniform(0);
	private readonly _leaveSpeed = uniform(1);
	private readonly _leaveSpread = uniform(0);
	private readonly _leaveDistance = uniform(1);
	private readonly _stayBehind = uniform(0);
	private readonly _flapRate = uniform(0);
	private readonly _clearance = uniform(0);
	private readonly _torchScale = uniform(1);
	private readonly _geometry: BufferGeometry;
	private readonly _material: DiscoveryMaterial;

	constructor(light: DiscoveryLight, seed: number) {
		const rests = layMothRests(mothLimit, seed);
		const geometry = new BufferGeometry();
		geometry.setAttribute("position", new Float32BufferAttribute(new Float32Array(corners.length / 4 * 3), 3));
		geometry.setAttribute("corner", new Float32BufferAttribute(corners, 4));
		geometry.setIndex(triangles);
		this._geometry = geometry;

		const rest = instancedBufferAttribute<"vec3">(new InstancedBufferAttribute(rests.position, 3), "vec3");
		const restNormal = instancedBufferAttribute<"vec3">(new InstancedBufferAttribute(rests.normal, 3), "vec3");
		const restHeading = instancedBufferAttribute<"vec3">(new InstancedBufferAttribute(rests.heading, 3), "vec3");
		const ripple = instancedBufferAttribute<"float">(new InstancedBufferAttribute(rests.ripple, 1), "float");
		const corner = attribute<"vec4">("corner", "vec4");
		const clock = this.clock;

		const start = ripple.mul(0.85).add(seeded(1013).mul(0.15)).mul(this._rippleTime);
		const launch = start.add(this._flickerTime);
		const arrive = launch.add(this._flyTime.mul(seeded(2027).mul(0.4).add(0.8)));
		const staying = float(1).sub(step(this._stayBehind, seeded(3041)));
		// A moth that has not taken off by the time the swarm leaves stays on the wall.
		const airborne = float(1).sub(max(staying, step(this.leaveAt, launch)));
		const peel = this.leaveAt.add(seeded(4057).mul(this._leaveSpread));

		const radius = this._circleRadius.mul(seeded(5077).mul(radiusRange).add(radiusLeast));
		const contrary = select(seeded(6089).lessThan(contraryShare), float(-1), float(1));
		const spin = this._circleSpeed.div(radius).mul(contrary).mul(seeded(7103).mul(0.5).add(0.75));
		const phase = seeded(8111).mul(Math.PI * 2);
		const axis = normalize(vec3(seeded(9133).sub(0.5).mul(tiltRange * 2), 1, seeded(10151).sub(0.5).mul(tiltRange * 2)));
		const first = normalize(cross(axis, vec3(1, 0, 0)));
		const second = cross(axis, first);
		const rise = vec3(0, seeded(11161).sub(0.5).mul(radius).mul(riseShare), 0);
		const via = mouth.add(vec3(seeded(12163), seeded(13171), seeded(14177)).sub(0.5).mul(mouthSpread));
		const streamOffset = vec3(seeded(15187), seeded(16193), seeded(17203)).sub(0.5).mul(streamWidth);
		const wanderPhase = vec3(phase, seeded(18211).mul(Math.PI * 2), seeded(19219).mul(Math.PI * 2));

		const wander = (time: Node<"float">): Node<"vec3"> => {
			const waves = sin(wanderSlow.mul(time).add(wanderPhase)).add(sin(wanderFast.mul(time).add(wanderPhase.yzx)));
			return waves.mul(waveShare).mul(radius.mul(wanderShare));
		};
		const travelledBy = (time: Node<"float">): Node<"float"> => max(time.sub(peel), 0).mul(this._leaveSpeed);
		const positionAt = (time: Node<"float">): Node<"vec3"> => {
			const flown = smoothstep(launch, arrive, time).mul(airborne);
			const kept = float(1).sub(flown);
			const turn = time.mul(spin).add(phase);
			const orbit = this.spark.add(first.mul(cos(turn)).add(second.mul(sin(turn))).mul(radius)).add(rise).add(wander(time));
			const path = rest.mul(kept.mul(kept)).add(via.mul(flown.mul(kept).mul(2))).add(orbit.mul(flown.mul(flown)));
			const away = smoothstep(peel, peel.add(peelTime), time).mul(airborne);
			const stream = this.leaveFrom.add(streamOffset).add(this.leaveDirection.mul(travelledBy(time))).add(wander(time));
			const point = mix(path, stream, away);
			const fromCamera = point.sub(this.camera);
			const distance = max(length(fromCamera), 1e-4);
			return this.camera.add(fromCamera.mul(max(distance, this._clearance).div(distance)));
		};

		const here = positionAt(clock);
		const velocity = positionAt(clock.add(headingStep)).sub(here);
		const flying = select(length(velocity).greaterThan(1e-5), normalize(velocity), restHeading);
		const open = smoothstep(launch, launch.add(openTime), clock).mul(airborne);
		const settled = float(1).sub(airborne).mul(smoothstep(launch, launch.add(1), clock));
		const flicker = smoothstep(start, start.add(flickerRamp), clock).mul(float(1).sub(settled));
		const forward = normalize(mix(restHeading, flying, open).add(restNormal.mul(0.01)));
		const across = cross(mix(restNormal, vec3(0, 1, 0), open), forward);
		const side = select(length(across).greaterThan(1e-4), normalize(across), vec3(1, 0, 0));
		const up = cross(forward, side);
		const spread = max(open, flicker.mul(flickerOpen));
		const beat = sin(clock.mul(this._flapRate).mul(Math.PI * 2).add(phase));
		const angle = beat.mul(max(open.mul(flightBeat), flicker.mul(flickerBeat)));
		const along = mix(corner.x, corner.z, spread);
		const reach = mix(corner.y, corner.w, spread);
		const fade = smoothstep(this._leaveDistance.mul(fadeFrom), this._leaveDistance, travelledBy(clock)).mul(airborne);
		const size = mix(float(mothSpan), float(flyingSpan), open).mul(float(1).sub(fade));
		const offset = forward.mul(along).add(side.mul(reach.mul(cos(angle)))).add(up.mul(abs(reach).mul(sin(angle))));
		const normal = up.mul(cos(angle)).sub(side.mul(sign(reach).mul(sin(angle))));

		const material = new DiscoveryMaterial(light, { colour: mothColour, roughness: 0.85, metalness: 0, torchScale: this._torchScale });
		material.positionNode = here.add(offset.mul(size));
		material.normalNode = transformNormalToView(varying(normal)).normalize().mul(faceDirection);
		const tone = varying(seeded(20231));
		const wing = wingPattern(varying(corner.zw), tone);
		material.colorNode = uniform(new Color(mothColour)).mul(tone.mul(0.5).add(0.75)).mul(wing.shade);
		material.opacityNode = wing.cover;
		material.alphaTest = 0.5;
		material.side = DoubleSide;
		this._material = material;

		this.mesh = new Mesh(geometry, material);
		this.mesh.count = 0;
		this.mesh.frustumCulled = false;
	}

	sync(settings: Readonly<MothSettings>): void {
		this.mesh.count = Math.min(settings.count, mothLimit);
		this._flickerTime.value = settings.flickerTime;
		this._rippleTime.value = settings.rippleTime;
		this._flyTime.value = settings.flyTime;
		this._circleRadius.value = settings.circleRadius;
		this._circleSpeed.value = settings.circleSpeed;
		this._leaveSpeed.value = settings.leaveSpeed;
		this._leaveSpread.value = settings.leaveSpread;
		this._leaveDistance.value = settings.leaveDistance;
		this._stayBehind.value = settings.stayBehind;
		this._flapRate.value = settings.flapRate;
		this._clearance.value = settings.cameraClearance;
		this._torchScale.value = settings.torchScale;
	}

	dispose(): void {
		this._geometry.dispose();
		this._material.dispose();
	}
}
