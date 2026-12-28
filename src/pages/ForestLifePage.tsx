import type { ReactNode } from "react";
import { Breadcrumbs } from "@/components/ui/Breadcrumbs";
import { PageContents } from "@/components/ui/PageContents";
import { authorName } from "@/content/author";
import { licenceUrls } from "@/content/credits";
import { forestLifeFacts } from "@/content/discoveryNotes";
import { forestLife, forestLifeGroupTitles } from "@/content/forestLife";
import { forestLifePage } from "@/content/pageMeta";
import { usePageMeta } from "@/hooks/usePageMeta";
import { type ForestLifeEntry, ForestLifeGroup, type ForestLifePhoto, type PhotoCredit } from "@/types/ForestLife";
import type { PageSection } from "@/types/PageSection";
import { SiteLinks } from "./SiteLinks";
import content from "./ContentPage.module.css";
import styles from "./ForestLifePage.module.css";

const photoSize = 320;
const groups = Object.values(ForestLifeGroup);
const sections: PageSection[] = groups.map((group) => ({ id: group, title: forestLifeGroupTitles[group] }));

function PhotoCreditText({ credit }: { credit?: PhotoCredit }): ReactNode {
	if (!credit)
		return authorName;

	return (
		<>
			<a href={credit.url} rel="noreferrer" target="_blank">{credit.author}</a>,{" "}
			<a href={licenceUrls[credit.licence]} rel="noreferrer license" target="_blank">{credit.licence}</a>
		</>
	);
}

function photoPlace({ location, locationHidden }: ForestLifePhoto): string | undefined {
	if (!location)
		return undefined;
	if (locationHidden)
		return `Photographed in ${location}. Its exact location is hidden to protect the species.`;
	return `Photographed near ${location}`;
}

// Hover shows where a photo was taken. The frame takes focus so a tap or the keyboard shows it too, and the image's
// name carries the same words for a screen reader.
function Entry({ entry }: { entry: ForestLifeEntry }): ReactNode {
	const { photo } = entry;
	const facts = entry.discovery ? forestLifeFacts(entry.discovery) : [];
	const place = photoPlace(photo);
	return (
		<article className={styles.entry}>
			<figure className={styles.figure}>
				<span className={styles.frame} data-place={place || undefined} tabIndex={place ? 0 : undefined}>
					<img
						className={styles.photo}
						src={photo.src}
						width={photoSize}
						height={photoSize}
						alt={place ? `${entry.name}. ${place}` : entry.name}
						loading="lazy"
						decoding="async"
					/>
				</span>
				<figcaption className={styles.credit}>
					Photo: <PhotoCreditText credit={photo.credit} />
				</figcaption>
			</figure>
			<div>
				<h3 className={styles.name}>{entry.name}</h3>
				<p className={styles.scientific}>{entry.scientificName}</p>
				<p className={content.text}>{entry.about}</p>
				<p className={content.text}>{entry.whyHere}</p>
				{facts.length > 0 && (
					<div className={styles.facts}>
						<p className={styles.factsTitle}>Did you know?</p>
						<ul className={styles.factList}>
							{facts.map((fact) => <li key={fact}>{fact}</li>)}
						</ul>
					</div>
				)}
			</div>
		</article>
	);
}

export function ForestLifePage(): ReactNode {
	usePageMeta(forestLifePage);
	return (
		<main className={`${content.page} ${content.sectioned}`}>
			<header className={content.sectionedHeader}>
				<Breadcrumbs page={forestLifePage} />
				<h1 className={content.title}>{forestLifePage.name}</h1>
				<p className={content.intro}>
					The animals, plants and fungi you might meet in the forest. Each one also lives in the bush around Canberra, and this is why it belongs here.
				</p>
			</header>
			<PageContents className={content.contents} sections={sections} />
			<div className={content.sectionedBody}>
				{groups.map((group) => (
					<section key={group} aria-labelledby={group}>
						<h2 id={group} className={content.heading} tabIndex={-1}>{forestLifeGroupTitles[group]}</h2>
						{forestLife.filter((entry) => entry.group === group).map((entry) => (
							<Entry key={entry.name} entry={entry} />
						))}
					</section>
				))}
				<SiteLinks current={forestLifePage} />
			</div>
		</main>
	);
}
