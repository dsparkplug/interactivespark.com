import type { ReactNode } from "react";
import { Breadcrumbs } from "@/components/ui/Breadcrumbs";
import { credits, licenceUrls } from "@/content/credits";
import { forestLife } from "@/content/forestLife";
import { creditsPage } from "@/content/pageMeta";
import { usePageMeta } from "@/hooks/usePageMeta";
import { catalogue, spotifyTrackUrl } from "@/music/catalogue";
import { Licence } from "@/types/Credit";
import { TrackSource } from "@/types/Music";
import { SiteLinks } from "./SiteLinks";
import content from "./ContentPage.module.css";
import styles from "./CreditsPage.module.css";

const photoChanges = "cropped and resized";
const creditedPhotos = forestLife.flatMap(({ name, photo: { credit } }) => (credit ? [{ name, credit }] : []));

export function CreditsPage(): ReactNode {
	usePageMeta(creditsPage);
	return (
		<main className={content.page}>
			<Breadcrumbs page={creditsPage} />
			<h1 className={content.title}>{creditsPage.name}</h1>
			<p className={content.intro}>
				I generated most of the forest's models myself. The textures, the other models and the photos on the Forest Life page were generously shared by the people listed here.
			</p>
			<ul className={styles.list}>
				{credits.map((credit) => (
					<li key={credit.url} className={content.row}>
						<span className={styles.use}>{credit.use}</span>
						<span>
							<a href={credit.url} rel="noreferrer" target="_blank">{credit.title}</a> by {credit.author}, {credit.source},{" "}
							<a href={licenceUrls[credit.licence]} rel="noreferrer license" target="_blank">{credit.licence}</a>
							{credit.modified && <>. Modified: {credit.modified}.</>}
						</span>
					</li>
				))}
			</ul>
			<h2 className={content.heading}>Forest Life photos</h2>
			<ul className={styles.list}>
				{creditedPhotos.map(({ name, credit }) => (
					<li key={credit.url} className={content.row}>
						<span className={styles.use}>{name}</span>
						<span>
							<a href={credit.url} rel="noreferrer" target="_blank">Photo by {credit.author}</a> on iNaturalist,{" "}
							<a href={licenceUrls[credit.licence]} rel="noreferrer license" target="_blank">{credit.licence}</a>
							{credit.licence === Licence.CcBy4 && <>. Modified: {photoChanges}.</>}
						</span>
					</li>
				))}
			</ul>
			<h2 className={content.heading}>Music</h2>
			<ul className={styles.list}>
				{catalogue.map((track) => (
					<li key={track.id} className={content.row}>
						<span className={styles.use}>{track.title}</span>
						<span>
							{track.artist}. {track.credit}.
							{track.source === TrackSource.Spotify && (
								<>
									{" "}<a href={spotifyTrackUrl(track.spotifyId)} rel="noreferrer" target="_blank">Listen on Spotify</a>
									{track.bandcamp && <> · <a href={track.bandcamp.url} rel="noreferrer" target="_blank">Buy on Bandcamp</a></>}
								</>
							)}
						</span>
					</li>
				))}
			</ul>
			<SiteLinks current={creditsPage} />
		</main>
	);
}
