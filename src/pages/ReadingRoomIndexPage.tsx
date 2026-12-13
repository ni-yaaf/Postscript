import React, { useEffect, useMemo, useState } from 'react';
import {
  CloudUpload,
  Edit3,
  Feather,
  LogIn,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import { useFirebase } from '../contexts/FirebaseContext';
import { formatAuthError } from '../firebase';
import type { AppRoute } from '../hooks/useRouter';
import type { Letter, PublicLetter } from '../types/letter';
import { ConfirmModal } from '../components/ConfirmModal';
import {
  BotanicalSprig,
  NotebookDivider,
  PostmarkStamp,
} from '../components/Ornament';
import {
  deleteCloudLetter,
  importArchiveLettersToCloud,
  loadAccessConfig,
  saveAccessConfig,
} from '../utils/cloudLetters';
import { letterToPublicLetter } from '../utils/publishing';
import { getReadSlugs } from '../utils/readState';
import { formatReadableDate } from '../utils/text';

interface ReadingRoomIndexPageProps {
  publicLetters: PublicLetter[];
  localLetters: Letter[];
  isAuthorPreview: boolean;
  recipientLabel?: string;
  onNavigate: (route: AppRoute) => void;
  onToast?: (text: string, tone?: 'neutral' | 'success' | 'error') => void;
}

type DirectionFilter = 'all' | 'to-neonate' | 'from-neonate';

export const ReadingRoomIndexPage: React.FC<ReadingRoomIndexPageProps> = ({
  publicLetters,
  localLetters,
  isAuthorPreview,
  recipientLabel = 'Neonate',
  onNavigate,
  onToast,
}) => {
  const {
    user,
    isAdmin,
    cloudLetters,
    myCloudDrafts,
    cloudLoading,
    signingIn,
    signInWithGoogle,
  } = useFirebase();

  const [previewScope, setPreviewScope] = useState<'live' | 'staged'>(
    isAuthorPreview &&
      publicLetters.length === 0 &&
      cloudLetters.length === 0
      ? 'staged'
      : 'live'
  );
  const [directionFilter, setDirectionFilter] =
    useState<DirectionFilter>('all');
  const [allowedEmails, setAllowedEmails] = useState<string[]>([]);
  const [accessLoaded, setAccessLoaded] = useState(false);
  const [partnerEmailInput, setPartnerEmailInput] = useState('');
  const [savingAccess, setSavingAccess] = useState(false);
  const [migratingArchive, setMigratingArchive] = useState(false);
  const [deleteDraftTarget, setDeleteDraftTarget] =
    useState<PublicLetter | null>(null);
  const [deletingDraft, setDeletingDraft] = useState(false);

  const readSlugs = useMemo(() => getReadSlugs(), []);

  useEffect(() => {
    let active = true;
    if (!isAdmin) {
      setAccessLoaded(false);
      setAllowedEmails([]);
      return;
    }
    loadAccessConfig()
      .then((cfg) => {
        if (!active) return;
        setAllowedEmails(cfg?.allowedEmails || []);
        setAccessLoaded(true);
      })
      .catch(() => {
        if (active) setAccessLoaded(true);
      });
    return () => {
      active = false;
    };
  }, [isAdmin, user?.uid]);

  const handleQuickAllowGmail = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user?.uid) return;
    const cleaned = partnerEmailInput.trim().toLowerCase();
    if (!cleaned || !cleaned.includes('@')) {
      onToast?.('Enter a valid Gmail address.', 'error');
      return;
    }
    setSavingAccess(true);
    try {
      const next = Array.from(new Set([...allowedEmails, cleaned]));
      await saveAccessConfig(true, next, user.uid);
      setAllowedEmails(next);
      setPartnerEmailInput('');
      onToast?.(`Allowed ${cleaned} for private correspondence.`, 'success');
    } catch (err) {
      onToast?.(
        err instanceof Error ? err.message : 'Could not save Gmail access.',
        'error'
      );
    } finally {
      setSavingAccess(false);
    }
  };

  const cloudSlugs = useMemo(
    () => new Set(cloudLetters.map((c) => c.slug)),
    [cloudLetters]
  );

  const unmigratedArchiveLetters = useMemo(
    () => publicLetters.filter((item) => !cloudSlugs.has(item.slug)),
    [publicLetters, cloudSlugs]
  );

  const handleMigrateArchive = async () => {
    if (!user || !isAdmin || unmigratedArchiveLetters.length === 0) return;
    setMigratingArchive(true);
    try {
      const count = await importArchiveLettersToCloud(
        unmigratedArchiveLetters,
        cloudSlugs,
        user
      );
      onToast?.(
        `Moved ${count} archive letter${count === 1 ? '' : 's'} into private cloud storage.`,
        'success'
      );
    } catch (err) {
      onToast?.(
        err instanceof Error ? err.message : 'Could not move archive letters.',
        'error'
      );
    } finally {
      setMigratingArchive(false);
    }
  };

  const handleConfirmDeleteDraft = async () => {
    if (!deleteDraftTarget?.id) return;
    setDeletingDraft(true);
    try {
      await deleteCloudLetter(deleteDraftTarget.id);
      setDeleteDraftTarget(null);
      onToast?.('Draft deleted.', 'neutral');
    } catch {
      onToast?.('Could not delete draft right now.', 'error');
    } finally {
      setDeletingDraft(false);
    }
  };

  const mergedLiveLetters = useMemo(() => {
    const bySlug = new Map<string, PublicLetter>();
    for (const staticItem of publicLetters) {
      bySlug.set(staticItem.slug, {
        ...staticItem,
        direction: staticItem.direction || 'to-neonate',
        recipientLabel: staticItem.recipientLabel || recipientLabel,
        source: 'static',
      });
    }
    for (const cloudItem of cloudLetters) {
      bySlug.set(cloudItem.slug, cloudItem);
    }
    return Array.from(bySlug.values()).sort(
      (a, b) =>
        new Date(b.publishedAt).getTime() - new Date(a.publishedAt).getTime()
    );
  }, [publicLetters, cloudLetters, recipientLabel]);

  const baseLetters: PublicLetter[] = useMemo(() => {
    if (isAuthorPreview && previewScope === 'staged') {
      return localLetters
        .filter((l) => l.status !== 'unpublished')
        .map((l) => ({
          ...letterToPublicLetter(l),
          direction: 'to-neonate' as const,
          recipientLabel,
        }))
        .sort(
          (a, b) =>
            new Date(b.publishedAt).getTime() -
            new Date(a.publishedAt).getTime()
        );
    }
    return mergedLiveLetters;
  }, [
    isAuthorPreview,
    previewScope,
    localLetters,
    mergedLiveLetters,
    recipientLabel,
  ]);

  const displayedLetters = useMemo(() => {
    if (directionFilter === 'all') return baseLetters;
    return baseLetters.filter(
      (item) => (item.direction || 'to-neonate') === directionFilter
    );
  }, [baseLetters, directionFilter]);

  const hasRepliesFromNeonate = baseLetters.some(
    (l) => l.direction === 'from-neonate'
  );

  const handleSignIn = async () => {
    try {
      await signInWithGoogle();
      onToast?.('Signed in. Cloud letters synced.', 'success');
    } catch (err) {
      const friendly = formatAuthError(err);
      if (friendly) {
        onToast?.(friendly, 'error');
      }
    }
  };

  return (
    <div className="mx-auto max-w-3xl px-5 py-12 sm:px-8 sm:py-16">
      <header className="text-center">
        <p className="font-handwritten text-2xl text-[var(--ps-accent)]">
          For {recipientLabel} &amp; You,
        </p>
        <h1 className="mt-1 font-serif-editorial text-4xl font-medium tracking-tight text-[var(--ps-text)] sm:text-5xl [text-wrap:balance]">
          A place for words.
        </h1>
        <p className="mx-auto mt-3 max-w-lg font-serif-editorial italic text-xl leading-relaxed text-[var(--ps-text-secondary)]">
          Some thoughts are too long for a comment. Some words deserve their
          own page.
        </p>

        <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
          <button
            type="button"
            onClick={() => onNavigate({ name: 'compose' })}
            className="inline-flex min-h-[42px] items-center gap-2 rounded-lg bg-[var(--ps-accent)] px-5 py-2 text-sm font-medium text-[#14110F] transition-colors hover:bg-[var(--ps-accent-hover)] whitespace-nowrap shrink-0"
          >
            <Feather className="h-4 w-4" />
            <span>Write &amp; Publish a Letter</span>
          </button>
        </div>
      </header>

      <NotebookDivider variant="botanical" className="my-10" />

      {!user && (
        <div className="mb-8 flex flex-wrap items-center justify-between gap-4 rounded-xl border border-[var(--ps-border)] bg-[var(--ps-bg-secondary)] px-5 py-4">
          <div className="min-w-0">
            <p className="text-sm font-medium text-[var(--ps-text)]">
              Private correspondence · Sign in with your approved Gmail
            </p>
            <p className="mt-0.5 text-xs text-[var(--ps-text-secondary)]">
              Sign in once to read newly synced letters, save cloud drafts, or
              publish in one click.
            </p>
          </div>
          <button
            type="button"
            onClick={handleSignIn}
            disabled={signingIn}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-[var(--ps-border)] bg-[var(--ps-surface)] px-4 py-1.5 text-xs font-medium text-[var(--ps-text)] transition-colors hover:border-[var(--ps-accent)] whitespace-nowrap shrink-0 disabled:opacity-50"
          >
            <LogIn className="h-3.5 w-3.5 text-[var(--ps-accent)]" />
            <span>{signingIn ? 'Signing in…' : 'Sign in with Google'}</span>
          </button>
        </div>
      )}

      {isAdmin && accessLoaded && allowedEmails.length === 0 && (
        <div className="mb-8 rounded-xl border border-[var(--ps-accent)]/40 bg-[var(--ps-bg-secondary)] px-5 py-4">
          <div className="flex items-start gap-2.5">
            <ShieldCheck className="mt-0.5 h-4 w-4 text-[var(--ps-accent)] shrink-0" />
            <div className="min-w-0 flex-1">
              <p className="text-sm font-medium text-[var(--ps-text)]">
                Add her Gmail address to unlock two-way cloud letters
              </p>
              <p className="mt-0.5 text-xs text-[var(--ps-text-secondary)]">
                Cloud letters are currently locked to your account ({user?.email}
                ). Add her Gmail below so she is the only other person who can
                read and publish letters.
              </p>
              <form
                onSubmit={handleQuickAllowGmail}
                className="mt-3 flex flex-wrap items-center gap-2"
              >
                <input
                  type="email"
                  value={partnerEmailInput}
                  onChange={(e) => setPartnerEmailInput(e.target.value)}
                  placeholder="her.email@gmail.com"
                  className="min-h-[38px] flex-1 min-w-[200px] max-w-xs rounded-lg border border-[var(--ps-border)] bg-[var(--ps-bg)] px-3 text-sm text-[var(--ps-text)] focus:border-[var(--ps-accent)] focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={savingAccess}
                  className="inline-flex min-h-[38px] items-center rounded-lg bg-[var(--ps-accent)] px-4 py-1.5 text-xs font-medium text-[#14110F] hover:bg-[var(--ps-accent-hover)] disabled:opacity-50"
                >
                  {savingAccess ? 'Saving…' : 'Allow Gmail'}
                </button>
              </form>
            </div>
          </div>
        </div>
      )}

      {isAdmin && unmigratedArchiveLetters.length > 0 && (
        <div className="mb-8 flex flex-wrap items-center justify-between gap-4 rounded-xl border border-[var(--ps-border)] bg-[var(--ps-bg-secondary)] px-5 py-4">
          <div className="min-w-0">
            <p className="text-sm font-medium text-[var(--ps-text)]">
              Move {unmigratedArchiveLetters.length} earlier static letter
              {unmigratedArchiveLetters.length === 1 ? '' : 's'} into private
              Cloud
            </p>
            <p className="mt-0.5 text-xs text-[var(--ps-text-secondary)]">
              Copy them into Firestore under your Gmail lock so you can delete{' '}
              <code>public/data/letters.json</code> from your public repo.
            </p>
          </div>
          <button
            type="button"
            onClick={handleMigrateArchive}
            disabled={migratingArchive}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-[var(--ps-accent)] px-4 py-1.5 text-xs font-medium text-[#14110F] hover:bg-[var(--ps-accent-hover)] whitespace-nowrap shrink-0 disabled:opacity-50"
          >
            <CloudUpload className="h-3.5 w-3.5" />
            <span>
              {migratingArchive ? 'Moving…' : 'Move to Cloud'}
            </span>
          </button>
        </div>
      )}

      {isAdmin && accessLoaded && allowedEmails.length > 0 && (
        <p className="mb-6 text-center text-xs text-[var(--ps-text-muted)]">
          Shared privately with {allowedEmails.join(', ')}
          <span aria-hidden="true"> · </span>
          <button
            type="button"
            onClick={() => onNavigate({ name: 'desk-settings' })}
            className="text-[var(--ps-accent)] hover:underline"
          >
            Manage in Settings
          </button>
        </p>
      )}

      {myCloudDrafts.length > 0 && (
        <section className="mb-8 rounded-xl border border-[var(--ps-border)] bg-[var(--ps-bg-secondary)] p-5">
          <h2 className="font-serif-editorial text-xl font-medium text-[var(--ps-text)]">
            Your Private Cloud Drafts
          </h2>
          <p className="mt-0.5 text-xs text-[var(--ps-text-muted)]">
            Visible only to you across devices until you publish.
          </p>
          <div className="mt-4 divide-y divide-[var(--ps-border-subtle)]">
            {myCloudDrafts.map((draft) => (
              <div
                key={draft.id || draft.slug}
                className="flex flex-wrap items-center justify-between gap-3 py-3 first:pt-0 last:pb-0"
              >
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium text-[var(--ps-text)]">
                    {draft.title || 'Untitled Draft'}
                  </p>
                  <p className="text-xs text-[var(--ps-text-muted)]">
                    {draft.status === 'unpublished' ? 'Unpublished' : 'Draft'}
                    <span aria-hidden="true"> · </span>
                    Updated {formatReadableDate(draft.updatedAt)}
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  {draft.id && (
                    <button
                      type="button"
                      onClick={() =>
                        onNavigate({ name: 'compose-edit', cloudId: draft.id! })
                      }
                      className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-[var(--ps-border)] bg-[var(--ps-surface)] px-3 py-1 text-xs font-medium text-[var(--ps-text)] hover:border-[var(--ps-accent)] whitespace-nowrap"
                    >
                      <Edit3 className="h-3.5 w-3.5" />
                      <span>Resume</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setDeleteDraftTarget(draft)}
                    aria-label={`Delete draft ${draft.title}`}
                    className="inline-flex min-h-[34px] items-center justify-center rounded-lg border border-[var(--ps-border)] px-2.5 py-1 text-xs text-[var(--ps-text-muted)] hover:text-[var(--ps-danger)]"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {isAuthorPreview && (
        <div className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[var(--ps-border)] bg-[var(--ps-bg-secondary)] px-4 py-3 text-xs">
          <span className="text-[var(--ps-text-secondary)]">
            Preview source:
          </span>
          <div className="inline-flex rounded-md bg-[var(--ps-bg)] p-1">
            <button
              type="button"
              onClick={() => setPreviewScope('live')}
              className={`rounded px-3 py-1 font-medium transition-colors ${
                previewScope === 'live'
                  ? 'bg-[var(--ps-surface)] text-[var(--ps-accent)]'
                  : 'text-[var(--ps-text-muted)] hover:text-[var(--ps-text)]'
              }`}
            >
              Live Reading Room ({mergedLiveLetters.length})
            </button>
            <button
              type="button"
              onClick={() => setPreviewScope('staged')}
              className={`rounded px-3 py-1 font-medium transition-colors ${
                previewScope === 'staged'
                  ? 'bg-[var(--ps-surface)] text-[var(--ps-accent)]'
                  : 'text-[var(--ps-text-muted)] hover:text-[var(--ps-text)]'
              }`}
            >
              Local Notebook (
              {localLetters.filter((l) => l.status !== 'unpublished').length})
            </button>
          </div>
        </div>
      )}

      {hasRepliesFromNeonate && (
        <div className="mb-7 flex items-center justify-between gap-3">
          <div
            className="inline-flex rounded-lg bg-[var(--ps-bg-secondary)] p-1"
            role="tablist"
            aria-label="Filter correspondence"
          >
            {(
              [
                { id: 'all', label: `All Letters (${baseLetters.length})` },
                { id: 'to-neonate', label: `For ${recipientLabel}` },
                { id: 'from-neonate', label: `From ${recipientLabel}` },
              ] as const
            ).map((tab) => {
              const active = directionFilter === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setDirectionFilter(tab.id)}
                  className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                    active
                      ? 'bg-[var(--ps-surface)] text-[var(--ps-accent)] shadow-sm'
                      : 'text-[var(--ps-text-secondary)] hover:text-[var(--ps-text)]'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {cloudLoading && displayedLetters.length === 0 ? (
        <div className="stationery-sheet rounded-xl p-10 text-center">
          <p className="font-serif-editorial text-xl text-[var(--ps-sheet-ink-2)]">
            Opening the reading room…
          </p>
        </div>
      ) : displayedLetters.length === 0 ? (
        <div className="stationery-sheet rounded-xl p-10 text-center">
          <BotanicalSprig className="mx-auto mb-3 h-12 w-12 text-[var(--ps-olive)] opacity-80" />
          <p className="font-serif-editorial text-2xl text-[var(--ps-sheet-ink)]">
            The reading room is quiet for now.
          </p>
          <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-[var(--ps-sheet-ink-2)]">
            When a letter has been sealed and published, it will rest here—each
            with its own envelope and link.
          </p>
        </div>
      ) : (
        <div className="space-y-6">
          {displayedLetters.map((letter) => {
            const isFromNeonate = letter.direction === 'from-neonate';
            const isUnread = !readSlugs.has(letter.slug);
            const canEditCloud = Boolean(
              letter.source === 'cloud' &&
                letter.id &&
                user?.uid &&
                letter.authorUid === user.uid
            );

            return (
              <article
                key={letter.id || letter.slug}
                className="stationery-sheet rounded-xl px-6 py-7 transition-transform duration-200 hover:-translate-y-0.5 sm:px-10 sm:py-8"
              >
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--ps-sheet-muted)]">
                      <span>
                        {isFromNeonate
                          ? `From ${letter.authorLabel || recipientLabel} · For ${letter.recipientLabel || 'You'}`
                          : `For ${letter.recipientLabel || recipientLabel}`}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{formatReadableDate(letter.publishedAt)}</span>
                      <span aria-hidden="true">·</span>
                      <span>{letter.readingTimeMinutes} min read</span>
                      {isUnread && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="font-medium text-[var(--ps-seal)]">
                            Unread
                          </span>
                        </>
                      )}
                    </div>

                    <h2 className="mt-1.5 font-serif-editorial text-3xl font-medium leading-snug text-[var(--ps-sheet-ink)] [text-wrap:balance]">
                      <button
                        type="button"
                        onClick={() =>
                          onNavigate({ name: 'public-letter', slug: letter.slug })
                        }
                        className="text-left transition-colors hover:text-[var(--ps-sheet-accent)] focus-visible:outline-2 focus-visible:outline-[var(--ps-sheet-accent)]"
                      >
                        {letter.title}
                      </button>
                    </h2>
                  </div>

                  <PostmarkStamp
                    dateText={letter.publishedAt}
                    className="hidden sm:inline-flex shrink-0"
                  />
                </div>

                {letter.redditPost.title && (
                  <p className="mt-1.5 text-xs italic text-[var(--ps-sheet-muted)]">
                    In reply to: {letter.redditPost.title}
                  </p>
                )}

                <p className="mt-3 font-serif-editorial text-lg leading-relaxed text-[var(--ps-sheet-ink-2)]">
                  {letter.excerpt}
                </p>

                <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-[var(--ps-sheet-border)] pt-4">
                  <button
                    type="button"
                    onClick={() =>
                      onNavigate({ name: 'public-letter', slug: letter.slug })
                    }
                    className="text-sm font-medium text-[var(--ps-sheet-accent)] hover:underline focus-visible:outline-2 focus-visible:outline-[var(--ps-sheet-accent)]"
                  >
                    Open envelope →
                  </button>

                  {canEditCloud && letter.id && (
                    <button
                      type="button"
                      onClick={() =>
                        onNavigate({ name: 'compose-edit', cloudId: letter.id! })
                      }
                      className="inline-flex items-center gap-1 text-xs font-medium text-[var(--ps-sheet-muted)] hover:text-[var(--ps-sheet-ink)]"
                    >
                      <Edit3 className="h-3.5 w-3.5" />
                      <span>Edit</span>
                    </button>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}

      <ConfirmModal
        open={Boolean(deleteDraftTarget)}
        title="Delete this cloud draft?"
        description={`"${deleteDraftTarget?.title || 'Untitled Draft'}" will be permanently deleted.`}
        confirmLabel={deletingDraft ? 'Deleting…' : 'Delete Draft'}
        destructive
        onCancel={() => setDeleteDraftTarget(null)}
        onConfirm={handleConfirmDeleteDraft}
      />
    </div>
  );
};
