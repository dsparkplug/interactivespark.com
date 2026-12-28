import { abs, float, mix, mx_noise_float, smoothstep, uniform, uv, vec3, vec4 } from "three/tsl";
import { AdditiveBlending, Color, type Node, type NodeBuilder, SpriteNodeMaterial } from "three/webgpu";

const hotColour = "#fff3c4";
const flameColour = "#ff8a1c";
const tipColour = "#b81e04";
// How fast the flame's ripples climb, how finely it is broken up, and how far its tongue sways from side to side.
const climbRate = 2.6;
const ripple = 3.2;
const sway = 0.28;
// The flame is widest a little above its base and narrows to a tip, which the noise tears into separate licks.
const baseWidth = 0.34;
const taper = 0.75;
const tearing = 0.45;

// A tongue of fire on a sprite: narrow at its base, swelling and tapering to a ragged tip, with ripples of noise
// climbing through it, white-hot at the root and cooling through orange to red at its licks. Flames that share a clock
// and a strength each take their own seed, so no two burn alike; their shaders are the same, so they compile once.
// `nearer` draws the flame that many metres nearer the camera than where it hangs, so one rising from inside a limb shows
// in front of the limb rather than being hidden by it.
export class FlameSpriteMaterial extends SpriteNodeMaterial {
	private readonly _nearer: number;

	constructor(time: Node<"float">, intensity: Node<"float">, seed: number, nearer = 0) {
		super();
		this._nearer = nearer;
		const across = uv().x.sub(0.5);
		const up = uv().y;
		const climb = vec3(across.mul(ripple), up.mul(ripple).sub(time.mul(climbRate)), uniform(seed));
		const noise = mx_noise_float(climb);
		const swayed = across.add(noise.mul(sway).mul(up));
		const width = float(baseWidth).mul(float(1).sub(up).pow(taper)).mul(smoothstep(0, 0.18, up));
		const body = float(1).sub(smoothstep(width.mul(0.55), width, abs(swayed)));
		const licks = float(1).sub(smoothstep(0.45, 1, up.add(noise.mul(tearing))));
		const shape = body.mul(licks).clamp(0, 1);
		const heat = shape.mul(float(1).sub(up.mul(0.8)));
		const colour = mix(
			mix(uniform(new Color(tipColour)), uniform(new Color(flameColour)), smoothstep(0.05, 0.4, heat)),
			uniform(new Color(hotColour)),
			smoothstep(0.45, 0.85, heat),
		);
		this.colorNode = colour.mul(intensity);
		this.opacityNode = shape;
		this.transparent = true;
		this.depthWrite = false;
		this.blending = AdditiveBlending;
		this.toneMapped = false;
		this.fog = false;
	}

	override setupPositionView(builder: NodeBuilder): Node<"vec4"> {
		const position = super.setupPositionView(builder) as Node<"vec4">;
		return position.add(vec4(0, 0, this._nearer, 0));
	}
}
