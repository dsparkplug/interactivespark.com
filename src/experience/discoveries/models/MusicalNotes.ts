import { max, uniform } from "three/tsl";
import { AdditiveBlending, ExtrudeGeometry, Group, Mesh, MeshBasicNodeMaterial, Shape, type UniformNode, Vector3 } from "three/webgpu";
import type { SparkField } from "../../materials/SparkField";
import { sparkLight } from "../../materials/sparkLight";
import type { SeededRandom } from "../../procedural/seededRandom";
import { stylesheetColour } from "../../shared/colour";
import type { Vec3 } from "../../shared/vec3";
import type { VisualFrame } from "./DiscoveryVisual";

const noteCount = 4;
const noteSway = 0.08;
const noteSpeed = 0.18;
const noteBrightness = 1.8;
const noteColourToken = "--colour-amber-300";
const noteColourFallback = "#ffd38a";
const glimmerStrength = 0.75;
const glimmerGrowth = 0.5;

interface Note {
	mesh: Mesh;
	size: number;
	fade: UniformNode<"float", number>;
	offset: number;
	phase: number;
}

function noteShapes(): Shape[] {
	const head = new Shape();
	head.absellipse(0, 0, 0.045, 0.032, 0, Math.PI * 2, false, 0.35);
	const stem = new Shape();
	stem.moveTo(0.032, 0.012);
	stem.lineTo(0.044, 0.012);
	stem.lineTo(0.044, 0.17);
	stem.lineTo(0.032, 0.17);
	stem.closePath();
	const flag = new Shape();
	flag.moveTo(0.044, 0.17);
	flag.quadraticCurveTo(0.1, 0.12, 0.085, 0.06);
	flag.quadraticCurveTo(0.08, 0.11, 0.044, 0.13);
	flag.closePath();
	return [head, stem, flag];
}

// Glowing notes that drift away from the group's origin and fade. They glimmer from beyond the spark's light, as an
// animal's eyes do, and grow a little while they do, so they read as notes rather than eyes from further off.
export class MusicalNotes {
	readonly group = new Group();
	private readonly _geometry = new ExtrudeGeometry(noteShapes(), { depth: 0.012, bevelEnabled: false });
	private readonly _materials: MeshBasicNodeMaterial[] = [];
	private readonly _notes: Note[] = [];
	private readonly _look = new Vector3();
	private readonly _glimmer: UniformNode<"float", number> = uniform(0);
	private readonly _drift: Readonly<Vec3>;

	constructor(random: SeededRandom, field: SparkField, drift: Readonly<Vec3>) {
		this._drift = drift;
		this._geometry.center();
		const colour = stylesheetColour(noteColourToken, noteColourFallback);
		for (let i = 0; i < noteCount; i++) {
			const fade: UniformNode<"float", number> = uniform(0);
			const material = new MeshBasicNodeMaterial({ transparent: true, depthWrite: false, blending: AdditiveBlending });
			material.colorNode = uniform(colour).mul(noteBrightness);
			material.opacityNode = max(sparkLight(field), this._glimmer).mul(fade);
			material.toneMapped = false;
			this._materials.push(material);
			const mesh = new Mesh(this._geometry, material);
			this.group.add(mesh);
			this._notes.push({
				mesh,
				size: random.range(0.6, 0.85),
				fade,
				offset: (i + random.range(0, 0.5)) / noteCount,
				phase: random.range(0, Math.PI * 2),
			});
		}
	}

	update({ motionTime, eyeshine, camera }: Readonly<VisualFrame>): void {
		const drift = this._drift;
		this._look.set(camera.x, camera.y, camera.z);
		this._glimmer.value = eyeshine * glimmerStrength;
		const growth = 1 + eyeshine * glimmerGrowth;
		for (const note of this._notes) {
			const progress = (motionTime * noteSpeed + note.offset) % 1;
			const sway = Math.sin(progress * Math.PI * 2 + note.phase) * noteSway;
			note.mesh.position.set(drift.x * progress + sway, drift.y * progress, drift.z * progress + sway * 0.5);
			note.mesh.scale.setScalar(note.size * growth);
			note.mesh.lookAt(this._look);
			note.fade.value = Math.sin(progress * Math.PI);
		}
	}

	dispose(): void {
		this._geometry.dispose();
		for (const material of this._materials)
			material.dispose();
	}
}
