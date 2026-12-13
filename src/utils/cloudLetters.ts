import type { User } from 'firebase/auth';
import {
  deleteDoc,
  doc,
  getDoc,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import type {
  AccessConfigDoc,
  CloudLetterDoc,
  LetterDirection,
  PublicLetter,
} from '../types/letter';
import { sanitizeExternalUrl, sanitizeHtml } from './sanitize';
import {
  countWords,
  createExcerpt,
  estimateReadingTime,
  slugify,
} from './text';

// Synchronized verbatim with firebase-blueprint.json
export const BLUEPRINT_LIMITS = {
  ID_MAX: 128,
  ID_REGEX: /^[a-zA-Z0-9_-]{1,128}$/,
  SLUG_MAX: 120,
  SLUG_REGEX: /^[a-z0-9-]{1,120}$/,
  TITLE_MAX: 200,
  SUBTITLE_MAX: 300,
  EXCERPT_MAX: 400,
  CONTENT_HTML_MAX: 250000,
  WORD_COUNT_MAX: 100000,
  READING_TIME_MAX: 500,
  TAGS_MAX_ITEMS: 10,
  TAG_MAX_LEN: 40,
  AUTHOR_LABEL_MAX: 50,
  RECIPIENT_LABEL_MAX: 50,
  REPLY_TITLE_MAX: 250,
  REPLY_META_MAX: 200,
  REPLY_URL_MAX: 500,
  REPLY_CONTENT_MAX: 15000,
  ALLOWED_EMAILS_MAX: 10,
  EMAIL_MAX: 120,
} as const;

export interface PublishCloudLetterInput {
  id?: string;
  slug?: string;
  title: string;
  subtitle?: string;
  contentHtml: string;
  tags?: string[];
  direction: LetterDirection;
  authorLabel: string;
  recipientLabel: string;
  replyToTitle?: string;
  replyToMeta?: string;
  replyToUrl?: string;
  replyToContent?: string;
}

function clampString(val: string | undefined, max: number): string {
  return (val || '').trim().slice(0, max);
}

function buildSafeDocumentId(candidate?: string): string {
  const cleaned = (candidate || '').replace(/[^a-zA-Z0-9_-]/g, '-').slice(0, BLUEPRINT_LIMITS.ID_MAX);
  if (cleaned && BLUEPRINT_LIMITS.ID_REGEX.test(cleaned)) {
    return cleaned;
  }
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `ltr_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

function buildSafeSlug(candidate: string, fallbackTitle: string): string {
  const raw = slugify(candidate || fallbackTitle || 'untitled-letter');
  const sliced = raw.slice(0, BLUEPRINT_LIMITS.SLUG_MAX).replace(/-+$/g, '');
  return sliced && BLUEPRINT_LIMITS.SLUG_REGEX.test(sliced)
    ? sliced
    : 'untitled-letter';
}

function normalizeTags(tags?: string[]): string[] {
  if (!Array.isArray(tags)) return [];
  return Array.from(
    new Set(
      tags
        .filter((t): t is string => typeof t === 'string')
        .map((t) => t.trim().slice(0, BLUEPRINT_LIMITS.TAG_MAX_LEN))
        .filter(Boolean)
    )
  ).slice(0, BLUEPRINT_LIMITS.TAGS_MAX_ITEMS);
}

function timestampToIso(value: unknown, fallbackIso: string): string {
  if (value instanceof Timestamp) {
    return value.toDate().toISOString();
  }
  if (
    value &&
    typeof value === 'object' &&
    'toDate' in value &&
    typeof (value as { toDate: () => Date }).toDate === 'function'
  ) {
    return (value as { toDate: () => Date }).toDate().toISOString();
  }
  if (typeof value === 'string' && !Number.isNaN(Date.parse(value))) {
    return value;
  }
  return fallbackIso;
}

export function cloudDocToPublicLetter(data: CloudLetterDoc): PublicLetter {
  const nowIso = new Date().toISOString();
  const publishedAt = timestampToIso(
    data.publishedAt || data.createdAt,
    nowIso
  );
  const updatedAt = timestampToIso(data.updatedAt || data.publishedAt, publishedAt);

  return {
    id: data.id,
    slug: data.slug,
    title: data.title,
    subtitle: data.subtitle || '',
    excerpt: data.excerpt || createExcerpt(data.contentHtml, 190),
    contentHtml: sanitizeHtml(data.contentHtml),
    wordCount: data.wordCount || countWords(data.contentHtml, true),
    readingTimeMinutes:
      data.readingTimeMinutes ||
      estimateReadingTime(countWords(data.contentHtml, true)),
    publishedAt,
    updatedAt,
    direction: data.direction,
    authorUid: data.authorUid,
    authorLabel: data.authorLabel,
    recipientLabel: data.recipientLabel,
    tags: Array.isArray(data.tags) ? data.tags : [],
    status: data.status,
    source: 'cloud',
    redditPost: {
      title: data.replyToTitle || '',
      username: data.direction === 'to-neonate' ? data.recipientLabel : data.authorLabel,
      subreddit: data.replyToMeta || '',
      url: sanitizeExternalUrl(data.replyToUrl || ''),
      postDate: '',
      content: data.replyToContent || '',
      imageUrl: '',
    },
  };
}

async function saveCloudLetter(
  input: PublishCloudLetterInput,
  user: User,
  targetStatus: 'draft' | 'published',
  options?: { customPublishedAt?: Date }
): Promise<{ id: string; slug: string }> {
  const safeHtml = clampString(
    sanitizeHtml(input.contentHtml),
    BLUEPRINT_LIMITS.CONTENT_HTML_MAX
  );
  const cleanTitle = clampString(input.title, BLUEPRINT_LIMITS.TITLE_MAX);
  if (!cleanTitle) {
    throw new Error(
      targetStatus === 'draft'
        ? 'Please add a title before saving your draft.'
        : 'Please add a title before publishing your letter.'
    );
  }
  const words = Math.min(
    BLUEPRINT_LIMITS.WORD_COUNT_MAX,
    Math.max(0, Math.round(countWords(safeHtml, true)))
  );
  if (targetStatus === 'published' && words === 0) {
    throw new Error('Please write a few words before publishing.');
  }

  const readingTimeMinutes = Math.min(
    BLUEPRINT_LIMITS.READING_TIME_MAX,
    Math.max(1, Math.round(estimateReadingTime(words)))
  );
  const excerpt = clampString(
    createExcerpt(safeHtml, 190),
    BLUEPRINT_LIMITS.EXCERPT_MAX
  );
  const safeSlug = buildSafeSlug(input.slug || cleanTitle, cleanTitle);
  let targetId = buildSafeDocumentId(input.id);

  // Check if a document already exists at targetId
  const pathPrefix = 'letters';
  let existingData: CloudLetterDoc | null = null;
  try {
    const snap = await getDoc(doc(db, pathPrefix, targetId));
    if (snap.exists()) {
      const data = snap.data() as CloudLetterDoc;
      if (data.authorUid === user.uid) {
        existingData = data;
      } else {
        targetId = buildSafeDocumentId();
      }
    }
  } catch {
    if (!input.id) {
      targetId = buildSafeDocumentId();
    }
  }

  const cleanAuthor = clampString(
    input.authorLabel || (input.direction === 'from-neonate' ? 'Neonate' : 'Postscript'),
    BLUEPRINT_LIMITS.AUTHOR_LABEL_MAX
  );
  const cleanRecipient = clampString(
    input.recipientLabel || (input.direction === 'from-neonate' ? 'You' : 'Neonate'),
    BLUEPRINT_LIMITS.RECIPIENT_LABEL_MAX
  );

  const sharedFields = {
    slug: safeSlug,
    title: cleanTitle,
    subtitle: clampString(input.subtitle, BLUEPRINT_LIMITS.SUBTITLE_MAX),
    excerpt,
    contentHtml: safeHtml || '<p></p>',
    wordCount: words,
    readingTimeMinutes,
    tags: normalizeTags(input.tags),
    status: targetStatus,
    direction: input.direction,
    authorLabel: cleanAuthor || 'Neonate',
    recipientLabel: cleanRecipient || 'You',
    replyToTitle: clampString(input.replyToTitle, BLUEPRINT_LIMITS.REPLY_TITLE_MAX),
    replyToMeta: clampString(input.replyToMeta, BLUEPRINT_LIMITS.REPLY_META_MAX),
    replyToUrl: clampString(
      sanitizeExternalUrl(input.replyToUrl || ''),
      BLUEPRINT_LIMITS.REPLY_URL_MAX
    ),
    replyToContent: clampString(
      input.replyToContent,
      BLUEPRINT_LIMITS.REPLY_CONTENT_MAX
    ),
  };

  const docRef = doc(db, pathPrefix, targetId);

  if (existingData) {
    const nextPublishedAt =
      existingData.publishedAt != null
        ? existingData.publishedAt
        : targetStatus === 'published'
          ? serverTimestamp()
          : null;
    try {
      await updateDoc(docRef, {
        ...sharedFields,
        updatedAt: serverTimestamp(),
        publishedAt: nextPublishedAt,
      });
      return { id: targetId, slug: safeSlug };
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `${pathPrefix}/${targetId}`);
    }
  } else {
    const customDate = options?.customPublishedAt;
    const validCustomDate =
      customDate && !Number.isNaN(customDate.getTime()) && customDate.getTime() <= Date.now()
        ? Timestamp.fromDate(customDate)
        : null;

    const newDoc: CloudLetterDoc = {
      id: targetId,
      ...sharedFields,
      authorUid: user.uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
      publishedAt:
        targetStatus === 'published'
          ? validCustomDate || serverTimestamp()
          : null,
    };
    try {
      await setDoc(docRef, newDoc);
      return { id: targetId, slug: safeSlug };
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `${pathPrefix}/${targetId}`);
    }
  }
}

export async function publishLetterToCloud(
  input: PublishCloudLetterInput,
  user: User
): Promise<{ id: string; slug: string }> {
  return saveCloudLetter(input, user, 'published');
}

export async function saveCloudDraft(
  input: PublishCloudLetterInput,
  user: User
): Promise<{ id: string; slug: string }> {
  return saveCloudLetter(input, user, 'draft');
}

export async function importArchiveLettersToCloud(
  archiveLetters: PublicLetter[],
  existingCloudSlugs: Set<string>,
  adminUser: User
): Promise<number> {
  let importedCount = 0;
  for (const item of archiveLetters) {
    if (existingCloudSlugs.has(item.slug)) continue;
    const safeId = buildSafeDocumentId(`archive_${item.slug}`);
    const parsedDate = Date.parse(item.publishedAt);
    const customPublishedAt = !Number.isNaN(parsedDate)
      ? new Date(parsedDate)
      : undefined;

    const replyMeta = [
      item.redditPost?.subreddit || '',
      item.redditPost?.postDate || '',
    ]
      .filter(Boolean)
      .join(' · ');

    await saveCloudLetter(
      {
        id: safeId,
        slug: item.slug,
        title: item.title,
        subtitle: item.subtitle,
        contentHtml: item.contentHtml,
        tags: item.tags || [],
        direction: item.direction || 'to-neonate',
        authorLabel: item.authorLabel || 'Postscript',
        recipientLabel: item.recipientLabel || 'Neonate',
        replyToTitle: item.redditPost?.title || '',
        replyToMeta: replyMeta,
        replyToUrl: item.redditPost?.url || '',
        replyToContent: item.redditPost?.content || '',
      },
      adminUser,
      'published',
      { customPublishedAt }
    );
    importedCount += 1;
  }
  return importedCount;
}

export async function unpublishCloudLetter(letterId: string): Promise<void> {
  const path = `letters/${letterId}`;
  try {
    await updateDoc(doc(db, 'letters', letterId), {
      status: 'unpublished',
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteCloudLetter(letterId: string): Promise<void> {
  const path = `letters/${letterId}`;
  try {
    await deleteDoc(doc(db, 'letters', letterId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function loadAccessConfig(): Promise<AccessConfigDoc | null> {
  try {
    const snap = await getDoc(doc(db, 'config', 'access'));
    if (!snap.exists()) return null;
    return snap.data() as AccessConfigDoc;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, 'config/access');
  }
}

export async function saveAccessConfig(
  restrictToAllowlist: boolean,
  emails: string[],
  adminUid: string
): Promise<void> {
  const cleanedEmails = Array.from(
    new Set(
      emails
        .map((e) => e.trim().toLowerCase().slice(0, BLUEPRINT_LIMITS.EMAIL_MAX))
        .filter((e) => e.includes('@'))
    )
  ).slice(0, BLUEPRINT_LIMITS.ALLOWED_EMAILS_MAX);

  const payload: AccessConfigDoc = {
    restrictToAllowlist: true,
    allowedEmails: cleanedEmails,
    updatedByUid: adminUid,
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'config', 'access'), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'config/access');
  }
}
