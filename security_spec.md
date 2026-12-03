# Pull & Flow Security Specification (Phase 0 TDD)

## 1. Data Invariants

1. **Strict Ownership Isolation**: Every document under `/users/{userId}/cards/{cardId}`, `/users/{userId}/settings/{settingId}`, and `/users/{userId}/flushes/{flushId}` belongs exclusively to `userId`. Only an authenticated, email-verified user with `request.auth.uid == userId` and `data.ownerId == request.auth.uid` may read or write.
2. **No PII Exposure**: Zero email addresses, phone numbers, or addresses are stored in Firestore documents; only the opaque Firebase Auth UID (`ownerId`).
3. **Immutable Ownership & Timestamps**: `ownerId` and `createdAt` can never be altered after document creation. `createdAt` must equal `request.time` on create; `updatedAt` must equal `request.time` on create and update.
4. **Strict Key & Type Enforcement**: No shadow/ghost fields allowed on create (`hasAll` + `hasOnly`) or update (`affectedKeys().hasOnly(...)`). All strings have strict `.size()` bounds and all IDs match `^[a-zA-Z0-9_-]+$`.
5. **Immutable Weekly Flushes**: Once a `WeeklyFlush` document is created, it cannot be updated (`allow update: if false`), preserving historical integrity.
6. **Bounded Arrays**: `completedTitles` in `WeeklyFlush` is capped at `<= 100` items and checked for element type (`size() == 0 || completedTitles[0] is string`).

## 2. The "Dirty Dozen" Adversarial Payloads (Must Return PERMISSION_DENIED)

1. **Cross-User Read (`get`/`list`)**: User B (`uid-b`) attempts to read `/users/uid-a/cards/card-1`.
2. **Unverified Email Write**: Authenticated user with `email_verified: false` attempts to create a card under their own `/users/{uid}/cards/card-1`.
3. **Identity Spoofing on Create**: User A creates `/users/uid-a/cards/card-1` with `{ ownerId: "uid-b", ... }`.
4. **Shadow Field Injection on Create**: User A creates a card with all valid fields plus `{ isAdmin: true }`.
5. **Shadow Field Injection on Update**: User A updates a valid card adding `{ ghostFlag: true }`.
6. **Owner Tampering on Update**: User A updates `/users/uid-a/cards/card-1` changing `ownerId` to `"uid-b"`.
7. **Timestamp Forgery on Create**: User A creates a card with client-forged `createdAt` instead of `request.time`.
8. **Invalid Document ID Poisoning**: User A creates `/users/uid-a/cards/bad$id..with..chars` or a 200-char ID.
9. **Oversized Title Resource Poisoning**: User A creates/updates a card with a 500-character `title` (exceeds `maxLength: 160`).
10. **Invalid Enum Injection**: User A updates a card with `{ column: "overdue_red" }` or `{ lane: "other" }`.
11. **Settings Cap & Type Bypass**: User A writes `/users/uid-a/settings/board` with `{ deepWorkWipCap: 99 }`, injects a non-boolean into `showLifeLane` or `showWaitingTray`, or writes to an unauthorized setting ID `/users/uid-a/settings/other`.
12. **Flush Mutation Attack**: User A attempts to `update` an existing `/users/uid-a/flushes/flush-1` document or create a flush with `completedTitles.size() > 100`.
