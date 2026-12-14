import React, { useEffect, useMemo, useState } from 'react';
import { motion } from 'motion/react';
import {
  Edit3,
  LogIn,
  Trash2,
} from 'lucide-react';
import { useFirebase } from '../contexts/FirebaseContext';
import { ADMIN_EMAIL, formatAuthError, PARTNER_EMAIL } from '../firebase';
import type { AppRoute } from '../hooks/useRouter';
import type { PublicLetter } from '../types/letter';
import { ConfirmModal } from '../components/ConfirmModal';
import {
  BotanicalSprig,
  NotebookDivider,
  PostmarkStamp,
} from '../components/Ornament';
import {
  deleteCloudLetter,
  loadAccessConfig,
} from '../utils/cloudLetters';
import { getReadSlugs } from '../utils/readState';
import { formatReadableDate } from '../utils/text';

interface ReadingRoomIndexPageProps {
  recipientLabel?: string;
  onNavigate: (route: AppRoute) => void;
  onToast?: (text: string, tone?: 'neutral' | 'success' | 'error') => void;
}

type DirectionFilter = 'all' | 'to-neonate' | 'from-neonate';

export const ReadingRoomIndexPage: React.FC<ReadingRoomIndexPageProps> = ({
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

  const [directionFilter, setDirectionFilter] =
    useState<DirectionFilter>('all');
  const [extraAllowedEmails, setExtraAllowedEmails] = useState<string[]>([]);
  const [deleteDraftTarget, setDeleteDraftTarget] =
    useState<PublicLetter | null>(null);
  const [deletingDraft, setDeletingDraft] = useState(false);

  const readSlugs = useMemo(() => getReadSlugs(), []);

  useEffect(() => {
    let active = true;
    if (!isAdmin) {
      setExtraAllowedEmails([]);
      return;
    }
    loadAccessConfig()
      .then((cfg) => {
        if (!active) return;
        const extras = (cfg?.allowedEmails || []).filter(
          (email) =>
            email.toLowerCase() !== ADMIN_EMAIL &&
            email.toLowerCase() !== PARTNER_EMAIL
        );
        setExtraAllowedEmails(extras);
      })
      .catch(() => {
        // Optional extra access config
      });
    return () => {
      active = false;
    };
  }, [isAdmin, user?.uid]);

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

  const displayedLetters = useMemo(() => {
    if (directionFilter === 'all') return cloudLetters;
    return cloudLetters.filter(
      (item) => (item.direction || 'to-neonate') === directionFilter
    );
  }, [cloudLetters, directionFilter]);

  const hasRepliesFromNeonate = cloudLetters.some(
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

  const showStandaloneSignInInvitation =
    !user && !cloudLoading && displayedLetters.length === 0;

  const featuredLetter =
    displayedLetters.length > 0 ? displayedLetters[0] : undefined;
  const earlierLetters =
    displayedLetters.length > 1 ? displayedLetters.slice(1) : [];

  const renderReplyLine = (letter: PublicLetter) => {
    if (!letter.redditPost.title) return null;
    return (
      <p className="mt-1.5 text-xs italic opacity-85">
        In reply to: {letter.redditPost.title}
      </p>
    );
  };

  const getParticipants = (letter: PublicLetter) => {
    const isFromNeonate = letter.direction === 'from-neonate';
    const rawAuthor = (letter.authorLabel || '').trim();
    const rawRecipient = (letter.recipientLabel || '').trim();
    const author = isFromNeonate
      ? rawAuthor || recipientLabel
      : !rawAuthor || rawAuthor === 'Postscript'
        ? 'Unc'
        : rawAuthor;
    const recipient = isFromNeonate
      ? !rawRecipient || rawRecipient === 'You'
        ? 'Unc'
        : rawRecipient
      : rawRecipient || recipientLabel;
    return { isFromNeonate, author, recipient };
  };

  return (
    <div className="mx-auto max-w-4xl px-5 py-12 sm:px-8 sm:py-16">
      <header className="text-center">
        <p className="font-handwritten text-2xl text-[var(--ps-accent)]">
          Unc &amp; {recipientLabel},
        </p>
        <h1 className="mt-1 font-serif-editorial text-4xl font-medium tracking-tight text-[var(--ps-text)] sm:text-5xl [text-wrap:balance]">
          A place for words.
        </h1>
        <p className="mx-auto mt-3 max-w-lg font-serif-editorial italic text-xl leading-relaxed text-[var(--ps-text-secondary)]">
          A quiet two-way correspondence—some thoughts deserve their own page.
        </p>
      </header>

      <NotebookDivider variant="botanical" className="my-10" />

      {!user && !showStandaloneSignInInvitation && (
        <div className="mb-8 flex flex-wrap items-center justify-between gap-4 rounded-xl border border-[var(--ps-border)] bg-[var(--ps-bg-secondary)] px-5 py-4">
          <div className="min-w-0">
            <p className="text-sm font-medium text-[var(--ps-text)]">
              Private correspondence · Sign in with your approved Google account
            </p>
            <p className="mt-0.5 text-xs text-[var(--ps-text-secondary)]">
              Sign in once to read newly synced letters, save cloud drafts, or
              write back.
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

      {isAdmin && (
        <p className="mb-6 text-center text-xs text-[var(--ps-text-muted)]">
          Private to {ADMIN_EMAIL} &amp; {PARTNER_EMAIL}
          {extraAllowedEmails.length > 0
            ? ` (+ ${extraAllowedEmails.join(', ')})`
            : ''}
          <span aria-hidden="true"> · </span>
          <button
            type="button"
            onClick={() => onNavigate({ name: 'settings' })}
            className="text-[var(--ps-accent)] hover:underline"
          >
            Settings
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

      {hasRepliesFromNeonate && (
        <div className="mb-7 flex items-center justify-between gap-3">
          <div
            className="inline-flex rounded-lg bg-[var(--ps-bg-secondary)] p-1"
            role="tablist"
            aria-label="Filter correspondence"
          >
            {(
              [
                { id: 'all', label: `All Letters (${cloudLetters.length})` },
                { id: 'to-neonate', label: 'From Unc' },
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
                  className={`relative rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    active
                      ? 'text-[var(--ps-accent)]'
                      : 'text-[var(--ps-text-secondary)] hover:text-[var(--ps-text)]'
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="reading-room-filter-pill"
                      transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
                      className="absolute inset-0 rounded-md bg-[var(--ps-surface)] shadow-sm"
                      aria-hidden="true"
                    />
                  )}
                  <span className="relative z-10">{tab.label}</span>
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
      ) : showStandaloneSignInInvitation ? (
        <div className="envelope-card animate-letter-unfold relative mx-auto max-w-xl overflow-hidden rounded-xl px-7 py-11 text-center sm:px-12 sm:py-12">
          <div
            className="envelope-flap pointer-events-none absolute inset-x-0 top-0 h-16"
            aria-hidden="true"
          />
          <BotanicalSprig className="relative mx-auto mb-3 h-11 w-11 text-[var(--ps-sheet-olive)] opacity-85" />
          <p className="relative font-handwritten text-2xl text-[var(--ps-sheet-accent)]">
            Sealed for Unc &amp; {recipientLabel}
          </p>
          <h2 className="relative mt-1 font-serif-editorial text-3xl font-medium text-[var(--ps-sheet-ink)] [text-wrap:balance]">
            Your shared letters are waiting inside.
          </h2>
          <p className="relative mx-auto mt-2.5 max-w-md text-sm leading-relaxed text-[var(--ps-sheet-ink-2)]">
            Sign in with your approved Google account to open your private
            letters, read replies, and write back.
          </p>
          <div className="relative mt-7 flex justify-center">
            <button
              type="button"
              onClick={handleSignIn}
              disabled={signingIn}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-[var(--ps-seal)] px-6 py-2.5 text-sm font-medium text-[#FAF4E9] transition-opacity hover:opacity-95 whitespace-nowrap shrink-0 disabled:opacity-50"
            >
              <LogIn className="h-4 w-4" />
              <span>
                {signingIn ? 'Signing in…' : 'Sign in with Google'}
              </span>
            </button>
          </div>
        </div>
      ) : !featuredLetter ? (
        <div className="stationery-sheet rounded-xl p-10 text-center">
          <BotanicalSprig className="mx-auto mb-3 h-12 w-12 text-[var(--ps-sheet-olive)] opacity-85" />
          <p className="font-serif-editorial text-2xl text-[var(--ps-sheet-ink)]">
            The reading room is quiet for now.
          </p>
          <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-[var(--ps-sheet-ink-2)]">
            When a letter has been sealed and published, it will rest here—each
            with its own envelope and link.
          </p>
        </div>
      ) : (
        <div className="space-y-10">
          {/* Featured Latest Letter */}
          {(() => {
            const letter = featuredLetter;
            const isUnread = !readSlugs.has(letter.slug);
            const { isFromNeonate, author, recipient } =
              getParticipants(letter);
            const canEditCloud = Boolean(
              letter.source === 'cloud' &&
                letter.id &&
                user?.uid &&
                letter.authorUid === user.uid
            );

            return (
              <motion.article
                key={letter.id || letter.slug}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                whileHover={{ y: -2 }}
                transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
                className={`stationery-sheet ${
                  earlierLetters.length > 0 ? 'stationery-sheet-stacked' : ''
                } rounded-xl px-6 py-8 sm:px-10 sm:py-9`}
              >
                <div className="flex items-start justify-between gap-4">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--ps-sheet-muted)] tabular-nums">
                      <span>
                        {earlierLetters.length > 0
                          ? 'Latest letter'
                          : 'Correspondence'}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span
                        className={`font-medium ${
                          isFromNeonate
                            ? 'text-[var(--ps-sheet-olive)]'
                            : 'text-[var(--ps-sheet-accent)]'
                        }`}
                      >
                        From {author}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>For {recipient}</span>
                      <span aria-hidden="true">·</span>
                      <span>{formatReadableDate(letter.publishedAt)}</span>
                      <span aria-hidden="true">·</span>
                      <span>{letter.readingTimeMinutes} min read</span>
                      {isUnread && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="font-medium text-[var(--ps-sheet-seal)]">
                            Unread
                          </span>
                        </>
                      )}
                    </div>

                    <h2 className="mt-2 font-serif-editorial text-3xl font-medium leading-snug text-[var(--ps-sheet-ink)] sm:text-4xl [text-wrap:balance]">
                      <button
                        type="button"
                        onClick={() =>
                          onNavigate({
                            name: 'public-letter',
                            slug: letter.slug,
                          })
                        }
                        className="text-left transition-colors hover:text-[var(--ps-sheet-accent)] focus-visible:outline-2 focus-visible:outline-[var(--ps-sheet-accent)]"
                      >
                        {letter.title}
                      </button>
                    </h2>

                    {letter.subtitle && (
                      <p className="mt-1.5 font-serif-editorial italic text-xl text-[var(--ps-sheet-ink-2)]">
                        {letter.subtitle}
                      </p>
                    )}
                  </div>

                  <PostmarkStamp
                    dateText={letter.publishedAt}
                    tone={isFromNeonate ? 'neonate' : 'unc'}
                    className="hidden sm:inline-flex shrink-0"
                  />
                </div>

                <div className="text-[var(--ps-sheet-muted)]">
                  {renderReplyLine(letter)}
                </div>

                <p className="mt-4 font-serif-editorial text-xl leading-relaxed text-[var(--ps-sheet-ink-2)]">
                  {letter.excerpt}
                </p>

                <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-[var(--ps-sheet-border)] pt-4">
                  <button
                    type="button"
                    onClick={() =>
                      onNavigate({ name: 'public-letter', slug: letter.slug })
                    }
                    className="text-sm font-medium text-[var(--ps-sheet-accent)] hover:underline focus-visible:outline-2 focus-visible:outline-[var(--ps-sheet-accent)] whitespace-nowrap shrink-0"
                  >
                    Open envelope →
                  </button>

                  {canEditCloud && letter.id && (
                    <button
                      type="button"
                      onClick={() =>
                        onNavigate({
                          name: 'compose-edit',
                          cloudId: letter.id!,
                        })
                      }
                      className="inline-flex items-center gap-1 text-xs font-medium text-[var(--ps-sheet-muted)] hover:text-[var(--ps-sheet-ink)] whitespace-nowrap shrink-0"
                    >
                      <Edit3 className="h-3.5 w-3.5" />
                      <span>Edit</span>
                    </button>
                  )}
                </div>
              </motion.article>
            );
          })()}

          {/* Earlier Correspondence Ledger */}
          {earlierLetters.length > 0 && (
            <section aria-label="Earlier correspondence">
              <div className="mb-4 flex items-center justify-between gap-4 border-b border-[var(--ps-border-subtle)] pb-2.5">
                <h2 className="font-serif-editorial text-xl font-medium text-[var(--ps-text-secondary)]">
                  Earlier Correspondence
                </h2>
                <span className="text-xs text-[var(--ps-text-muted)] tabular-nums">
                  {earlierLetters.length}{' '}
                  {earlierLetters.length === 1 ? 'letter' : 'letters'}
                </span>
              </div>

              <div className="space-y-4">
                {earlierLetters.map((letter, index) => {
                  const isUnread = !readSlugs.has(letter.slug);
                  const { isFromNeonate, author, recipient } =
                    getParticipants(letter);
                  const canEditCloud = Boolean(
                    letter.source === 'cloud' &&
                      letter.id &&
                      user?.uid &&
                      letter.authorUid === user.uid
                  );

                  return (
                    <motion.article
                      key={letter.id || letter.slug}
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      whileHover={{ y: -1 }}
                      transition={{
                        duration: 0.22,
                        delay: Math.min(index * 0.045, 0.25),
                        ease: [0.16, 1, 0.3, 1],
                      }}
                      className="rounded-xl border border-[var(--ps-border)] bg-[var(--ps-bg-secondary)]/75 px-6 py-6 transition-colors hover:border-[var(--ps-accent)]/50 sm:px-8"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--ps-text-muted)] tabular-nums">
                        <div className="flex flex-wrap items-center gap-2">
                          <span
                            className={`font-medium ${
                              isFromNeonate
                                ? 'text-[var(--ps-olive)]'
                                : 'text-[var(--ps-accent)]'
                            }`}
                          >
                            From {author}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span>For {recipient}</span>
                          <span aria-hidden="true">·</span>
                          <span>{formatReadableDate(letter.publishedAt)}</span>
                          <span aria-hidden="true">·</span>
                          <span>{letter.readingTimeMinutes} min read</span>
                          {isUnread && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="font-medium text-[var(--ps-accent)]">
                                Unread
                              </span>
                            </>
                          )}
                        </div>
                      </div>

                      <h3 className="mt-1.5 font-serif-editorial text-2xl font-medium leading-snug text-[var(--ps-text)] sm:text-3xl [text-wrap:balance]">
                        <button
                          type="button"
                          onClick={() =>
                            onNavigate({
                              name: 'public-letter',
                              slug: letter.slug,
                            })
                          }
                          className="text-left transition-colors hover:text-[var(--ps-accent)] focus-visible:outline-2 focus-visible:outline-[var(--ps-accent)]"
                        >
                          {letter.title}
                        </button>
                      </h3>

                      <div className="text-[var(--ps-text-muted)]">
                        {renderReplyLine(letter)}
                      </div>

                      <p className="mt-2.5 line-clamp-2 font-serif-editorial text-lg leading-relaxed text-[var(--ps-text-secondary)]">
                        {letter.excerpt}
                      </p>

                      <div className="mt-4 flex flex-wrap items-center justify-between gap-3 pt-1">
                        <button
                          type="button"
                          onClick={() =>
                            onNavigate({
                              name: 'public-letter',
                              slug: letter.slug,
                            })
                          }
                          className="text-xs font-medium text-[var(--ps-accent)] hover:underline whitespace-nowrap shrink-0"
                        >
                          Open envelope →
                        </button>

                        {canEditCloud && letter.id && (
                          <button
                            type="button"
                            onClick={() =>
                              onNavigate({
                                name: 'compose-edit',
                                cloudId: letter.id!,
                              })
                            }
                            className="inline-flex items-center gap-1 text-xs font-medium text-[var(--ps-text-muted)] hover:text-[var(--ps-text)] whitespace-nowrap shrink-0"
                          >
                            <Edit3 className="h-3.5 w-3.5" />
                            <span>Edit</span>
                          </button>
                        )}
                      </div>
                    </motion.article>
                  );
                })}
              </div>
            </section>
          )}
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
