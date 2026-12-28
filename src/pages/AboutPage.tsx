import type { ReactNode } from "react";
import { Link } from "react-router";
import { Breadcrumbs } from "@/components/ui/Breadcrumbs";
import { PageContents } from "@/components/ui/PageContents";
import { authorGitHubUrl, authorLinkedInUrl } from "@/content/author";
import {
	aboutPage,
	accessibilityPage,
	contactPage,
	creditsPage,
	forestLifePage,
	privacyPage,
	shelterStoriesPage,
} from "@/content/pageMeta";
import { usePageMeta } from "@/hooks/usePageMeta";
import playlist from "@/music/playlist.json";
import { AboutSection } from "@/types/AboutSection";
import type { PageSection } from "@/types/PageSection";
import { SiteLinks } from "./SiteLinks";
import styles from "./AboutPage.module.css";
import content from "./ContentPage.module.css";

interface TechnologyChoice {
	name: string;
	reason: string;
}

const sectionTitles: Record<AboutSection, string> = {
	[AboutSection.Hello]: "Hello, I'm Dave",
	[AboutSection.Forest]: "The forest",
	[AboutSection.Spark]: "Why a spark in the bush",
	[AboutSection.Music]: "Music for the forest",
	[AboutSection.Built]: "How it is built",
	[AboutSection.Credits]: "Credits, privacy and accessibility",
	[AboutSection.Country]: "Acknowledgement of Country",
};

const sections: PageSection[] = Object.values(AboutSection).map((section) => ({ id: section, title: sectionTitles[section] }));

const technologyChoices: TechnologyChoice[] = [
	{
		name: "React and TypeScript",
		reason: "The forest is one feature inside an ordinary website, so pages like this one are plain React. Strict TypeScript helps catch mistakes before they reach the browser, including in code that updates every frame.",
	},
	{
		name: "Three.js with WebGPU",
		reason: "WebGPU is the newest graphics interface for the web and lets the forest run particle simulations on the graphics card using compute shaders. Materials are written in TSL, Three.js's shading language, which can compile for both WebGPU and WebGL2, allowing the forest to work in browsers without WebGPU support.",
	},
	{
		name: "React Three Fiber",
		reason: "This lets the scene be assembled from components in the same way as the rest of the site, while the work done on every frame stays outside React.",
	},
	{
		name: "A plain simulation core",
		reason: "The spark's movement, the growing light and the choice of what to reveal are ordinary TypeScript classes with no React or Three.js dependencies. That keeps the logic separate from rendering and lets it be tested without drawing anything.",
	},
	{
		name: "Procedural generation",
		reason: "The trail and the forest around it are generated from a seed in short segments as you travel, so the ride can keep going without downloading the entire forest in advance. Trees, grass and rocks reuse a fixed pool of geometry, so a long visit does not slowly use up memory.",
	},
	{
		name: "Adaptive quality",
		reason: "The forest monitors its frame rate and automatically adjusts detail, particle counts and rendering resolution to keep the experience smooth across different devices. Buffers retain their maximum allocated size, avoiding costly reallocations when quality settings change.",
	},
	{
		name: "Keeping the trail smooth",
		reason: "The frame loop avoids allocations to minimise garbage collection pauses. Building a new stretch of forest is spread across several frames, textures are decoded off the main thread, and shaders are compiled behind the loading screen to avoid pauses when something appears for the first time.",
	},
	{
		name: "Lean assets",
		reason: "The discovery models are quantised and compressed with meshopt, and their textures are shrunk to 512 pixels as WebP images. The models a visit can show are downloaded behind the loading screen, and every file has a content-hashed name, so browsers can cache it for a year and fetch it again only when it changes.",
	},
	{
		name: "zod and zustand",
		reason: "Every tuning value, from the spark's speed to the fog colour, lives in one zod schema backed by JSON, so the feel can be adjusted without touching the code. zustand holds the few things the page itself needs to know, such as whether the forest has finished loading.",
	},
	{
		name: "Vite and Bun",
		reason: "Vite makes development changes appear quickly and splits the 3D code into its own download, so the page can appear before the forest is ready. Bun manages the project's packages.",
	},
	{
		name: "Vitest and Playwright",
		reason: "Vitest tests the application logic and React components. Playwright drives the forest in a real browser, using a fixed seed so that each run encounters the same trail.",
	},
	{
		name: "Cloudflare Pages",
		reason: "The site is served as static files, with long-lived caching for assets that do not change. Two small Cloudflare Functions record cookie-free visit statistics and receive messages from the contact page, and store both in a D1 database.",
	},
];

function SectionHeading({ section }: { section: AboutSection }): ReactNode {
	return <h2 id={section} className={content.heading} tabIndex={-1}>{sectionTitles[section]}</h2>;
}

export function AboutPage(): ReactNode {
	usePageMeta(aboutPage);
	return (
		<main className={`${content.page} ${content.sectioned}`}>
			<header className={content.sectionedHeader}>
				<Breadcrumbs page={aboutPage} />
				<h1 className={content.title}>{aboutPage.name}</h1>
				<p className={content.intro}>Who made this forest, what it is for, and how it works.</p>
			</header>
			<PageContents className={content.contents} sections={sections} />
			<div className={content.sectionedBody}>
				<SectionHeading section={AboutSection.Hello} />
				<p className={content.text}>
					I'm Dave Sparks, a software engineer based in Canberra, Australia. I've spent most of my career building software with .NET, and more recently React and TypeScript. Interactive Spark is my personal playground, where I get to experiment with graphics, sound and ideas that don't usually find their way into commercial software.
				</p>
				<p className={content.text}>
					You can find more about my work on <a href={authorGitHubUrl} rel="noreferrer" target="_blank">GitHub</a> and <a href={authorLinkedInUrl} rel="noreferrer" target="_blank">LinkedIn</a>, or send me a message from the <Link to={contactPage.path}>contact page</Link>.
				</p>

				<SectionHeading section={AboutSection.Forest} />
				<p className={content.text}>
					Interactive Spark is an interactive artwork rather than a conventional website. You guide a small, warm spark along a trail through an Australian eucalypt forest at night. As you travel, the forest unfolds around you. Stop for a while and the light slowly expands, revealing whatever happens to be hiding in the darkness: perhaps a kangaroo, a wombat, a tawny frogmouth, a campsite or even a tune for the music player.
				</p>
				<p className={content.text}>
					There is no destination and nothing to win. A small tally keeps count of what you have found, but it is there for curiosity rather than as a score. Mostly it is just a dark forest, a little light and whatever you happen to discover along the way.
				</p>
				<p className={content.text}>
					Everything that lives in the forest also lives in the bush around Canberra. The <Link to={forestLifePage.path}>Forest Life page</Link> introduces each animal, plant and fungus, and explains why it belongs here.
				</p>
				<p className={content.text}>
					Not everything beside the trail is wild. Now and then a round concrete bus shelter turns up, each holding a Canberra story. The <Link to={shelterStoriesPage.path}>{shelterStoriesPage.name} page</Link> tells them all, with the ones you have not found yet folded away.
				</p>

				<SectionHeading section={AboutSection.Spark} />
				<p className={content.text}>
					The spark is a play on my surname. The forest comes from my love of exploring the Australian bush, particularly on a mountain bike. I enjoy those moments around dusk when the trails grow quiet, the light fades and the wildlife begins to emerge. The forest is my attempt to capture a little of that atmosphere, with a few surprises thrown in.
				</p>

				<SectionHeading section={AboutSection.Music} />
				<p className={content.text}>
					The playlist is carefully chosen to suit the mood of the forest, wandering through post-punk, trip-hop, ambient electronica, psychedelia and other dark, atmospheric sounds that seem at home on a moonlit trail. You can also listen to the whole <a href={playlist.source} rel="noreferrer" target="_blank">playlist on Spotify</a>.
				</p>
				<p className={content.text}>
					There are also tracks I generated with Suno from prompts I wrote and refined for the forest. If you would rather not hear them, switch on Feck Off AI mode in the track list.
				</p>

				<SectionHeading section={AboutSection.Built} />
				<p className={content.text}>
					The forest is rendered in real time with Three.js, using WebGPU where supported and a WebGL2 fallback. The trail and surrounding landscape are generated procedurally as you explore. The wider site uses React and TypeScript and is hosted on Cloudflare Pages.
				</p>
				<p className={content.text}>
					It's also an opportunity to explore the engineering side of interactive graphics. Behind the atmosphere and occasional surprises is a carefully structured application, with automated tests, performance constraints and room for further experimentation.
				</p>
				<details className={styles.details}>
					<summary className={styles.summary}>Explore the technology choices</summary>
					<dl className={styles.choices}>
						{technologyChoices.map((choice) => (
							<div key={choice.name} className={content.row}>
								<dt className={styles.name}>{choice.name}</dt>
								<dd className={styles.reason}>{choice.reason}</dd>
							</div>
						))}
					</dl>
				</details>

				<SectionHeading section={AboutSection.Credits} />
				<p className={content.text}>
					I generated most of the forest's models and some of its music. The textures, the other models, the Forest Life photos and the playlist come from others, and the <Link to={creditsPage.path}>credits page</Link> lists the sources. The site uses no tracking cookies and never stores your IP address, and the <Link to={privacyPage.path}>privacy page</Link> explains what is counted and what the music player remembers. The <Link to={accessibilityPage.path}>accessibility page</Link> describes the ways to explore the forest with a keyboard, a screen reader, single presses or less motion.
				</p>

				<SectionHeading section={AboutSection.Country} />
				<p className={content.text}>
					Interactive Spark was made in Canberra, on Ngunnawal Country. I acknowledge the Ngunnawal people as the Traditional Custodians of this land, and I recognise the other Aboriginal peoples and families with connections to the lands of the ACT and region. I pay my respects to their Elders, past and present.
				</p>
				<p className={content.text}>
					The bush that inspired the forest has been cared for by Aboriginal people for many thousands of years, and the animals and plants in it have been known by their own names for far longer than the ones used here.
				</p>

				<SiteLinks current={aboutPage} />
			</div>
		</main>
	);
}
