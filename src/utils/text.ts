export function htmlToPlainText(html: string): string {
  if (!html) return '';
  if (typeof DOMParser === 'undefined') {
    return html
      .replace(/<script[\s\S]*?<\/script>/gi, ' ')
      .replace(/<style[\s\S]*?<\/style>/gi, ' ')
      .replace(/<\/(p|h1|h2|h3|blockquote|li|br)>/gi, '\n\n')
      .replace(/<[^>]+>/g, ' ')
      .replace(/[ \t]+/g, ' ')
      .replace(/\n{3,}/g, '\n\n')
      .trim();
  }
  const doc = new DOMParser().parseFromString(html, 'text/html');
  const blocks: string[] = [];

  const walk = (node: Node) => {
    if (node.nodeType === Node.TEXT_NODE) {
      return node.textContent || '';
    }
    if (node.nodeType !== Node.ELEMENT_NODE) {
      return '';
    }
    const el = node as HTMLElement;
    const tag = el.tagName.toLowerCase();
    if (tag === 'br') return '\n';

    let inner = '';
    el.childNodes.forEach((child) => {
      inner += walk(child);
    });

    if (['p', 'h1', 'h2', 'h3', 'blockquote', 'li'].includes(tag)) {
      const cleaned = inner.replace(/\s+/g, ' ').trim();
      if (cleaned) blocks.push(cleaned);
      return '';
    }
    return inner;
  };

  walk(doc.body);
  if (blocks.length > 0) {
    return blocks.join('\n\n');
  }
  return (doc.body.textContent || '').trim();
}

export function countWords(htmlOrText: string, isHtml = true): number {
  const text = isHtml ? htmlToPlainText(htmlOrText) : htmlOrText;
  const trimmed = text.trim();
  if (!trimmed) return 0;
  return trimmed.split(/\s+/).filter(Boolean).length;
}

export function estimateReadingTime(words: number): number {
  if (words <= 0) return 1;
  return Math.max(1, Math.ceil(words / 220));
}

export function createExcerpt(html: string, maxLength = 175): string {
  const plain = htmlToPlainText(html).replace(/\s+/g, ' ').trim();
  if (!plain) return 'An unwritten page waiting for words.';
  if (plain.length <= maxLength) return plain;
  const clipped = plain.slice(0, maxLength);
  const lastSpace = clipped.lastIndexOf(' ');
  return `${(lastSpace > 80 ? clipped.slice(0, lastSpace) : clipped).trim()}…`;
}

export function slugify(input: string): string {
  const base = (input || '')
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9\s-]/g, '')
    .trim()
    .replace(/[\s_-]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return base || 'untitled-letter';
}

export function formatReadableDate(iso: string | null | undefined): string {
  if (!iso) return '—';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });
}
