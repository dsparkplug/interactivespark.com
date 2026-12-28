// What the contact endpoint tells the page about a message.
export enum ContactOutcome {
	Sent = "sent",
	Invalid = "invalid",
	Refused = "refused",
	WrongSite = "wrong-site",
	TooMany = "too-many",
	Closed = "closed",
	Unavailable = "unavailable",
}

export enum ContactSetting {
	Alerts = "alerts",
}

export enum AlertState {
	On = "on",
	Off = "off",
}
