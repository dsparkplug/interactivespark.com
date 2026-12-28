import { afterAll, afterEach } from "vitest";

const unexpected: string[] = [];

// Installed once for the whole file rather than as a spy before each test, so a test that expects a warning replaces it
// with a spy of its own and nothing reaches this.
console.warn = noting("warn", console.warn);
console.error = noting("error", console.error);

function noting(name: string, print: (...args: unknown[]) => void): (...args: unknown[]) => void {
	return (...args) => {
		unexpected.push(`console.${name}: ${args.map(String).join(" ")}`);
		print(...args);
	};
}

export function takeUnexpectedOutput(): string[] {
	return unexpected.splice(0);
}

function failOnUnexpectedOutput(): void {
	const output = takeUnexpectedOutput();
	if (output.length > 0)
		throw new Error(`Unexpected console output in a test:\n${output.join("\n")}`);
}

// Every test project installs this. Warnings are never ignored, so a test that expects one spies on it.
afterEach(failOnUnexpectedOutput);
afterAll(failOnUnexpectedOutput);
