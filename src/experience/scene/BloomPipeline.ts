import { bloom } from "three/examples/jsm/tsl/display/BloomNode.js";
import { abs, float, Fn, If, mix, pass, screenSize, smoothstep, uniform, uv, vec2, vec4 } from "three/tsl";
import { type Camera, type Node, RenderPipeline, type Scene, Vector2, type WebGPURenderer } from "three/webgpu";
import type { ExperienceConfig } from "../config/schema";
import type { FaintView } from "../simulation/faint";

// The blur takes an outer ring of taps at its full spread and an inner ring at half of it.
const outerTaps = 8;
const innerTaps = 4;
const innerSpread = 0.5;
// How much of the blurred view is the ghost image.
const ghostShare = 0.4;
// The eyelids close towards a slit across the middle of the screen, curved towards the sides like an eye, with a soft
// edge. Open, their edge lies beyond every corner.
const lidReach = 0.8;
const lidCurve = 0.3;
const lidSoftness = 0.08;

// Draws the scene with bloom, and with the visitor's eyes on top: as usual they change nothing, but they can shut,
// dim, blur and double the view as the visitor is knocked out and comes round.
export class BloomPipeline {
	private readonly _pipeline: RenderPipeline;
	private readonly _scenePass: ReturnType<typeof pass>;
	private readonly _bloom: ReturnType<typeof bloom>;
	private readonly _lids = uniform(1);
	private readonly _brightness = uniform(1);
	private readonly _blur = uniform(0);
	private readonly _ghost = uniform(new Vector2());

	constructor(renderer: WebGPURenderer, scene: Scene, camera: Camera) {
		this._scenePass = pass(scene, camera);
		const sceneColour = this._scenePass.getTextureNode("output");
		this._bloom = bloom(sceneColour);
		this._pipeline = new RenderPipeline(renderer);
		this._pipeline.outputNode = this.eyes(sceneColour);
	}

	render(settings: ExperienceConfig["postprocessing"], faint: Readonly<FaintView>): void {
		this._bloom.strength.value = settings.bloomEnabled ? settings.bloomStrength : 0;
		this._bloom.radius.value = settings.bloomRadius;
		this._bloom.threshold.value = settings.bloomThreshold;
		this._lids.value = faint.lids;
		this._brightness.value = faint.brightness;
		this._blur.value = faint.blur;
		this._ghost.value.set(faint.ghostX, faint.ghostY);
		this._pipeline.render();
	}

	// The pipeline releases only its own quad, so the scene pass and its full-screen render target go separately.
	dispose(): void {
		this._bloom.dispose();
		this._scenePass.dispose();
		this._pipeline.dispose();
	}

	private eyes(sceneColour: ReturnType<ReturnType<typeof pass>["getTextureNode"]>): Node<"vec4"> {
		return Fn(() => {
			const at = uv();
			const colour = sceneColour.toVar();
			// The blur reads at a fixed level of detail, as a branch that some pixels may skip has no rates of change.
			const sharp = float(0);
			If(this._blur.greaterThan(0), () => {
				const spread = vec2(this._blur.mul(screenSize.y).div(screenSize.x), this._blur);
				const sum = vec4(0).toVar();
				for (let tap = 0; tap < outerTaps; tap++)
					sum.addAssign(sceneColour.sample(at.add(ring(tap, outerTaps, 0, spread))).level(sharp));
				for (let tap = 0; tap < innerTaps; tap++)
					sum.addAssign(sceneColour.sample(at.add(ring(tap, innerTaps, 0.5, spread.mul(innerSpread)))).level(sharp));
				const ghost = sceneColour.sample(at.add(this._ghost.mul(vec2(spread.x.div(spread.y), 1)))).level(sharp);
				colour.assign(mix(sum.div(outerTaps + innerTaps), ghost, ghostShare));
			});
			const fromMiddle = abs(at.y.sub(0.5)).add(at.x.sub(0.5).pow(2).mul(lidCurve));
			const edge = this._lids.mul(lidReach);
			const open = float(1).sub(smoothstep(edge.sub(lidSoftness), edge, fromMiddle));
			const lit = colour.add(this._bloom);
			return vec4(lit.rgb.mul(open.mul(this._brightness)), lit.a);
		})();
	}
}

// The offset of one of `count` taps spaced evenly round a ring, turned by `turn` of a gap between taps.
function ring(tap: number, count: number, turn: number, spread: Node<"vec2">): Node<"vec2"> {
	const angle = (tap + turn) / count * Math.PI * 2;
	return vec2(Math.cos(angle), Math.sin(angle)).mul(spread);
}
