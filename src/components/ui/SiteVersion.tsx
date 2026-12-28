import type { ReactNode } from "react";
import styles from "./SiteVersion.module.css";

// The page's footer, so the version sits in a landmark like everything else on the page.
export function SiteVersion(): ReactNode {
	return <footer className={styles.version}>Version {__SITE_VERSION__}</footer>;
}
