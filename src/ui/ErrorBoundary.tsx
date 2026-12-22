import { Component, type ReactNode } from "react";

/** Last resort, mainly for browsers where WebGL is missing or disabled. */
export class ErrorBoundary extends Component<
  { children: ReactNode },
  { message: string | null }
> {
  state = { message: null };

  static getDerivedStateFromError(error: unknown) {
    return { message: error instanceof Error ? error.message : String(error) };
  }

  render() {
    if (this.state.message === null) return this.props.children;
    return (
      <div role="alert" className="mx-auto max-w-md p-8">
        <h2 className="text-lg font-semibold">
          The 3D view could not be shown
        </h2>
        <p className="mt-2 text-steel">
          Check that hardware acceleration is turned on in your browser, then
          reload the page.
        </p>
        <p className="mt-2 text-sm text-steel">{this.state.message}</p>
        <button
          type="button"
          onClick={() => window.location.reload()}
          className="mt-4 h-9 rounded-md bg-primer px-3 text-sm font-medium text-white hover:bg-primer-dark"
        >
          Reload
        </button>
      </div>
    );
  }
}
