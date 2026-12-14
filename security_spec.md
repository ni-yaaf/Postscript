# Security Specification & Red-Team Audit Plan

## Phase 1: Data Invariants
1. **Identity Integrity**: Every letter document in `/letters/{letterId}` MUST bind `authorUid == request.auth.uid` on creation and preserve `authorUid == existing().authorUid` immutably on update.
2. **Fail-Closed Correspondent & Passcode Session Gate**: Every read and write on `/letters/{letterId}` MUST require `request.auth != null` AND match either a verified correspondent (`niyaaf18@gmail.com`, `sara@uberkreativ.com`, or admin-allowlisted email with `email_verified == true`) OR hold a valid `/sessions/{request.auth.uid}` record minted strictly by verifying the salted SHA-256 hash of the room passcode in `firestore.rules`.
3. **Draft Privacy**: Documents with `status == 'draft'` or `status == 'unpublished'` MUST NEVER be readable (`get` or `list`) by anyone other than the author (`authorUid == request.auth.uid`) or the bootstrapped admin (`niyaaf18@gmail.com`).
4. **PII Isolation**: `/letters/{letterId}` MUST NOT store email addresses, phone numbers, or addresses. `/config/access` (which stores optional `allowedEmails`) MUST be readable and writable ONLY by the verified admin.
5. **Temporal Integrity**: `createdAt` and `updatedAt` MUST equal `request.time` on creation; `createdAt` MUST remain immutable and `updatedAt` MUST equal `request.time` on update.
6. **Strict Schema & Bounds**: Exact key sets enforced (`hasAll` + `hasOnly`), string `size()` caps on all fields, regex path ID hardening (`^[a-zA-Z0-9_-]+$`), slug regex (`^[a-z0-9-]+$`), and bounded `tags` array (`<= 10`).

## Phase 0: The "Dirty Dozen" Adversarial Payloads
1. **Unauthenticated Write**: Creating a letter when `request.auth == null` -> `PERMISSION_DENIED`.
2. **Unverified Email Spoof**: Admin email `niyaaf18@gmail.com` with `email_verified: false` -> `PERMISSION_DENIED`.
3. **Author UID Spoofing**: Signed-in user A creates a letter with `authorUid: "userB"` -> `PERMISSION_DENIED`.
4. **Ghost / Shadow Field Injection**: Creating/updating a letter with an undeclared field `isAdminApproved: true` -> `PERMISSION_DENIED`.
5. **Path ID Poisoning**: Document ID containing `/` or spaces or > 128 chars -> `PERMISSION_DENIED`.
6. **Cross-Author Draft Scraping (`list`)**: User B runs an unfiltered `list` on `/letters` without `where('status', '==', 'published')` or `where('authorUid', '==', uid)` -> `PERMISSION_DENIED`.
7. **Cross-Author Draft `get`**: User B attempts `get` on User A's draft (`status == 'draft'`) -> `PERMISSION_DENIED`.
8. **Cross-Author Mutation**: User B attempts `update` or `delete` on User A's published letter -> `PERMISSION_DENIED`.
9. **Client Timestamp Forgery**: Creating a letter with backdated `createdAt` (`!== request.time`) -> `PERMISSION_DENIED`.
10. **Immutable `createdAt` / `authorUid` Tampering**: Updating a letter and mutating `createdAt` or `authorUid` -> `PERMISSION_DENIED`.
11. **Oversized Denial-of-Wallet Payload**: `contentHtml` > 250,000 chars or `tags.size()` > 10 -> `PERMISSION_DENIED`.
12. **Non-Admin `/config/access` Read/Write**: Non-admin reads or modifies `/config/access` allowlist -> `PERMISSION_DENIED`.
