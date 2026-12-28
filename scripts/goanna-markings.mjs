// Repaints the downloaded Komodo model's plain tan scales with a Rosenberg's goanna's markings: a dark body crossed by
// rows of pale spots, a tail banded dark and pale to the tip, and a pale belly. The scale detail of the original is
// kept by multiplying each new colour by the texture's own shading.
//
// The body textures are flat projections, so each texel maps straight back to a point on the animal: model Y runs
// from the tail tip (negative) to the snout, X is across the back and Z is height.

const colours = {
	dark: [44, 39, 32],
	spot: [190, 172, 122],
	band: [168, 152, 108],
	belly: [196, 182, 146],
	claw: [58, 53, 45],
};

const headStart = 3300;
const tailStart = 200;
const rowPeriod = 330;
const spotSpacing = 150;
const spotRadius = 60;
const headSpeckleSpacing = 110;
const headSpeckleRadius = 30;
const tailPeriod = 420;
const tailPaleShare = 0.3;
const edge = 30;
const limbSpeckleCell = 40;
const limbSpeckleRadius = 7;

const Region = {
	Side: "side",
	Top: "top",
	Belly: "belly",
	Limb: "limb",
	Claw: "claw",
};

const regionOfMaterial = {
	KOMOLEFT: Region.Side,
	KOMOTOP: Region.Top,
	KOMOBOTT: Region.Belly,
	KOMOCLAW: Region.Claw,
};

function hash(a, b) {
	let h = (Math.imul(a | 0, 374761393) + Math.imul(b | 0, 668265263)) | 0;
	h = Math.imul(h ^ (h >>> 13), 1274126177);
	return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

function smoothstep(from, to, value) {
	const t = Math.min(1, Math.max(0, (value - from) / (to - from)));
	return t * t * (3 - 2 * t);
}

function mix(a, b, t) {
	return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
}

// How much of a pale spot covers a point, for spots laid on a jittered grid of the given spacing.
function spots(along, across, rowSpacing, columnSpacing, radius) {
	const row = Math.round(along / rowSpacing);
	let cover = 0;
	for (let r = row - 1; r <= row + 1; r++) {
		const offset = (r & 1) * columnSpacing * 0.5;
		const column = Math.round((across - offset) / columnSpacing);
		for (let c = column - 1; c <= column + 1; c++) {
			const centreAlong = r * rowSpacing + (hash(r, c) - 0.5) * rowSpacing * 0.25;
			const centreAcross = c * columnSpacing + offset + (hash(c, r + 7) - 0.5) * columnSpacing * 0.3;
			const size = radius * (0.75 + hash(r + 3, c) * 0.5);
			const distance = Math.hypot(along - centreAlong, across - centreAcross);
			const strength = 0.7 + hash(c + 5, r) * 0.3;
			cover = Math.max(cover, strength * (1 - smoothstep(size - edge, size, distance)));
		}
	}
	return cover;
}

function tailBand(along) {
	const phase = (((tailStart - along) / tailPeriod) % 1 + 1) % 1;
	const half = tailPaleShare / 2;
	const distance = Math.abs(phase - 0.5);
	return 1 - smoothstep(half - edge / tailPeriod, half, distance);
}

function backColour(along, across) {
	if (along > headStart)
		return mix(colours.dark, colours.spot, spots(along, across, headSpeckleSpacing, headSpeckleSpacing, headSpeckleRadius) * 0.8);
	if (along > tailStart)
		return mix(colours.dark, colours.spot, spots(along, across, rowPeriod, spotSpacing, spotRadius));
	const toTail = smoothstep(tailStart, tailStart - tailPeriod, along);
	const body = spots(along, across, rowPeriod, spotSpacing, spotRadius);
	return mix(colours.dark, colours.band, body * (1 - toTail) + tailBand(along) * toTail);
}

function bellyColour(along) {
	if (along > tailStart)
		return mix(colours.belly, colours.dark, 0.12 * tailBand(along + tailPeriod / 2));
	return mix(colours.belly, colours.dark, 0.35 * (1 - tailBand(along)));
}

function limbColour(x, y) {
	const cellX = Math.floor(x / limbSpeckleCell);
	const cellY = Math.floor(y / limbSpeckleCell);
	if (hash(cellX, cellY) > 0.55)
		return colours.dark;
	const centreX = (cellX + 0.2 + hash(cellY, cellX) * 0.6) * limbSpeckleCell;
	const centreY = (cellY + 0.2 + hash(cellX + 11, cellY) * 0.6) * limbSpeckleCell;
	const cover = 1 - smoothstep(limbSpeckleRadius - 2, limbSpeckleRadius, Math.hypot(x - centreX, y - centreY));
	return mix(colours.dark, colours.spot, cover * 0.8);
}

// Least-squares fit of a model coordinate as a + b·u + c·v over a primitive's vertices.
function fitPlane(primitive, axis) {
	const position = primitive.getAttribute("POSITION");
	const uv = primitive.getAttribute("TEXCOORD_0");
	const m = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
	const r = [0, 0, 0];
	const p = [];
	const t = [];
	for (let i = 0; i < position.getCount(); i++) {
		const target = position.getElement(i, p)[axis];
		const [u, v] = uv.getElement(i, t);
		const row = [1, u, v];
		for (let j = 0; j < 3; j++) {
			r[j] += row[j] * target;
			for (let k = 0; k < 3; k++)
				m[j][k] += row[j] * row[k];
		}
	}
	return solve(m, r);
}

function solve(m, r) {
	const a = m.map((row, i) => [...row, r[i]]);
	for (let i = 0; i < 3; i++) {
		const pivot = a[i][i];
		for (let j = i; j < 4; j++)
			a[i][j] /= pivot;
		for (let k = 0; k < 3; k++) {
			if (k === i)
				continue;
			const factor = a[k][i];
			for (let j = i; j < 4; j++)
				a[k][j] -= factor * a[i][j];
		}
	}
	return a.map((row) => row[3]);
}

// The limbs and claws have no simple projection, so their speckles are laid out in texture space, scaled as if the
// texture were 1024 texels wide.
function colourAt(region, mapping, x, y, width, height) {
	if (region === Region.Claw)
		return colours.claw;
	if (!mapping)
		return limbColour(x * 1024 / width, y * 1024 / width);

	const u = (x + 0.5) / width;
	const v = (y + 0.5) / height;
	const along = mapping.along[0] + mapping.along[1] * u + mapping.along[2] * v;
	const across = mapping.across[0] + mapping.across[1] * u + mapping.across[2] * v;
	return region === Region.Belly ? bellyColour(along) : backColour(along, across);
}

function regionOf(material) {
	return regionOfMaterial[material.getName()] ?? Region.Limb;
}

export async function paintGoannaMarkings(document, sharp) {
	const textures = new Map();
	for (const mesh of document.getRoot().listMeshes()) {
		for (const primitive of mesh.listPrimitives()) {
			const material = primitive.getMaterial();
			const texture = material?.getBaseColorTexture();
			if (!texture || textures.has(texture))
				continue;
			const region = regionOf(material);
			const across = region === Region.Side ? 2 : 0;
			const mapping = region === Region.Limb || region === Region.Claw
				? null
				: { along: fitPlane(primitive, 1), across: fitPlane(primitive, across) };
			textures.set(texture, { region, mapping });
		}
	}

	for (const [texture, { region, mapping }] of textures) {
		const { data, info } = await sharp(texture.getImage()).removeAlpha().raw().toBuffer({ resolveWithObject: true });
		const { width, height } = info;
		let total = 0;
		for (let i = 0; i < data.length; i += 3)
			total += data[i] * 0.3 + data[i + 1] * 0.59 + data[i + 2] * 0.11;
		const mean = total / (data.length / 3);
		for (let y = 0; y < height; y++) {
			for (let x = 0; x < width; x++) {
				const i = (y * width + x) * 3;
				const shade = Math.min(1.5, Math.max(0.5, (data[i] * 0.3 + data[i + 1] * 0.59 + data[i + 2] * 0.11) / mean));
				const colour = colourAt(region, mapping, x, y, width, height);
				for (let c = 0; c < 3; c++)
					data[i + c] = Math.min(255, Math.round(colour[c] * shade));
			}
		}
		const image = await sharp(data, { raw: { width, height, channels: 3 } }).jpeg({ quality: 92 }).toBuffer();
		texture.setImage(new Uint8Array(image)).setMimeType("image/jpeg");
	}
}
