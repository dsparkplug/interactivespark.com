import { ContactOutcome } from "../src/types/Contact";
import { expect, test } from "./fixtures";

// Stands in for Turnstile's script at its real address, so the page loads it under the production policy without
// reaching Cloudflare. It passes the check at once, as Cloudflare's test key does.
const turnstileStub = `
window.turnstile = {
	render(container, options) {
		container.textContent = "Check passed";
		options.callback("XXXX.DUMMY.TOKEN.XXXX");
		return "stub";
	},
	remove() {},
};
window.onTurnstileLoad();
`;

test.describe("contact", () => {
	test("sends a message with the Turnstile token and thanks the visitor", { tag: "@desktop" }, async ({ page }) => {
		await page.route(/challenges\.cloudflare\.com\/turnstile\/v0\/api\.js/, (route) =>
			route.fulfill({ contentType: "text/javascript", body: turnstileStub }));
		let sent: unknown = null;
		await page.route("**/api/contact", (route) => {
			sent = route.request().postDataJSON();
			return route.fulfill({ json: { outcome: ContactOutcome.Sent } });
		});
		await page.goto("/contact");
		await expect(page.getByText("Check passed")).toBeVisible();

		await page.getByLabel("Message").fill("Hello from the forest. I found a wombat!");
		await page.getByRole("button", { name: "Send message" }).click();

		await expect(page.getByText("Thank you. Your message is on its way.")).toBeFocused();
		expect(sent).toEqual({
			message: "Hello from the forest. I found a wombat!",
			replyTo: "",
			website: "",
			token: "XXXX.DUMMY.TOKEN.XXXX",
		});
	});
});
