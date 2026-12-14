import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  LogIn,
  LogOut,
  Moon,
  Plus,
  ShieldCheck,
  Sun,
  X,
} from 'lucide-react';
import { useFirebase } from '../contexts/FirebaseContext';
import { ADMIN_EMAIL, formatAuthError, PARTNER_EMAIL } from '../firebase';
import type { AppRoute } from '../hooks/useRouter';
import type {
  AppSettings,
  EditorFontOption,
  FontSizeOption,
  PaperStyleOption,
} from '../types/letter';
import { loadAccessConfig, saveAccessConfig } from '../utils/cloudLetters';

interface SettingsPageProps {
  settings: AppSettings;
  onUpdateSettings: (next: AppSettings) => void;
  onNavigate: (route: AppRoute) => void;
  onToast: (text: string, tone?: 'neutral' | 'success' | 'error') => void;
}

export const SettingsPage: React.FC<SettingsPageProps> = ({
  settings,
  onUpdateSettings,
  onNavigate,
  onToast,
}) => {
  const { user, isAdmin, signingIn, signInWithGoogle, signOut } = useFirebase();

  const [allowedEmails, setAllowedEmails] = useState<string[]>([]);
  const [newAllowedEmail, setNewAllowedEmail] = useState('');
  const [savingAccess, setSavingAccess] = useState(false);

  useEffect(() => {
    if (!isAdmin) return;
    let cancelled = false;
    loadAccessConfig()
      .then((cfg) => {
        if (cancelled || !cfg) return;
        setAllowedEmails(
          Array.isArray(cfg.allowedEmails) ? cfg.allowedEmails : []
        );
      })
      .catch(() => {
        // Admin config optional before first save
      });
    return () => {
      cancelled = true;
    };
  }, [isAdmin]);

  const handleSaveAccess = async (nextEmails: string[]) => {
    if (!user || !isAdmin) return;
    setSavingAccess(true);
    try {
      await saveAccessConfig(true, nextEmails, user.uid);
      onToast('Approved Gmail list updated.', 'success');
    } catch {
      onToast('Could not save approved Gmail list.', 'error');
    } finally {
      setSavingAccess(false);
    }
  };

  const handleAddAllowedEmail = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = newAllowedEmail.trim().toLowerCase();
    if (!cleaned || !cleaned.includes('@')) {
      onToast('Please enter a valid Google email address.', 'error');
      return;
    }
    if (allowedEmails.includes(cleaned)) {
      onToast('That email is already on the list.', 'neutral');
      return;
    }
    if (allowedEmails.length >= 10) {
      onToast('You can add up to 10 approved emails.', 'error');
      return;
    }
    const next = [...allowedEmails, cleaned];
    setAllowedEmails(next);
    setNewAllowedEmail('');
    await handleSaveAccess(next);
  };

  const handleRemoveAllowedEmail = async (email: string) => {
    const next = allowedEmails.filter((e) => e !== email);
    setAllowedEmails(next);
    await handleSaveAccess(next);
  };

  return (
    <div className="mx-auto max-w-4xl px-5 py-10 sm:px-8 sm:py-12">
      <div className="mb-6">
        <button
          type="button"
          onClick={() => onNavigate({ name: 'reading-room' })}
          className="inline-flex items-center gap-1.5 text-sm text-[var(--ps-text-secondary)] transition-colors hover:text-[var(--ps-accent)]"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>Back to Reading Room</span>
        </button>
      </div>

      <div className="border-b border-[var(--ps-border)] pb-6">
        <p className="font-handwritten text-2xl text-[var(--ps-accent)]">
          Unc &amp; {settings.recipientLabel || 'Neonate'}
        </p>
        <h1 className="mt-1 font-serif-editorial text-4xl font-medium text-[var(--ps-text)]">
          Settings
        </h1>
      </div>

      <div className="mt-8 space-y-8">
        {/* Account & Private Access */}
        <section className="rounded-xl border border-[var(--ps-border)] bg-[var(--ps-surface)] p-6">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <h2 className="font-serif-editorial text-2xl font-medium text-[var(--ps-text)]">
                Private Cloud Access
              </h2>
              <p className="mt-1 text-xs text-[var(--ps-text-muted)]">
                Unlocked with the shared room password—both Unc and{' '}
                {settings.recipientLabel || 'Neonate'} can read, draft, and
                publish letters with no sign-up required.
              </p>
            </div>

            {user && !user.isAnonymous ? (
              <div className="flex items-center gap-3">
                <span className="text-xs text-[var(--ps-text-secondary)]">
                  {user.email || user.displayName}
                </span>
                <button
                  type="button"
                  onClick={() => signOut()}
                  className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-[var(--ps-border)] px-3 py-1.5 text-xs font-medium text-[var(--ps-text)] hover:bg-[var(--ps-bg-secondary)] whitespace-nowrap shrink-0"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  <span>Sign out</span>
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={async () => {
                  try {
                    await signInWithGoogle();
                    onToast('Signed in with Google.', 'success');
                  } catch (err) {
                    const friendly = formatAuthError(err);
                    if (friendly) onToast(friendly, 'error');
                  }
                }}
                disabled={signingIn}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-[var(--ps-border)] px-3.5 py-1.5 text-xs font-medium text-[var(--ps-text-secondary)] hover:bg-[var(--ps-bg-secondary)] hover:text-[var(--ps-text)] whitespace-nowrap shrink-0 disabled:opacity-50"
              >
                <LogIn className="h-3.5 w-3.5 text-[var(--ps-accent)]" />
                <span>
                  {signingIn ? 'Signing in…' : 'Owner Sign-In (Google)'}
                </span>
              </button>
            )}
          </div>

          {isAdmin && (
            <div className="mt-6 border-t border-[var(--ps-border-subtle)] pt-5">
              <div className="flex items-start gap-2.5">
                <ShieldCheck className="mt-0.5 h-4 w-4 text-[var(--ps-accent)] shrink-0" />
                <div>
                  <p className="text-sm font-medium text-[var(--ps-text)]">
                    Private correspondence lock (enforced)
                  </p>
                  <p className="text-xs text-[var(--ps-text-muted)]">
                    Accessible via the shared room password (no sign-up needed
                    for {settings.recipientLabel || 'Neonate'}) and verified
                    owner account <strong>{ADMIN_EMAIL}</strong>.
                  </p>
                </div>
              </div>

              <div className="mt-4 flex flex-wrap gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-md border border-[var(--ps-border)] bg-[var(--ps-bg-secondary)] px-2.5 py-1 text-xs text-[var(--ps-accent)]">
                  <span>{ADMIN_EMAIL} (Unc)</span>
                </span>
                <span className="inline-flex items-center gap-1.5 rounded-md border border-[var(--ps-border)] bg-[var(--ps-bg-secondary)] px-2.5 py-1 text-xs text-[var(--ps-accent)]">
                  <span>{PARTNER_EMAIL} (Neonate)</span>
                </span>
                {allowedEmails
                  .filter(
                    (email) =>
                      email.toLowerCase() !== ADMIN_EMAIL &&
                      email.toLowerCase() !== PARTNER_EMAIL
                  )
                  .map((email) => (
                    <span
                      key={email}
                      className="inline-flex items-center gap-1.5 rounded-md border border-[var(--ps-border)] bg-[var(--ps-bg-secondary)] px-2.5 py-1 text-xs text-[var(--ps-text)]"
                    >
                      <span>{email}</span>
                      <button
                        type="button"
                        onClick={() => handleRemoveAllowedEmail(email)}
                        aria-label={`Remove ${email}`}
                        className="text-[var(--ps-text-muted)] hover:text-[var(--ps-danger)]"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </span>
                  ))}
              </div>

              <form onSubmit={handleAddAllowedEmail} className="mt-3 flex flex-wrap gap-2">
                <input
                  type="email"
                  value={newAllowedEmail}
                  onChange={(e) => setNewAllowedEmail(e.target.value)}
                  placeholder="Optional backup Google email…"
                  className="min-h-[38px] flex-1 min-w-[200px] max-w-xs rounded-lg border border-[var(--ps-border)] bg-[var(--ps-bg)] px-3 text-sm text-[var(--ps-text)] focus:border-[var(--ps-accent)] focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={savingAccess}
                  className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-[var(--ps-border)] px-3.5 text-xs font-medium text-[var(--ps-text)] hover:bg-[var(--ps-bg-secondary)] whitespace-nowrap shrink-0 disabled:opacity-50"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>Add Backup Email</span>
                </button>
              </form>
            </div>
          )}
        </section>

        {/* Stationery & Typography */}
        <section className="rounded-xl border border-[var(--ps-border)] bg-[var(--ps-surface)] p-6">
          <h2 className="font-serif-editorial text-2xl font-medium text-[var(--ps-text)]">
            Stationery &amp; Reading Comfort
          </h2>
          <div className="mt-5 space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <p className="text-sm font-medium text-[var(--ps-text)]">
                  Desk atmosphere
                </p>
                <p className="text-xs text-[var(--ps-text-muted)]">
                  Dark espresso desk is the default atmosphere.
                </p>
              </div>
              <div className="inline-flex rounded-lg bg-[var(--ps-bg-secondary)] p-1">
                <button
                  type="button"
                  onClick={() =>
                    onUpdateSettings({ ...settings, theme: 'dark' })
                  }
                  className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    settings.theme === 'dark'
                      ? 'bg-[var(--ps-surface)] text-[var(--ps-accent)] shadow-sm'
                      : 'text-[var(--ps-text-secondary)]'
                  }`}
                >
                  <Moon className="h-3.5 w-3.5" />
                  <span>Dark Desk</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    onUpdateSettings({ ...settings, theme: 'light' })
                  }
                  className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    settings.theme === 'light'
                      ? 'bg-[var(--ps-surface)] text-[var(--ps-accent)] shadow-sm'
                      : 'text-[var(--ps-text-secondary)]'
                  }`}
                >
                  <Sun className="h-3.5 w-3.5" />
                  <span>Daylight</span>
                </button>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-4 border-t border-[var(--ps-border-subtle)] pt-5">
              <div>
                <p className="text-sm font-medium text-[var(--ps-text)]">
                  Letter paper surface
                </p>
                <p className="text-xs text-[var(--ps-text-muted)]">
                  Choose warm cream parchment or low-glare dark candlelight paper.
                </p>
              </div>
              <div className="inline-flex rounded-lg bg-[var(--ps-bg-secondary)] p-1">
                {(
                  [
                    { id: 'cream', label: 'Cream Parchment' },
                    { id: 'dark', label: 'Dark Candlelight' },
                  ] as Array<{ id: PaperStyleOption; label: string }>
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() =>
                      onUpdateSettings({ ...settings, paperStyle: opt.id })
                    }
                    className={`min-h-[36px] rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                      settings.paperStyle === opt.id
                        ? 'bg-[var(--ps-surface)] text-[var(--ps-accent)] shadow-sm'
                        : 'text-[var(--ps-text-secondary)]'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-4 border-t border-[var(--ps-border-subtle)] pt-5">
              <div>
                <p className="text-sm font-medium text-[var(--ps-text)]">
                  Reading &amp; writing font size
                </p>
                <p className="text-xs text-[var(--ps-text-muted)]">
                  Adjust text size for comfortable long-form reading and writing.
                </p>
              </div>
              <div className="inline-flex rounded-lg bg-[var(--ps-bg-secondary)] p-1">
                {(['small', 'medium', 'large'] as FontSizeOption[]).map(
                  (size) => (
                    <button
                      key={size}
                      type="button"
                      onClick={() =>
                        onUpdateSettings({ ...settings, fontSize: size })
                      }
                      className={`min-h-[36px] rounded-md px-3 py-1.5 text-xs font-medium capitalize transition-colors whitespace-nowrap shrink-0 ${
                        settings.fontSize === size
                          ? 'bg-[var(--ps-surface)] text-[var(--ps-accent)] shadow-sm'
                          : 'text-[var(--ps-text-secondary)]'
                      }`}
                    >
                      {size}
                    </button>
                  )
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-4 border-t border-[var(--ps-border-subtle)] pt-5">
              <div>
                <p className="text-sm font-medium text-[var(--ps-text)]">
                  Composer typeface
                </p>
                <p className="text-xs text-[var(--ps-text-muted)]">
                  Choose the voice of the page while writing a letter.
                </p>
              </div>
              <div className="inline-flex rounded-lg bg-[var(--ps-bg-secondary)] p-1">
                {(
                  [
                    { id: 'serif', label: 'Editorial Serif' },
                    { id: 'sans', label: 'Clean Sans' },
                    { id: 'mono', label: 'Typewriter Mono' },
                  ] as Array<{ id: EditorFontOption; label: string }>
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() =>
                      onUpdateSettings({ ...settings, editorFont: opt.id })
                    }
                    className={`min-h-[36px] rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                      settings.editorFont === opt.id
                        ? 'bg-[var(--ps-surface)] text-[var(--ps-accent)] shadow-sm'
                        : 'text-[var(--ps-text-secondary)]'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-4 border-t border-[var(--ps-border-subtle)] pt-5">
              <div>
                <p className="text-sm font-medium text-[var(--ps-text)]">
                  Opening drop caps
                </p>
                <p className="text-xs text-[var(--ps-text-muted)]">
                  Display an antique brass initial letter at the start of each letter.
                </p>
              </div>
              <input
                type="checkbox"
                checked={settings.showDropCaps}
                onChange={(e) =>
                  onUpdateSettings({
                    ...settings,
                    showDropCaps: e.target.checked,
                  })
                }
                aria-label="Enable opening drop caps"
                className="h-4 w-4 accent-[var(--ps-accent)]"
              />
            </div>
          </div>
        </section>

        {/* Correspondence Labels & Share Link */}
        <section className="rounded-xl border border-[var(--ps-border)] bg-[var(--ps-surface)] p-6">
          <h2 className="font-serif-editorial text-2xl font-medium text-[var(--ps-text)]">
            Correspondence Labels &amp; Share Link
          </h2>
          <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs text-[var(--ps-text-muted)]">
                Partner Name / Salutation
              </label>
              <input
                type="text"
                value={settings.recipientLabel}
                onChange={(e) =>
                  onUpdateSettings({
                    ...settings,
                    recipientLabel: e.target.value,
                  })
                }
                placeholder="Neonate"
                className="mt-1.5 w-full rounded-lg border border-[var(--ps-border)] bg-[var(--ps-bg)] px-3 py-2 text-sm text-[var(--ps-text)] focus:border-[var(--ps-accent)] focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs text-[var(--ps-text-muted)]">
                Public GitHub Pages URL (optional)
              </label>
              <input
                type="url"
                value={settings.siteBaseUrl}
                onChange={(e) =>
                  onUpdateSettings({
                    ...settings,
                    siteBaseUrl: e.target.value,
                  })
                }
                placeholder="https://username.github.io/postscript"
                className="mt-1.5 w-full rounded-lg border border-[var(--ps-border)] bg-[var(--ps-bg)] px-3 py-2 text-sm text-[var(--ps-text)] focus:border-[var(--ps-accent)] focus:outline-none"
              />
            </div>
          </div>
        </section>

        {/* About */}
        <section className="rounded-xl border border-[var(--ps-border)] bg-[var(--ps-bg-secondary)] p-6">
          <h2 className="font-serif-editorial text-2xl font-medium text-[var(--ps-text)]">
            About Postscript
          </h2>
          <p className="mt-2 font-serif-editorial italic text-lg text-[var(--ps-text-secondary)]">
            “Some words deserve their own page.”
          </p>
          <p className="mt-2 text-sm leading-relaxed text-[var(--ps-text-secondary)]">
            Postscript is a private two-way correspondence journal for Unc and
            Neonate—so both of you can write, seal, and share pages back and
            forth effortlessly.
          </p>
        </section>
      </div>
    </div>
  );
};
