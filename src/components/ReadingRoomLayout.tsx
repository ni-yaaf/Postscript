import React from 'react';
import { Feather, Flame, LogIn, LogOut, Sun } from 'lucide-react';
import { useFirebase } from '../contexts/FirebaseContext';
import { formatAuthError } from '../firebase';
import type { AppRoute } from '../hooks/useRouter';
import type { PaperStyleOption } from '../types/letter';

interface ReadingRoomLayoutProps {
  showBackToCollection: boolean;
  hideComposeButton?: boolean;
  paperStyle?: PaperStyleOption;
  onTogglePaperStyle?: () => void;
  onNavigate: (route: AppRoute) => void;
  onToast?: (text: string, tone?: 'neutral' | 'success' | 'error') => void;
  children: React.ReactNode;
}

export const ReadingRoomLayout: React.FC<ReadingRoomLayoutProps> = ({
  showBackToCollection,
  hideComposeButton = false,
  paperStyle = 'cream',
  onTogglePaperStyle,
  onNavigate,
  onToast,
  children,
}) => {
  const { user, signingIn, signInWithGoogle, signOut } = useFirebase();

  const handleAuthAction = async () => {
    if (user) {
      await signOut();
      onToast?.('Signed out.', 'neutral');
      return;
    }
    try {
      await signInWithGoogle();
      onToast?.('Signed in. Live letters synced.', 'success');
    } catch (err) {
      const friendly = formatAuthError(err);
      if (friendly) {
        onToast?.(friendly, 'error');
      }
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-[var(--ps-bg)] text-[var(--ps-text)]">
      {/* Three-zone Reading Room Header */}
      <header className="border-b border-[var(--ps-border-subtle)] bg-[var(--ps-bg)]">
        <div className="mx-auto flex max-w-4xl items-center justify-between gap-6 px-5 py-4 sm:px-8">
          <button
            type="button"
            onClick={() => onNavigate({ name: 'reading-room' })}
            className="font-serif-editorial text-2xl font-semibold tracking-wide text-[var(--ps-text)] transition-colors hover:text-[var(--ps-accent)] focus-visible:outline-2 focus-visible:outline-[var(--ps-accent)] whitespace-nowrap shrink-0"
          >
            Postscript
          </button>

          <nav
            aria-label="Reading Room navigation"
            className="flex items-center gap-4 sm:gap-6 shrink-0"
          >
            {showBackToCollection && (
              <button
                type="button"
                onClick={() => onNavigate({ name: 'reading-room' })}
                className="text-sm text-[var(--ps-text-secondary)] transition-colors hover:text-[var(--ps-accent)] hover:underline underline-offset-4 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[var(--ps-accent)]"
              >
                All letters
              </button>
            )}

            <button
              type="button"
              onClick={handleAuthAction}
              disabled={signingIn}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-[var(--ps-border)] px-3 py-1.5 text-xs font-medium text-[var(--ps-text-secondary)] transition-colors hover:bg-[var(--ps-surface)] hover:text-[var(--ps-text)] whitespace-nowrap shrink-0 disabled:opacity-50"
              title={
                user
                  ? `Signed in as ${user.displayName || user.email || 'Google user'}`
                  : 'Sign in with Google'
              }
            >
              {user ? (
                <>
                  <LogOut className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">Sign out</span>
                </>
              ) : (
                <>
                  <LogIn className="h-3.5 w-3.5" />
                  <span>{signingIn ? 'Signing in…' : 'Sign in'}</span>
                </>
              )}
            </button>

            {!hideComposeButton && (
              <button
                type="button"
                onClick={() => onNavigate({ name: 'compose' })}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-[var(--ps-accent)] px-4 py-2 text-xs font-medium text-[#14110F] transition-colors hover:bg-[var(--ps-accent-hover)] whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--ps-accent)]"
              >
                <Feather className="h-3.5 w-3.5" />
                <span>Write a Letter</span>
              </button>
            )}
          </nav>
        </div>
      </header>

      <main className="flex-1">{children}</main>

      <footer className="border-t border-[var(--ps-border-subtle)] py-8">
        <div className="mx-auto flex max-w-4xl flex-wrap items-center justify-between gap-4 px-5 text-xs text-[var(--ps-text-muted)] sm:px-8">
          <span className="font-serif-editorial italic text-sm text-[var(--ps-text-secondary)]">
            Postscript · Unc &amp; Neonate
          </span>

          <div className="flex flex-wrap items-center gap-4">
            {onTogglePaperStyle && (
              <button
                type="button"
                onClick={onTogglePaperStyle}
                className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-[var(--ps-border)] px-3 py-1 text-xs text-[var(--ps-text-secondary)] transition-colors hover:border-[var(--ps-accent)] hover:text-[var(--ps-text)] whitespace-nowrap shrink-0"
                title={
                  paperStyle === 'dark'
                    ? 'Switch back to warm cream paper'
                    : 'Switch to low-glare candlelight paper for night reading'
                }
              >
                {paperStyle === 'dark' ? (
                  <>
                    <Sun className="h-3.5 w-3.5 text-[var(--ps-accent)]" />
                    <span>Cream paper</span>
                  </>
                ) : (
                  <>
                    <Flame className="h-3.5 w-3.5 text-[var(--ps-accent)]" />
                    <span>Candlelight paper</span>
                  </>
                )}
              </button>
            )}

            <button
              type="button"
              onClick={() => onNavigate({ name: 'settings' })}
              className="text-[var(--ps-text-muted)] transition-colors hover:text-[var(--ps-text-secondary)] whitespace-nowrap shrink-0"
            >
              Settings
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
};
