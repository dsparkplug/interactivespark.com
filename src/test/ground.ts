import type { ExperienceConfig } from "../experience/config/schema";
import { GroundSurface } from "../experience/procedural/GroundSurface";
import type { HeightField } from "../experience/procedural/HeightField";
import { TerrainField } from "../experience/procedural/TerrainField";
import { TrailCurve } from "../experience/procedural/TrailCurve";
import { TrailProfile } from "../experience/procedural/TrailProfile";
import { trailSampleSpacing } from "../experience/simulation/Simulation";
import { defaultConfig } from "./configs";

export function testTrail(seed: number, config: ExperienceConfig = defaultConfig): TrailCurve {
	return new TrailCurve(seed, {
		windingAmount: config.terrain.windingAmount,
		windingFrequency: config.terrain.windingFrequency,
		sampleSpacing: trailSampleSpacing,
	});
}

// The trail, terrain and singletrack profile take consecutive seeds, which the seeds chosen in the tests assume. A test
// of the profile itself can pass one of its own.
export function testGround(
	seed: number,
	config: ExperienceConfig = defaultConfig,
	profile = new TrailProfile(seed + 2, config.singletrack),
): GroundSurface {
	return new GroundSurface(new TerrainField(seed + 1, config.terrain), testTrail(seed, config), profile);
}

// Level ground at a height the test can change.
export function flatGround(height = 0): HeightField & { height: number } {
	return {
		height,
		heightAt() {
			return this.height;
		},
	};
}
