import { cameraViewMatrix, float, normalize, positionView, vec4 } from "three/tsl";
import { AnalyticLightNode, Light, type NodeBuilder } from "three/webgpu";
import type { SparkField } from "./SparkField";
import { scaledByTorchShare } from "./torchShare";

type DirectLight = ReturnType<AnalyticLightNode<FireLight>["setupDirect"]>;

// A fire's light on everything near it, such as the burning airman's on the trunks he runs past. Its place, colour and
// reach come from the spark field, which a visual writes each frame it burns, so the light stays in the scene with no
// strength when nothing burns. Adding or removing a light would recompile every material. Unlit, it takes
// about 0.1 ms of a 5.4 ms frame on a GTX 1650 at 1920 by 960, in WebGPU at high quality.
export class FireLight extends Light {
	readonly field: SparkField | null;

	// three's light registry is typed for a constructor with no arguments, so the field is optional.
	constructor(field: SparkField | null = null) {
		super();
		this.field = field;
	}
}

// Fades smoothly to nothing at the fire's reach, so the light ends without an edge.
export class FireLightNode extends AnalyticLightNode<FireLight> {
	static get type(): string {
		return "FireLightNode";
	}

	override setupDirect(builder: NodeBuilder): DirectLight {
		const field = this.light?.field;
		if (!field)
			return undefined;

		const toFire = cameraViewMatrix.mul(vec4(field.firePosition, 1)).xyz.sub(positionView);
		const near = float(1).sub(toFire.length().div(field.fireReach).pow(2)).max(0);
		const light = field.fireColour.mul(near.mul(near));
		return { lightDirection: normalize(toFire), lightColor: scaledByTorchShare(builder, light) };
	}
}

export function registerFireLight(): void {
	FireLight.registerNode(FireLightNode);
}
