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
  hasPasscodeSession?: boolean;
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
const PASSCODE_SALT = 'postscript-correspondence-v1:';
const EXPECTED_PASSCODE_HASH =
  '0d4c4ee51a8fef7094c11fc36656383be0c3a5fcfff7262249b8b1515409397d';

function validateSessionCreate(
  auth: SimAuth | null,
  sessionId: string,
  payload: Record<string, unknown>,
  sha256Hex: (input: string) => string
): ValidationResult {
  if (!auth) {
    return { allowed: false, reason: 'Unauthenticated session create rejected' };
  }
  if (!VALID_ID_RE.test(sessionId) || auth.uid !== sessionId) {
    return { allowed: false, reason: 'Session ID must match auth.uid' };
  }
  const keys = Object.keys(payload);
  if (
    keys.length !== 3 ||
    !keys.includes('uid') ||
    !keys.includes('passcode') ||
    !keys.includes('createdAt')
  ) {
    return { allowed: false, reason: 'Invalid session keys' };
  }
  if (payload.uid !== auth.uid || payload.createdAt !== SERVER_TIME_SENTINEL) {
    return { allowed: false, reason: 'Session UID or timestamp invalid' };
  }
  if (typeof payload.passcode !== 'string' || payload.passcode.length < 1) {
    return { allowed: false, reason: 'Missing passcode' };
  }
  if (sha256Hex(`${PASSCODE_SALT}${payload.passcode}`) !== EXPECTED_PASSCODE_HASH) {
    return { allowed: false, reason: 'Invalid room passcode rejected' };
  }
  return { allowed: true };
}

function validateLetterCreate(
  auth: SimAuth | null,
  letterId: string,
  payload: Record<string, unknown>
): ValidationResult {
  if (!auth) {
    return { allowed: false, reason: 'Unauthenticated write rejected' };
  }
  const normalizedEmail = auth.email.toLowerCase();
  const isOwner = auth.emailVerified && normalizedEmail === ADMIN_EMAIL;
  const isPartner = auth.emailVerified && normalizedEmail === PARTNER_EMAIL;
  const isPasscodeUser = Boolean(auth.hasPasscodeSession);
  const isAllowed = isOwner || isPartner || isPasscodeUser;
  if (!isAllowed) {
    return { allowed: false, reason: 'Not an approved correspondent or unlocked session' };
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
  const unlockedAnonUser: SimAuth = {
    uid: 'anon_neonate_456',
    email: '',
    emailVerified: false,
    hasPasscodeSession: true,
  };
  const unverifiedAnonWithoutSession: SimAuth = {
    uid: 'anon_stranger_789',
    email: '',
    emailVerified: false,
    hasPasscodeSession: false,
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

  const mockSha = (input: string) =>
    input === `${PASSCODE_SALT}Cai-Wei` ? EXPECTED_PASSCODE_HASH : '0000';

  const cases: Array<{ name: string; passIfAllowed: boolean; res: ValidationResult }> = [
    {
      name: 'Valid verified partner publish succeeds',
      passIfAllowed: true,
      res: validateLetterCreate(verifiedUser, 'ltr_test_01', makeValidPayload(verifiedUser.uid)),
    },
    {
      name: 'Passcode-unlocked anonymous session can publish without Google signup',
      passIfAllowed: true,
      res: validateLetterCreate(unlockedAnonUser, 'ltr_test_01', makeValidPayload(unlockedAnonUser.uid)),
    },
    {
      name: 'Valid passcode session create succeeds',
      passIfAllowed: true,
      res: validateSessionCreate(
        unverifiedAnonWithoutSession,
        unverifiedAnonWithoutSession.uid,
        {
          uid: unverifiedAnonWithoutSession.uid,
          passcode: 'Cai-Wei',
          createdAt: SERVER_TIME_SENTINEL,
        },
        mockSha
      ),
    },
    {
      name: 'Wrong passcode session create rejected',
      passIfAllowed: false,
      res: validateSessionCreate(
        unverifiedAnonWithoutSession,
        unverifiedAnonWithoutSession.uid,
        {
          uid: unverifiedAnonWithoutSession.uid,
          passcode: 'wrong-pass',
          createdAt: SERVER_TIME_SENTINEL,
        },
        mockSha
      ),
    },
    {
      name: 'Anonymous user without passcode session rejected',
      passIfAllowed: false,
      res: validateLetterCreate(
        unverifiedAnonWithoutSession,
        'ltr_test_01',
        makeValidPayload(unverifiedAnonWithoutSession.uid)
      ),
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
