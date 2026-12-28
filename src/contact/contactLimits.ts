// Shared by the browser and the Pages Function, so it imports by relative path only.

// The action the Turnstile widget names, which the server checks so a token made for another purpose is refused.
export const turnstileAction = "contact";

export const contactLimits = {
	messageMinLength: 10,
	messageMaxLength: 2_000,
	replyToMaxLength: 200,
	honeypotMaxLength: 200,
	tokenMaxLength: 2_048,
	maxLinks: 2,
	// Room for every field at its longest in a script of three bytes a character, which the schema accepts.
	maxBodyBytes: 16_384,
	messagesPerSender: 3,
	messagesPerDay: 20,
	alertsPerDay: 10,
};
