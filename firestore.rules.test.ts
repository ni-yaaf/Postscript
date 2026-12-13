/**
 * Phase 0 Dirty Dozen & Blueprint Invariant Verification Suite
 * Mirrors firebase-blueprint.json bounds and firestore.rules validation invariants.
 * Run with: npx tsx firestore.rules.test.ts
 */

type ValidationResult = { allowed: boolean; reason?: string };

interface SimAuth {
  uid: string;
  email: string;
  emailVerified: boolean;
}

const VALID_ID_RE = /^[a-zA-Z0-9_-]{1,128}$/;
const VALID_SLUG_RE = /^[a-z0-9-]{1,120}$/;
const ADMIN_EMAIL = 'niyaaf18@gmail.com';
const REQUIRED_LETTER_KEYS = [
  'id',
  'slug',
  'title',
  'subtitle',
  'excerpt',
  'contentHtml',
  'wordCount',
  'readingTimeMinutes',
  'tags',
  'status',
  'direction',
  'authorUid',
  'authorLabel',
  'recipientLabel',
  'replyToTitle',
  'replyToMeta',
  'replyToUrl',
  'replyToContent',
  'createdAt',
  'updatedAt',
  'publishedAt',
] as const;

const SERVER_TIME_SENTINEL = '__SERVER_TIME__';

const PARTNER_EMAIL = 'sara@uberkreativ.com';

function validateLetterCreate(
  auth: SimAuth | null,
  letterId: string,
  payload: Record<string, unknown>
): ValidationResult {
  if (!auth || !auth.emailVerified) {
    return { allowed: false, reason: 'Unauthenticated or unverified email' };
  }
  const normalizedEmail = auth.email.toLowerCase();
  const isOwner = normalizedEmail === ADMIN_EMAIL;
  const isPartner = normalizedEmail === PARTNER_EMAIL;
  const isAllowed = isOwner || isPartner;
  if (!isAllowed) {
    return { allowed: false, reason: 'Email not in fail-closed allowlist' };
  }
  if (!VALID_ID_RE.test(letterId)) {
    return { allowed: false, reason: 'Invalid letterId path variable' };
  }
  const keys = Object.keys(payload);
  for (const req of REQUIRED_LETTER_KEYS) {
    if (!keys.includes(req)) {
      return { allowed: false, reason: `Missing required key: ${req}` };
    }
  }
  for (const key of keys) {
    if (!(REQUIRED_LETTER_KEYS as readonly string[]).includes(key)) {
      return { allowed: false, reason: `Ghost/shadow key rejected: ${key}` };
    }
  }
  if (payload.id !== letterId) {
    return { allowed: false, reason: 'Document id mismatch' };
  }
  if (typeof payload.slug !== 'string' || !VALID_SLUG_RE.test(payload.slug)) {
    return { allowed: false, reason: 'Invalid slug' };
  }
  if (
    typeof payload.title !== 'string' ||
    payload.title.length < 1 ||
    payload.title.length > 200
  ) {
    return { allowed: false, reason: 'Invalid title bounds' };
  }
  if (
    typeof payload.contentHtml !== 'string' ||
    payload.contentHtml.length < 1 ||
    payload.contentHtml.length > 250000
  ) {
    return { allowed: false, reason: 'Invalid contentHtml bounds' };
  }
  if (!Array.isArray(payload.tags) || payload.tags.length > 10) {
    return { allowed: false, reason: 'Invalid tags array' };
  }
  if (payload.authorUid !== auth.uid) {
    return { allowed: false, reason: 'Author UID spoofing rejected' };
  }
  if (
    payload.createdAt !== SERVER_TIME_SENTINEL ||
    payload.updatedAt !== SERVER_TIME_SENTINEL
  ) {
    return { allowed: false, reason: 'Client timestamp forgery rejected' };
  }
  if (payload.status === 'published') {
    const validAdminTimestamp =
      isOwner &&
      payload.publishedAt instanceof Date &&
      payload.publishedAt.getTime() <= Date.now();
    if (payload.publishedAt !== SERVER_TIME_SENTINEL && !validAdminTimestamp) {
      return { allowed: false, reason: 'Published timestamp must equal request.time' };
    }
  }
  return { allowed: true };
}

function makeValidPayload(uid: string, id = 'ltr_test_01'): Record<string, unknown> {
  return {
    id,
    slug: 'quiet-reply',
    title: 'A Quiet Reply',
    subtitle: 'For the evening',
    excerpt: 'Thank you for writing...',
    contentHtml: '<p>Thank you for writing.</p>',
    wordCount: 4,
    readingTimeMinutes: 1,
    tags: ['Reflection'],
    status: 'published',
    direction: 'from-neonate',
    authorUid: uid,
    authorLabel: 'Neonate',
    recipientLabel: 'Unc',
    replyToTitle: '',
    replyToMeta: '',
    replyToUrl: '',
    replyToContent: '',
    createdAt: SERVER_TIME_SENTINEL,
    updatedAt: SERVER_TIME_SENTINEL,
    publishedAt: SERVER_TIME_SENTINEL,
  };
}

function runSuite(): void {
  const verifiedUser: SimAuth = {
    uid: 'user_neonate_123',
    email: 'sara@uberkreativ.com',
    emailVerified: true,
  };
  const outsiderUser: SimAuth = {
    uid: 'user_stranger_999',
    email: 'stranger@gmail.com',
    emailVerified: true,
  };
  const unverifiedSpoof: SimAuth = {
    uid: 'spoof_admin',
    email: ADMIN_EMAIL,
    emailVerified: false,
  };

  const cases: Array<{ name: string; passIfAllowed: boolean; res: ValidationResult }> = [
    {
      name: 'Valid verified partner publish succeeds',
      passIfAllowed: true,
      res: validateLetterCreate(verifiedUser, 'ltr_test_01', makeValidPayload(verifiedUser.uid)),
    },
    {
      name: 'Unapproved outsider email rejected',
      passIfAllowed: false,
      res: validateLetterCreate(outsiderUser, 'ltr_test_01', makeValidPayload(outsiderUser.uid)),
    },
    {
      name: '1. Unauthenticated write rejected',
      passIfAllowed: false,
      res: validateLetterCreate(null, 'ltr_test_01', makeValidPayload('anon')),
    },
    {
      name: '2. Unverified email spoof rejected',
      passIfAllowed: false,
      res: validateLetterCreate(unverifiedSpoof, 'ltr_test_01', makeValidPayload(unverifiedSpoof.uid)),
    },
    {
      name: '3. Author UID spoofing rejected',
      passIfAllowed: false,
      res: validateLetterCreate(verifiedUser, 'ltr_test_01', makeValidPayload('someone_else')),
    },
    {
      name: '4. Ghost shadow field rejected',
      passIfAllowed: false,
      res: validateLetterCreate(verifiedUser, 'ltr_test_01', {
        ...makeValidPayload(verifiedUser.uid),
        isAdminApproved: true,
      }),
    },
    {
      name: '5. Path ID poisoning rejected',
      passIfAllowed: false,
      res: validateLetterCreate(verifiedUser, 'bad id/with spaces', makeValidPayload(verifiedUser.uid, 'bad id/with spaces')),
    },
    {
      name: '9. Client timestamp forgery rejected',
      passIfAllowed: false,
      res: validateLetterCreate(verifiedUser, 'ltr_test_01', {
        ...makeValidPayload(verifiedUser.uid),
        createdAt: '2020-01-01T00:00:00Z',
      }),
    },
    {
      name: '11. Oversized Denial-of-Wallet contentHtml rejected',
      passIfAllowed: false,
      res: validateLetterCreate(verifiedUser, 'ltr_test_01', {
        ...makeValidPayload(verifiedUser.uid),
        contentHtml: 'x'.repeat(250001),
      }),
    },
  ];

  for (const c of cases) {
    if (c.res.allowed !== c.passIfAllowed) {
      throw new Error(`Security spec check failed [${c.name}]: ${JSON.stringify(c.res)}`);
    }
  }
  console.log(`Passed ${cases.length} security rule invariant checks.`);
}

// Execute when run directly via tsx
if (typeof window === 'undefined') {
  runSuite();
}
