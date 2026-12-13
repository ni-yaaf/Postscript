import type { Letter, PublicLetter, PublicLettersIndex } from '../types/letter';
import { sanitizeExternalUrl, sanitizeHtml } from './sanitize';
import {
  countWords,
  createExcerpt,
  estimateReadingTime,
  slugify,
} from './text';

export function isLetterIncludedInPublicBuild(letter: Letter): boolean {
  return (
    letter.status === 'ready' ||
    letter.status === 'pending' ||
    letter.status === 'published' ||
    letter.status === 'updated'
  );
}

export function letterToPublicLetter(letter: Letter): PublicLetter {
  const safeHtml = sanitizeHtml(letter.contentHtml);
  const words = countWords(safeHtml, true);
  const now = new Date().toISOString();
  return {
    slug: slugify(letter.slug || letter.title),
    title: letter.title.trim() || 'Untitled Letter',
    subtitle: letter.subtitle.trim(),
    excerpt: createExcerpt(safeHtml, 190),
    contentHtml: safeHtml,
    wordCount: words,
    readingTimeMinutes: estimateReadingTime(words),
    publishedAt: letter.publication.publishedAt || now,
    updatedAt: letter.updatedAt || now,
    redditPost: {
      title: letter.redditPost.title.trim(),
      username: letter.redditPost.username.trim(),
      subreddit: letter.redditPost.subreddit.trim(),
      url: sanitizeExternalUrl(letter.redditPost.url),
      postDate: letter.redditPost.postDate.trim(),
      content: letter.redditPost.content.trim(),
      imageUrl: sanitizeExternalUrl(letter.redditPost.imageUrl),
    },
  };
}

export function buildPublicLettersIndex(letters: Letter[]): PublicLettersIndex {
  const publicLetters = letters
    .filter(isLetterIncludedInPublicBuild)
    .map(letterToPublicLetter)
    .sort(
      (a, b) =>
        new Date(b.publishedAt).getTime() - new Date(a.publishedAt).getTime()
    );

  return {
    version: 1,
    updatedAt: new Date().toISOString(),
    letters: publicLetters,
  };
}

export function triggerDownload(
  content: Blob | string,
  filename: string,
  mimeType = 'text/plain;charset=utf-8'
): void {
  const blob =
    content instanceof Blob ? content : new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function buildPublicShareUrl(
  slug: string,
  configuredSiteBaseUrl?: string
): string {
  const cleanSlug = slugify(slug);
  if (configuredSiteBaseUrl && sanitizeExternalUrl(configuredSiteBaseUrl)) {
    const normalized = configuredSiteBaseUrl.replace(/\/+$/, '');
    return `${normalized}/letters/${cleanSlug}/`;
  }
  const base = (import.meta.env.BASE_URL || '/').replace(/\/+$/, '');
  return `${window.location.origin}${base}/letters/${cleanSlug}/`;
}
