import { Component, Fragment, type ReactNode, type ErrorInfo } from 'react';
import { Button } from '@/components/ui/button';
import i18n from '@/i18n';
import { RefreshCw, X } from 'lucide-react';

/** Consecutive failures tolerated with a Restart offer before the card
 *  converts to a dismissible notice: the initial failure plus two failed
 *  restarts. Without this cap, a child that throws deterministically on
 *  every render re-fails on every reset and the Restart button appears to
 *  do nothing — the dead-card loop Ron hit on 2026-12-03, when a bad merge
 *  left AspenDemoWidget rendering an orphaned props fragment whose
 *  {transferOverride} object child threw on every single render. */
const MAX_RESTART_FAILURES = 3;
/** A child that stays up this long has genuinely recovered — forgive the
 *  consecutive-failure count so a later, unrelated crash gets restarts. */
const RECOVERY_FORGIVE_MS = 15_000;

type AssistantErrorBoundaryState = {
  failed: boolean;
  failures: number;
  dismissed: boolean;
  resetKey: number;
};

export default class AssistantErrorBoundary extends Component<{children:ReactNode}, AssistantErrorBoundaryState> {
  state: AssistantErrorBoundaryState = {failed:false, failures:0, dismissed:false, resetKey:0};
  private forgiveTimer: number | undefined;

  static getDerivedStateFromError() { return {failed:true}; }

  componentDidCatch(error:Error, info:ErrorInfo) {
    console.error('Assistant render failed',error.name,info.componentStack);
    this.clearForgiveTimer();
    this.setState(s => ({failures: s.failures + 1}));
  }

  componentDidUpdate() {
    if (!this.state.failed && this.state.failures > 0 && this.forgiveTimer === undefined) {
      this.forgiveTimer = window.setTimeout(() => {
        this.forgiveTimer = undefined;
        this.setState({failures:0});
      }, RECOVERY_FORGIVE_MS);
    }
  }

  componentWillUnmount() { this.clearForgiveTimer(); }

  private clearForgiveTimer() {
    if (this.forgiveTimer !== undefined) {
      window.clearTimeout(this.forgiveTimer);
      this.forgiveTimer = undefined;
    }
  }

  /** Restart remounts the child subtree under a fresh key, so the widget
   *  starts from a clean mount instead of re-rendering its failed state. */
  private restart = () => { this.setState(s => ({failed:false, resetKey: s.resetKey + 1})); };
  private dismiss = () => { this.setState({dismissed:true}); };

  render() {
    if (this.state.dismissed) return null;
    if (this.state.failed) {
      const exhausted = this.state.failures >= MAX_RESTART_FAILURES;
      return <div role="alert" className="fixed bottom-3 right-3 z-50 max-w-[calc(100vw-24px)] rounded-lg border border-border bg-card p-4 text-foreground shadow-lg"><p className="text-sm">{i18n.t(exhausted ? 'panel.errorStillBody' : 'panel.errorRestartBody')}</p>{exhausted
        ? <Button size="sm" className="mt-3" onClick={this.dismiss}><X className="mr-2 h-4 w-4"/>{i18n.t('panel.errorDismissButton')}</Button>
        : <Button size="sm" className="mt-3" onClick={this.restart}><RefreshCw className="mr-2 h-4 w-4"/>{i18n.t('panel.errorRestartButton')}</Button>}</div>;
    }
    return <Fragment key={this.state.resetKey}>{this.props.children}</Fragment>;
  }
}
