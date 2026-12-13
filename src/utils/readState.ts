const READ_SLUGS_KEY = 'postscript_read_slugs_v1';

export function getReadSlugs(): Set<string> {
  try {
    const raw = localStorage.getItem(READ_SLUGS_KEY);
    if (!raw) return new Set();
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return new Set();
    return new Set(parsed.filter((s): s is string => typeof s === 'string'));
  } catch {
    return new Set();
  }
}

export function markSlugRead(slug: string): Set<string> {
  const current = getReadSlugs();
  if (!slug || current.has(slug)) return current;
  current.add(slug);
  try {
    localStorage.setItem(READ_SLUGS_KEY, JSON.stringify(Array.from(current)));
  } catch {
    // Ignore storage quota restrictions
  }
  return current;
}
