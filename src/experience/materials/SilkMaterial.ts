import {
	attribute,
	cameraPosition,
	cameraProjectionMatrix,
	cross,
	dot,
	float,
	length,
	luminance,
	max,
	min,
	mix,
	modelViewMatrix,
	modelWorldMatrix,
	modelWorldMatrixInverse,
	normalize,
	positionGeometry,
	positionWorld,
	pow,
	screenSize,
	uniform,
	varying,
	vec3,
	vec4,
} from "three/tsl";
import { Color, DoubleSide, MeshBasicNodeMaterial, type Node } from "three/webgpu";
import type { DiscoverySettings } from "../config/schema";
import { setColour } from "../shared/colour";
import type { DiscoveryLight } from "../types/DiscoveryLight";
import { sparkShading } from "./sparkLight";
import { windSway } from "./windSway";

// Which way a thread runs, and its ribbon's edge (-1 or 1), give, share of its tree's height and strength.
export const silkDirectionAttribute = "silkDirection";
export const silkThreadAttribute = "silkThread";

const degenerate = 1e-5;

function turned(matrix: Node<"mat4">, direction: Node<"vec3">): Node<"vec3"> {
	return matrix.mul(vec4(direction, 0)).xyz;
}

// Silk drawn as ribbons that always face the camera, for a mesh drawn at its true size. A thread thinner than
// threadPixels is drawn that wide and fainter to match, and its edges are softened over a pixel, so it neither breaks up
// nor shimmers, without relying on line widths or multisampling. Only the torch lights it. Its brightness levels off at
// a limit, and it is blended rather than added, so crossing threads never bloom.
export class SilkMaterial extends MeshBasicNodeMaterial {
	// How far the middle of the web has moved out of its plane, in metres.
	readonly swell = uniform(0);
	readonly treePhase = uniform(0);
	private readonly _width = uniform(0);
	private readonly _pixels = uniform(1);
	private readonly _colour = uniform(new Color());
	private readonly _brightness = uniform(0);
	private readonly _torchShare = uniform(0);
	private readonly _sheen = uniform(0);
	private readonly _sharpness = uniform(1);

	constructor({ field }: DiscoveryLight) {
		super({ transparent: true, depthWrite: false, side: DoubleSide });
		const direction = attribute<"vec3">(silkDirectionAttribute, "vec3");
		const thread = attribute<"vec4">(silkThreadAttribute, "vec4");
		const edge = thread.x;
		const strength = thread.w;

		const treeSway = windSway(field, this.treePhase, thread.z);
		const centre = positionGeometry
			.add(vec3(this.swell.mul(thread.y), 0, 0))
			.add(turned(modelWorldMatrixInverse, treeSway));
		const viewer = modelWorldMatrixInverse.mul(vec4(cameraPosition, 1)).xyz;
		const across = cross(direction, viewer.sub(centre));
		const depth = modelViewMatrix.mul(vec4(centre, 1)).z.negate();
		const perMetre = cameraProjectionMatrix.mul(vec4(0, 1, 0, 0)).y.mul(screenSize.y).mul(0.5);
		const pixel = max(depth, degenerate).div(perMetre);
		const core = max(this._width, pixel.mul(this._pixels));
		const half = core.add(pixel).mul(0.5);
		this.positionNode = centre.add(across.div(max(length(across), degenerate)).mul(edge.mul(half)));

		// Kajiya-Kay: a thread shines where it lies square to the light and the view.
		const towardsLight = normalize(field.beamOrigin.sub(positionWorld));
		const towardsViewer = normalize(cameraPosition.sub(positionWorld));
		const along = dot(normalize(turned(modelWorldMatrix, direction)), normalize(towardsLight.add(towardsViewer)));
		const shine = pow(max(float(1).sub(along.mul(along)), degenerate), this._sharpness);
		const lit = sparkShading(field).mul(this._torchShare).mul(mix(float(1), shine, this._sheen));
		const level = luminance(lit);
		const softened = varying(half).sub(varying(edge.mul(half)).abs()).div(varying(pixel)).clamp(0, 1);
		this.colorNode = lit.div(max(level, degenerate)).mul(this._colour).mul(this._brightness);
		this.opacityNode = softened
			.mul(varying(min(float(1), this._width.div(core))))
			.mul(strength)
			.mul(level.div(level.add(1)));
	}

	sync(settings: Readonly<DiscoverySettings["web"]>): void {
		this._width.value = settings.threadWidth;
		this._pixels.value = settings.threadPixels;
		setColour(this._colour.value, settings.colour);
		this._brightness.value = settings.brightness;
		this._torchShare.value = settings.torchShare;
		this._sheen.value = settings.sheen;
		this._sharpness.value = settings.glintSharpness;
	}
}
