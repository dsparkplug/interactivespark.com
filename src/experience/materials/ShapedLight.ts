import { Light } from "three/webgpu";
import type { SparkField } from "./SparkField";

// A light whose falloff is the spark's torch, drawn by ShapedLightNode. Its position sets only the direction
// the light arrives from; its colour and strength come from the spark field.
export class ShapedLight extends Light {
	readonly field: SparkField | null;

	// three's light registry is typed for a constructor with no arguments, so the field is optional.
	constructor(field: SparkField | null = null) {
		super();
		this.field = field;
	}
}
