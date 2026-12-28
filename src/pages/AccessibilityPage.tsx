import type { ReactNode } from "react";
import { Link } from "react-router";
import { Breadcrumbs } from "@/components/ui/Breadcrumbs";
import { accessibilityPage, contactPage, forestLifePage } from "@/content/pageMeta";
import { usePageMeta } from "@/hooks/usePageMeta";
import { SiteLinks } from "./SiteLinks";
import styles from "./AccessibilityPage.module.css";
import content from "./ContentPage.module.css";

const list = `${content.text} ${styles.list}`;

export function AccessibilityPage(): ReactNode {
	usePageMeta(accessibilityPage);
	return (
		<main className={content.page}>
			<Breadcrumbs page={accessibilityPage} />
			<h1 className={content.title}>{accessibilityPage.name}</h1>
			<p className={content.intro}>
				I want as many people as possible to be able to explore Interactive Spark. I aim to meet the Web Content Accessibility Guidelines (WCAG) 2.2 at Level AA on the text pages and wherever the guidelines apply to the forest. This page explains how to explore the forest, what barriers remain and how to report a problem.
			</p>

			<h2 className={content.heading}>Moving through the forest</h2>
			<ul className={list}>
				<li>
					<strong>With a keyboard</strong>, use the arrow keys to steer the spark. Hold Space to brake. Tap Space or press Enter to send a pulse of light. Press Tab to move between the buttons over the forest. The arrow keys still steer the spark while one of those buttons has focus. Inside an open panel, the arrow keys scroll the panel or select an option.
				</li>
				<li>
					<strong>With single presses</strong>, open Comfort at the bottom left and turn on Easy movement. Press the up arrow or choose Ride to follow the trail. If the ride pauses at something you've found, press the up arrow or choose Ride again to go on. Press the down arrow or Space, or choose Stop, to stop the ride. Each action takes a single press or tap. Turn on Stop when eyes appear to stop automatically near glinting eyes. Wait there to find out what's hiding.
				</li>
				<li>
					<strong>With touch</strong>, drag with one finger to move. Use two fingers to brake or back up. To move with single taps, turn on Easy movement and use the Ride and Stop buttons.
				</li>
				<li>
					<strong>With a mouse</strong>, the forest hides the pointer. A small spark marks its position near the edges of the screen.
				</li>
			</ul>

			<h2 className={content.heading}>Exploring with a screen reader</h2>
			<ul className={list}>
				<li>
					When you move focus to the forest, your screen reader reads a description of the controls. It should then pass your keystrokes to the forest.
				</li>
				<li>Your screen reader reads the name of each discovery and a fact about it.</li>
				<li>
					When glinting eyes appear ahead, your screen reader tells you that something is waiting and how to reach it. If you've turned on Stop when eyes appear, it also tells you when the ride stops nearby.
				</li>
				<li>
					Use the cards button next to the discovery count to revisit your five most recent cards. The <Link to={forestLifePage.path}>Forest Life</Link> page describes every animal and plant in the forest.
				</li>
			</ul>

			<h2 className={content.heading}>Comfort settings</h2>
			<p className={content.text}>
				Open Comfort at the bottom left of the forest. Changes take effect immediately and your browser remembers them.
			</p>
			<ul className={list}>
				<li>
					<strong>Motion</strong> follows your device's reduced motion preference until you choose Reduced or Full. Reduced slows the forest's sway, drift and flicker and keeps the view level.
				</li>
				<li>
					Turn off <strong>Startling scenes</strong> to skip a rare scene that shakes the view and puts out your light for a few seconds.
				</li>
				<li>
					<strong>Keep cards until closed</strong> lets you read discovery cards at your own pace. They stay open until you close them.
				</li>
				<li>
					<strong>Easy movement</strong> lets you start and stop the ride with a single press or tap. Turn on <strong>Stop when eyes appear</strong> to stop automatically near glinting eyes.
				</li>
				<li><strong>Reset to defaults</strong> restores the original comfort settings.</li>
			</ul>

			<h2 className={content.heading}>Flashing</h2>
			<p className={content.text}>
				I've checked every effect in the forest frame by frame against the WCAG limits for flashing. The forest uses no red flashes, and each effect flashes at most three times a second. You can trigger fewer than two light pulses per second, even if you press the control repeatedly.
			</p>

			<h2 className={content.heading}>Reading the site</h2>
			<ul className={list}>
				<li>Text and controls have enough contrast to read in both the light and dark themes.</li>
				<li>The text pages fit narrow phone screens without horizontal scrolling.</li>
				<li>
					Focus outlines, selected buttons and the current section stay visible in Windows high-contrast themes.
				</li>
			</ul>

			<h2 className={content.heading}>Known accessibility barriers</h2>
			<ul className={list}>
				<li>
					Screen reader announcements cover what you discover. The scenery, including the trees, trail and light, is visual only.
				</li>
				<li>
					Automated tests cover screen reader features. These features still need testing with people who regularly use NVDA, JAWS or VoiceOver.
				</li>
				<li>
					Text over the forest has a dark background to help keep it readable. Contrast can vary as the scene moves.
				</li>
				<li>
					Spotify and Bandcamp provide the music players, and Cloudflare provides the check on the contact form. These components may have accessibility barriers outside my control.
				</li>
			</ul>

			<h2 className={content.heading}>How I test accessibility</h2>
			<p className={content.text}>
				Before changes are released, automated tests check each page in both themes and the forest with each of its panels open. The tests also cover keyboard controls, comfort settings, high-contrast mode and flashing limits.
			</p>

			<h2 className={content.heading}>Tell me about a barrier</h2>
			<p className={content.text}>
				If something gets in your way, please tell me through the <Link to={contactPage.path}>contact page</Link>. If you can, include what you were trying to do, what happened and which device, browser and assistive technology you were using. Leave an email address if you'd like a reply.
			</p>
			<p className={content.text}>This statement was written on 8 December 2026.</p>

			<SiteLinks current={accessibilityPage} />
		</main>
	);
}
