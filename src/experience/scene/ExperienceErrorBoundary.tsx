import { Component, type ErrorInfo, type ReactNode } from "react";
import { RendererStartError } from "./RendererStartError";

interface ExperienceErrorBoundaryProps {
	onRendererFailure: (error: RendererStartError) => void;
	children: ReactNode;
}

interface ExperienceErrorBoundaryState {
	failed: boolean;
	error: unknown;
}

// Only a renderer that fails to start is the browser's fault, so only that is caught here, and the forest shows the
// fallback scene in place of the canvas. Any other error goes on to the route's error page.
export class ExperienceErrorBoundary extends Component<ExperienceErrorBoundaryProps, ExperienceErrorBoundaryState> {
	override state: ExperienceErrorBoundaryState = { failed: false, error: undefined };

	static getDerivedStateFromError(error: unknown): ExperienceErrorBoundaryState {
		return { failed: true, error };
	}

	override componentDidCatch(error: unknown, info: ErrorInfo): void {
		if (!(error instanceof RendererStartError))
			return;

		console.error("The interactive forest could not start a renderer.", error, info.componentStack);
		this.props.onRendererFailure(error);
	}

	override render(): ReactNode {
		if (!this.state.failed)
			return this.props.children;
		if (this.state.error instanceof RendererStartError)
			return null;
		throw this.state.error;
	}
}
