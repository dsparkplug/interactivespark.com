import {
	abs,
	attribute,
	cos,
	exp,
	float,
	floor,
	Fn,
	fract,
	hash,
	If,
	max,
	mix,
	mod,
	positionView,
	select,
	sin,
	smoothstep,
	step,
	texture,
	uniform,
	uv,
	varying,
	vec2,
	vec4,
} from "three/tsl";
import { Color, type DataTexture, type Node } from "three/webgpu";
import type { ExperienceConfig } from "../config/schema";
import { barkAttribute } from "../environment/geometry";
import { scribblePatch } from "../procedural/scribbles";
import { scribbleColumns, scribbleReach, scribbleRows } from "../procedural/scribbleTexture";
import { trunkFlare, trunkFlareFall, trunkFlatSides, trunkRings, trunkTaper } from "../procedural/treeForms";
import { setColour } from "../shared/colour";
import { seedChance } from "./instanceSeed";

const markedSalt = 6121;
const coverSalt = 7349;
const keySalt = 8563;
// Each tree, each cell on it and each choice made for a cell has a whole number of its own. They all stay below 2^24,
// so a float32 holds them exactly.
const treeKeys = 2048;
const cellRows = 64;
const cellColumns = 16;
const cellChoices = 8;
const millimetres = 1000;
// How much wider than its patch a cell is, which leaves room for the patch to tilt and move.
const cellSpacing = 1.2;
const maxTilt = 0.12;
const mirrorings = 4;
const scribbleTiles = scribbleColumns * scribbleRows;
// Where a track's colour changes, in millimetres inside its edge at life size. Only the doubled part is this wide.
const doubledFrom = 0.35;
const doubledBy = 0.75;
// How much wider each edge is drawn, in pixels, so that a track about a pixel wide still shows.
const widening = 0.25;

// A trunk's width at a height from 0 to 1, as a share of its nominal width, as trunkRadius gives it.
function trunkShape(height: Node<"float">): Node<"float"> {
	return exp(height.mul(-trunkFlareFall)).mul(trunkFlare).add(1).mul(float(1).sub(height.mul(trunkTaper)));
}

// The same, as drawn: straight from each ring of the trunk to the next.
function drawnTrunkShape(height: Node<"float">): Node<"float"> {
	const position = height.mul(trunkRings);
	const ring = floor(position);
	return mix(trunkShape(ring.div(trunkRings)), trunkShape(ring.add(1).div(trunkRings)), position.sub(ring));
}

export interface ScribbleMarks {
	colour: Node<"vec3">;
	strength: Node<"float">;
}

// The scribbles on a scribbly gum's trunk. The trunk is divided into rows up its height, and each row into a whole
// number of cells around it, so none is cut off where the trunk's texture joins. A cell either is bare or has one
// patch of tracks, which stays inside it, so a single texture read draws them all.
export class ScribblePattern {
	readonly scale = uniform(1);
	readonly markedShare = uniform(0);
	readonly coverMin = uniform(0);
	readonly coverMax = uniform(0);
	readonly sizeMin = uniform(1);
	readonly heightMin = uniform(0);
	readonly heightMax = uniform(1);
	readonly earlyColour = uniform(new Color());
	readonly doubledColour = uniform(new Color());
	readonly strengthMin = uniform(0);
	readonly strengthMax = uniform(0);
	readonly fadeStart = uniform(1);
	readonly fadeEnd = uniform(2);

	// `tree` is a trunk's horizontal scale, its tree's seed and its height in metres. Only the trunks of the trees that
	// `isScribbly` picks do the work, and the choice is the same for a whole tree, so the others skip it.
	marks(map: DataTexture, tree: Node<"vec3">, isScribbly: Node<"float">): ScribbleMarks {
		// These are chosen at each vertex, where the seed is exact, as whether a tree is a scribbly gum is. The key is a
		// small whole number, so rounding removes any error from blending it across a triangle.
		const seed = tree.y;
		const isMarked = seedChance(seed, markedSalt).lessThan(this.markedShare);
		const cover = varying(select(isMarked, mix(this.coverMin, this.coverMax, seedChance(seed, coverSalt)), float(0)));
		const key = floor(varying(floor(seedChance(seed, keySalt).mul(treeKeys))).add(0.5));

		const bark = attribute<"vec2">(barkAttribute, "vec2");
		const around = uv().x;
		const height = uv().y.mul(tree.z);
		const marked = Fn(() => {
			// Rates of change are not defined inside a branch that neighbouring pixels may not take, so they come first.
			const aroundChange = vec2(around.dFdx(), around.dFdy()).toVar();
			const heightChange = vec2(height.dFdx(), height.dFdy()).toVar();
			const result = vec4(0).toVar();
			If(isScribbly.greaterThan(0.5).and(bark.x.lessThan(0.5)), () => {
				result.assign(this.drawn(map, tree, cover, key, aroundChange, heightChange));
			});
			return result;
		})();
		return { colour: marked.rgb, strength: marked.a };
	}

	// The colour of the scribbles at a point on a trunk, and how strongly they show there.
	private drawn(
		map: DataTexture,
		tree: Node<"vec3">,
		cover: Node<"float">,
		key: Node<"float">,
		aroundChange: Node<"vec2">,
		heightChange: Node<"vec2">,
	): Node<"vec4"> {
		const bark = attribute<"vec2">(barkAttribute, "vec2");
		const around = uv().x;
		const height = uv().y.mul(tree.z);
		const patch = this.scale.mul(scribblePatch / millimetres);
		const cellHeight = patch.mul(cellSpacing);
		const row = floor(height.sub(this.heightMin).div(cellHeight));
		const rows = floor(this.heightMax.sub(this.heightMin).div(cellHeight));
		const middle = this.heightMin.add(row.add(0.5).mul(cellHeight));
		// Distances across a patch use how far around the trunk is at this height, so nothing is stretched as it narrows.
		// The top of a row is its narrowest part, so cells that fit there fit all the way down it.
		const nominal = bark.y.mul(tree.x).mul(trunkFlatSides);
		const circumference = nominal.mul(drawnTrunkShape(uv().y));
		const narrowest = nominal.mul(drawnTrunkShape(middle.add(cellHeight.mul(0.5)).div(tree.z)));
		const columns = floor(narrowest.div(cellHeight));
		const cellWidth = narrowest.div(max(columns, 1));

		const rowKey = key.mul(cellRows).add(mod(row, cellRows)).mul(cellColumns);
		const choose = (cell: Node<"float">, choice: number): Node<"float"> => hash(cell.mul(cellChoices).add(choice));
		// Each row starts at a different place, so the cells never line up above one another.
		const across = fract(around.add(choose(rowKey.add(cellColumns - 1), 0))).mul(columns);
		const column = floor(across);
		const cell = rowKey.add(mod(column, cellColumns - 1));
		const isFilled = step(choose(cell, 0), cover)
			.mul(step(0, row))
			.mul(step(row, rows.sub(1)))
			.mul(step(1, columns));

		const size = patch.mul(mix(this.sizeMin, float(1), choose(cell, 1)));
		const tilt = choose(cell, 2).mul(2).sub(1).mul(maxTilt);
		const room = vec2(cellWidth, cellHeight).sub(size.mul(1 + maxTilt)).max(0).mul(0.5);
		const move = vec2(choose(cell, 3), choose(cell, 4)).mul(2).sub(1).mul(room);
		const variant = floor(choose(cell, 5).mul(scribbleTiles * mirrorings));
		const tile = mod(variant, scribbleTiles);
		const mirroring = floor(variant.div(scribbleTiles));
		const mirror = vec2(mod(mirroring, 2), floor(mirroring.div(2))).mul(2).sub(1);
		const tiltCos = cos(tilt);
		const tiltSin = sin(tilt);
		// Turns a distance on the trunk, in metres, into one across the patch, from 0 to 1.
		const intoPatch = (metres: Node<"vec2">): Node<"vec2"> => vec2(
			metres.x.mul(tiltCos).add(metres.y.mul(tiltSin)),
			metres.y.mul(tiltCos).sub(metres.x.mul(tiltSin)),
		).mul(mirror).div(size);
		const place = intoPatch(vec2(across.sub(column).sub(0.5).mul(circumference).div(max(columns, 1)), height.sub(middle)).sub(move));
		const isInside = step(max(abs(place.x), abs(place.y)), 0.5);

		// The rates of change come from before the trunk is divided into cells, so nothing shows where cells meet.
		const changeX = intoPatch(vec2(aroundChange.x.mul(circumference), heightChange.x));
		const changeY = intoPatch(vec2(aroundChange.y.mul(circumference), heightChange.y));
		const grid = vec2(scribbleColumns, scribbleRows);
		const tileCorner = vec2(mod(tile, scribbleColumns), floor(tile.div(scribbleColumns)));
		const coordinates = tileCorner.add(place).add(0.5).div(grid);
		const read = texture(map, coordinates).grad(changeX.div(grid), changeY.div(grid));

		// Close up, the edge is drawn from the distance to it, so it stays sharp. Once a pixel is about as wide as a
		// texel, the share of it that the tracks cover takes over, which keeps thin lines from shimmering.
		const inside = read.r.sub(0.5).mul(scribbleReach * 2);
		const pixel = changeX.length().add(changeY.length()).mul(scribblePatch / 2);
		const texel = scribblePatch / (map.image.width / scribbleColumns);
		const sharp = smoothstep(pixel.mul(-0.5), pixel.mul(0.5), inside.add(pixel.mul(widening)));
		const covered = read.g.mul(1 + widening * 2).min(1);
		const drawn = mix(sharp, covered, smoothstep(texel * 0.6, texel * 1.2, pixel));

		const near = float(1).sub(smoothstep(this.fadeStart, this.fadeEnd, positionView.length()));
		const strength = mix(this.strengthMin, this.strengthMax, choose(cell, 6));
		return vec4(
			mix(this.earlyColour, this.doubledColour, smoothstep(doubledFrom, doubledBy, inside)),
			drawn.mul(strength).mul(near).mul(isFilled).mul(isInside),
		);
	}

	sync(settings: ExperienceConfig["scribbles"]): void {
		this.scale.value = settings.scale;
		this.markedShare.value = settings.markedShare;
		this.coverMin.value = settings.coverMin;
		this.coverMax.value = settings.coverMax;
		this.sizeMin.value = settings.sizeMin;
		this.heightMin.value = settings.heightMin;
		this.heightMax.value = settings.heightMax;
		setColour(this.earlyColour.value, settings.earlyColour);
		setColour(this.doubledColour.value, settings.doubledColour);
		this.strengthMin.value = settings.strengthMin;
		this.strengthMax.value = settings.strengthMax;
		this.fadeStart.value = settings.fadeStart;
		this.fadeEnd.value = settings.fadeEnd;
	}
}
