import { useCallback, useEffect, useState } from 'react';

export type AppRoute =
  | { name: 'reading-room' }
  | { name: 'compose'; replyToTitle?: string; replyToSlug?: string }
  | { name: 'compose-edit'; cloudId: string }
  | { name: 'public-letter'; slug: string }
  | { name: 'settings' };

function getBasePrefix(): string {
  const base = import.meta.env.BASE_URL || '/';
  return base.endsWith('/') ? base.slice(0, -1) : base;
}

export function parseRouteFromLocation(): AppRoute {
  const basePrefix = getBasePrefix();
  let path = window.location.pathname;
  if (basePrefix && path.startsWith(basePrefix)) {
    path = path.slice(basePrefix.length) || '/';
  }

  // Support hash routes like #/letters/slug for static bookmarking
  const hash = window.location.hash;
  if (hash && hash.startsWith('#/')) {
    path = hash.slice(1);
  }

  const [pathOnly, queryPart] = path.split('?');
  const normalized = pathOnly.replace(/\/+$/, '') || '/';
  const searchParams = new URLSearchParams(queryPart || window.location.search);

  if (normalized.startsWith('/letters/')) {
    const slug = decodeURIComponent(normalized.slice('/letters/'.length));
    if (slug) return { name: 'public-letter', slug };
  }
  if (normalized.startsWith('/compose/edit/')) {
    const cloudId = decodeURIComponent(
      normalized.slice('/compose/edit/'.length)
    );
    if (cloudId) return { name: 'compose-edit', cloudId };
  }
  if (normalized === '/compose') {
    const replyToTitle = searchParams.get('replyToTitle') || undefined;
    const replyToSlug = searchParams.get('replyToSlug') || undefined;
    return { name: 'compose', replyToTitle, replyToSlug };
  }
  if (normalized === '/settings' || normalized === '/desk/settings') {
    return { name: 'settings' };
  }

  return { name: 'reading-room' };
}

export function routeToPath(route: AppRoute): string {
  const basePrefix = getBasePrefix();
  let sub = '/';
  switch (route.name) {
    case 'reading-room':
      sub = '/';
      break;
    case 'compose': {
      const params = new URLSearchParams();
      if (route.replyToTitle) params.set('replyToTitle', route.replyToTitle);
      if (route.replyToSlug) params.set('replyToSlug', route.replyToSlug);
      const qs = params.toString();
      sub = qs ? `/compose?${qs}` : '/compose';
      break;
    }
    case 'compose-edit':
      sub = `/compose/edit/${encodeURIComponent(route.cloudId)}`;
      break;
    case 'public-letter':
      sub = `/letters/${encodeURIComponent(route.slug)}/`;
      break;
    case 'settings':
      sub = '/settings';
      break;
  }
  return `${basePrefix}${sub}`;
}

export function useRouter() {
  const [route, setRoute] = useState<AppRoute>(() => parseRouteFromLocation());

  useEffect(() => {
    const handleChange = () => {
      setRoute(parseRouteFromLocation());
    };
    window.addEventListener('popstate', handleChange);
    window.addEventListener('hashchange', handleChange);
    return () => {
      window.removeEventListener('popstate', handleChange);
      window.removeEventListener('hashchange', handleChange);
    };
  }, []);

  const navigate = useCallback((nextRoute: AppRoute) => {
    const nextUrl = routeToPath(nextRoute);
    if (
      window.location.pathname + window.location.search !== nextUrl ||
      window.location.hash
    ) {
      window.history.pushState(null, '', nextUrl);
    }
    setRoute(nextRoute);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  return { route, navigate };
}
