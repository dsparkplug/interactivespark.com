import { SetupWarning } from "../types/SetupWarning";
// Every parameter follows one rule: a value it does not recognise is reported and ignored, so the parameter behaves
// as if it were absent.
export function ignoreParam(name: string, value: string, reason: string): void {
	console.warn(`${SetupWarning.IgnoredParameter}${name}=${value} because ${reason}.`);
}

const switchValues = new Map([
	["", true],
	["1", true],
	["on", true],
	["true", true],
	["yes", true],
	["0", false],
	["off", false],
	["false", false],
	["no", false],
]);

// A switch given without a value is on. This reads the value without reporting it, for a parameter that another
// part of the site parses and reports.
export function switchValue(value: string | null, absent: boolean): boolean {
	if (value === null)
		return absent;

	return switchValues.get(value.trim().toLowerCase()) ?? absent;
}

export function parseSwitch(name: string, value: string | null, absent: boolean): boolean {
	if (value !== null && !switchValues.has(value.trim().toLowerCase()))
		ignoreParam(name, value, "it is not a switch value such as 1, 0, on or off");
	return switchValue(value, absent);
}
