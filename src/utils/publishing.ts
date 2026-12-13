import { sanitizeExternalUrl } from './sanitize';
import { slugify } from './text';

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
