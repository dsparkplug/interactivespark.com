import type { ExperienceConfig } from "../config/schema";
import { airmanRunTime, planAirmanRoute, routeLength, runnerClearance } from "../discoveries/airmanRoute";
import { discoveryDefinitions } from "../discoveries/definitions";
import { facesOpening } from "../discoveries/shelterLayout";
import { standsClear } from "../procedural/clearance";
import type { Vec3 } from "../shared/vec3";
import { type ActiveDiscovery, DiscoveryOrigin, DiscoveryPhase, isRevealed } from "../types/Discovery";
import { sceneClock, SceneStep } from "../types/ShelterScene";
import type { DirectorInput } from "./DiscoveryDirector";
import { type FaintView, faintView, updateFaintView } from "./faint";
import { advanceScene, scenePace, settleScene, stirScene } from "./shelterScenes";
import { advanceSmother, closeSmother, smother, SmotherStep } from "./smother";

export type SceneInput = Pick<DirectorInput, "time" | "movement" | "forest" | "spark" | "restingView" | "eyesAhead">;

// Runs the scenes that play inside bus shelters: each waits for the torch, stirs and then plays. The director asks it
// whether a scene keeps the discovery slot or holds travel, and decides for itself when a discovery counts as found.
export class ShelterSceneRunner {
	// The light put out by the Yowie's hand, which outlives the discovery it removes.
	private readonly _smother = smother();
	private readonly _faint = faintView();

	// How far the light is put out, from 0 to 1.
	get smother(): number {
		return this._smother.level;
	}

	// What the visitor's eyes do as the light is put out and brought back, which the view takes on top of the scene.
	get faint(): Readonly<FaintView> {
		return this._faint;
	}

	// From the moment the light starts to go out until it is fully back.
	get blackout(): boolean {
		return this._smother.step !== SmotherStep.Off;
	}

	get fullyDark(): boolean {
		return this._smother.step === SmotherStep.Dark;
	}

	// Travel stops from the Yowie's lunge until the light starts to come back, so the visitor does not drive blind.
	holdsTravel(active: Readonly<ActiveDiscovery> | null): boolean {
		return active?.phase === DiscoveryPhase.Vanishing || this._smother.step === SmotherStep.Closing || this.fullyDark;
	}

	// A scene that leaves its shelter keeps its discovery once it has stirred, even with the shelter behind the visitor. A
	// runner keeps it until the run is over, and what follows the spark until the spark is out of reach and it has left.
	holdsSlot({ type, scene }: Readonly<ActiveDiscovery>, config: ExperienceConfig): boolean {
		const definition = discoveryDefinitions[type].scene;
		if (!definition || !scene || scene.step === SceneStep.Waiting)
			return false;

		const settings = config.discoveries;
		if (scene.route)
			return scene.step === SceneStep.Stirring || scene.time < airmanRunTime(routeLength(scene.route), settings.airman);
		if (!definition.follows)
			return false;
		if (scene.leftAt === undefined)
			return true;

		return sceneClock(scene, definition.stirTime(settings)) - scene.leftAt < definition.follows.leaving(settings);
	}

	// Whether a scene could start with the spark there. A pause places a shelter within its scene's reach, but the
	// visitor may stop anywhere short of one placed ahead.
	couldStart(
		{ type, origin, scene, x, z, facing }: Readonly<ActiveDiscovery>,
		spark: Vec3,
		{ restingView }: Readonly<SceneInput>,
		config: ExperienceConfig,
	): boolean {
		if (scene?.step !== SceneStep.Waiting || !facesOpening(x, z, facing, spark))
			return false;

		const farthest = discoveryDefinitions[type].scene?.farthest?.(config.discoveries) ?? Infinity;
		return origin === DiscoveryOrigin.Pause || Math.hypot(restingView.x - x, restingView.z - z) <= farthest;
	}

	// A shelter placed ahead draws the torch until the visitor has stopped and found it, when the torch is theirs to
	// point again, even once they set off.
	drawsTorch(active: Readonly<ActiveDiscovery>, input: Readonly<SceneInput>, config: ExperienceConfig): boolean {
		const { x, z, facing, origin, scene } = active;
		if (!scene || origin !== DiscoveryOrigin.Travel)
			return false;
		if (isRevealed(active) && !input.movement.isMoving)
			scene.torchFreed = true;
		if (scene.torchFreed)
			return false;

		const near = Math.hypot(x - input.spark.x, z - input.spark.z) <= config.discoveries.busShelter.torchDistance;
		return near && facesOpening(x, z, facing, input.spark);
	}

	// A scene with a runner has its route worked out once, as it starts, from where the visitor stands then. Returns
	// false when there is no route, which leaves the scene waiting.
	stir(active: Readonly<ActiveDiscovery>, input: Readonly<SceneInput>, config: ExperienceConfig): boolean {
		const { scene } = active;
		if (scene?.step !== SceneStep.Waiting)
			return false;

		if (discoveryDefinitions[active.type].scene?.runs) {
			const clear = (x: number, z: number): boolean => clearForRunner(input.forest, x, z);
			const route = planAirmanRoute(active, input.spark, input.eyesAhead(), clear, config.discoveries.airman);
			if (!route)
				return false;

			scene.route = route;
		}
		stirScene(scene);
		return true;
	}

	// Moves the light being put out or brought back on by a frame, whether or not the discovery that did it still stands.
	updateSmother(input: Readonly<SceneInput>, dt: number, config: ExperienceConfig): void {
		const { yowie } = config.discoveries;
		advanceSmother(this._smother, dt * scenePace(config.accessibility.motionScale), yowie);
		updateFaintView(this._faint, this._smother, yowie, input.time);
	}

	// Moves a discovery's scene on by a frame. Returns true on the frame it starts to play.
	update(active: Readonly<ActiveDiscovery>, input: Readonly<SceneInput>, dt: number, config: ExperienceConfig): boolean {
		const { scene } = active;
		const definition = discoveryDefinitions[active.type].scene;
		if (!scene || !definition)
			return false;

		const settings = config.discoveries;
		const stirTime = definition.stirTime(settings);
		// The Yowie never lunges at a visitor on the move, so it settles back to wait for the torch again.
		const moving = input.movement.isMoving || active.phase === DiscoveryPhase.LeavingUnrevealed;
		if (scene.step === SceneStep.Stirring && definition.vanishes && moving)
			settleScene(scene);
		const played = advanceScene(scene, dt * scenePace(config.accessibility.motionScale), stirTime);
		if (definition.vanishes && scene.step === SceneStep.Playing && scene.time >= settings.yowie.lungeTime)
			closeSmother(this._smother);
		// Both the slot and whatever follows the spark are let go from the moment the spark goes out of reach, so it is
		// measured only here, in metres whatever the shelter's scale.
		if (definition.follows && scene.step !== SceneStep.Waiting) {
			const distance = Math.hypot(input.spark.x - active.x, input.spark.z - active.z);
			scene.stirDistance ??= distance;
			if (distance > definition.follows.reach(settings, scene.stirDistance))
				scene.leftAt ??= sceneClock(scene, stirTime);
		}
		return played;
	}
}

function clearForRunner(forest: SceneInput["forest"], x: number, z: number): boolean {
	for (let slot = 0; slot < forest.slotCount; slot++) {
		const chunk = forest.chunkAt(slot);
		if (chunk && !standsClear(chunk, x, z, runnerClearance))
			return false;
	}
	return true;
}
