import { act, render, screen } from "@testing-library/react";
import { Component, type ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { useSafeFrame } from "./useSafeFrame";

const harness = vi.hoisted(() => ({ frame: undefined as (() => void) | undefined }));

vi.mock("@react-three/fiber", () => ({
	useFrame: (callback: () => void) => {
		harness.frame = callback;
	},
}));

function runFrame(): void {
	if (!harness.frame)
		throw new Error("No frame callback was registered.");

	act(() => harness.frame?.());
}

class CatchingBoundary extends Component<{ onError: (error: unknown) => void; children: ReactNode }, { failed: boolean }> {
	override state = { failed: false };

	static getDerivedStateFromError(): { failed: boolean } {
		return { failed: true };
	}

	override componentDidCatch(error: unknown): void {
		this.props.onError(error);
	}

	override render(): ReactNode {
		return this.state.failed ? <p>Caught</p> : this.props.children;
	}
}

function Failing({ step }: { step: () => void }): ReactNode {
	useSafeFrame(step);

	return <p>Forest</p>;
}

describe("useSafeFrame", () => {
	afterEach(() => {
		harness.frame = undefined;
	});

	it("hands an error thrown in the frame loop to the error boundary", () => {
		vi.spyOn(console, "error").mockImplementation(() => undefined);
		const onError = vi.fn();
		const failure = new Error("frame failed");
		render(
			<CatchingBoundary onError={onError}>
				<Failing step={() => {
					throw failure;
				}}
				/>
			</CatchingBoundary>,
		);

		runFrame();

		expect(screen.getByText("Caught")).toBeInTheDocument();
		expect(onError).toHaveBeenCalledWith(failure);
	});

	it("stops calling a callback once it has thrown", () => {
		vi.spyOn(console, "error").mockImplementation(() => undefined);
		const step = vi.fn(() => {
			throw new Error("frame failed");
		});
		render(<CatchingBoundary onError={() => undefined}><Failing step={step} /></CatchingBoundary>);
		const frame = harness.frame;

		runFrame();
		act(() => frame?.());

		expect(step).toHaveBeenCalledTimes(1);
	});

	it("runs the callback on every frame while it succeeds", () => {
		const step = vi.fn();
		render(<Failing step={step} />);

		runFrame();
		runFrame();

		expect(step).toHaveBeenCalledTimes(2);
	});
});
