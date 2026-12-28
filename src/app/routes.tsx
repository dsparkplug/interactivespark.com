import type { RouteObject } from "react-router";
import { aboutPage, accessibilityPage, contactPage, creditsPage, forestLifePage, homePage, privacyPage, shelterStoriesPage } from "@/content/pageMeta";
import { AboutPage } from "@/pages/AboutPage";
import { AccessibilityPage } from "@/pages/AccessibilityPage";
import { ContactPage } from "@/pages/ContactPage";
import { CreditsPage } from "@/pages/CreditsPage";
import { ForestLifePage } from "@/pages/ForestLifePage";
import { HomePage } from "@/pages/HomePage";
import { NotFoundPage } from "@/pages/NotFoundPage";
import { PrivacyPage } from "@/pages/PrivacyPage";
import { RouteErrorPage } from "@/pages/RouteErrorPage";
import { ShelterStoriesPage } from "@/pages/ShelterStoriesPage";
import { SiteShell } from "./SiteShell";

export const pageRoutes: RouteObject[] = [
	{ path: homePage.path, element: <HomePage /> },
	{ path: aboutPage.path, element: <AboutPage /> },
	{ path: forestLifePage.path, element: <ForestLifePage /> },
	{ path: creditsPage.path, element: <CreditsPage /> },
	{ path: privacyPage.path, element: <PrivacyPage /> },
	{ path: contactPage.path, element: <ContactPage /> },
	{ path: accessibilityPage.path, element: <AccessibilityPage /> },
	{ path: shelterStoriesPage.path, element: <ShelterStoriesPage /> },
	{ path: "*", element: <NotFoundPage /> },
];

export const routes: RouteObject[] = [{ element: <SiteShell />, errorElement: <RouteErrorPage />, children: pageRoutes }];
