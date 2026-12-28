import { positionLocal, texture, uniform, uv } from "three/tsl";
import { Color, DoubleSide, MeshStandardNodeMaterial, type Node, type Texture, type TextureNode } from "three/webgpu";
import type { ExperienceConfig } from "../config/schema";
import { canopyHang } from "../procedural/treeForms";
import { alphaCutoff } from "../shared/alphaCutoff";
import { type PaletteColour, setColour } from "../shared/colour";
import { CardAnchor } from "../types/CardAnchor";
import type { TorchShare } from "../types/TorchShare";
import { instancePhase } from "./instanceSeed";
import type { SparkField } from "./SparkField";
import { flutter, gust, hangPointSway } from "./windSway";

// Where a leaf card hangs from its branch, in the card's uv height.
const hangHeight = 1 - canopyHang;

// How far a point on the card flutters, as a share of the wind's reach: from nothing at the root of grass, and from
// nothing at the point a leaf card hangs from.
function flutterReach(anchor: CardAnchor): Node<"float"> {
	if (anchor === CardAnchor.Base)
		return uv().y.mul(uv().y);
	return uv().y.sub(hangHeight).abs().div(hangHeight);
}

export interface FoliageStyle {
	tint: PaletteColour;
	anchor: CardAnchor;
	// Shares of the grass wind's strength and speed, which grass itself leaves out to take the wind in full.
	windStrength?: (config: ExperienceConfig) => number;
	windSpeed?: (config: ExperienceConfig) => number;
}

// Alpha-cut foliage cards (gum-leaf clusters and grass tufts) tinted from the palette and moved by wind. Grass stays
// rooted while its tips move. A leaf card moves with its tree, so the point it hangs from stays on the branch, and
// flutters in the wind about that point.
export class FoliageMaterial extends MeshStandardNodeMaterial implements TorchShare {
	readonly tint = uniform(new Color());
	readonly windStrength = uniform(0);
	readonly windSpeed = uniform(0);
	readonly torchShare?: Node<"float">;
	private readonly _style: FoliageStyle;
	private readonly _sample: TextureNode;
	private _map: Texture;

	constructor(map: Texture, field: SparkField, style: FoliageStyle, torchShare?: Node<"float">) {
		super({ roughness: 0.85, metalness: 0, side: DoubleSide });
		this._style = style;
		this.torchShare = torchShare;
		this._map = map;
		this._sample = texture(map);
		this.colorNode = this._sample.rgb.mul(this.tint);
		this.opacityNode = this._sample.a;
		this.alphaTest = alphaCutoff;

		const sway = gust(field, instancePhase(), this.windSpeed).mul(this.windStrength).mul(flutterReach(style.anchor));
		const fluttered = positionLocal.add(flutter(sway));
		if (style.anchor === CardAnchor.Top)
			this.positionNode = fluttered.add(hangPointSway(field));
		else
			this.positionNode = fluttered;
	}

	// Swaps in a new map without rebuilding the shader.
	replaceMap(map: Texture): void {
		this._map.dispose();
		this._map = map;
		this._sample.value = map;
	}

	sync(config: ExperienceConfig): void {
		const wind = config.grass;
		setColour(this.tint.value, config.palette[this._style.tint]);
		const strengthShare = this._style.windStrength?.(config) ?? 1;
		const speedShare = this._style.windSpeed?.(config) ?? 1;
		this.windStrength.value = wind.windStrength * strengthShare * config.accessibility.motionScale;
		this.windSpeed.value = wind.windSpeed * speedShare;
	}

	override dispose(): void {
		this._map.dispose();
		super.dispose();
	}
}
