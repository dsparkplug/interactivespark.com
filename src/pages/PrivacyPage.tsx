import { type ReactNode, useEffect, useRef, useState } from "react";
import { Link } from "react-router";
import { Breadcrumbs } from "@/components/ui/Breadcrumbs";
import { contactPage, privacyPage } from "@/content/pageMeta";
import { useDiscoveryTallyStore } from "@/experience/state/discoveryTallyStore";
import { useRecentCardsStore } from "@/experience/state/recentCardsStore";
import { usePageMeta } from "@/hooks/usePageMeta";
import { hasFoundTunes, useMusicStore } from "@/music/musicStore";
import { discoveryTallyStorage, musicStorage } from "@/storage/storageKeys";
import { SiteLinks } from "./SiteLinks";
import content from "./ContentPage.module.css";
import styles from "./PrivacyPage.module.css";

const spotifyPrivacyUrl = "https://www.spotify.com/legal/privacy-policy/";
const bandcampPrivacyUrl = "https://bandcamp.com/privacy";
const turnstilePrivacyUrl = "https://www.cloudflare.com/turnstile-privacy-policy/";

function ForgetDiscoveries(): ReactNode {
	const hasCounts = useDiscoveryTallyStore((state) => Object.keys(state.counts).length > 0);
	const clear = useDiscoveryTallyStore((state) => state.clear);
	const clearRecentCards = useRecentCardsStore((state) => state.clear);
	const hasTunes = useMusicStore(hasFoundTunes);
	const forgetTunes = useMusicStore((state) => state.forgetFound);
	const hasAny = hasCounts || hasTunes;
	const [forgotten, setForgotten] = useState(false);
	const messageRef = useRef<HTMLParagraphElement>(null);

	// The button disappears when pressed, so focus moves to the message that replaces it, and a screen reader reads it
	// from there. A live region as well would have it read twice.
	useEffect(() => {
		if (forgotten)
			messageRef.current?.focus();
	}, [forgotten]);

	function handleForget(): void {
		clear();
		clearRecentCards();
		forgetTunes();
		setForgotten(true);
	}

	return (
		<div className={styles.forget}>
			{hasAny && <button type="button" className={styles.button} onClick={handleForget}>Forget my discoveries</button>}
			{forgotten && !hasAny && (
				<p ref={messageRef} className={content.text} tabIndex={-1}>Your discoveries have been forgotten.</p>
			)}
		</div>
	);
}

export function PrivacyPage(): ReactNode {
	usePageMeta(privacyPage);
	return (
		<main className={content.page}>
			<Breadcrumbs page={privacyPage} />
			<h1 className={content.title}>{privacyPage.name}</h1>
			<p className={content.intro}>
				Interactive Spark is ad-free. It uses no tracking cookies of its own and does not store your IP address.
			</p>

			<h2 className={content.heading}>Visit counts</h2>
			<p className={content.text}>
				Cloudflare hosts the site and counts visits through Cloudflare Web Analytics. Its reports show how many visits the site gets, which countries visitors are in, which sites referred them and which browsers they use. Cloudflare Web Analytics uses no cookies and stores nothing on your device.
			</p>

			<h2 className={content.heading}>What the forest records</h2>
			<p className={content.text}>The site records a few details about visits to the forest, and about the music and any errors on its other pages. A visit that only reads the other pages sends nothing else.</p>
			<ul className={`${content.text} ${styles.list}`}>
				<li>which wildlife and other discoveries you reveal</li>
				<li>which tunes you find and how long you listen to each one</li>
				<li>how long the forest takes to load and how long your visit lasts</li>
				<li>the graphics mode and quality level in use and whether reduced motion is turned on</li>
				<li>any error that stops the forest or a page from working</li>
			</ul>
			<p className={content.text}>
				These records include the date, time and country. They carry no visitor or session identifier that could be used to link separate visits.
			</p>
			<p className={content.text}>
				To estimate how many different visitors the site gets each day, it combines your IP address and browser name with a random value that changes daily. It keeps the scrambled result and your country separately from the activity records. While it still has that day's random value, the site could check a particular IP address and browser against that day's records.
			</p>
			<p className={content.text}>
				On the first visit after the day ends, the site deletes that day's random value and replaces the scrambled results with a total. After that, the results cannot be traced to anyone or linked across days. The database host keeps deleted data for up to seven days so it can restore the database if needed.
			</p>
			<p className={content.text}>
				The site starts sending forest analytics only after you press a key, click or touch the screen, or reveal a discovery. It keeps individual activity records for a year, then combines them into daily totals.
			</p>

			<h2 className={content.heading}>Saved in your browser</h2>
			<p className={content.text}>
				The music player remembers your selected track, volume and whether Feck Off AI mode is on. It also remembers which tunes you've found, which of those you haven't seen in the track list, and whether Spotify last played a preview. It saves these details in your browser's local storage under <code>{musicStorage.key}</code>.
			</p>
			<p className={content.text}>
				The forest shows your count for each kind of discovery at the bottom of the screen. It saves those counts under <code>{discoveryTallyStorage.key}</code>, along with how many discoveries you'd made when you last found one of the rarest. It saves no dates or other details in that tally.
			</p>
			<p className={content.text}>
				These saved details stay in your browser and are separate from the site's analytics. Use <strong>Forget my discoveries</strong> to clear your discoveries and found tunes. The gramophone can then appear again with those tunes. You keep your volume and other music settings. Clearing this site's data in your browser removes both sets of saved details.
			</p>
			<ForgetDiscoveries />

			<h2 className={content.heading}>Spotify and Bandcamp</h2>
			<p className={content.text}>
				Some tunes play through an embedded Spotify player. It loads only when one of those tunes is selected and you either turn on the music or open the track list. Spotify may then set its own cookies. See <a href={spotifyPrivacyUrl} rel="noreferrer" target="_blank">Spotify's privacy policy</a>.
			</p>
			<p className={content.text}>
				When Spotify plays previews only, tunes also sold on Bandcamp offer a Bandcamp player alongside Spotify's. It loads only while one of those tunes is selected and either the music is on or the track list is open. Bandcamp may then set its own cookies. See <a href={bandcampPrivacyUrl} rel="noreferrer" target="_blank">Bandcamp's privacy policy</a>.
			</p>

			<h2 className={content.heading}>Contact form</h2>
			<p className={content.text}>
				When you send a message through the <Link to={contactPage.path}>contact page</Link>, the site saves it with the date, time and country. If you give an email address, the site saves that too. I use it only to reply to you. The site may also send the message to my email account, which Google hosts.
			</p>
			<p className={content.text}>
				The contact page loads Cloudflare Turnstile. See <a href={turnstilePrivacyUrl} rel="noreferrer" target="_blank">Cloudflare's Turnstile privacy addendum</a>. To limit how many messages you can send in a day, the site scrambles your IP address with the same daily random value it uses to count visitors.
			</p>
			<p className={content.text}>
				I keep messages until I've read them and for up to a year afterwards. To ask me to delete a message, send another message through the contact form.
			</p>

			<SiteLinks current={privacyPage} />
		</main>
	);
}
