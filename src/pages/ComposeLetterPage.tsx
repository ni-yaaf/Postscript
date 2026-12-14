import React, { useEffect, useRef, useState } from 'react';
import { motion } from 'motion/react';
import {
  ArrowLeft,
  Check,
  Copy,
  Minimize2,
  Save,
  Send,
  Trash2,
} from 'lucide-react';
import { useFirebase } from '../contexts/FirebaseContext';
import { formatAuthError } from '../firebase';
import type { AppRoute } from '../hooks/useRouter';
import type {
  AppSettings,
  LetterDirection,
  PublicLetter,
} from '../types/letter';
import { ConfirmModal } from '../components/ConfirmModal';
import {
  BotanicalSprig,
  NotebookDivider,
  PostmarkStamp,
  WaxSealMark,
} from '../components/Ornament';
import { RichTextEditor } from '../components/RichTextEditor';
import {
  deleteCloudLetter,
  publishLetterToCloud,
  saveCloudDraft,
} from '../utils/cloudLetters';
import { buildPublicShareUrl } from '../utils/publishing';
import {
  countWords,
  estimateReadingTime,
  formatReadableDate,
} from '../utils/text';

const PEN_NAME_KEY = 'postscript_compose_pen_name';
const COMPOSE_DRAFT_KEY = 'postscript_compose_draft_v1';

interface ComposeLetterPageProps {
  settings: AppSettings;
  replyToTitle?: string;
  replyToSlug?: string;
  existingCloudLetter?: PublicLetter;
  onNavigate: (route: AppRoute) => void;
  onToast: (text: string, tone?: 'neutral' | 'success' | 'error') => void;
}

export const ComposeLetterPage: React.FC<ComposeLetterPageProps> = ({
  settings,
  replyToTitle,
  replyToSlug,
  existingCloudLetter,
  onNavigate,
  onToast,
}) => {
  const { authReady, user, isAdmin, signingIn, signInWithGoogle } =
    useFirebase();

  const isEditing = Boolean(existingCloudLetter);
  const isEditingPublished = existingCloudLetter?.status === 'published';

  const [cloudId, setCloudId] = useState<string | undefined>(
    existingCloudLetter?.id
  );
  const [directionManuallySet, setDirectionManuallySet] = useState(false);

  const [direction, setDirection] = useState<LetterDirection>(() => {
    if (existingCloudLetter?.direction) return existingCloudLetter.direction;
    return isAdmin ? 'to-neonate' : 'from-neonate';
  });

  const [authorLabel, setAuthorLabel] = useState<string>(() => {
    if (existingCloudLetter?.authorLabel) {
      return existingCloudLetter.authorLabel === 'Postscript' &&
        existingCloudLetter.direction !== 'from-neonate'
        ? 'Unc'
        : existingCloudLetter.authorLabel;
    }
    if (isAdmin) return 'Unc';
    try {
      return localStorage.getItem(PEN_NAME_KEY) || 'Neonate';
    } catch {
      return 'Neonate';
    }
  });

  const [recipientLabel, setRecipientLabel] = useState<string>(() => {
    if (existingCloudLetter?.recipientLabel) {
      return existingCloudLetter.recipientLabel === 'You' &&
        existingCloudLetter.direction === 'from-neonate'
        ? 'Unc'
        : existingCloudLetter.recipientLabel;
    }
    return isAdmin ? settings.recipientLabel || 'Neonate' : 'Unc';
  });

  // Automatically orient direction and labels once Firebase auth state resolves
  const initializedAuthRole = useRef(false);
  useEffect(() => {
    if (!authReady || isEditing || directionManuallySet) return;
    if (initializedAuthRole.current && !user) return;
    initializedAuthRole.current = true;
    if (isAdmin) {
      setDirection('to-neonate');
      setAuthorLabel('Unc');
      setRecipientLabel(settings.recipientLabel || 'Neonate');
    } else {
      setDirection('from-neonate');
      setRecipientLabel('Unc');
      try {
        setAuthorLabel(localStorage.getItem(PEN_NAME_KEY) || 'Neonate');
      } catch {
        setAuthorLabel('Neonate');
      }
    }
  }, [authReady, user, isAdmin, isEditing, directionManuallySet, settings.recipientLabel]);

  const [title, setTitle] = useState<string>(() => {
    if (existingCloudLetter) return existingCloudLetter.title;
    try {
      const saved = localStorage.getItem(COMPOSE_DRAFT_KEY);
      if (saved) {
        const parsed = JSON.parse(saved) as { title?: string };
        return parsed.title || '';
      }
    } catch {
      // Ignore storage error
    }
    return '';
  });

  const [subtitle, setSubtitle] = useState<string>(() => {
    if (existingCloudLetter) return existingCloudLetter.subtitle;
    try {
      const saved = localStorage.getItem(COMPOSE_DRAFT_KEY);
      if (saved) {
        const parsed = JSON.parse(saved) as { subtitle?: string };
        return parsed.subtitle || '';
      }
    } catch {
      // Ignore storage error
    }
    return '';
  });

  const [contentHtml, setContentHtml] = useState<string>(() => {
    if (existingCloudLetter) return existingCloudLetter.contentHtml;
    try {
      const saved = localStorage.getItem(COMPOSE_DRAFT_KEY);
      if (saved) {
        const parsed = JSON.parse(saved) as { contentHtml?: string };
        return parsed.contentHtml || '<p></p>';
      }
    } catch {
      // Ignore storage error
    }
    return '<p></p>';
  });

  const [replyTitle, setReplyTitle] = useState<string>(
    () =>
      existingCloudLetter?.redditPost.title ||
      replyToTitle ||
      ''
  );
  const [distractionFree, setDistractionFree] = useState(false);
  const [savingDraft, setSavingDraft] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [publishedResult, setPublishedResult] = useState<{
    id: string;
    slug: string;
    title: string;
  } | null>(null);
  const [copiedLink, setCopiedLink] = useState(false);

  // Save draft quietly to localStorage while composing a brand-new letter
  useEffect(() => {
    if (isEditing || cloudId || publishedResult) return;
    const timer = window.setTimeout(() => {
      try {
        localStorage.setItem(
          COMPOSE_DRAFT_KEY,
          JSON.stringify({ title, subtitle, contentHtml })
        );
      } catch {
        // Ignore quota errors
      }
    }, 600);
    return () => window.clearTimeout(timer);
  }, [title, subtitle, contentHtml, isEditing, cloudId, publishedResult]);

  useEffect(() => {
    if (!isAdmin && authorLabel.trim()) {
      try {
        localStorage.setItem(PEN_NAME_KEY, authorLabel.trim());
      } catch {
        // Ignore
      }
    }
  }, [authorLabel, isAdmin]);

  useEffect(() => {
    if (!distractionFree) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setDistractionFree(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [distractionFree]);

  const handleSelectDirection = (nextDirection: LetterDirection) => {
    if (nextDirection === direction) return;
    setDirectionManuallySet(true);
    if (nextDirection === 'to-neonate') {
      setDirection('to-neonate');
      setAuthorLabel('Unc');
      setRecipientLabel(settings.recipientLabel || 'Neonate');
    } else {
      setDirection('from-neonate');
      setRecipientLabel('Unc');
      try {
        setAuthorLabel(localStorage.getItem(PEN_NAME_KEY) || 'Neonate');
      } catch {
        setAuthorLabel('Neonate');
      }
    }
  };

  const words = countWords(contentHtml, true);
  const readingMins = estimateReadingTime(words);

  const buildPayload = () => {
    const cleanReplyTitle = replyTitle.trim();
    const existingMeta = existingCloudLetter?.redditPost.subreddit || '';
    const replyMeta = !cleanReplyTitle
      ? ''
      : replyToSlug
        ? `letter:${replyToSlug}`
        : existingMeta;

    return {
      id: cloudId || existingCloudLetter?.id,
      slug: existingCloudLetter?.slug || title,
      title,
      subtitle,
      contentHtml,
      tags: existingCloudLetter?.tags || [],
      direction,
      authorLabel:
        authorLabel.trim() ||
        (direction === 'from-neonate' ? 'Neonate' : 'Unc'),
      recipientLabel:
        recipientLabel.trim() ||
        (direction === 'from-neonate' ? 'Unc' : 'Neonate'),
      replyToTitle: cleanReplyTitle,
      replyToMeta: replyMeta,
      replyToUrl: existingCloudLetter?.redditPost.url || '',
      replyToContent: existingCloudLetter?.redditPost.content || '',
    };
  };

  const handleSaveCloudDraft = async () => {
    if (!title.trim()) {
      onToast('Please add a title before saving a cloud draft.', 'error');
      return;
    }

    setSavingDraft(true);
    try {
      let activeUser = user;
      if (!activeUser) {
        activeUser = await signInWithGoogle();
      }
      if (!activeUser) {
        onToast('Sign in with Google to save your draft to the cloud.', 'neutral');
        return;
      }

      const result = await saveCloudDraft(buildPayload(), activeUser);
      setCloudId(result.id);
      try {
        localStorage.removeItem(COMPOSE_DRAFT_KEY);
      } catch {
        // Ignore
      }
      onToast('Draft saved privately to your cloud account.', 'success');
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      const friendly = formatAuthError(err);
      if (friendly) {
        onToast(friendly, 'error');
      } else {
        onToast(
          msg && !msg.startsWith('{')
            ? msg
            : 'Could not save draft right now.',
          'error'
        );
      }
    } finally {
      setSavingDraft(false);
    }
  };

  const handlePublish = async () => {
    if (!title.trim()) {
      onToast('Please give your letter a title before publishing.', 'error');
      return;
    }
    if (words === 0) {
      onToast('Please write a few words before publishing.', 'error');
      return;
    }

    setPublishing(true);
    try {
      let activeUser = user;
      if (!activeUser) {
        activeUser = await signInWithGoogle();
      }
      if (!activeUser) {
        onToast('Sign in with Google to publish your letter.', 'neutral');
        return;
      }

      const result = await publishLetterToCloud(buildPayload(), activeUser);

      try {
        localStorage.removeItem(COMPOSE_DRAFT_KEY);
      } catch {
        // Ignore
      }

      setPublishedResult({
        id: result.id,
        slug: result.slug,
        title: title.trim(),
      });
      onToast(
        isEditingPublished
          ? 'Your letter was updated in the Reading Room.'
          : 'Your letter is sealed and live in the Reading Room!',
        'success'
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (
        msg.includes('popup-closed') ||
        msg.includes('cancelled-popup') ||
        msg.includes('unauthorized-domain') ||
        msg.includes('popup-blocked')
      ) {
        const friendly = formatAuthError(err);
        onToast(
          friendly || 'Sign-in was cancelled. Click Publish whenever you’re ready.',
          friendly ? 'error' : 'neutral'
        );
      } else {
        onToast(
          msg && !msg.startsWith('{')
            ? msg
            : 'Could not publish right now. Please try again.',
          'error'
        );
      }
    } finally {
      setPublishing(false);
    }
  };

  const handleConfirmDelete = async () => {
    const targetId = cloudId || existingCloudLetter?.id;
    if (!targetId) return;
    setDeleting(true);
    try {
      await deleteCloudLetter(targetId);
      setConfirmDelete(false);
      onToast('Letter deleted.', 'neutral');
      onNavigate({ name: 'reading-room' });
    } catch {
      onToast('Could not delete right now.', 'error');
    } finally {
      setDeleting(false);
    }
  };

  if (publishedResult) {
    const shareUrl = buildPublicShareUrl(
      publishedResult.slug,
      settings.siteBaseUrl
    );
    const handleCopy = async () => {
      try {
        await navigator.clipboard.writeText(shareUrl);
        setCopiedLink(true);
        onToast('Letter link copied.', 'success');
        window.setTimeout(() => setCopiedLink(false), 2000);
      } catch {
        onToast('Could not copy link.', 'error');
      }
    };

    return (
      <div className="mx-auto max-w-xl px-4 py-14 sm:py-20">
        <motion.div
          initial={{ opacity: 0, y: 12, scale: 0.98 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
          className="envelope-card rounded-xl px-8 py-12 text-center"
        >
          <motion.div
            initial={{ scale: 0.7, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            transition={{ duration: 0.26, delay: 0.08, ease: [0.16, 1, 0.3, 1] }}
          >
            <WaxSealMark className="mx-auto mb-4 h-10 w-10 text-[var(--ps-seal)]" />
          </motion.div>
          <p className="font-handwritten text-2xl text-[var(--ps-sheet-accent)]">
            {isEditingPublished ? 'Letter updated' : 'Sealed & sent'}
          </p>
          <h1 className="mt-1 font-serif-editorial text-4xl font-medium text-[var(--ps-sheet-ink)] [text-wrap:balance]">
            {publishedResult.title}
          </h1>
          <p className="mx-auto mt-3 max-w-md text-sm leading-relaxed text-[var(--ps-sheet-ink-2)]">
            It’s waiting in the Reading Room right now—ready to be opened and
            read.
          </p>

          <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={() =>
                onNavigate({ name: 'public-letter', slug: publishedResult.slug })
              }
              className="inline-flex min-h-[42px] items-center gap-2 rounded-lg bg-[var(--ps-seal)] px-5 py-2 text-sm font-medium text-[#FAF4E9] hover:opacity-95 whitespace-nowrap shrink-0"
            >
              <span>Open Letter</span>
            </button>
            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex min-h-[42px] items-center gap-1.5 rounded-lg border border-[var(--ps-sheet-border)] px-4 py-2 text-sm font-medium text-[var(--ps-sheet-ink-2)] hover:text-[var(--ps-sheet-ink)] whitespace-nowrap shrink-0"
            >
              {copiedLink ? (
                <Check className="h-4 w-4 text-[var(--ps-sheet-accent)]" />
              ) : (
                <Copy className="h-4 w-4" />
              )}
              <span>{copiedLink ? 'Copied' : 'Copy Link'}</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate({ name: 'reading-room' })}
              className="inline-flex min-h-[42px] items-center rounded-lg border border-[var(--ps-sheet-border)] px-4 py-2 text-sm font-medium text-[var(--ps-sheet-ink-2)] hover:text-[var(--ps-sheet-ink)] whitespace-nowrap shrink-0"
            >
              All Letters
            </button>
          </div>
        </motion.div>
      </div>
    );
  }

  if (distractionFree) {
    return (
      <motion.div
        initial={{ opacity: 0, scale: 0.99 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
        className="fixed inset-0 z-40 overflow-y-auto bg-[var(--ps-bg)] px-4 py-8 sm:px-8"
      >
        <div className="mx-auto max-w-3xl">
          <div className="mb-6 flex flex-wrap items-center justify-between gap-4 text-xs text-[var(--ps-text-muted)]">
            <span className="font-handwritten text-lg text-[var(--ps-accent)]">
              {title || 'New Letter'}
            </span>
            <div className="flex items-center gap-3">
              <span className="tabular-nums">{words.toLocaleString()} words</span>
              <button
                type="button"
                onClick={() => setDistractionFree(false)}
                className="flex min-h-[36px] items-center gap-1.5 rounded-lg border border-[var(--ps-border)] px-3 py-1.5 text-xs font-medium text-[var(--ps-text-secondary)] hover:text-[var(--ps-text)]"
                title="Exit focus mode (Esc)"
              >
                <Minimize2 className="h-3.5 w-3.5" />
                <span>Exit Focus (Esc)</span>
              </button>
            </div>
          </div>

          <div className="stationery-sheet rounded-xl px-6 py-9 sm:px-12 sm:py-12">
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Title of your letter…"
              className="mb-2 w-full bg-transparent font-serif-editorial text-3xl font-medium text-[var(--ps-sheet-ink)] placeholder:text-[var(--ps-sheet-muted)] focus:outline-none sm:text-4xl"
            />
            <input
              type="text"
              value={subtitle}
              onChange={(e) => setSubtitle(e.target.value)}
              placeholder="Optional opening note…"
              className="mb-6 w-full bg-transparent font-serif-editorial italic text-xl text-[var(--ps-sheet-ink-2)] placeholder:text-[var(--ps-sheet-muted)] focus:outline-none"
            />
            <RichTextEditor
              value={contentHtml}
              onChange={setContentHtml}
              editorFont={settings.editorFont}
              fontSize={settings.fontSize}
              distractionFree={true}
              onToggleDistractionFree={() => setDistractionFree(false)}
              placeholder="Write whatever is on your mind… take all the time you want."
            />
          </div>
        </div>
      </motion.div>
    );
  }

  const todayIso = new Date().toISOString();

  return (
    <div className="mx-auto max-w-3xl px-4 py-8 sm:px-6 sm:py-12">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
        <button
          type="button"
          onClick={() => onNavigate({ name: 'reading-room' })}
          className="inline-flex items-center gap-1.5 text-sm text-[var(--ps-text-secondary)] hover:text-[var(--ps-accent)]"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>Back to Reading Room</span>
        </button>

        <div className="flex flex-wrap items-center gap-2.5">
          {(cloudId || existingCloudLetter?.id) && (
            <button
              type="button"
              onClick={() => setConfirmDelete(true)}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-[var(--ps-border)] px-3 py-2 text-xs font-medium text-[var(--ps-text-secondary)] hover:text-[var(--ps-danger)] whitespace-nowrap shrink-0"
            >
              <Trash2 className="h-3.5 w-3.5" />
              <span>Delete</span>
            </button>
          )}

          {!isEditingPublished && (
            <button
              type="button"
              onClick={handleSaveCloudDraft}
              disabled={savingDraft || publishing || signingIn}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-[var(--ps-border)] bg-[var(--ps-surface)] px-4 py-2 text-xs font-medium text-[var(--ps-text)] hover:border-[var(--ps-accent)] disabled:opacity-50 whitespace-nowrap shrink-0"
            >
              <Save className="h-3.5 w-3.5 text-[var(--ps-accent)]" />
              <span>{savingDraft ? 'Saving…' : 'Save Draft'}</span>
            </button>
          )}

          <button
            type="button"
            onClick={handlePublish}
            disabled={publishing || savingDraft || signingIn}
            className="inline-flex min-h-[42px] items-center gap-2 rounded-lg bg-[var(--ps-seal)] px-5 py-2 text-sm font-medium text-[#FAF4E9] transition-opacity hover:opacity-95 disabled:opacity-50 whitespace-nowrap shrink-0"
          >
            <Send className="h-4 w-4" />
            <span>
              {publishing || signingIn
                ? 'Publishing…'
                : isEditingPublished
                  ? 'Save & Update'
                  : 'Publish Letter'}
            </span>
          </button>
        </div>
      </div>

      {/* Main Stationery Sheet */}
      <article className="stationery-sheet rounded-xl px-6 py-8 sm:px-12 sm:py-12">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="font-handwritten text-2xl text-[var(--ps-sheet-ink-2)]">
              For{' '}
              {recipientLabel ||
                (direction === 'from-neonate'
                  ? 'Unc'
                  : settings.recipientLabel || 'Neonate')}
              ,
            </p>
            <p className="mt-0.5 text-xs text-[var(--ps-sheet-muted)]">
              {formatReadableDate(todayIso)} · From{' '}
              {authorLabel ||
                (direction === 'from-neonate'
                  ? settings.recipientLabel || 'Neonate'
                  : 'Unc')}
            </p>
          </div>
          <PostmarkStamp
            dateText={todayIso}
            tone={direction === 'from-neonate' ? 'neonate' : 'unc'}
            className="hidden sm:inline-flex"
          />
        </div>

        {/* Quiet sender & recipient signature bar */}
        <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-y border-[var(--ps-sheet-border)] py-3 text-xs">
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-2">
              <label
                htmlFor="compose-recipient-label"
                className="text-[var(--ps-sheet-muted)]"
              >
                To:
              </label>
              <input
                id="compose-recipient-label"
                type="text"
                maxLength={50}
                value={recipientLabel}
                onChange={(e) => setRecipientLabel(e.target.value)}
                placeholder={direction === 'from-neonate' ? 'Unc' : 'Neonate'}
                className="w-28 rounded-md border border-[var(--ps-sheet-border)] bg-[var(--ps-sheet-bg)] px-2.5 py-1 text-xs text-[var(--ps-sheet-ink)] focus:border-[var(--ps-sheet-accent)] focus:outline-none"
              />
            </div>

            <div className="flex items-center gap-2">
              <label
                htmlFor="compose-author-label"
                className="text-[var(--ps-sheet-muted)]"
              >
                From:
              </label>
              <input
                id="compose-author-label"
                type="text"
                maxLength={50}
                value={authorLabel}
                onChange={(e) => setAuthorLabel(e.target.value)}
                placeholder={direction === 'from-neonate' ? 'Neonate' : 'Unc'}
                className="w-28 rounded-md border border-[var(--ps-sheet-border)] bg-[var(--ps-sheet-bg)] px-2.5 py-1 text-xs text-[var(--ps-sheet-ink)] focus:border-[var(--ps-sheet-accent)] focus:outline-none"
              />
            </div>
          </div>

          <div
            className="inline-flex rounded-lg border border-[var(--ps-sheet-border)] bg-[var(--ps-sheet-slip)]/75 p-0.5"
            role="tablist"
            aria-label="Correspondence direction"
          >
            {(
              [
                {
                  id: 'to-neonate' as const,
                  label: `Unc → ${settings.recipientLabel || 'Neonate'}`,
                },
                {
                  id: 'from-neonate' as const,
                  label: `${settings.recipientLabel || 'Neonate'} → Unc`,
                },
              ]
            ).map((opt) => {
              const active = direction === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => handleSelectDirection(opt.id)}
                  className={`relative rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    active
                      ? opt.id === 'from-neonate'
                        ? 'text-[var(--ps-sheet-olive)]'
                        : 'text-[var(--ps-sheet-accent)]'
                      : 'text-[var(--ps-sheet-muted)] hover:text-[var(--ps-sheet-ink)]'
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="compose-direction-pill"
                      transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
                      className="absolute inset-0 rounded-md bg-[var(--ps-sheet-bg)] shadow-sm"
                      aria-hidden="true"
                    />
                  )}
                  <span className="relative z-10">{opt.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="mt-6">
          <input
            type="text"
            maxLength={200}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Title of your letter…"
            aria-label="Letter title"
            className="w-full bg-transparent font-serif-editorial text-3xl font-medium tracking-tight text-[var(--ps-sheet-ink)] placeholder:text-[var(--ps-sheet-muted)] focus:outline-none sm:text-4xl"
          />
          <input
            type="text"
            maxLength={300}
            value={subtitle}
            onChange={(e) => setSubtitle(e.target.value)}
            placeholder="Optional opening note or subtitle…"
            aria-label="Letter subtitle"
            className="mt-2 w-full bg-transparent font-serif-editorial italic text-xl text-[var(--ps-sheet-ink-2)] placeholder:text-[var(--ps-sheet-muted)] focus:outline-none"
          />

          <div className="mt-4">
            <input
              type="text"
              maxLength={250}
              value={replyTitle}
              onChange={(e) => setReplyTitle(e.target.value)}
              placeholder="In reply to… (optional)"
              aria-label="In reply to"
              className="w-full rounded-lg border border-[var(--ps-sheet-border)] bg-[var(--ps-sheet-slip)]/55 px-3.5 py-2 text-xs text-[var(--ps-sheet-ink-2)] placeholder:text-[var(--ps-sheet-muted)] focus:border-[var(--ps-sheet-accent)] focus:outline-none"
            />
          </div>
        </div>

        <NotebookDivider variant="botanical" onPaper className="my-7" />

        <RichTextEditor
          value={contentHtml}
          onChange={setContentHtml}
          editorFont={settings.editorFont}
          fontSize={settings.fontSize}
          distractionFree={false}
          onToggleDistractionFree={() => setDistractionFree(true)}
          placeholder="Write whatever you'd like to say… take all the room you need."
        />

        <div className="mt-8 flex flex-wrap items-center justify-between gap-4 border-t border-[var(--ps-sheet-border)] pt-6">
          <div className="flex items-center gap-3 text-xs text-[var(--ps-sheet-muted)] tabular-nums">
            <BotanicalSprig className="h-7 w-7 text-[var(--ps-sheet-olive)] opacity-80" />
            <span>
              {words.toLocaleString()} {words === 1 ? 'word' : 'words'} · ~
              {readingMins} min read
            </span>
          </div>

          <button
            type="button"
            onClick={handlePublish}
            disabled={publishing || savingDraft || signingIn}
            className="inline-flex min-h-[44px] items-center gap-2.5 rounded-lg bg-[var(--ps-seal)] px-6 py-2.5 text-sm font-medium text-[#FAF4E9] transition-opacity hover:opacity-95 disabled:opacity-50 whitespace-nowrap shrink-0"
          >
            <WaxSealMark className="h-5 w-5" />
            <span>
              {publishing || signingIn
                ? 'Sealing & publishing…'
                : isEditingPublished
                  ? 'Save & Update Letter'
                  : 'Publish Letter in One Click'}
            </span>
          </button>
        </div>

        {!user && (
          <p className="mt-3 text-right text-xs text-[var(--ps-sheet-muted)]">
            Clicking Publish or Save Draft will ask you to sign in with Google
            once so your letter stays synced privately.
          </p>
        )}
      </article>

      <ConfirmModal
        open={confirmDelete}
        title="Delete this letter permanently?"
        description={`"${title || 'Untitled Letter'}" will be permanently erased from cloud storage.`}
        confirmLabel={deleting ? 'Deleting…' : 'Delete Permanently'}
        destructive
        onCancel={() => setConfirmDelete(false)}
        onConfirm={handleConfirmDelete}
      />
    </div>
  );
};
