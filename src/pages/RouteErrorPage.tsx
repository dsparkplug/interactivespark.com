import { type ReactNode, useEffect } from "react";
import { useRouteError } from "react-router";
import { analytics } from "@/analytics/analytics";
import { describeError, errorEvent } from "@/analytics/errorEvent";
import { RedBellyBlackSnake } from "@/components/ui/RedBellyBlackSnake";
import { SiteVersion } from "@/components/ui/SiteVersion";
import { errorPage, homePage } from "@/content/pageMeta";
import { usePageMeta } from "@/hooks/usePageMeta";
import styles from "./MessagePage.module.css";

function errorDetail(error: unknown): string {
	if (error instanceof Error && error.stack)
		return error.stack;
	return describeError(error);
}

export function RouteErrorPage(): ReactNode {
	usePageMeta(errorPage);
	const error = useRouteError();

	useEffect(() => {
		analytics.track(errorEvent(error));
	}, [error]);

	return (
		<main className={styles.page}>
			<RedBellyBlackSnake />
			<h1 className={styles.title}>Lost in the Dark</h1>
			<p className={styles.text}>Something went wrong and the light went out.</p>
			{import.meta.env.DEV && <pre className={styles.detail}>{errorDetail(error)}</pre>}
			{/* A full page load, so a fault in the shell or the forest starts again from scratch. */}
			<a className={styles.link} href={homePage.path}>Back to the forest</a>
			<SiteVersion />
		</main>
	);
}
