import { type ReactNode, useEffect } from "react";
import { useLocation, useSearchParams } from "react-router";
import { Breadcrumbs } from "@/components/ui/Breadcrumbs";
import { shelterStoriesPage } from "@/content/pageMeta";
import { shelterIntroduction, shelterStory } from "@/content/shelterStories";
import { useDiscoveryTallyStore } from "@/experience/state/discoveryTallyStore";
import { DiscoveryType } from "@/experience/types/Discovery";
import { usePageMeta } from "@/hooks/usePageMeta";
import type { ShelterStory, StorySource } from "@/types/ShelterStory";
import { SiteLinks } from "./SiteLinks";
import content from "./ContentPage.module.css";
import styles from "./ShelterStoriesPage.module.css";

const storyOrder = [DiscoveryType.ShadowPassenger, DiscoveryType.BogongMoths, DiscoveryType.BurningAirman, DiscoveryType.Yowie];
const introductionId = "why-a-bus-shelter";

// Indexed by how many stories are still to find.
const stillToFind = [
	"",
	"One more shelter story is still out there in the forest.",
	"Two more shelter stories are still out there in the forest.",
	"Three more shelter stories are still out there in the forest.",
	"Four shelter stories are out there in the forest.",
];

const foldedSummary = "Still out there in the forest. Open to read it anyway.";

function introduction(openCount: number): string {
	if (openCount === 0)
		return "You have not found one yet, so each story below stays folded away until you do.";
	if (openCount === storyOrder.length)
		return "Every story is open below.";
	return "The stories you have found are open below, and the rest stay folded away until you find them.";
}

function Sources({ sources }: { sources: readonly StorySource[] }): ReactNode {
	if (sources.length === 0)
		return null;

	return (
		<details className={styles.sources}>
			<summary className={styles.sourcesSummary}>Sources</summary>
			<ul className={styles.sourceList}>
				{sources.map((source) => (
					<li key={source.url}>
						<a href={source.url} rel="noreferrer" target="_blank">{source.title}</a>, {source.publisher}
					</li>
				))}
			</ul>
		</details>
	);
}

interface StoryProps {
	type: DiscoveryType;
	story: ShelterStory;
	open: boolean;
}

// A story the visitor has not found is folded away rather than left out, so search engines still read it while it
// stays a surprise for anyone who has not chosen to open it.
function Story({ type, story, open }: StoryProps): ReactNode {
	const body = (
		<>
			<h2 id={type} className={content.heading} tabIndex={-1}>{story.title}</h2>
			{story.paragraphs.map((paragraph) => <p key={paragraph} className={content.text}>{paragraph}</p>)}
			<Sources sources={story.sources} />
		</>
	);
	return (
		<section className={styles.story} aria-labelledby={type}>
			{open
				? body
				: (
					<details className={styles.folded}>
						<summary className={styles.foldedSummary}>{foldedSummary}</summary>
						{body}
					</details>
				)}
		</section>
	);
}

// The shelters' own history opens the page, as every scene shares it, and the stories of the scenes the visitor has
// found follow it. ?all opens every story, for checking them.
export function ShelterStoriesPage(): ReactNode {
	usePageMeta(shelterStoriesPage);
	const counts = useDiscoveryTallyStore((state) => state.counts);
	const [params] = useSearchParams();
	const showAll = params.has("all");
	const isOpen = (type: DiscoveryType): boolean => showAll || (counts[type] ?? 0) > 0;
	const openCount = storyOrder.filter(isOpen).length;
	const { hash } = useLocation();

	// A card's link opens the page at its scene's story, unfolding the story if it is folded.
	useEffect(() => {
		if (!hash)
			return;

		const target = document.getElementById(hash.slice(1));
		const folded = target?.closest("details");
		if (folded)
			folded.open = true;
		target?.scrollIntoView();
	}, [hash]);

	return (
		<main className={content.page}>
			<Breadcrumbs page={shelterStoriesPage} />
			<h1 className={content.title}>{shelterStoriesPage.name}</h1>
			<p className={content.intro}>
				Now and then, a round concrete bus shelter stands beside the trail, as if the trail were its road. {introduction(openCount)}
			</p>
			<section aria-labelledby={introductionId}>
				<h2 id={introductionId} className={content.heading}>Why is there a bus shelter in the forest?</h2>
				{shelterIntroduction.paragraphs.map((paragraph) => <p key={paragraph} className={content.text}>{paragraph}</p>)}
				<Sources sources={shelterIntroduction.sources} />
			</section>
			{storyOrder.map((type) => {
				const story = shelterStory(type);
				return story && <Story key={type} type={type} story={story} open={isOpen(type)} />;
			})}
			{openCount < storyOrder.length && <p className={styles.toFind}>{stillToFind[storyOrder.length - openCount]}</p>}
			<SiteLinks current={shelterStoriesPage} />
		</main>
	);
}
