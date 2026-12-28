import type { GLTF } from "three/examples/jsm/loaders/GLTFLoader.js";
import { Group } from "three/webgpu";
import type { HeightField } from "../../procedural/HeightField";
import { SeededRandom } from "../../procedural/seededRandom";
import { vec3 } from "../../shared/vec3";
import { ModelDimension, type TextureTriple } from "../../types/Assets";
import { type BodyShape, ModelOrientation } from "../../types/Discovery";
import type { DiscoveryLight } from "../../types/DiscoveryLight";
import type { DiscoveryVisual, ModelContext, VisualFrame } from "./DiscoveryVisual";
import { GltfDiscoveryModel, type GltfModelOptions } from "./GltfDiscoveryModel";
import { MusicalNotes } from "./MusicalNotes";
import { stumpHeight, TreeStump } from "./TreeStump";

// The model's horn opens towards -X. A little less than a quarter turn points it at the visitor, slightly to one
// side, so both the bell's flutes and the cabinet show.
const hornTurn = Math.PI / 2 - 0.6;
const height = 0.7;
const gramophoneOptions: GltfModelOptions = {
	size: height,
	dimension: ModelDimension.Height,
	orientation: ModelOrientation.Front,
	yaw: hornTurn,
};
const hornMouth = vec3(-0.33 * height, 0.77 * height, 0);
const noteDrift = vec3(-0.3, 0.6, 0);

// An antique gramophone playing on a stump, notes drifting out of its horn. It is shown front on, so the horn always
// opens towards the visitor.
class Gramophone implements DiscoveryVisual {
	readonly group = new Group();
	readonly orientation = ModelOrientation.Front;
	readonly body: BodyShape;
	private readonly _stump: TreeStump;
	private readonly _model: GltfDiscoveryModel;
	private readonly _notes: MusicalNotes;

	constructor(gltf: GLTF, bark: TextureTriple | undefined, seed: number, light: DiscoveryLight) {
		const random = new SeededRandom(seed);
		this._stump = new TreeStump(random, light, bark);
		this.group.add(this._stump.mesh);

		this._model = new GltfDiscoveryModel(gltf, gramophoneOptions, seed, light);
		this._model.group.position.y = stumpHeight;
		this.group.add(this._model.group);
		const { body } = this._model;
		this.body = { bottom: 0, top: stumpHeight + body.top, side: body.side };

		const horn = new Group();
		horn.position.y = stumpHeight;
		horn.rotation.y = hornTurn;
		this.group.add(horn);
		this._notes = new MusicalNotes(random, light.field, noteDrift);
		this._notes.group.position.set(hornMouth.x, hornMouth.y, hornMouth.z);
		horn.add(this._notes.group);
	}

	settle(ground: HeightField): void {
		this._model.settle(ground);
	}

	update(frame: Readonly<VisualFrame>): void {
		this._model.update(frame);
		this._notes.update(frame);
	}

	dispose(): void {
		this._stump.dispose();
		this._model.dispose();
		this._notes.dispose();
	}
}

export function createGramophone(gltf: GLTF, bark: TextureTriple | undefined, seed: number, context: ModelContext): DiscoveryVisual {
	return new Gramophone(gltf, bark, seed, context.light);
}
