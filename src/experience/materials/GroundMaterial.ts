import {
	attribute,
	float,
	fract,
	fwidth,
	max,
	min,
	mix,
	mx_noise_float,
	normalMap,
	positionWorld,
	smoothstep,
	texture,
	uniform,
	uv,
	vec2,
} from "three/tsl";
import { Color, MeshStandardNodeMaterial } from "three/webgpu";
import type { ExperienceConfig } from "../config/schema";
import { setColour } from "../shared/colour";
import type { TextureTriple } from "../types/Assets";
import { withSaturation } from "./colourNodes";
import type { SparkField } from "./SparkField";
import { pulseRing, sampleLightFlat } from "./sparkLight";
import type { SurfaceMask, TreadPattern } from "./TreadPattern";

const secondScale = 0.37;
const secondRotation = 0.61;
// Level ground has no height change across a pixel, which would give the contour smoothstep equal edges and an
// infinite result; bloom then spreads that one pixel into a flash.
const minimumHeightChange = 1e-5;

function wornSurface(): SurfaceMask {
	return { dirt: smoothstep(0.25, 0.85, attribute("trailMask", "float")).mul(0.85), shade: float(1) };
}

// The forest floor: leaf litter, with bare dirt along the trail. On the open ground the dirt comes from a coarse
// mask; on the trail surface mesh a tread pattern draws the singletrack in detail. It starts procedural and
// switches to photographic textures once they load. Faint topographic contour lines, a constant width in pixels,
// brighten near the spark and under a click pulse.
export class GroundMaterial extends MeshStandardNodeMaterial {
	readonly groundColour = uniform(new Color());
	readonly litterColour = uniform(new Color());
	readonly trailColour = uniform(new Color());
	readonly contourColour = uniform(new Color());
	readonly contourSpacing = uniform(1);
	readonly contourWidth = uniform(1);
	readonly contourIntensity = uniform(0);
	readonly contourRevealIntensity = uniform(0);
	readonly pulseIntensity = uniform(0);
	readonly tile = uniform(1);
	readonly saturation = uniform(1);
	readonly brightness = uniform(1);
	readonly normalStrength = uniform(1);
	private readonly _tread: TreadPattern | null;
	private readonly _surface: SurfaceMask;

	constructor(field: SparkField, tread: TreadPattern | null = null) {
		super({ roughness: 1, metalness: 0 });
		this._tread = tread;
		this._surface = tread ? tread.surface() : wornSurface();

		const height = positionWorld.y.div(this.contourSpacing);
		const offset = fract(height);
		const toLine = min(offset, float(1).sub(offset));
		const pixel = max(fwidth(height), minimumHeightChange);
		const line = float(1).sub(smoothstep(pixel.mul(this.contourWidth).mul(0.5), pixel.mul(this.contourWidth), toLine));

		const light = sampleLightFlat(field, positionWorld);
		// The reveal follows the spark, so it goes out with the light when the light is smothered.
		const near = max(float(1).sub(smoothstep(0.05, 0.45, light.glowRatio)), light.beam).mul(field.lit);
		const ring = pulseRing(field, positionWorld);

		const contourGlow = this.contourIntensity.add(near.mul(this.contourRevealIntensity)).add(ring.mul(this.pulseIntensity));
		this.emissiveNode = this.contourColour.mul(line.mul(contourGlow).add(ring.mul(this.pulseIntensity).mul(0.08)));

		const ground = positionWorld.xz;
		const litterPatches = smoothstep(-0.25, 0.45, mx_noise_float(ground.mul(0.9)));
		const leafSpeckle = smoothstep(0.1, 0.6, mx_noise_float(ground.mul(11)));
		const forestFloor = mix(this.groundColour, this.litterColour, litterPatches.mul(leafSpeckle.mul(0.7).add(0.3)));
		this.colorNode = mix(forestFloor, this.trailColour, this._surface.dirt).mul(this._surface.shade);
	}

	// The geometry's uv is world position in metres. Colour is sampled at two scales and rotations, blended by
	// noise, so the tile never repeats visibly across the lit area.
	applyTextures(litter: TextureTriple, dirt: TextureTriple): void {
		const worn = this._surface.dirt;
		const near = uv().div(this.tile);
		const cos = Math.cos(secondRotation);
		const sin = Math.sin(secondRotation);
		const far = vec2(near.x.mul(cos).sub(near.y.mul(sin)), near.x.mul(sin).add(near.y.mul(cos))).mul(secondScale);
		const blend = smoothstep(-0.3, 0.3, mx_noise_float(positionWorld.xz.mul(0.15))).mul(0.5);

		const litterColour = mix(texture(litter[0], near).rgb, texture(litter[0], far).rgb, blend);
		const dirtColour = mix(texture(dirt[0], near).rgb, texture(dirt[0], far).rgb, blend);
		const colour = mix(litterColour, dirtColour, worn);
		this.colorNode = withSaturation(colour, this.saturation).mul(this.brightness).mul(this._surface.shade);

		const normal = mix(texture(litter[1], near).rgb, texture(dirt[1], near).rgb, worn);
		this.normalNode = normalMap(normal, vec2(this.normalStrength, this.normalStrength));
		const arm = mix(texture(litter[2], near).rgb, texture(dirt[2], near).rgb, worn);
		this.roughnessNode = arm.g;
		this.aoNode = arm.r;
		this.needsUpdate = true;
	}

	sync(config: ExperienceConfig): void {
		setColour(this.groundColour.value, config.palette.ground);
		setColour(this.litterColour.value, config.palette.groundLitter);
		setColour(this.trailColour.value, config.palette.trailDirt);
		setColour(this.contourColour.value, config.palette.contour);
		this.contourSpacing.value = config.atmosphere.contourSpacing;
		this.contourWidth.value = config.atmosphere.contourWidth;
		this.contourIntensity.value = config.atmosphere.contourIntensity;
		this.contourRevealIntensity.value = config.atmosphere.contourRevealIntensity;
		this.pulseIntensity.value = config.pulse.intensity;
		this.tile.value = config.textures.groundTile;
		this.saturation.value = config.textures.groundSaturation;
		this.brightness.value = config.textures.groundBrightness;
		this.normalStrength.value = config.textures.normalStrength;
		this._tread?.sync(config.singletrack);
	}
}
