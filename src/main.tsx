import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { startAnalytics } from "./analytics/analytics";
import { App } from "./app/App";
import "./styles/global.css";

const container = document.getElementById("root");
if (!container)
	throw new Error("The #root element is missing from index.html.");

// Started outside React, so a page that fails and replaces the site shell still sends the visit's events.
startAnalytics();

// The build writes the page into #root so crawlers can read it. The app replaces that copy rather than hydrating it,
// because the site shell around the page shows what this browser has saved, which the build cannot know.
createRoot(container).render(
	<StrictMode>
		<App />
	</StrictMode>,
);
