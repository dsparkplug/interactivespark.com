import { render, screen } from "@testing-library/react";
import { Component, type ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";
import { ExperienceErrorBoundary } from "./ExperienceErrorBoundary";
import { RendererStartError } from "./RendererStartError";

class OuterBoundary extends Component<{ children: ReactNode }, { error: unknown }> {
	override state: { error: unknown } = { error: undefined };

	static getDerivedStateFromError(error: unknown): { error: unknown } {
		return { error };
	}

	override render(): ReactNode {
		return this.state.error instanceof Error ? <p>Outer: {this.state.error.message}</p> : this.props.children;
	}
}

function Throwing({ error }: { error: Error }): never {
	throw error;
}

describe("ExperienceErrorBoundary", () => {
	it("reports a renderer that fails to start and leaves the fallback to the forest", () => {
		vi.spyOn(console, "error").mockImplementation(() => undefined);
		const onRendererFailure = vi.fn();
		const failure = new RendererStartError(new Error("no context"));

		render(
			<OuterBoundary>
				<p>Forest</p>
				<ExperienceErrorBoundary onRendererFailure={onRendererFailure}><Throwing error={failure} /></ExperienceErrorBoundary>
			</OuterBoundary>,
		);

		expect(onRendererFailure).toHaveBeenCalledWith(failure);
		expect(screen.getByText("Forest")).toBeInTheDocument();
		expect(screen.queryByText(/^Outer:/)).not.toBeInTheDocument();
	});

	it("passes any other error on to the boundary above without reporting it", () => {
		vi.spyOn(console, "error").mockImplementation(() => undefined);
		const onRendererFailure = vi.fn();

		render(
			<OuterBoundary>
				<ExperienceErrorBoundary onRendererFailure={onRendererFailure}><Throwing error={new Error("frame failed")} /></ExperienceErrorBoundary>
			</OuterBoundary>,
		);

		expect(screen.getByText("Outer: frame failed")).toBeInTheDocument();
		expect(onRendererFailure).not.toHaveBeenCalled();
	});
});
