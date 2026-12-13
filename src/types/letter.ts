export type LetterDirection = 'to-neonate' | 'from-neonate';

export interface RedditPostRef {
  title: string;
  username: string;
  subreddit: string;
  url: string;
  postDate: string;
  content: string;
  imageUrl: string;
}

export interface PublicLetter {
  id?: string;
  slug: string;
  title: string;
  subtitle: string;
  excerpt: string;
  contentHtml: string;
  wordCount: number;
  readingTimeMinutes: number;
  publishedAt: string;
  updatedAt: string;
  direction?: LetterDirection;
  authorUid?: string;
  authorLabel?: string;
  recipientLabel?: string;
  tags?: string[];
  status?: 'draft' | 'published' | 'unpublished';
  source?: 'cloud';
  redditPost: RedditPostRef;
}

export interface CloudLetterDoc {
  id: string;
  slug: string;
  title: string;
  subtitle: string;
  excerpt: string;
  contentHtml: string;
  wordCount: number;
  readingTimeMinutes: number;
  tags: string[];
  status: 'draft' | 'published' | 'unpublished';
  direction: LetterDirection;
  authorUid: string;
  authorLabel: string;
  recipientLabel: string;
  replyToTitle: string;
  replyToMeta: string;
  replyToUrl: string;
  replyToContent: string;
  createdAt: unknown;
  updatedAt: unknown;
  publishedAt: unknown;
}

export interface AccessConfigDoc {
  restrictToAllowlist: boolean;
  allowedEmails: string[];
  updatedByUid: string;
  updatedAt: unknown;
}

export type ThemeMode = 'dark' | 'light';
export type PaperStyleOption = 'cream' | 'dark';
export type FontSizeOption = 'small' | 'medium' | 'large';
export type EditorFontOption = 'serif' | 'sans' | 'mono';

export interface AppSettings {
  theme: ThemeMode;
  paperStyle: PaperStyleOption;
  fontSize: FontSizeOption;
  editorFont: EditorFontOption;
  showDropCaps: boolean;
  siteBaseUrl: string;
  recipientLabel: string;
}
