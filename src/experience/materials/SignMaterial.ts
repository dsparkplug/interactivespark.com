import { cameraViewMatrix, dot, normalView, positionView, select, vec4 } from "three/tsl";
import { MeshStandardNodeMaterial, type Node } from "three/webgpu";
import type { ExperienceConfig } from "../config/schema";
import type { TorchShare } from "../types/TorchShare";
import type { SparkField } from "./SparkField";

export function turnedTowards(normal: Node<"vec3">, target: Node<"vec3">): Node<"vec3"> {
	return select(dot(normal, target).lessThan(0), normal.negate(), normal);
}

// The trail marker's plate, symbol and arrow, which take their colour from each instance. The camera trails the
// spark closely, so once the spark passes a marker the face in view points away from it and would show as a black
// slab. Each face is therefore lit as if it faced whichever side the spark is on.
export class SignMaterial extends MeshStandardNodeMaterial implements TorchShare {
	readonly torchShare: Node<"float">;

	constructor(field: SparkField) {
		super({ metalness: 0 });
		this.torchShare = field.markerTorchShare;
		const toSpark = cameraViewMatrix.mul(vec4(field.beamOrigin, 1)).xyz.sub(positionView);
		this.normalNode = turnedTowards(normalView, toSpark);
	}

	sync(config: ExperienceConfig): void {
		this.roughness = config.singletrack.markerRoughness;
	}
}
