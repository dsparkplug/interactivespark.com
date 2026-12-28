import { uniform } from "three/tsl";
import { Color, type UniformNode, Vector3 } from "three/webgpu";
import type { DiscoverySettings, ExperienceConfig } from "../config/schema";
import { setColour } from "../shared/colour";
import { treeSwaySpeed } from "../shared/treeSway";
import type { Vec3 } from "../shared/vec3";
import type { LightShape } from "../simulation/LightShape";
import type { Simulation } from "../simulation/Simulation";
import { DiscoveryType } from "../types/Discovery";
import type { DiscoveryLight } from "../types/DiscoveryLight";

const discoveryTypes = Object.values(DiscoveryType);

interface TypeLight extends DiscoveryLight {
	readonly torchShare: UniformNode<"float", number>;
}

function typeLights(field: SparkField): Readonly<Record<DiscoveryType, TypeLight>> {
	return Object.fromEntries(discoveryTypes.map((type) => [type, { field, torchShare: uniform(1) }])) as Record<DiscoveryType, TypeLight>;
}

// The uniforms every spark-reactive material shares, written once per frame from the simulation.
export class SparkField {
	readonly cameraPosition = uniform(new Vector3());
	readonly sparkPosition = uniform(new Vector3());
	readonly sparkVelocity = uniform(new Vector3());
	readonly glowCentre = uniform(new Vector3());
	readonly glowRadius = uniform(1);
	readonly core = uniform(0);
	readonly beamOrigin = uniform(new Vector3());
	readonly beamDirection = uniform(new Vector3(0, 0, 1));
	readonly edgeCosine = uniform(1);
	readonly innerCosine = uniform(1);
	readonly beamRange = uniform(0);
	readonly fullDistance = uniform(1);
	readonly decay = uniform(1);
	// How much of the torch's light is left, from 1 down to 0 as it is smothered.
	readonly lit = uniform(1);
	// The torch's colours times their intensities, for ShapedLightNode.
	readonly glowColour = uniform(new Color());
	readonly beamColour = uniform(new Color());
	readonly pulseOrigin = uniform(new Vector3());
	readonly pulseRadius = uniform(0);
	readonly pulseStrength = uniform(0);
	readonly pulseWidth = uniform(1);
	readonly time = uniform(0);
	readonly delta = uniform(0);
	readonly rimColour = uniform(new Color());
	readonly rimBrightness = uniform(1);
	readonly rimWidth = uniform(1);
	readonly shine = uniform(1);
	// How far the trees sway, and the share of their own sway and the speed at which the native plants move. Everything
	// that sways reads these, so a trunk and its leaves, or a stem and its flowers, always move together.
	readonly treeSway = uniform(0);
	readonly plantSway = uniform(0);
	readonly plantSwaySpeed = uniform(0);
	readonly treeTorchShare = uniform(1);
	readonly rockTorchShare = uniform(1);
	readonly fungusTorchShare = uniform(1);
	readonly mushroomTorchShare = uniform(1);
	readonly plantTorchShare = uniform(1);
	readonly markerPostTorchShare = uniform(1);
	readonly markerTorchShare = uniform(1);
	// A fire's light, for FireLight: its place, its colour times its strength, and how far it reaches. A visual that
	// burns writes it each frame after this field's update, which puts it out.
	readonly firePosition = uniform(new Vector3());
	readonly fireColour = uniform(new Color());
	readonly fireReach = uniform(1);
	private readonly _discoveryLights = typeLights(this);

	update(simulation: Simulation, config: ExperienceConfig, delta: number): void {
		const spark = simulation.spark;
		const pulse = simulation.pulse;
		const camera = simulation.rig.position;
		this.cameraPosition.value.set(camera.x, camera.y, camera.z);
		this.sparkPosition.value.set(spark.position.x, spark.position.y, spark.position.z);
		this.sparkVelocity.value.set(spark.velocity.x, spark.velocity.y, spark.velocity.z);
		const light = simulation.light;
		this.applyShape(light.shape);
		this.lit.value = light.lit;
		setColour(this.glowColour.value, config.light.glowColour).multiplyScalar(light.glowIntensity);
		setColour(this.beamColour.value, config.light.beamColour).multiplyScalar(light.beamIntensity);
		this.pulseOrigin.value.set(pulse.origin.x, pulse.origin.y, pulse.origin.z);
		this.pulseRadius.value = pulse.radius;
		this.pulseStrength.value = pulse.strength;
		this.pulseWidth.value = config.pulse.width;
		this.time.value = simulation.clock.elapsed;
		this.delta.value = delta;
		const { motionScale } = config.accessibility;
		this.treeSway.value = config.trees.swayStrength * motionScale;
		this.plantSway.value = motionScale;
		this.plantSwaySpeed.value = treeSwaySpeed * motionScale;
		this.treeTorchShare.value = config.trees.torchShare;
		this.rockTorchShare.value = config.rocks.torchShare;
		this.fungusTorchShare.value = config.ambient.fungusTorchShare;
		this.mushroomTorchShare.value = config.mushrooms.torchShare;
		this.plantTorchShare.value = config.plants.torchShare;
		this.markerPostTorchShare.value = config.singletrack.markerPostTorchShare;
		this.markerTorchShare.value = config.singletrack.markerTorchShare;
		this.applyOutline(config.discoveries);
		this.fireColour.value.setScalar(0);
	}

	applyShape(shape: Readonly<LightShape>): void {
		const { glowCentre, origin, direction } = shape;
		this.glowCentre.value.set(glowCentre.x, glowCentre.y, glowCentre.z);
		this.glowRadius.value = shape.glowRadius;
		this.core.value = shape.core;
		this.beamOrigin.value.set(origin.x, origin.y, origin.z);
		this.beamDirection.value.set(direction.x, direction.y, direction.z);
		this.edgeCosine.value = shape.edgeCosine;
		this.innerCosine.value = shape.innerCosine;
		this.beamRange.value = shape.range;
		this.fullDistance.value = shape.fullDistance;
		this.decay.value = shape.decay;
	}

	// A glow with no beam, which the model preview makes huge to light every model fully. The surfaces that ask where the
	// torch stands, such as signs and silk, take it to be at the centre.
	applySphere(centre: Readonly<Vec3>, radius: number, core: number): void {
		this.beamOrigin.value.set(centre.x, centre.y, centre.z);
		this.glowCentre.value.set(centre.x, centre.y, centre.z);
		this.glowRadius.value = radius;
		this.core.value = core;
		this.beamRange.value = 0;
	}

	// The rim, the gloss and each species' share of the torch, which every discovery takes from the spark's light.
	applyOutline(settings: Readonly<DiscoverySettings>): void {
		setColour(this.rimColour.value, settings.rimColour);
		this.rimBrightness.value = settings.rimBrightness;
		this.rimWidth.value = settings.rimWidth;
		this.shine.value = settings.shine;
		for (const type of discoveryTypes)
			this._discoveryLights[type].torchShare.value = settings.types[type].torchShare;
	}

	discoveryLight(type: DiscoveryType): DiscoveryLight {
		return this._discoveryLights[type];
	}
}
