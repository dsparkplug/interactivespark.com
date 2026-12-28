import { cos, float, mix, mx_noise_float, positionWorld, sin, smoothstep, uniform, uv } from "three/tsl";
import { Color, MeshStandardNodeMaterial, type Node } from "three/webgpu";
import type { ExperienceConfig } from "../config/schema";
import { setColour } from "../shared/colour";
import type { TorchShare } from "../types/TorchShare";
import { instancePhase } from "./instanceSeed";
import type { SparkField } from "./SparkField";
import { sampleLight } from "./sparkLight";

// Where each part of the fungus geometry sits along its profile's v coordinate: the stem, then the gills under the
// cap, then the cap's top from its rim to its centre at 1.
export const fungusGillsFrom = 0.2;
export const fungusTopFrom = 0.6;
const partBlend = 0.03;
// The cap's centre, where it darkens, as a share of the top from the rim.
const centreFrom = 0.68;
const gillCount = 56;
const gillContrast = 0.35;
// The gills glow this share as brightly where they meet the stem as at the rim.
const gillRootGlow = 0.6;
// World-space noise at two scales: broad patches about a cap across, so caps differ, and finer mottling within each.
const broadScale = 6;
const fineScale = 25;
const fineShare = 0.35;
// Perlin noise seldom strays far from 0, so its patches are strengthened to show.
const patchStrength = 1.6;

// Ghost fungus: light brown caps with darker centres over cream gills and stems. The gills glow green, and the cap
// tops and stems glow only faintly in a deeper green. The glow is patchy, brighter and yellower in places and dimmer
// and deeper in others, and each cluster breathes slowly out of step with the rest.
export class FungusMaterial extends MeshStandardNodeMaterial implements TorchShare {
	readonly capColour = uniform(new Color());
	readonly gillColour = uniform(new Color());
	readonly centreColour = uniform(new Color());
	readonly glowColour = uniform(new Color());
	readonly deepColour = uniform(new Color());
	readonly variation = uniform(0);
	readonly glowIntensity = uniform(0);
	readonly capGlow = uniform(0);
	readonly breathingSpeed = uniform(0);
	readonly breathingDepth = uniform(0);
	readonly torchFade = uniform(0);
	readonly torchShare: Node<"float">;
	// The breathing, dimmed where the torch drowns the glow, which the pool of light under each cluster shares.
	readonly pulse: Node<"float">;

	constructor(field: SparkField, torchShare: Node<"float">) {
		super({ roughness: 0.6, metalness: 0 });
		this.torchShare = torchShare;
		const along = uv().y;
		const top = smoothstep(fungusTopFrom - partBlend, fungusTopFrom + partBlend, along);
		const gills = smoothstep(fungusGillsFrom - partBlend, fungusGillsFrom + partBlend, along).sub(top);
		const centre = smoothstep(centreFrom, 1, along);
		// Radial gill ridges, as a gentle stripe around the underside.
		const ridges = cos(uv().x.mul(Math.PI * 2 * gillCount)).mul(gillContrast).add(1 - gillContrast);
		const gillShade = mix(float(1), ridges, gills);

		const capTop = mix(this.capColour, this.centreColour, centre);
		this.colorNode = mix(this.gillColour, capTop, top).mul(gillShade);
		const phase = instancePhase();
		const breathing = sin(field.time.mul(this.breathingSpeed).add(phase)).sub(1).mul(this.breathingDepth.mul(0.5)).add(1);
		const rimward = smoothstep(fungusGillsFrom, fungusTopFrom, along);
		const towardsRim = rimward.mul(1 - gillRootGlow).add(gillRootGlow);
		const share = mix(this.capGlow, towardsRim, gills.mul(ridges)).mul(float(1).sub(centre.mul(top).mul(0.5)));
		const broad = mx_noise_float(positionWorld.mul(broadScale));
		const fine = mx_noise_float(positionWorld.mul(fineScale).add(7.1));
		const patches = mix(broad, fine, fineShare);
		const lightness = patches.mul(this.variation.mul(patchStrength)).add(1).clamp(0.15, 1.8);
		const yellowness = mix(float(1), smoothstep(-0.35, 0.25, patches).mul(rimward.mul(0.5).add(0.5)), this.variation);
		const tone = mix(this.deepColour, this.glowColour, gills.mul(yellowness));
		// The beam drowns the faint glow, as a torch does to dark-adapted eyes. The spark's own glow does not, or the
		// fungus would stop glowing whenever the spark came near.
		const drowned = float(1).sub(sampleLight(field, positionWorld).beam.mul(field.lit).mul(this.torchFade));
		this.pulse = breathing.mul(drowned);
		this.emissiveNode = tone.mul(this.glowIntensity).mul(share).mul(lightness).mul(this.pulse);
	}

	sync(config: ExperienceConfig): void {
		setColour(this.capColour.value, config.palette.fungusCap);
		setColour(this.centreColour.value, config.palette.fungusCapCentre);
		setColour(this.gillColour.value, config.palette.fungusGills);
		setColour(this.glowColour.value, config.ambient.fungusColour);
		setColour(this.deepColour.value, config.ambient.fungusDeepColour);
		this.variation.value = config.ambient.fungusGlowVariation;
		this.glowIntensity.value = config.ambient.fungusIntensity;
		this.capGlow.value = config.ambient.fungusCapGlow;
		this.breathingSpeed.value = config.ambient.fungusBreathingSpeed;
		this.breathingDepth.value = config.ambient.fungusBreathingDepth;
		this.torchFade.value = config.ambient.fungusTorchFade;
	}
}
