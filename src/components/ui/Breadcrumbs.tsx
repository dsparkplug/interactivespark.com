import type { ReactNode } from "react";
import { Link } from "react-router";
import { breadcrumbTrail } from "@/content/pageMeta";
import type { IndexedPageMeta } from "@/types/PageMeta";
import styles from "./Breadcrumbs.module.css";

interface BreadcrumbsProps {
	page: IndexedPageMeta;
}

export function Breadcrumbs({ page }: BreadcrumbsProps): ReactNode {
	const ancestors = breadcrumbTrail(page).slice(0, -1);
	return (
		<nav className={styles.breadcrumbs} aria-label="Breadcrumb">
			<ol className={styles.list}>
				{ancestors.map((ancestor) => (
					<li key={ancestor.path} className={styles.crumb}>
						<Link className={styles.link} to={ancestor.path}>{ancestor.name}</Link>
					</li>
				))}
				<li className={styles.crumb} aria-current="page">{page.name}</li>
			</ol>
		</nav>
	);
}
