import React from 'react';
import { signOut } from 'firebase/auth';
import { auth } from '../firebase';
import { WaxSealMark } from './Ornament';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
  isPermissionError: boolean;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = {
      hasError: false,
      message: '',
      isPermissionError: false,
    };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    const raw = error?.message || '';
    const isPerm =
      raw.includes('Missing or insufficient permissions') ||
      raw.includes('PERMISSION_DENIED') ||
      raw.includes('permission-denied');
    return {
      hasError: true,
      message: isPerm
        ? 'This private correspondence is limited to approved Gmail accounts. Ask the owner to add your Gmail in Settings, or sign out and switch accounts.'
        : 'Something unexpected interrupted this page.',
      isPermissionError: isPerm,
    };
  }

  private handleReload = () => {
    this.setState({ hasError: false, message: '', isPermissionError: false });
    window.location.reload();
  };

  private handleSwitchAccount = async () => {
    try {
      await signOut(auth);
    } catch {
      // Ignore sign-out errors
    }
    this.setState({ hasError: false, message: '', isPermissionError: false });
    window.location.reload();
  };

  render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    return (
      <div className="flex min-h-screen items-center justify-center bg-[var(--ps-bg)] px-4 py-12 text-[var(--ps-text)]">
        <div className="envelope-card w-full max-w-md rounded-xl px-8 py-10 text-center">
          <WaxSealMark className="mx-auto mb-4 h-9 w-9 text-[var(--ps-seal)]" />
          <h1 className="font-serif-editorial text-3xl font-medium text-[var(--ps-sheet-ink)]">
            {this.state.isPermissionError
              ? 'Access needs approval'
              : 'Let’s reopen that page'}
          </h1>
          <p className="mt-3 text-sm leading-relaxed text-[var(--ps-sheet-ink-2)]">
            {this.state.message}
          </p>
          <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={this.handleReload}
              className="min-h-[40px] rounded-lg bg-[var(--ps-seal)] px-5 py-2 text-sm font-medium text-[#FAF4E9] hover:opacity-95"
            >
              Try again
            </button>
            {this.state.isPermissionError && (
              <button
                type="button"
                onClick={this.handleSwitchAccount}
                className="min-h-[40px] rounded-lg border border-[var(--ps-sheet-border)] px-4 py-2 text-sm font-medium text-[var(--ps-sheet-ink-2)] hover:text-[var(--ps-sheet-ink)]"
              >
                Sign out &amp; switch account
              </button>
            )}
          </div>
        </div>
      </div>
    );
  }
}
