import {
	attribute,
	float,
	floor,
	fract,
	mix,
	normalView,
	positionLocal,
	positionWorld,
	smoothstep,
	texture,
	uniform,
	uv,
	varying,
	vec2,
	vec3,
} from "three/tsl";
import { DoubleSide, MeshStandardNodeMaterial, type Node, type Texture } from "three/webgpu";
import plantAtlas from "../assets/files/textures/plants/plants.json";
import type { ExperienceConfig } from "../config/schema";
import { alphaCutoff } from "../shared/alphaCutoff";
import { PlantImage } from "../types/Assets";
import type { TorchShare } from "../types/TorchShare";
import { instancePhase, seedPhase } from "./instanceSeed";
import type { SparkField } from "./SparkField";
import { flutter, gust, plantSway } from "./windSway";

// Only petals are redder than this, in linear light, because the build keeps everything else below it.
const petalRedFrom = 0.28;
const petalRedTo = 0.4;
const facingShare = 0.5;

// Per instance: the image's cell in the atlas with half the width of the part that shows as its fraction, its share of
// the wind, and the phase and distance in metres of its plant's sway where this piece joins it.
export const plantPieceAttribute = "plantPiece";

const cells = Object.fromEntries(Object.values(PlantImage).map((image, index) => [image, index])) as Record<PlantImage, number>;

// Half the width is at most a half, so it never changes the whole number.
export function packPlantImage(image: PlantImage, halfWidth: number): number {
	return cells[image] + halfWidth;
}

// Where a point on a piece falls in the atlas. Its u runs across the part of the image that shows and its v runs up the
// image, inside the clear margin around each cell.
function atlasCoordinates(packed: Node<"float">): Node<"vec2"> {
	const { columns, rows, cellSize, margin } = plantAtlas;
	const cell = floor(packed);
	const halfWidth = fract(packed);
	const row = floor(cell.div(columns));
	const column = cell.sub(row.mul(columns));
	const edge = margin / cellSize;
	const across = uv().x.sub(0.5).mul(halfWidth.mul(2)).add(0.5);
	const down = float(1).sub(uv().y);
	return vec2(
		column.add(across.mul(1 - edge * 2).add(edge)).div(columns),
		float(1).sub(row.add(down.mul(1 - edge * 2).add(edge)).div(rows)),
	);
}

// The native plants' leaves and flowers: pieces of one photographic atlas, cut out by alpha. Each piece grows from its
// base, where v is 0. The base moves with the plant's sway, and the rest flutters about it in the grass's wind. Under
// reduced motion the plants move more slowly as well as less far. They are lit only by the torch and the night sky.
export class PlantMaterial extends MeshStandardNodeMaterial implements TorchShare {
	readonly windStrength = uniform(0);
	readonly windSpeed = uniform(0);
	readonly flowerBrightness = uniform(1);
	readonly fadeStart = uniform(0);
	readonly fadeEnd = uniform(1);
	readonly torchShare: Node<"float">;

	constructor(atlas: Texture, field: SparkField) {
		super({ roughness: 0.85, metalness: 0, side: DoubleSide });
		this.torchShare = field.plantTorchShare;

		const piece = attribute<"vec4">(plantPieceAttribute, "vec4");
		const sample = texture(atlas, varying(atlasCoordinates(piece.x)));
		const petal = smoothstep(petalRedFrom, petalRedTo, sample.r);
		this.colorNode = sample.rgb.mul(mix(float(1), this.flowerBrightness, petal));
		// Fading alpha towards the cut-off thins a piece away evenly, with no blending.
		const distance = positionWorld.sub(field.cameraPosition).length();
		this.opacityNode = sample.a.mul(float(1).sub(smoothstep(this.fadeStart, this.fadeEnd, distance)));
		this.alphaTest = alphaCutoff;

		// Turned part way towards the viewer, so a plant is shaded as a whole rather than card by card.
		this.normalNode = mix(normalView, vec3(0, 0, 1), facingShare).normalize();

		const fluttered = gust(field, instancePhase(), this.windSpeed).mul(this.windStrength).mul(piece.y).mul(uv().y.mul(uv().y));
		this.positionNode = positionLocal
			.add(flutter(fluttered))
			.add(plantSway(field, seedPhase(piece.z), piece.w));
	}

	sync(config: ExperienceConfig): void {
		const { motionScale } = config.accessibility;
		const { flowerBrightness, fadeStart, fadeEnd } = config.plants;
		this.windStrength.value = config.grass.windStrength * motionScale;
		this.windSpeed.value = config.grass.windSpeed * motionScale;
		this.flowerBrightness.value = flowerBrightness;
		this.fadeStart.value = fadeStart;
		this.fadeEnd.value = fadeEnd;
	}
}
