import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent, { type UserEvent } from "@testing-library/user-event";
import { createMemoryRouter, RouterProvider } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { loadTurnstile } from "@/contact/turnstile";
import { turnstileTestSiteKey } from "@/content/contact";
import { ContactOutcome } from "@/types/Contact";
import type { TurnstileOptions } from "@/types/Turnstile";
import { escapeRegExp } from "../test/patterns";
import { ContactPage } from "./ContactPage";

vi.mock("@/contact/turnstile", () => ({ loadTurnstile: vi.fn() }));

const message = "Hello from the forest. I found a wombat!";

function renderPage(): void {
	const router = createMemoryRouter([{ path: "/contact", element: <ContactPage /> }], { initialEntries: ["/contact"] });
	render(<RouterProvider router={router} />);
}

function reply(outcome: ContactOutcome): Response {
	return Response.json({ outcome });
}

describe("ContactPage", () => {
	let user: UserEvent;
	let widgets: TurnstileOptions[];
	let passCheck: boolean;
	let fetchMock: ReturnType<typeof vi.fn<typeof fetch>>;

	beforeEach(() => {
		user = userEvent.setup();
		widgets = [];
		passCheck = true;
		vi.mocked(loadTurnstile).mockResolvedValue({
			render: (_container, options) => {
				widgets.push(options);
				if (passCheck)
					options.callback(`token-${widgets.length}`);
				return `widget-${widgets.length}`;
			},
			remove: vi.fn(),
		});
		fetchMock = vi.fn<typeof fetch>().mockResolvedValue(reply(ContactOutcome.Sent));
		vi.stubGlobal("fetch", fetchMock);
	});

	async function writeMessage(text = message): Promise<void> {
		await user.click(await screen.findByLabelText("Message"));
		await user.paste(text);
	}

	const sentBody = (): unknown => JSON.parse(fetchMock.mock.calls[0]?.[1]?.body as string);

	it("renders the Turnstile widget with the test key and the contact action on a local server", async () => {
		renderPage();

		await waitFor(() => expect(widgets).toHaveLength(1));
		expect(widgets[0]).toEqual(expect.objectContaining({ sitekey: turnstileTestSiteKey, action: "contact" }));
	});

	it("sends the message with the Turnstile token, then thanks the visitor with focus on the thanks", async () => {
		renderPage();
		await writeMessage();
		await user.type(screen.getByLabelText(/Your email/), "me@example.com");

		await user.click(screen.getByRole("button", { name: "Send message" }));

		const thanks = await screen.findByText("Thank you. Your message is on its way.");
		await waitFor(() => expect(thanks).toHaveFocus());
		expect(sentBody()).toEqual({ message, replyTo: "me@example.com", website: "", token: "token-1" });
		expect(screen.queryByRole("button", { name: "Send message" })).not.toBeInTheDocument();
		expect(screen.queryByText(/Send me a message about the forest/)).not.toBeInTheDocument();
		expect(screen.getByText("You can send up to 3 messages a day.")).toBeInTheDocument();
	});

	it("offers an empty form with a fresh check and focus on the message after a message is sent", async () => {
		renderPage();
		await writeMessage();
		await user.click(screen.getByRole("button", { name: "Send message" }));

		await user.click(await screen.findByRole("button", { name: "Send another message" }));

		const field = await screen.findByLabelText("Message");
		await waitFor(() => expect(field).toHaveFocus());
		expect(field).toHaveValue("");
		expect(screen.getByText(/Send me a message about the forest/)).toBeInTheDocument();
		expect(widgets).toHaveLength(2);
	});

	it("explains a problem with the message beside the field and sends nothing", async () => {
		renderPage();
		await writeMessage("Hi");

		await user.click(screen.getByRole("button", { name: "Send message" }));

		expect(await screen.findByText("Please write at least 10 characters.")).toBeInTheDocument();
		expect(screen.getByLabelText("Message")).toHaveAttribute("aria-invalid", "true");
		expect(fetchMock).not.toHaveBeenCalled();
	});

	it("moves focus to the message, which is described by its error, when Send finds a problem", async () => {
		renderPage();
		await writeMessage("Hi");
		const button = screen.getByRole("button", { name: "Send message" });
		button.focus();

		await user.keyboard("{Enter}");

		const field = screen.getByLabelText("Message");
		await waitFor(() => expect(field).toHaveFocus());
		expect(field).toHaveAccessibleDescription("Please write at least 10 characters.");
	});

	it("moves focus to the reply address when only it has a problem", async () => {
		renderPage();
		await writeMessage();
		await user.type(screen.getByLabelText(/Your email/), "not an address");

		await user.click(screen.getByRole("button", { name: "Send message" }));

		await waitFor(() => expect(screen.getByLabelText(/Your email/)).toHaveFocus());
		expect(fetchMock).not.toHaveBeenCalled();
	});

	it("shows no error while the visitor is still writing the message for the first time", async () => {
		renderPage();

		await writeMessage("Hi");

		await waitFor(() => expect(screen.getByLabelText("Message")).toHaveValue("Hi"));
		expect(screen.getByLabelText("Message")).toHaveAttribute("aria-invalid", "false");
		expect(screen.queryByText("Please write at least 10 characters.")).not.toBeInTheDocument();
	});

	it("shows no error when the visitor tabs past an empty message", async () => {
		renderPage();
		await user.click(await screen.findByLabelText("Message"));

		await user.tab();

		await waitFor(() => expect(screen.getByLabelText(/Your email/)).toHaveFocus());
		expect(screen.getByLabelText("Message")).toHaveAttribute("aria-invalid", "false");
	});

	it("explains a problem with the message, linked to the field, once the visitor leaves it", async () => {
		renderPage();
		await writeMessage("Hi");

		await user.tab();

		const field = screen.getByLabelText("Message");
		await waitFor(() => expect(field).toHaveAttribute("aria-invalid", "true"));
		expect(field).toHaveAccessibleDescription("Please write at least 10 characters.");
		expect(fetchMock).not.toHaveBeenCalled();
	});

	it("explains a problem with the reply address once the visitor leaves it", async () => {
		renderPage();
		await user.type(await screen.findByLabelText(/Your email/), "me@");

		await user.tab();

		const field = screen.getByLabelText(/Your email/);
		await waitFor(() => expect(field).toHaveAttribute("aria-invalid", "true"));
		expect(field).toHaveAccessibleDescription("Please check the email address, or leave it empty.");
	});

	it("shows an error as soon as a checked message is edited to be invalid", async () => {
		renderPage();
		await writeMessage();
		await user.tab();
		const field = screen.getByLabelText("Message");

		await user.clear(field);

		await waitFor(() => expect(field).toHaveAttribute("aria-invalid", "true"));
		expect(field).toHaveAccessibleDescription("Please write at least 10 characters.");
	});

	it("keeps a checked message's error while the visitor's edits leave it too short", async () => {
		renderPage();
		await writeMessage("Hi");
		await user.tab();
		await screen.findByText("Please write at least 10 characters.");

		await user.type(screen.getByLabelText("Message"), " t");

		await waitFor(() => expect(screen.getByLabelText("Message")).toHaveValue("Hi t"));
		expect(screen.getByLabelText("Message")).toHaveAttribute("aria-invalid", "true");
	});

	it("clears a checked message's error as soon as the visitor's edit makes it valid", async () => {
		renderPage();
		await writeMessage("Hi");
		await user.tab();
		await screen.findByText("Please write at least 10 characters.");

		await user.type(screen.getByLabelText("Message"), " there!!");

		await waitFor(() => expect(screen.getByLabelText("Message")).toHaveAttribute("aria-invalid", "false"));
		expect(screen.queryByText("Please write at least 10 characters.")).not.toBeInTheDocument();
		expect(screen.getByLabelText("Message")).toHaveAccessibleDescription("Up to 2,000 characters, with no more than 2 links.");
	});

	it("clears an error found by Send once the visitor's edit makes the field valid", async () => {
		renderPage();
		await writeMessage("Hi");
		await user.click(screen.getByRole("button", { name: "Send message" }));
		await screen.findByText("Please write at least 10 characters.");

		await user.type(screen.getByLabelText("Message"), " there!!");

		await waitFor(() => expect(screen.getByLabelText("Message")).toHaveAttribute("aria-invalid", "false"));
		expect(screen.queryByText("Please write at least 10 characters.")).not.toBeInTheDocument();
	});

	it("checks a reply address the visitor never left when Send is pressed", async () => {
		renderPage();
		await writeMessage();
		await user.tab();
		await user.type(screen.getByLabelText(/Your email/), "not an address");

		await user.keyboard("{Enter}");

		const field = screen.getByLabelText(/Your email/);
		await waitFor(() => expect(field).toHaveAttribute("aria-invalid", "true"));
		expect(field).toHaveFocus();
		expect(fetchMock).not.toHaveBeenCalled();
	});

	it("asks the visitor to wait while the person check is unfinished", async () => {
		passCheck = false;
		renderPage();
		await writeMessage();

		await user.click(screen.getByRole("button", { name: "Send message" }));

		expect(await screen.findByRole("alert")).toHaveTextContent("Please wait for the check above the button to finish");
		expect(fetchMock).not.toHaveBeenCalled();
	});

	it("keeps the visitor's text and runs a fresh check when the message is not accepted", async () => {
		fetchMock.mockResolvedValue(reply(ContactOutcome.TooMany));
		renderPage();
		await writeMessage();

		await user.click(screen.getByRole("button", { name: "Send message" }));

		expect(await screen.findByRole("alert")).toHaveTextContent("This connection has reached today's limit of 3 messages.");
		expect(screen.getByLabelText("Message")).toHaveValue(message);
		await waitFor(() => expect(widgets).toHaveLength(2));
	});

	it.each([
		{ outcome: ContactOutcome.TooMany, notice: "This connection has reached today's limit of 3 messages." },
		{ outcome: ContactOutcome.Closed, notice: "The form has had all the messages it can take today." },
	])("says when the limits reset, in the visitor's own time, after $outcome", async ({ outcome, notice }) => {
		fetchMock.mockResolvedValue(reply(outcome));
		renderPage();
		await writeMessage();

		await user.click(screen.getByRole("button", { name: "Send message" }));

		const resetsAt = new RegExp(`^${escapeRegExp(notice)} You can send again from \\d{1,2}:\\d{2} [ap]m (today|tomorrow)\\.$`);
		expect(await screen.findByRole("alert")).toHaveTextContent(resetsAt);
	});

	it("says the message could not be sent when the server cannot be reached", async () => {
		fetchMock.mockRejectedValue(new TypeError("Failed to fetch"));
		renderPage();
		await writeMessage();

		await user.click(screen.getByRole("button", { name: "Send message" }));

		expect(await screen.findByRole("alert")).toHaveTextContent("The message could not be sent just now.");
	});

	it("clears the check-failed notice when the check recovers and gives a token", async () => {
		passCheck = false;
		renderPage();
		await waitFor(() => expect(widgets).toHaveLength(1));
		act(() => widgets[0]?.["error-callback"]());
		await screen.findByRole("alert");

		act(() => widgets[0]?.callback("token-late"));

		await waitFor(() => expect(screen.queryByRole("alert")).not.toBeInTheDocument());
	});

	it("keeps advising a reload when Send is pressed after the person check failed to load", async () => {
		vi.spyOn(console, "warn").mockImplementation(() => undefined);
		vi.mocked(loadTurnstile).mockRejectedValue(new Error("Turnstile failed to load."));
		renderPage();
		await screen.findByRole("alert");
		await writeMessage();

		await user.click(screen.getByRole("button", { name: "Send message" }));

		expect(screen.getByRole("alert")).toHaveTextContent("The check that you are a person could not load.");
		expect(fetchMock).not.toHaveBeenCalled();
	});

	it("tells the visitor when the person check cannot load", async () => {
		vi.spyOn(console, "warn").mockImplementation(() => undefined);
		vi.mocked(loadTurnstile).mockRejectedValue(new Error("Turnstile failed to load."));

		renderPage();

		expect(await screen.findByRole("alert")).toHaveTextContent("The check that you are a person could not load.");
	});
});
