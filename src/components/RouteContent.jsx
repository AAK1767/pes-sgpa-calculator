import { Component, Suspense } from 'react';

export default class RouteContent extends Component {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  render() {
    const { title, children } = this.props;
    if (this.state.failed) {
      return (
        <div className="notice notice-bad">
          <p role="alert">Couldn’t load {title}. Check your connection and try again.</p>
          <button type="button" className="btn btn-secondary btn-sm mt-2" onClick={() => window.location.reload()}>
            Reload page
          </button>
        </div>
      );
    }

    return (
      <Suspense fallback={<p role="status" className="panel panel-pad text-sm text-ink-2">Loading {title}…</p>}>
        {children}
      </Suspense>
    );
  }
}
