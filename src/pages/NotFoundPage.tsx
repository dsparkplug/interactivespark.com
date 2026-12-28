import type { ReactNode } from "react";
import { Link } from "react-router";
import { RedBellyBlackSnake } from "@/components/ui/RedBellyBlackSnake";
import { homePage, notFoundPage } from "@/content/pageMeta";
import { usePageMeta } from "@/hooks/usePageMeta";
import styles from "./MessagePage.module.css";

export function NotFoundPage(): ReactNode {
	usePageMeta(notFoundPage);
	return (
		<main className={styles.page}>
			<RedBellyBlackSnake />
			<h1 className={styles.title}>Off the Trail</h1>
			<p className={styles.text}>There's nothing out here but darkness… and snakes.</p>
			<Link className={styles.link} to={homePage.path}>Back to the forest</Link>
		</main>
	);
}
