import { float, hash, instancedBufferAttribute, instanceIndex, mix, sin, step, uniform, varying, vec3 } from "three/tsl";
import { AdditiveBlending, Color, InstancedBufferAttribute, Sprite, SpriteNodeMaterial } from "three/webgpu";
import { emberLimit } from "../../config/schema";
import { softDisc } from "../../materials/softDisc";

const emberSize = 0.045;
const emberFalloff = 1.6;
const hotColour = "#ffc060";
const coolColour = "#c02808";
// Each ember is thrown up a little as it leaves the flames and drifts sideways before it falls.
const emberRise = 0.35;
const emberDrift = 0.25;
const flickerRate = 23;

// The sparks a burning figure sheds as it runs, which drift down behind it and glow for a while before they die, so a
// line of them marks the way it went. Each ember's birth point and time are written once, when the run begins, and the
// shader works out the rest from the scene's clock, so nothing changes from frame to frame but the clock.
export class EmberTrail {
	readonly sprite: Sprite;
	// Seconds of the run so far.
	readonly clock = uniform(0);
	readonly life = uniform(1);
	readonly fall = uniform(0);
	readonly intensity = uniform(1);
	// Four values an ember, in the shelter's own space: where it was shed, and the clock time it was shed at.
	private readonly _births = new Float32Array(emberLimit * 4);
	private readonly _attribute = new InstancedBufferAttribute(this._births, 4);
	private readonly _material: SpriteNodeMaterial;

	constructor() {
		const birth = instancedBufferAttribute<"vec4">(this._attribute, "vec4");
		const seed = hash(instanceIndex.add(5113));
		const age = this.clock.sub(birth.w);
		const share = age.div(this.life).clamp(0, 1);
		const alive = step(0, age).mul(float(1).sub(step(this.life, age)));
		const drift = vec3(hash(instanceIndex.add(6121)).sub(0.5), 0, hash(instanceIndex.add(7129)).sub(0.5)).mul(emberDrift * 2);
		const rise = float(emberRise).mul(seed.add(0.5)).mul(age).sub(this.fall.mul(age).mul(age));
		const flicker = varying(sin(age.mul(flickerRate).add(seed.mul(40))).mul(0.25).add(0.75));
		const dying = varying(float(1).sub(share).pow(1.5));

		const material = new SpriteNodeMaterial();
		material.positionNode = birth.xyz.add(drift.mul(age.min(this.life))).add(vec3(0, rise, 0));
		material.scaleNode = float(emberSize).mul(seed.mul(0.8).add(0.6)).mul(alive).mul(float(1).sub(share.mul(0.5)));
		const colour = mix(uniform(new Color(hotColour)), uniform(new Color(coolColour)), varying(share));
		material.colorNode = colour.mul(this.intensity).mul(flicker);
		material.opacityNode = softDisc(emberFalloff).mul(dying);
		material.transparent = true;
		material.depthWrite = false;
		material.blending = AdditiveBlending;
		material.toneMapped = false;
		material.fog = false;
		this._material = material;

		this.sprite = new Sprite(material);
		// three frees a buffer read through a node only with the geometry it was drawn with, so the embers get their own.
		this.sprite.geometry = this.sprite.geometry.clone();
		this.sprite.count = 0;
		this.sprite.frustumCulled = false;
	}

	get births(): Float32Array {
		return this._births;
	}

	// Draws the first `count` embers, once their births have been written.
	commit(count: number): void {
		this.sprite.count = Math.min(count, emberLimit);
		this._attribute.needsUpdate = true;
	}

	clear(): void {
		this.sprite.count = 0;
	}

	dispose(): void {
		this.sprite.geometry.dispose();
		this._material.dispose();
	}
}
