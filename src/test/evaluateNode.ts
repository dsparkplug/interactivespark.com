import type { Node } from "three/webgpu";

type Value = number | number[];
type Givens = ReadonlyMap<unknown, Value>;

// Enough of a TSL node graph's fields to walk it. The fields are three's own, read from the node classes.
interface GraphNode {
	type: string;
	value?: unknown;
	node?: GraphNode;
	op?: string;
	method?: string;
	aNode?: GraphNode | null;
	bNode?: GraphNode | null;
	cNode?: GraphNode | null;
	condNode?: GraphNode;
	ifNode?: GraphNode;
	elseNode?: GraphNode;
	components?: string;
	nodes?: GraphNode[];
}

const componentIndex: Readonly<Record<string, number>> = { x: 0, y: 1, z: 2, w: 3, r: 0, g: 1, b: 2, a: 3 };

function each(a: Value, b: Value, f: (x: number, y: number) => number): Value {
	if (typeof a === "number" && typeof b === "number")
		return f(a, b);
	const size = Math.max(typeof a === "number" ? 1 : a.length, typeof b === "number" ? 1 : b.length);
	const at = (v: Value, i: number): number => (typeof v === "number" ? v : (v[i] ?? Number.NaN));
	return Array.from({ length: size }, (_, i) => f(at(a, i), at(b, i)));
}

function scalar(v: Value): number {
	if (typeof v === "number")
		return v;
	throw new Error(`expected a scalar, got a vector of ${v.length}`);
}

function constant(value: unknown): Value {
	if (typeof value === "number")
		return value;
	if (typeof value === "boolean")
		return value ? 1 : 0;
	if (value && typeof value === "object") {
		const { x, y, z, r, g, b } = value as Record<string, number | undefined>;
		if (x !== undefined && y !== undefined)
			return z === undefined ? [x, y] : [x, y, z];
		if (r !== undefined && g !== undefined && b !== undefined)
			return [r, g, b];
	}
	throw new Error(`cannot read the constant ${String(value)}`);
}

// GLSL and WGSL leave the result undefined unless the first edge is below the second, so it is NaN here.
function smoothstep(edge0: number, edge1: number, value: number): number {
	if (edge0 >= edge1)
		return Number.NaN;

	const t = Math.min(1, Math.max(0, (value - edge0) / (edge1 - edge0)));
	return t * t * (3 - 2 * t);
}

const operators: Readonly<Record<string, (a: number, b: number) => number>> = {
	"+": (a, b) => a + b,
	"-": (a, b) => a - b,
	"*": (a, b) => a * b,
	"/": (a, b) => a / b,
	"<": (a, b) => Number(a < b),
	"<=": (a, b) => Number(a <= b),
	">": (a, b) => Number(a > b),
	">=": (a, b) => Number(a >= b),
	"&&": (a, b) => Number(a !== 0 && b !== 0),
};

function input(node: GraphNode | null | undefined): GraphNode {
	if (!node)
		throw new Error("missing an input node");
	return node;
}

function math(node: GraphNode, givens: Givens): Value {
	const a = evaluate(input(node.aNode), givens);
	const b = (): Value => evaluate(input(node.bNode), givens);
	const c = (): Value => evaluate(input(node.cNode), givens);
	switch (node.method) {
		case "abs":
			return each(a, 0, (x) => Math.abs(x));
		case "negate":
			return each(a, 0, (x) => -x);
		case "length":
			return Math.hypot(...(typeof a === "number" ? [a] : a));
		case "dot": {
			const products = each(a, b(), (x, y) => x * y);
			return typeof products === "number" ? products : products.reduce((sum, x) => sum + x, 0);
		}
		case "max":
			return each(a, b(), Math.max);
		case "min":
			return each(a, b(), Math.min);
		case "pow":
			return each(a, b(), (x, y) => x ** y);
		case "step":
			return each(a, b(), (edge, x) => Number(x >= edge));
		case "clamp":
			return each(each(a, b(), Math.max), c(), Math.min);
		case "smoothstep":
			return smoothstep(scalar(a), scalar(b()), scalar(c()));
		default:
			throw new Error(`evaluateNode does not know the method ${String(node.method)}`);
	}
}

function evaluate(node: GraphNode, givens: Givens): Value {
	const given = givens.get(node);
	if (given !== undefined)
		return given;

	switch (node.type) {
		case "VarNode":
		case "ConvertNode":
			return evaluate(input(node.node), givens);
		case "ConstNode":
		case "UniformNode":
			return constant(node.value);
		case "OperatorNode": {
			const operator = operators[node.op ?? ""];
			if (!operator)
				throw new Error(`evaluateNode does not know the operator ${String(node.op)}`);
			return each(evaluate(input(node.aNode), givens), evaluate(input(node.bNode), givens), operator);
		}
		case "MathNode":
			return math(node, givens);
		case "ConditionalNode": {
			const chosen = scalar(evaluate(input(node.condNode), givens)) !== 0 ? node.ifNode : node.elseNode;
			return evaluate(input(chosen), givens);
		}
		case "SplitNode": {
			const source = evaluate(input(node.node), givens);
			const parts = [...(node.components ?? "")].map((c) => (typeof source === "number" ? source : (source[componentIndex[c] ?? -1] ?? Number.NaN)));
			return parts.length === 1 ? (parts[0] ?? Number.NaN) : parts;
		}
		case "JoinNode":
			return (node.nodes ?? []).flatMap((part) => evaluate(part, givens));
		default:
			throw new Error(`evaluateNode does not know the node ${node.type}`);
	}
}

// Works out a TSL node on the CPU, for the small set of nodes the tested shaders are built from: constants and uniforms,
// arithmetic and comparisons, swizzles, a few maths functions and select. It throws on any other node, so a shader that
// grows beyond it fails its test rather than passing untested. The givens stand in for nodes that only a renderer can
// work out, such as positionWorld.
export function evaluateNode(node: Node, givens: ReadonlyMap<Node, Value> = new Map()): Value {
	return evaluate(node, givens);
}

export function evaluateFloat(node: Node<"float">, givens?: ReadonlyMap<Node, Value>): number {
	return scalar(evaluateNode(node, givens));
}
