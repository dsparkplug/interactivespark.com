import { Color, Group, Sprite } from "three/webgpu";
import type { ExperienceConfig } from "../config/schema";
import { GlowSpriteMaterial } from "../materials/GlowSpriteMaterial";
import { setColour } from "../shared/colour";
import type { Simulation } from "../simulation/Simulation";

const coreFalloff = 1.6;
const haloFalloff = 2.6;
const haloRestingOpacity = 0.85;
const haloPulseBoost = 0.6;

// Sines at unrelated rates, raised to a high power so only their rare peaks show, as brief twinkles.
function sparkle(time: number, rate: number): number {
	const phase = time * rate * Math.PI * 2;
	const wave = 0.5 * Math.sin(phase) + 0.3 * Math.sin(phase * 2.37 + 1.7) + 0.2 * Math.sin(phase * 3.71 + 0.4);
	return (0.5 + 0.5 * wave) ** 6;
}

// A bright core inside a soft halo, both additive so the bloom pass turns them into the spark's glow. Near the centre
// of the trail it grows brighter and larger, takes on the track glow colour, and twinkles.
export class SparkVisual {
	readonly group = new Group();
	private readonly _coreMaterial = new GlowSpriteMaterial(coreFalloff);
	private readonly _haloMaterial = new GlowSpriteMaterial(haloFalloff);
	private readonly _core = new Sprite(this._coreMaterial);
	private readonly _halo = new Sprite(this._haloMaterial);
	private readonly _glowColour = new Color();

	constructor() {
		this._core.renderOrder = 2;
		this._halo.renderOrder = 1;
		this.group.add(this._halo, this._core);
	}

	update(simulation: Simulation, settings: ExperienceConfig["spark"]): void {
		const position = simulation.spark.position;
		const glow = simulation.trackGlow.amount;
		const glint = simulation.trackGlow.glint;
		const twinkle = settings.trackSparkle * glow * sparkle(simulation.clock.elapsed, settings.trackSparkleRate);
		// The spark goes out with its light when smothered.
		const brightness = (1 + settings.trackGlowBoost * glow + twinkle + settings.trackGlint * glint) * simulation.light.lit;
		const size = 1 + settings.trackGlowGrow * Math.max(glow, glint);
		setColour(this._glowColour, settings.trackGlowColour);

		this.group.position.set(position.x, position.y, position.z);
		this._core.scale.setScalar(settings.coreSize * size);
		this._halo.scale.setScalar(settings.haloSize * size);
		setColour(this._coreMaterial.glowColour.value, settings.coreColour);
		this._coreMaterial.glowIntensity.value = settings.coreIntensity * brightness;
		setColour(this._haloMaterial.glowColour.value, settings.haloColour).lerp(this._glowColour, glow);
		this._haloMaterial.glowOpacity.value = settings.haloOpacity * brightness
			* (haloRestingOpacity + simulation.pulse.strength * haloPulseBoost);
	}

	dispose(): void {
		this._coreMaterial.dispose();
		this._haloMaterial.dispose();
	}
}
