import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  Edit3,
  ExternalLink,
  Feather,
  Flame,
  Share2,
  Sun,
  Trash2,
} from 'lucide-react';
import { useFirebase } from '../contexts/FirebaseContext';
import type { AppRoute } from '../hooks/useRouter';
import type { AppSettings, PublicLetter } from '../types/letter';
import { ConfirmModal } from '../components/ConfirmModal';
import { EnvelopeCover } from '../components/EnvelopeCover';
import {
  BotanicalSprig,
  NotebookDivider,
  PostmarkStamp,
  WaxSealMark,
} from '../components/Ornament';
import { deleteCloudLetter, unpublishCloudLetter } from '../utils/cloudLetters';
import { buildPublicShareUrl } from '../utils/publishing';
import { markSlugRead } from '../utils/readState';
import { sanitizeExternalUrl, sanitizeHtml } from '../utils/sanitize';
import { formatReadableDate } from '../utils/text';

interface PublicLetterPageProps {
  letter: PublicLetter | undefined;
  allLetters?: PublicLetter[];
  settings: AppSettings;
  onTogglePaperStyle?: () => void;
  onNavigate: (route: AppRoute) => void;
  onToast: (text: string, tone?: 'neutral' | 'success' | 'error') => void;
}

export const PublicLetterPage: React.FC<PublicLetterPageProps> = ({
  letter,
  allLetters = [],
  settings,
  onTogglePaperStyle,
  onNavigate,
  onToast,
}) => {
  const { user, isAdmin } = useFirebase();
  const [opened, setOpened] = useState<boolean>(() => {
    if (!letter) return false;
    try {
      return sessionStorage.getItem(`ps_opened_${letter.slug}`) === '1';
    } catch {
      return false;
    }
  });
  const [redditExpanded, setRedditExpanded] = useState(false);
  const [copied, setCopied] = useState(false);
  const [imageBroken, setImageBroken] = useState(false);
  const [confirmUnpublish, setConfirmUnpublish] = useState(false);
  const [unpublishing, setUnpublishing] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const progressBarRef = useRef<HTMLDivElement | null>(null);

  const { newerLetter, earlierLetter, parentReplyLetter } = useMemo(() => {
    if (!letter || allLetters.length === 0) {
      return {
        newerLetter: undefined,
        earlierLetter: undefined,
        parentReplyLetter: undefined,
      };
    }

    const idx = allLetters.findIndex((item) => item.slug === letter.slug);
    const newer = idx > 0 ? allLetters[idx - 1] : undefined;
    const earlier =
      idx >= 0 && idx < allLetters.length - 1 ? allLetters[idx + 1] : undefined;

    const meta = (letter.redditPost.subreddit || '').trim();
    let parent: PublicLetter | undefined;
    if (meta.startsWith('letter:')) {
      const targetSlug = meta.slice('letter:'.length).trim();
      parent = allLetters.find(
        (item) => item.slug === targetSlug && item.slug !== letter.slug
      );
    }
    if (!parent && letter.redditPost.title.trim()) {
      const needle = letter.redditPost.title.trim().toLowerCase();
      parent = allLetters.find(
        (item) =>
          item.slug !== letter.slug &&
          item.title.trim().toLowerCase() === needle
      );
    }

    return {
      newerLetter: newer,
      earlierLetter: earlier,
      parentReplyLetter: parent,
    };
  }, [letter, allLetters]);

  useEffect(() => {
    if (!letter) return;
    if (opened) {
      markSlugRead(letter.slug);
    }
    const prevTitle = document.title;
    document.title = `${letter.title} — Postscript`;
    const metaDesc = document.querySelector('meta[name="description"]');
    const prevDesc = metaDesc?.getAttribute('content') || '';
    if (metaDesc) metaDesc.setAttribute('content', letter.excerpt);
    return () => {
      document.title = prevTitle;
      if (metaDesc && prevDesc) metaDesc.setAttribute('content', prevDesc);
    };
  }, [letter, opened]);

  useEffect(() => {
    if (!opened) return;
    let rafId = 0;
    const updateProgress = () => {
      rafId = 0;
      const el = progressBarRef.current;
      if (!el) return;
      const doc = document.documentElement;
      const maxScroll = doc.scrollHeight - window.innerHeight;
      if (maxScroll <= 120) {
        el.style.opacity = '0';
        el.style.transform = 'scaleX(0)';
        return;
      }
      const ratio = Math.min(1, Math.max(0, window.scrollY / maxScroll));
      el.style.opacity = '1';
      el.style.transform = `scaleX(${ratio})`;
    };

    const onScroll = () => {
      if (!rafId) {
        rafId = window.requestAnimationFrame(updateProgress);
      }
    };

    updateProgress();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll, { passive: true });
    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
    };
  }, [opened, letter?.slug]);

  if (!letter) {
    return (
      <div className="mx-auto max-w-2xl px-5 py-20 text-center">
        <h1 className="font-serif-editorial text-3xl font-medium text-[var(--ps-text)]">
          This letter is unavailable.
        </h1>
        <p className="mt-3 text-sm leading-relaxed text-[var(--ps-text-secondary)]">
          It may have been unpublished, or you may need to sign in with Google
          to view newly synced letters.
        </p>
        <button
          type="button"
          onClick={() => onNavigate({ name: 'reading-room' })}
          className="mt-6 rounded-lg border border-[var(--ps-border)] px-4 py-2 text-sm font-medium text-[var(--ps-text)] hover:bg-[var(--ps-surface)]"
        >
          Return to Reading Room
        </button>
      </div>
    );
  }

  const isFromNeonate = letter.direction === 'from-neonate';
  const rawRecipient = (letter.recipientLabel || '').trim();
  const rawAuthor = (letter.authorLabel || '').trim();
  const displayRecipient = isFromNeonate
    ? !rawRecipient || rawRecipient === 'You'
      ? 'Unc'
      : rawRecipient
    : rawRecipient || settings.recipientLabel || 'Neonate';
  const displayAuthor = isFromNeonate
    ? rawAuthor || settings.recipientLabel || 'Neonate'
    : !rawAuthor || rawAuthor === 'Postscript'
      ? 'Unc'
      : rawAuthor;

  const handleOpenEnvelope = () => {
    setOpened(true);
    markSlugRead(letter.slug);
    try {
      sessionStorage.setItem(`ps_opened_${letter.slug}`, '1');
    } catch {
      // Ignore storage restriction
    }
  };

  const shareUrl = buildPublicShareUrl(letter.slug, settings.siteBaseUrl);
  const safeHtml = sanitizeHtml(letter.contentHtml);
  const safeRedditUrl = sanitizeExternalUrl(letter.redditPost.url);
  const safeImageUrl = sanitizeExternalUrl(letter.redditPost.imageUrl);
  const rawSubreddit = (letter.redditPost.subreddit || '').trim();
  const isInternalLetterRef = rawSubreddit.startsWith('letter:');
  const cleanMetaParts = [
    !isInternalLetterRef && rawSubreddit
      ? safeRedditUrl.includes('reddit.com') || rawSubreddit.startsWith('r/')
        ? rawSubreddit.startsWith('r/')
          ? rawSubreddit
          : `r/${rawSubreddit}`
        : rawSubreddit
      : '',
    letter.redditPost.username && safeRedditUrl.includes('reddit.com')
      ? `u/${letter.redditPost.username.replace(/^u\//i, '')}`
      : letter.redditPost.username || '',
    letter.redditPost.postDate || '',
  ].filter(Boolean);

  const hasExpandableDetails = Boolean(
    letter.redditPost.content ||
      safeRedditUrl ||
      safeImageUrl ||
      cleanMetaParts.length > 0
  );
  const hasReplyReference = Boolean(
    letter.redditPost.title || parentReplyLetter || hasExpandableDetails
  );

  const isCloud = letter.source === 'cloud' && Boolean(letter.id);
  const canEdit = Boolean(isCloud && user?.uid && letter.authorUid === user.uid);
  const canUnpublish = Boolean(
    isCloud && ((user?.uid && letter.authorUid === user.uid) || isAdmin)
  );

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      onToast('Letter link copied.', 'success');
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      onToast('Could not copy link.', 'error');
    }
  };

  const handleNativeShare = async () => {
    if (navigator.share) {
      try {
        await navigator.share({
          title: letter.title,
          text: letter.subtitle || letter.excerpt,
          url: shareUrl,
        });
      } catch {
        // User cancelled share sheet
      }
    } else {
      handleCopyLink();
    }
  };

  const handleConfirmUnpublish = async () => {
    if (!letter.id) return;
    setUnpublishing(true);
    try {
      await unpublishCloudLetter(letter.id);
      setConfirmUnpublish(false);
      onToast('Letter moved out of the Reading Room.', 'neutral');
      onNavigate({ name: 'reading-room' });
    } catch {
      onToast('Could not unpublish this letter right now.', 'error');
    } finally {
      setUnpublishing(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!letter.id) return;
    setDeleting(true);
    try {
      await deleteCloudLetter(letter.id);
      setConfirmDelete(false);
      onToast('Letter permanently deleted.', 'neutral');
      onNavigate({ name: 'reading-room' });
    } catch {
      onToast('Could not delete this letter right now.', 'error');
    } finally {
      setDeleting(false);
    }
  };

  const sizeClass =
    settings.fontSize === 'small'
      ? 'text-[19px]'
      : settings.fontSize === 'large'
        ? 'text-[23px]'
        : 'text-[21px]';

  return (
    <AnimatePresence mode="wait">
      {!opened ? (
        <motion.div
          key="envelope"
          exit={{ opacity: 0, y: -8, scale: 0.985 }}
          transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
        >
          <EnvelopeCover
            recipientLabel={displayRecipient}
            authorLabel={displayAuthor}
            tone={isFromNeonate ? 'neonate' : 'unc'}
            title={letter.title}
            publishedAt={letter.publishedAt}
            redditPostTitle={letter.redditPost.title}
            onOpen={handleOpenEnvelope}
          />
        </motion.div>
      ) : (
        <motion.div
          key="letter-sheet"
          initial={{ opacity: 0, y: 14, scale: 0.988 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: 8, scale: 0.99 }}
          transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
          className="mx-auto max-w-4xl px-4 py-10 sm:px-6 sm:py-16"
        >
          {/* Whisper-thin reading progress hairline */}
          <div
            aria-hidden="true"
            className="pointer-events-none fixed inset-x-0 top-0 z-30 h-[2px]"
          >
            <div
              ref={progressBarRef}
              className="h-full w-full origin-left bg-[var(--ps-accent)] opacity-0 transition-opacity duration-200"
            />
          </div>

          <article className="stationery-sheet mx-auto max-w-2xl rounded-xl px-6 py-10 sm:px-12 sm:py-14">
        <header>
          <div className="flex items-start justify-between gap-4">
            <div>
              <p className="font-handwritten text-2xl text-[var(--ps-sheet-ink-2)]">
                For {displayRecipient},
              </p>
              <p className="mt-0.5 text-xs tracking-[0.04em] text-[var(--ps-sheet-muted)]">
                <span>{formatReadableDate(letter.publishedAt)}</span>
                {displayAuthor && (
                  <>
                    <span aria-hidden="true"> · </span>
                    <span
                      className={`font-medium ${
                        isFromNeonate
                          ? 'text-[var(--ps-sheet-olive)]'
                          : 'text-[var(--ps-sheet-accent)]'
                      }`}
                    >
                      From {displayAuthor}
                    </span>
                  </>
                )}
              </p>
            </div>
            <PostmarkStamp
              dateText={letter.publishedAt}
              tone={isFromNeonate ? 'neonate' : 'unc'}
            />
          </div>

          <h1 className="mt-5 font-serif-editorial text-4xl font-medium leading-[1.15] tracking-tight text-[var(--ps-sheet-ink)] sm:text-5xl [text-wrap:balance]">
            {letter.title}
          </h1>

          {letter.subtitle && (
            <p className="mt-3 font-serif-editorial italic text-2xl leading-snug text-[var(--ps-sheet-ink-2)]">
              {letter.subtitle}
            </p>
          )}
        </header>

        <NotebookDivider variant="botanical" onPaper className="my-8" />

        {/* Tucked-away reference note or direct reply link */}
        {hasReplyReference && (
          <section className="mb-9 rounded-lg border border-[var(--ps-sheet-border)] bg-[var(--ps-sheet-slip)]/75 px-5 py-3.5">
            {hasExpandableDetails ? (
              <>
                <button
                  type="button"
                  onClick={() => setRedditExpanded((v) => !v)}
                  aria-expanded={redditExpanded}
                  className="flex w-full items-center justify-between gap-4 text-left"
                >
                  <div className="min-w-0">
                    <p className="font-handwritten text-lg leading-none text-[var(--ps-sheet-accent)]">
                      Written in reply to
                    </p>
                    <p className="mt-1 truncate text-sm text-[var(--ps-sheet-ink)]">
                      {letter.redditPost.title || 'a previous note'}
                    </p>
                  </div>
                  <span className="flex items-center gap-1 text-xs font-medium text-[var(--ps-sheet-accent)] whitespace-nowrap shrink-0">
                    <span>{redditExpanded ? 'Fold' : 'Read note'}</span>
                    {redditExpanded ? (
                      <ChevronUp className="h-4 w-4" />
                    ) : (
                      <ChevronDown className="h-4 w-4" />
                    )}
                  </span>
                </button>

                <AnimatePresence initial={false}>
                  {redditExpanded && (
                    <motion.div
                      initial={{ opacity: 0, y: -6 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -4 }}
                      transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
                      className="mt-4 border-t border-[var(--ps-sheet-border)] pt-4 text-sm leading-relaxed text-[var(--ps-sheet-ink-2)]"
                    >
                      {cleanMetaParts.length > 0 && (
                        <p className="mb-2.5 text-xs text-[var(--ps-sheet-muted)]">
                          {cleanMetaParts.join(' · ')}
                        </p>
                      )}
                      {letter.redditPost.content && (
                        <p className="whitespace-pre-line">
                          {letter.redditPost.content}
                        </p>
                      )}
                      {safeImageUrl && !imageBroken && (
                        <img
                          src={safeImageUrl}
                          alt="Original post attachment"
                          referrerPolicy="no-referrer"
                          onError={() => setImageBroken(true)}
                          className="mt-3 max-h-72 rounded-lg border border-[var(--ps-sheet-border)] object-contain"
                        />
                      )}
                      <div className="mt-3 flex flex-wrap items-center gap-4">
                        {parentReplyLetter && (
                          <button
                            type="button"
                            onClick={() =>
                              onNavigate({
                                name: 'public-letter',
                                slug: parentReplyLetter.slug,
                              })
                            }
                            className="inline-flex items-center gap-1 text-xs font-medium text-[var(--ps-sheet-accent)] hover:underline whitespace-nowrap shrink-0"
                          >
                            <span>Read that letter</span>
                            <ArrowRight className="h-3 w-3" />
                          </button>
                        )}
                        {safeRedditUrl && (
                          <a
                            href={safeRedditUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 text-xs font-medium text-[var(--ps-sheet-accent)] hover:underline whitespace-nowrap shrink-0"
                          >
                            <span>View original post</span>
                            <ExternalLink className="h-3 w-3" />
                          </a>
                        )}
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </>
            ) : (
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="font-handwritten text-lg leading-none text-[var(--ps-sheet-accent)]">
                    Written in reply to
                  </p>
                  <p className="mt-1 truncate text-sm text-[var(--ps-sheet-ink)]">
                    {parentReplyLetter?.title ||
                      letter.redditPost.title ||
                      'a previous letter'}
                  </p>
                </div>
                {parentReplyLetter && (
                  <button
                    type="button"
                    onClick={() =>
                      onNavigate({
                        name: 'public-letter',
                        slug: parentReplyLetter.slug,
                      })
                    }
                    className="inline-flex items-center gap-1 text-xs font-medium text-[var(--ps-sheet-accent)] hover:underline whitespace-nowrap shrink-0"
                  >
                    <span>Open letter</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            )}
          </section>
        )}

        <div
          className={`font-serif-editorial ${sizeClass} letter-ink-prose ${
            settings.showDropCaps ? 'postscript-dropcap' : ''
          }`}
          dangerouslySetInnerHTML={{ __html: safeHtml }}
        />

        <footer className="mt-14 border-t border-[var(--ps-sheet-border)] pt-8">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <WaxSealMark
                className={
                  isFromNeonate
                    ? 'text-[var(--ps-sheet-olive)]'
                    : 'text-[var(--ps-sheet-seal)]'
                }
              />
              <div>
                <p className="font-handwritten text-2xl text-[var(--ps-sheet-ink-2)]">
                  End of letter.
                </p>
                {displayAuthor && (
                  <p className="text-xs text-[var(--ps-sheet-muted)]">
                    Written by{' '}
                    <span
                      className={`font-medium ${
                        isFromNeonate
                          ? 'text-[var(--ps-sheet-olive)]'
                          : 'text-[var(--ps-sheet-accent)]'
                      }`}
                    >
                      {displayAuthor}
                    </span>
                  </p>
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <BotanicalSprig className="mr-1 hidden h-9 w-9 text-[var(--ps-sheet-olive)] opacity-75 sm:block" />

              <button
                type="button"
                onClick={() =>
                  onNavigate({
                    name: 'compose',
                    replyToTitle: letter.title,
                    replyToSlug: letter.slug,
                  })
                }
                className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg bg-[var(--ps-seal)] px-3.5 py-1.5 text-xs font-medium text-[#FAF4E9] hover:opacity-95 whitespace-nowrap shrink-0"
              >
                <Feather className="h-3.5 w-3.5" />
                <span>Write a reply</span>
              </button>

              <button
                type="button"
                onClick={handleCopyLink}
                className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-[var(--ps-sheet-border)] px-3 py-1.5 text-xs font-medium text-[var(--ps-sheet-ink-2)] hover:bg-[var(--ps-sheet-slip)] hover:text-[var(--ps-sheet-ink)] whitespace-nowrap shrink-0"
              >
                {copied ? (
                  <Check className="h-3.5 w-3.5 text-[var(--ps-sheet-accent)]" />
                ) : (
                  <Copy className="h-3.5 w-3.5" />
                )}
                <span>{copied ? 'Copied' : 'Copy link'}</span>
              </button>

              {typeof navigator !== 'undefined' && 'share' in navigator && (
                <button
                  type="button"
                  onClick={handleNativeShare}
                  className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-[var(--ps-sheet-border)] px-3 py-1.5 text-xs font-medium text-[var(--ps-sheet-ink-2)] hover:bg-[var(--ps-sheet-slip)] hover:text-[var(--ps-sheet-ink)] whitespace-nowrap shrink-0"
                >
                  <Share2 className="h-3.5 w-3.5" />
                  <span>Share</span>
                </button>
              )}
            </div>
          </div>
        </footer>
      </article>

      {(newerLetter || earlierLetter) && (
        <nav
          aria-label="Adjacent letters"
          className="mx-auto mt-8 grid max-w-2xl grid-cols-1 gap-3 sm:grid-cols-2"
        >
          {newerLetter ? (
            <button
              type="button"
              onClick={() =>
                onNavigate({ name: 'public-letter', slug: newerLetter.slug })
              }
              className="group flex flex-col items-start rounded-xl border border-[var(--ps-border)] bg-[var(--ps-bg-secondary)]/80 px-5 py-3.5 text-left transition-colors hover:border-[var(--ps-accent)]"
            >
              <span className="inline-flex items-center gap-1 text-xs text-[var(--ps-text-muted)]">
                <ArrowLeft className="h-3 w-3" />
                <span>Newer letter</span>
              </span>
              <span className="mt-1 line-clamp-1 font-serif-editorial text-lg font-medium text-[var(--ps-text)] group-hover:text-[var(--ps-accent)]">
                {newerLetter.title}
              </span>
            </button>
          ) : (
            <div className="hidden sm:block" />
          )}

          {earlierLetter && (
            <button
              type="button"
              onClick={() =>
                onNavigate({ name: 'public-letter', slug: earlierLetter.slug })
              }
              className="group flex flex-col items-end rounded-xl border border-[var(--ps-border)] bg-[var(--ps-bg-secondary)]/80 px-5 py-3.5 text-right transition-colors hover:border-[var(--ps-accent)]"
            >
              <span className="inline-flex items-center gap-1 text-xs text-[var(--ps-text-muted)]">
                <span>Earlier letter</span>
                <ArrowRight className="h-3 w-3" />
              </span>
              <span className="mt-1 line-clamp-1 font-serif-editorial text-lg font-medium text-[var(--ps-text)] group-hover:text-[var(--ps-accent)]">
                {earlierLetter.title}
              </span>
            </button>
          )}
        </nav>
      )}

      <div className="mt-8 flex flex-wrap items-center justify-center gap-5">
        <button
          type="button"
          onClick={() => onNavigate({ name: 'reading-room' })}
          className="text-xs text-[var(--ps-text-muted)] transition-colors hover:text-[var(--ps-accent)] whitespace-nowrap shrink-0"
        >
          ← All letters in the Reading Room
        </button>
        <span className="text-[var(--ps-border)]" aria-hidden="true">
          ·
        </span>
        <button
          type="button"
          onClick={() => setOpened(false)}
          className="text-xs text-[var(--ps-text-muted)] transition-colors hover:text-[var(--ps-accent)] whitespace-nowrap shrink-0"
        >
          Refold envelope
        </button>

        {onTogglePaperStyle && (
          <>
            <span className="text-[var(--ps-border)]" aria-hidden="true">
              ·
            </span>
            <button
              type="button"
              onClick={onTogglePaperStyle}
              className="inline-flex items-center gap-1 text-xs text-[var(--ps-text-muted)] transition-colors hover:text-[var(--ps-accent)] whitespace-nowrap shrink-0"
            >
              {settings.paperStyle === 'dark' ? (
                <>
                  <Sun className="h-3 w-3" />
                  <span>Cream paper</span>
                </>
              ) : (
                <>
                  <Flame className="h-3 w-3" />
                  <span>Candlelight paper</span>
                </>
              )}
            </button>
          </>
        )}

        {canEdit && letter.id && (
          <>
            <span className="text-[var(--ps-border)]" aria-hidden="true">
              ·
            </span>
            <button
              type="button"
              onClick={() =>
                onNavigate({ name: 'compose-edit', cloudId: letter.id! })
              }
              className="inline-flex items-center gap-1 text-xs text-[var(--ps-text-muted)] transition-colors hover:text-[var(--ps-accent)] whitespace-nowrap shrink-0"
            >
              <Edit3 className="h-3 w-3" />
              <span>Edit letter</span>
            </button>
          </>
        )}

        {canUnpublish && (
          <>
            <span className="text-[var(--ps-border)]" aria-hidden="true">
              ·
            </span>
            <button
              type="button"
              onClick={() => setConfirmUnpublish(true)}
              className="inline-flex items-center gap-1 text-xs text-[var(--ps-text-muted)] transition-colors hover:text-[var(--ps-text)] whitespace-nowrap shrink-0"
            >
              <span>Unpublish</span>
            </button>
            <span className="text-[var(--ps-border)]" aria-hidden="true">
              ·
            </span>
            <button
              type="button"
              onClick={() => setConfirmDelete(true)}
              className="inline-flex items-center gap-1 text-xs text-[var(--ps-text-muted)] transition-colors hover:text-[var(--ps-danger)] whitespace-nowrap shrink-0"
            >
              <Trash2 className="h-3 w-3" />
              <span>Delete</span>
            </button>
          </>
        )}
      </div>

      <ConfirmModal
        open={confirmUnpublish}
        title="Unpublish this letter?"
        description={`"${letter.title}" will be hidden from the Reading Room (its author can still find it in their drafts).`}
        confirmLabel={unpublishing ? 'Updating…' : 'Unpublish'}
        onCancel={() => setConfirmUnpublish(false)}
        onConfirm={handleConfirmUnpublish}
      />

          <ConfirmModal
            open={confirmDelete}
            title="Delete this letter permanently?"
            description={`"${letter.title}" will be permanently erased from cloud storage.`}
            confirmLabel={deleting ? 'Deleting…' : 'Delete Permanently'}
            destructive
            onCancel={() => setConfirmDelete(false)}
            onConfirm={handleConfirmDelete}
          />
        </motion.div>
      )}
    </AnimatePresence>
  );
};
