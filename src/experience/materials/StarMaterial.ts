import { instancedBufferAttribute, sin, uniform, vec3 } from "three/tsl";
import { AdditiveBlending, Color, InstancedBufferAttribute, SpriteNodeMaterial } from "three/webgpu";
import type { ExperienceConfig } from "../config/schema";
import { setColour } from "../shared/colour";
import { softDisc } from "./softDisc";
import type { SparkField } from "./SparkField";

const starWorldSize = 0.32;

// Stars as instanced sprites around the viewer, each with its own brightness and a slow twinkle.
export class StarMaterial extends SpriteNodeMaterial {
	readonly starSize = uniform(1);
	readonly brightness = uniform(1);
	readonly twinkleSpeed = uniform(0);
	readonly colour = uniform(new Color());

	constructor(stars: Float32Array, field: SparkField) {
		super();
		const attribute = new InstancedBufferAttribute(stars, 4);
		const star = instancedBufferAttribute<"vec4">(attribute, "vec4");
		const twinkle = sin(field.time.mul(this.twinkleSpeed).add(star.w.mul(97))).mul(0.25).add(0.75);
		this.positionNode = vec3(star.x, star.y, star.z);
		this.scaleNode = this.starSize.mul(star.w.mul(0.7).add(0.3));
		this.colorNode = this.colour.mul(this.brightness).mul(twinkle).mul(star.w.mul(1.5).add(0.25));
		this.opacityNode = softDisc(2);
		this.transparent = true;
		this.depthWrite = false;
		this.blending = AdditiveBlending;
		this.fog = false;
		this.toneMapped = false;
	}

	sync(config: ExperienceConfig): void {
		this.starSize.value = config.backdrop.starSize * starWorldSize;
		this.brightness.value = config.backdrop.starBrightness;
		this.twinkleSpeed.value = config.backdrop.starTwinkleSpeed;
		setColour(this.colour.value, config.palette.star);
	}
}
