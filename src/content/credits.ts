import { type Credit, Licence } from "@/types/Credit";

export const licenceUrls: Record<Licence, string> = {
	[Licence.Cc0]: "https://creativecommons.org/publicdomain/zero/1.0/",
	[Licence.CcBy4]: "https://creativecommons.org/licenses/by/4.0/",
};

// Every third-party asset the site ships. CC BY 4.0 entries must stay listed for as long as the asset is used, and
// the licence requires them to say how the asset was modified.
export const credits: readonly Credit[] = [
	{
		title: "Kangaroo",
		use: "Kangaroo",
		author: "Stephengury",
		source: "Sketchfab",
		url: "https://sketchfab.com/3d-models/cb181170e1134116a3b8773e199a72c4",
		licence: Licence.CcBy4,
		modified: "materials converted, simplified, compressed and textures resized",
	},
	{
		title: "NEW WOMBAT RIG12 Nolights",
		use: "Wombat",
		author: "zandos",
		source: "Sketchfab",
		url: "https://sketchfab.com/3d-models/66aa6bd3946f412e9f089d6bafde57e3",
		licence: Licence.CcBy4,
		modified: "compressed and textures resized",
	},
	{
		title: "Komodo",
		use: "Goanna",
		author: "victorberdugo1",
		source: "Sketchfab",
		url: "https://sketchfab.com/3d-models/508fa9e34b9645099de20a5b493a93e6",
		licence: Licence.CcBy4,
		modified: "recoloured, compressed and textures resized",
	},
	{
		title: "Sulphur-Crested Cockatoo",
		use: "Cockatoo",
		author: "AlexGiardiniere",
		source: "Sketchfab",
		url: "https://sketchfab.com/3d-models/18fca4e421094c789c63cd78565e38b6",
		licence: Licence.CcBy4,
		modified: "compressed and textures resized",
	},
	{
		title: "Enduro bicycle DH",
		use: "Mountain bike",
		author: "Res1n",
		source: "Sketchfab",
		url: "https://sketchfab.com/3d-models/79dfd2109aee44c8a0ec27dfb1d41c04",
		licence: Licence.CcBy4,
		modified: "compressed and textures resized",
	},
	{ title: "Bat", use: "Flying fox", author: "Quaternius", source: "Poly Pizza", url: "https://poly.pizza/m/hNO9XvjlKa", licence: Licence.Cc0 },
	{ title: "Bark Blue gum", use: "Smooth gum bark", author: "Dimitrios Savva", source: "Poly Haven", url: "https://polyhaven.com/a/bark_bluegum", licence: Licence.Cc0 },
	{ title: "Eucalyptus Bark", use: "Rough bark", author: "Charlotte Baglioni", source: "Poly Haven", url: "https://polyhaven.com/a/eucalyptus_bark", licence: Licence.Cc0 },
	{ title: "Forest Leaves 04", use: "Leaf litter", author: "Rob Tuytel", source: "Poly Haven", url: "https://polyhaven.com/a/forest_leaves_04", licence: Licence.Cc0 },
	{ title: "Forest Ground 04", use: "Trail dirt", author: "Rob Tuytel, Rico Cilliers", source: "Poly Haven", url: "https://polyhaven.com/a/forest_ground_04", licence: Licence.Cc0 },
	{ title: "Rock Pitted Mossy", use: "Sandstone", author: "Dimitrios Savva, Rico Cilliers", source: "Poly Haven", url: "https://polyhaven.com/a/rock_pitted_mossy", licence: Licence.Cc0 },
	{ title: "Foliage006", use: "Grass and gum leaves", author: "ambientCG", source: "ambientCG", url: "https://ambientcg.com/view?id=Foliage006", licence: Licence.Cc0 },
];
