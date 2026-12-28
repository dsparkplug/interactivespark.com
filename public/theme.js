// Runs before the page paints, so a text page never flashes in the wrong theme and nothing starts moving that the
// visitor asked to keep still. The forest at "/" is always dark. build/themeScript.test.ts checks it against the
// storage keys, the theme names and the motion choices in src/.
(function () {
	var root = document.documentElement;

	var motion = null;
	try {
		var comfort = JSON.parse(localStorage.getItem("interactivespark-comfort") || "null");
		motion = comfort && comfort.state ? comfort.state.motion : null;
	} catch { /* storage is blocked or holds something else */ }
	var reduced = motion === "reduced" || (motion !== "full" && matchMedia("(prefers-reduced-motion: reduce)").matches);
	root.dataset.reducedMotion = String(reduced);

	if (location.pathname === "/") {
		root.dataset.theme = "dark";
		return;
	}

	var chosen = null;
	try {
		chosen = localStorage.getItem("interactivespark-theme");
	} catch { /* storage is blocked */ }
	if (chosen !== "light" && chosen !== "dark")
		chosen = matchMedia("(prefers-color-scheme: light)").matches ? "light" : "dark";
	root.dataset.theme = chosen;
})();
