import {
	exp,
	float,
	floor,
	Fn,
	hash,
	instancedArray,
	instanceIndex,
	max,
	mix,
	mx_noise_float,
	select,
	smoothstep,
	uniform,
	varying,
	vec3,
} from "three/tsl";
import { AdditiveBlending, Color, type ComputeNode, Sprite, SpriteNodeMaterial, type WebGPURenderer } from "three/webgpu";
import type { ExperienceConfig } from "../config/schema";
import { softDisc } from "../materials/softDisc";
import type { SparkField } from "../materials/SparkField";
import { pulseRing, sampleLight } from "../materials/sparkLight";
import { setColour } from "../shared/colour";

const flowOffsetY = vec3(31.4, 7.1, -2.3);
const flowOffsetZ = vec3(-11.9, 17.7, 5.6);

// Dust, pollen and the odd glowing fragment, simulated entirely on the GPU. Particles live in a box around the
// camera and wrap at its edges, so the cloud travels with the viewer without ever being re-seeded. The buffers hold
// the capacity, and only the current count is simulated and drawn, so the count can change without a rebuild. three
// frees a storage buffer when a geometry that uses it is disposed, but these are read by compute and by three's
// shared sprite quad, which is never disposed, so a restart keeps the system rather than rebuilding it.
export class GpuParticleSystem {
	readonly sprite: Sprite;
	private readonly _material: SpriteNodeMaterial;
	private readonly _init: ComputeNode;
	private readonly _update: ComputeNode;
	private readonly _size = uniform(0);
	private readonly _boxSize = uniform(1);
	private readonly _flowScale = uniform(0);
	private readonly _flowSpeed = uniform(0);
	private readonly _drift = uniform(0);
	private readonly _damping = uniform(0);
	private readonly _repulsionRadius = uniform(1);
	private readonly _repulsionStrength = uniform(0);
	private readonly _velocityCoupling = uniform(0);
	private readonly _pushStrength = uniform(0);
	private readonly _glowRatio = uniform(0);
	private readonly _opacity = uniform(0);
	private readonly _ambientVisibility = uniform(0);
	private readonly _glowIntensity = uniform(0);
	private readonly _motionScale = uniform(1);
	private readonly _colour = uniform(new Color());
	private readonly _glowColour = uniform(new Color());
	private readonly _capacity: number;
	private _count: number;
	private _initialised = false;
	private _failed = false;

	constructor(capacity: number, field: SparkField) {
		this._capacity = capacity;
		this._count = capacity;
		const positions = instancedArray(capacity, "vec3");
		const velocities = instancedArray(capacity, "vec3");
		const size = this._boxSize;
		const cameraPosition = field.cameraPosition;
		const half = size.mul(0.5);

		this._init = Fn(() => {
			const seed = vec3(hash(instanceIndex), hash(instanceIndex.add(7919)), hash(instanceIndex.add(104729)));
			positions.element(instanceIndex).assign(seed.sub(0.5).mul(size).add(cameraPosition));
		})().compute(capacity);

		this._update = Fn(() => {
			const position = positions.element(instanceIndex);
			const velocity = velocities.element(instanceIndex);
			const dt = field.delta;

			const sample = position.mul(this._flowScale).add(vec3(0, field.time.mul(this._flowSpeed), 0));
			const flow = vec3(mx_noise_float(sample), mx_noise_float(sample.add(flowOffsetY)), mx_noise_float(sample.add(flowOffsetZ)))
				.mul(this._drift).mul(this._motionScale);

			const fromSpark = position.sub(field.sparkPosition);
			const sparkDistance = max(fromSpark.length(), 0.001);
			const near = float(1).sub(smoothstep(float(0), this._repulsionRadius, sparkDistance));
			const repel = fromSpark.div(sparkDistance).mul(near.mul(this._repulsionStrength));
			const wake = field.sparkVelocity.mul(near.mul(this._velocityCoupling));

			const fromPulse = position.sub(field.pulseOrigin);
			const pulseDistance = max(fromPulse.length(), 0.001);
			const push = fromPulse.div(pulseDistance).mul(pulseRing(field, position).mul(this._pushStrength));

			const acceleration = repel.add(wake).add(push).mul(this._motionScale);
			const blend = float(1).sub(exp(this._damping.negate().mul(dt)));
			velocity.assign(mix(velocity, flow, blend).add(acceleration.mul(dt)));
			position.addAssign(velocity.mul(dt));

			const relative = position.sub(cameraPosition).add(half);
			position.assign(relative.sub(floor(relative.div(size)).mul(size)).sub(half).add(cameraPosition));
		})().compute(capacity);

		const particlePosition = positions.toAttribute();
		const variation = varying(hash(instanceIndex.add(31337)));
		const isGlow = variation.lessThan(this._glowRatio);
		const dust = sampleLight(field, particlePosition);
		const lit = max(float(1).sub(smoothstep(float(0), float(1), dust.glowRatio)), dust.beam).mul(field.lit);
		const visibility = varying(max(lit, this._ambientVisibility));

		const material = new SpriteNodeMaterial();
		material.positionNode = particlePosition;
		material.scaleNode = this._size.mul(variation.mul(0.8).add(0.6)).mul(select(isGlow, float(1.6), float(1)));
		material.colorNode = select(isGlow, this._glowColour.mul(this._glowIntensity), this._colour.mul(visibility.mul(2)));
		material.opacityNode = softDisc(1.5).mul(this._opacity).mul(select(isGlow, float(1), visibility));
		material.transparent = true;
		material.depthWrite = false;
		material.blending = AdditiveBlending;
		material.toneMapped = false;
		this._material = material;

		this.sprite = new Sprite(material);
		this.sprite.count = capacity;
		this.sprite.frustumCulled = false;
	}

	sync(config: ExperienceConfig): void {
		const settings = config.particles;
		this._count = Math.min(settings.count, this._capacity);
		this.sprite.count = this._count;
		this._update.count = this._count;
		this._size.value = settings.size;
		this._boxSize.value = settings.boxSize;
		this._flowScale.value = settings.flowScale;
		this._flowSpeed.value = settings.flowSpeed;
		this._drift.value = settings.drift;
		this._damping.value = settings.damping;
		this._repulsionRadius.value = settings.sparkRepulsionRadius;
		this._repulsionStrength.value = settings.sparkRepulsionStrength;
		this._velocityCoupling.value = settings.velocityCoupling;
		this._pushStrength.value = config.pulse.pushStrength;
		this._glowRatio.value = settings.glowRatio;
		this._opacity.value = settings.opacity;
		this._ambientVisibility.value = settings.ambientVisibility;
		this._glowIntensity.value = settings.glowIntensity;
		this._motionScale.value = config.accessibility.motionScale;
		setColour(this._colour.value, settings.colour);
		setColour(this._glowColour.value, settings.glowColour);
	}

	step(renderer: WebGPURenderer): void {
		if (!this._initialised) {
			this._initialised = true;
			renderer.computeAsync(this._init).catch((error: unknown) => this.fail(error));
			return;
		}
		if (this._count > 0 && !this._failed)
			void renderer.compute(this._update);
	}

	// Without their starting positions the particles would drift from wherever the buffer happens to hold.
	private fail(error: unknown): void {
		this._failed = true;
		this.sprite.visible = false;
		console.warn("The ambient particles could not start; the forest goes without them.", error);
	}

	dispose(): void {
		this._material.dispose();
		this._init.dispose();
		this._update.dispose();
	}
}
