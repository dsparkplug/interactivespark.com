import boobookPhoto from "@/assets/forest-life/boobook.webp";
import brackenPhoto from "@/assets/forest-life/bracken.webp";
import cockatooPhoto from "@/assets/forest-life/cockatoo.webp";
import coralPeaPhoto from "@/assets/forest-life/coralPea.webp";
import crimsonRosellaPhoto from "@/assets/forest-life/crimsonRosella.webp";
import echidnaPhoto from "@/assets/forest-life/echidna.webp";
import emuPhoto from "@/assets/forest-life/emu.webp";
import everlastingPhoto from "@/assets/forest-life/everlasting.webp";
import flaxLilyPhoto from "@/assets/forest-life/flaxLily.webp";
import flyingFoxPhoto from "@/assets/forest-life/flyingFox.webp";
import frogmouthPhoto from "@/assets/forest-life/frogmouth.webp";
import gardenOrbWeaverPhoto from "@/assets/forest-life/gardenOrbWeaver.webp";
import ghostFungusPhoto from "@/assets/forest-life/ghostFungus.webp";
import goannaPhoto from "@/assets/forest-life/goanna.webp";
import kangarooPhoto from "@/assets/forest-life/kangaroo.webp";
import kangarooGrassPhoto from "@/assets/forest-life/kangarooGrass.webp";
import koalaPhoto from "@/assets/forest-life/koala.webp";
import lomandraPhoto from "@/assets/forest-life/lomandra.webp";
import lyrebirdPhoto from "@/assets/forest-life/lyrebird.webp";
import possumPhoto from "@/assets/forest-life/possum.webp";
import redBellyBlackSnakePhoto from "@/assets/forest-life/redBellyBlackSnake.webp";
import scribblyGumPhoto from "@/assets/forest-life/scribblyGum.webp";
import sheOakPhoto from "@/assets/forest-life/sheOak.webp";
import silverWattlePhoto from "@/assets/forest-life/silverWattle.webp";
import sugarGliderPhoto from "@/assets/forest-life/sugarGlider.webp";
import teaTreePhoto from "@/assets/forest-life/teaTree.webp";
import vermilionGrisettePhoto from "@/assets/forest-life/vermilionGrisette.webp";
import wombatPhoto from "@/assets/forest-life/wombat.webp";
import { DiscoveryType } from "@/experience/types/Discovery";
import { Licence } from "@/types/Credit";
import { type ForestLifeEntry, ForestLifeGroup } from "@/types/ForestLife";

export const forestLifeGroupTitles: Record<ForestLifeGroup, string> = {
	[ForestLifeGroup.Mammals]: "Mammals",
	[ForestLifeGroup.Birds]: "Birds",
	[ForestLifeGroup.ReptilesAndSpiders]: "Reptiles and spiders",
	[ForestLifeGroup.TreesAndShrubs]: "Trees and shrubs",
	[ForestLifeGroup.GroundPlants]: "Grasses, ferns and flowers",
	[ForestLifeGroup.Fungi]: "Fungi",
};

export const forestLife: readonly ForestLifeEntry[] = [
	{
		name: "Eastern grey kangaroo",
		scientificName: "Macropus giganteus",
		group: ForestLifeGroup.Mammals,
		discovery: DiscoveryType.Kangaroo,
		about: "Australia's second-largest kangaroo, grey-brown and heavily built, which grazes in mobs at dawn and dusk.",
		whyHere: "Few cities live as closely with kangaroos as Canberra. Large mobs graze the grassy nature reserves between the suburbs, and some reserves have held up to 700 in a square kilometre.",
		photo: { src: kangarooPhoto, location: "Pine Island Reserve, ACT" },
	},
	{
		name: "Koala",
		scientificName: "Phascolarctos cinereus",
		group: ForestLifeGroup.Mammals,
		discovery: DiscoveryType.Koala,
		about: "A tree-dwelling marsupial that lives almost entirely on gum leaves and sleeps for most of the day to save energy.",
		whyHere: "Koalas, called Gula in the Ngunnawal language, were once common in the ACT before hunting and land clearing made them rare. Tidbinbilla Nature Reserve has cared for koalas since 1939, and males are still sometimes heard bellowing in the far south of Namadgi National Park.",
		photo: { src: koalaPhoto, location: "Tidbinbilla Nature Reserve, ACT", credit: { author: "Dimitri Brosens", url: "https://www.inaturalist.org/photos/329387847", licence: Licence.Cc0 } },
	},
	{
		name: "Common brushtail possum",
		scientificName: "Trichosurus vulpecula",
		group: ForestLifeGroup.Mammals,
		discovery: DiscoveryType.Possum,
		about: "A cat-sized marsupial with a bushy tail, which sleeps in tree hollows by day and forages at night.",
		whyHere: "Brushtails are the possums Canberrans know best. They live in the bush and in the suburbs, where they often move into roofs, and old gum trees with hollows matter to them in both.",
		photo: { src: possumPhoto, location: "Point Hut, ACT" },
	},
	{
		name: "Common wombat",
		scientificName: "Vombatus ursinus",
		group: ForestLifeGroup.Mammals,
		discovery: DiscoveryType.Wombat,
		about: "A heavy, burrowing marsupial with strong digging claws and teeth that never stop growing.",
		whyHere: "Wombats live in the forests and ranges to the west and south of Canberra, including Tidbinbilla and Namadgi. ACT volunteers treat wombat burrows to fight mange, a disease caused by mites.",
		photo: { src: wombatPhoto, location: "Kambah, ACT", credit: { author: "Rick Farwell", url: "https://www.inaturalist.org/photos/174201656", licence: Licence.CcBy4 } },
	},
	{
		name: "Short-beaked echidna",
		scientificName: "Tachyglossus aculeatus",
		group: ForestLifeGroup.Mammals,
		discovery: DiscoveryType.Echidna,
		about: "A spiny, egg-laying mammal that catches ants and termites with a long, sticky tongue.",
		whyHere: "Echidnas live in many of Canberra's nature reserves. Volunteers count them at Mulligans Flat sanctuary, and in late winter the males can be seen following a female in a line called a train.",
		photo: { src: echidnaPhoto, location: "Monash, ACT" },
	},
	{
		name: "Sugar glider",
		scientificName: "Petaurus notatus",
		group: ForestLifeGroup.Mammals,
		discovery: DiscoveryType.SugarGlider,
		about: "A small, big-eyed possum that glides between trees on a flap of skin stretched from its wrists to its ankles.",
		whyHere: "The forest calls it a sugar glider, the name Canberrans have long used. Recent research found that the gliders of south-eastern Australia, including the ACT, are a separate species, now called Krefft's glider. They have been seen in Mulligans Flat Woodland Sanctuary.",
		photo: { src: sugarGliderPhoto, location: "Forde, ACT", credit: { author: "Zara", url: "https://www.inaturalist.org/photos/495131192", licence: Licence.CcBy4 } },
	},
	{
		name: "Grey-headed flying fox",
		scientificName: "Pteropus poliocephalus",
		group: ForestLifeGroup.Mammals,
		about: "Australia's largest bat, which flies out at dusk to feed on blossom and fruit, pollinating eucalypts as it goes. It is the bat that crosses the sky above the forest.",
		whyHere: "Since the early 2000s, a colony has roosted in Commonwealth Park beside Lake Burley Griffin, in the middle of Canberra. The species is listed as vulnerable.",
		photo: { src: flyingFoxPhoto, location: "Parkes, ACT", credit: { author: "Stuart", url: "https://www.inaturalist.org/photos/642578097", licence: Licence.Cc0 } },
	},
	{
		name: "Tawny frogmouth",
		scientificName: "Podargus strigoides",
		group: ForestLifeGroup.Birds,
		discovery: DiscoveryType.Frogmouth,
		about: "A night bird often mistaken for an owl, which sits so still by day that it looks like a broken branch.",
		whyHere: "Frogmouths live in pairs that stay in the same area all year, and they nest in Canberra suburbs such as Ainslie, Cook and Watson.",
		photo: { src: frogmouthPhoto, location: "Aranda, ACT", credit: { author: "Donald Hobern", url: "https://www.inaturalist.org/photos/674503555", licence: Licence.CcBy4 } },
	},
	{
		name: "Southern boobook",
		scientificName: "Ninox boobook",
		group: ForestLifeGroup.Birds,
		discovery: DiscoveryType.Boobook,
		about: "The smallest owl on mainland Australia, named for its two-note \"boo-book\" call.",
		whyHere: "Boobooks are often heard calling in Canberra's suburbs on summer nights, and researchers have radio-tracked them in the city to learn how far each one ranges.",
		photo: { src: boobookPhoto, location: "Yarralumla, ACT", credit: { author: "Kai Squires", url: "https://www.inaturalist.org/photos/58588649", licence: Licence.CcBy4 } },
	},
	{
		name: "Superb lyrebird",
		scientificName: "Menura novaehollandiae",
		group: ForestLifeGroup.Birds,
		discovery: DiscoveryType.Lyrebird,
		about: "A ground-dwelling songbird famous for mimicry. The male's tail has two curved feathers shaped like a lyre.",
		whyHere: "Lyrebirds live in the fern-filled gullies of Tidbinbilla Nature Reserve, and have been returning there since the 2003 bushfires. One also appears on the 10-cent coin, made at the Royal Australian Mint in Canberra.",
		photo: { src: lyrebirdPhoto, location: "Fitzroy Falls, NSW" },
	},
	{
		name: "Sulphur-crested cockatoo",
		scientificName: "Cacatua galerita",
		group: ForestLifeGroup.Birds,
		discovery: DiscoveryType.Cockatoo,
		about: "A large, loud white cockatoo with a yellow crest, which nests in tree hollows that can take more than a century to form.",
		whyHere: "Cockatoos are a noisy part of daily life in Canberra, especially in autumn and winter, when flocks come down from the ranges to feed on acorns and seeds around the city.",
		photo: { src: cockatooPhoto, location: "Throsby, ACT", credit: { author: "Stephen Matthews", url: "https://www.inaturalist.org/photos/453461849", licence: Licence.Cc0 } },
	},
	{
		name: "Crimson rosella",
		scientificName: "Platycercus elegans",
		group: ForestLifeGroup.Birds,
		discovery: DiscoveryType.CrimsonRosella,
		about: "A bright red and blue parrot that feeds on seeds, fruit and flowers and nests in tree hollows.",
		whyHere: "Crimson rosellas are among the ACT's most common birds, and they live and breed here all year. Scientists have studied them for years on Black Mountain, in the middle of the city.",
		photo: { src: crimsonRosellaPhoto, location: "Acton, ACT", credit: { author: "Oliver Spnović", url: "https://www.inaturalist.org/photos/323445134", licence: Licence.Cc0 } },
	},
	{
		name: "Emu",
		scientificName: "Dromaius novaehollandiae",
		group: ForestLifeGroup.Birds,
		discovery: DiscoveryType.Emu,
		about: "Australia's tallest bird, which cannot fly but can run at up to 50 km/h.",
		whyHere: "Emus had disappeared from the Canberra area by about 1860. They were brought back to Tidbinbilla in the 1970s, a small group now lives around the Cotter, and a study has found they could return to Namadgi National Park.",
		photo: { src: emuPhoto, location: "Tidbinbilla Nature Reserve, ACT" },
	},
	{
		name: "Rosenberg's goanna",
		scientificName: "Varanus rosenbergi",
		group: ForestLifeGroup.ReptilesAndSpiders,
		discovery: DiscoveryType.Goanna,
		about: "A large monitor lizard, up to about one and a half metres long, with a banded tail. It lays its eggs inside termite mounds, which keep them warm.",
		whyHere: "This goanna lives on the cool tablelands, including Namadgi National Park, and a small group survives in the Mount Ainslie and Mount Majura reserves. It is listed as vulnerable in several states.",
		photo: {
			src: goannaPhoto,
			location: "the ACT",
			locationHidden: true,
			credit: { author: "coenobita", url: "https://www.inaturalist.org/photos/354713667", licence: Licence.CcBy4 },
		},
	},
	{
		name: "Red-bellied black snake",
		scientificName: "Pseudechis porphyriacus",
		group: ForestLifeGroup.ReptilesAndSpiders,
		discovery: DiscoveryType.RedBellyBlackSnake,
		about: "A glossy black venomous snake with red or pink sides. It is shy and usually slips away if left alone.",
		whyHere: "Around Canberra it lives near water, such as at Jerrabomberra Wetlands, and is most active from October to March. All snakes are protected in the ACT.",
		photo: { src: redBellyBlackSnakePhoto, location: "Tidbinbilla Nature Reserve, ACT", credit: { author: "Niels Raes", url: "https://www.inaturalist.org/photos/329649258", licence: Licence.Cc0 } },
	},
	{
		name: "Garden orb-weaver",
		scientificName: "Hortophora",
		group: ForestLifeGroup.ReptilesAndSpiders,
		discovery: DiscoveryType.GardenOrbWeaver,
		about: "A plump spider that builds a round web soon after sunset, waits head down at its centre, and eats the web again before dawn.",
		whyHere: "Garden orb-weavers have been recorded on Black Mountain, Mount Ainslie and Mount Majura, so a walk through Canberra's hills at night often passes their webs.",
		photo: { src: gardenOrbWeaverPhoto, location: "Cotter Campground, ACT" },
	},
	{
		name: "Scribbly gum",
		scientificName: "Eucalyptus rossii",
		group: ForestLifeGroup.TreesAndShrubs,
		about: "A eucalypt with smooth, pale bark covered in wandering scribbles. The scribbles are tunnels made by the larvae of a tiny moth, left behind when the old bark falls away.",
		whyHere: "Scribbly gums are one of the main trees of the dry forest on Canberra's hills, including Black Mountain and Mount Ainslie. In the forest, about one tree in six is a scribbly gum.",
		photo: { src: scribblyGumPhoto, location: "O'Connor, ACT", credit: { author: "Stuart", url: "https://www.inaturalist.org/photos/643114596", licence: Licence.Cc0 } },
	},
	{
		name: "Drooping she-oak",
		scientificName: "Allocasuarina verticillata",
		group: ForestLifeGroup.TreesAndShrubs,
		about: "A small tree with long, drooping branchlets that look like pine needles. It grows in stands on dry, rocky ridges.",
		whyHere: "She-oaks are common on Mount Ainslie and Mount Majura but very rare on Black Mountain, so in the forest they appear only now and then, on higher ground.",
		photo: { src: sheOakPhoto, location: "Lyons, ACT", credit: { author: "Claudia Schipp", url: "https://www.inaturalist.org/photos/242335152", licence: Licence.Cc0 } },
	},
	{
		name: "Silver wattle",
		scientificName: "Acacia dealbata",
		group: ForestLifeGroup.TreesAndShrubs,
		about: "A fast-growing wattle with feathery, silvery leaves and balls of yellow flowers in late winter and spring.",
		whyHere: "Silver wattle grows along creeks and slopes around Canberra and forms thickets after fire. Its flowers are one of the first signs of spring in the ACT.",
		photo: { src: silverWattlePhoto, location: "Namadgi National Park, ACT", credit: { author: "Cowirrie", url: "https://www.inaturalist.org/photos/713550791", licence: Licence.Cc0 } },
	},
	{
		name: "Prickly tea-tree",
		scientificName: "Leptospermum continentale",
		group: ForestLifeGroup.TreesAndShrubs,
		about: "A prickly shrub up to about two metres tall, covered in small white flowers from spring into summer.",
		whyHere: "It grows on the hills in the middle of Canberra, including Black Mountain, Mount Ainslie and Mount Majura, often in lower, wetter ground.",
		photo: { src: teaTreePhoto, location: "Namadgi National Park, ACT", credit: { author: "Corey Koala", url: "https://www.inaturalist.org/photos/604328750", licence: Licence.CcBy4 } },
	},
	{
		name: "Purple coral pea",
		scientificName: "Hardenbergia violacea",
		group: ForestLifeGroup.TreesAndShrubs,
		about: "A twining vine, also called happy wanderer, that scrambles over the ground, rocks and shrubs and covers itself in small purple pea flowers in late winter.",
		whyHere: "It is a native of the woodland on Canberra's hills and is also widely planted in the city's gardens.",
		photo: { src: coralPeaPhoto, location: "Ainslie, ACT", credit: { author: "Cowirrie", url: "https://www.inaturalist.org/photos/711393555", licence: Licence.Cc0 } },
	},
	{
		name: "Austral bracken",
		scientificName: "Pteridium esculentum",
		group: ForestLifeGroup.GroundPlants,
		about: "A tough fern with stiff, arching fronds that spreads by creeping underground stems to form large colonies.",
		whyHere: "Bracken is a common native of open forest around Canberra and has been recorded at places such as Kambah Pool and Mount Mugga Mugga. Its name, esculentum, means edible, because its roasted roots were eaten by Aboriginal people.",
		photo: { src: brackenPhoto, location: "Tidbinbilla Nature Reserve, ACT", credit: { author: "Vijay Barve", url: "https://www.inaturalist.org/photos/335260290", licence: Licence.Cc0 } },
	},
	{
		name: "Spiny-headed mat-rush",
		scientificName: "Lomandra longifolia",
		group: ForestLifeGroup.GroundPlants,
		about: "A tough tussock with long, strap-like leaves, whose fibres have long been used to weave baskets and bags.",
		whyHere: "It grows wild on Canberra's hills, such as The Pinnacle, and is planted along many of the city's roads and paths because it copes so well with dry weather.",
		photo: { src: lomandraPhoto, location: "Acton, ACT", credit: { author: "Dag Endresen", url: "https://www.inaturalist.org/photos/328142921", licence: Licence.Cc0 } },
	},
	{
		name: "Black-anther flax lily",
		scientificName: "Dianella revoluta",
		group: ForestLifeGroup.GroundPlants,
		about: "A grassy-leaved lily with small blue flowers and shiny blue-purple berries.",
		whyHere: "It grows among the trees in the dry forest and woodland of the Canberra region.",
		photo: { src: flaxLilyPhoto, location: "Hackett, ACT", credit: { author: "stephvg", url: "https://www.inaturalist.org/photos/164814596", licence: Licence.Cc0 } },
	},
	{
		name: "Kangaroo grass",
		scientificName: "Themeda triandra",
		group: ForestLifeGroup.GroundPlants,
		about: "A native grass that forms tussocks up to about a metre tall, with rusty red seed heads in summer. Its seeds were ground into flour by Aboriginal people.",
		whyHere: "Kangaroo grass is a key grass of the natural temperate grasslands and grassy woodlands around Canberra, which are now among the most threatened places in Australia.",
		photo: { src: kangarooGrassPhoto, location: "O'Connor, ACT", credit: { author: "Bryce Watts-Parker", url: "https://www.inaturalist.org/photos/558807854", licence: Licence.CcBy4 } },
	},
	{
		name: "Common everlasting",
		scientificName: "Chrysocephalum apiculatum",
		group: ForestLifeGroup.GroundPlants,
		about: "A low, silvery plant with clusters of small yellow button flowers that last a long time, which is where the name comes from.",
		whyHere: "It is one of the most widespread wildflowers in the grasslands and open woodlands of the ACT.",
		photo: { src: everlastingPhoto, location: "Tidbinbilla Nature Reserve, ACT", credit: { author: "Stuart", url: "https://www.inaturalist.org/photos/643135204", licence: Licence.Cc0 } },
	},
	{
		name: "Ghost fungus",
		scientificName: "Omphalotus nidiformis",
		group: ForestLifeGroup.Fungi,
		about: "A poisonous fan-shaped mushroom that grows on dead wood and glows a faint green in the dark.",
		whyHere: "Ghost fungus fruits on stumps and fallen wood in forests around Canberra after autumn rain, which is why the forest's stumps sometimes glow.",
		photo: { src: ghostFungusPhoto, location: "Tathra, NSW" },
	},
	{
		name: "Vermilion grisette",
		scientificName: "Amanita xanthocephala",
		group: ForestLifeGroup.Fungi,
		about: "A small native mushroom with an orange-red cap that fades to yellow at the edge, a slim pale stem and a white cup around its base.",
		whyHere: "It grows in the leaf litter under eucalypts, living in partnership with their roots, and comes up in the bush around Canberra from autumn into winter. In the forest, small groups of them stand around the foot of some trees.",
		photo: { src: vermilionGrisettePhoto, location: "Mogo, NSW" },
	},
];
