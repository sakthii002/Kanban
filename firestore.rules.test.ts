import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const rulesPath = path.resolve(process.cwd(), 'firestore.rules');
const blueprintPath = path.resolve(process.cwd(), 'firebase-blueprint.json');

test('firestore.rules enforces all Eight Pillars and Dirty Dozen invariants', () => {
  const rules = fs.readFileSync(rulesPath, 'utf8');
  const blueprint = JSON.parse(fs.readFileSync(blueprintPath, 'utf8'));

  // 1. Rules v2 and default-deny safety net
  assert.match(rules, /rules_version\s*=\s*'2';/);
  assert.match(rules, /match \/\{document=\*\*\}\s*\{\s*allow read, write: if false;/);

  // 2. Every blueprint collection has an explicit match block
  const expectedCollections = Object.keys(blueprint.firestore);
  assert.deepEqual(expectedCollections.sort(), [
    '/users/{userId}/cards/{cardId}',
    '/users/{userId}/flushes/{flushId}',
    '/users/{userId}/settings/{settingId}',
  ]);
  for (const colPath of expectedCollections) {
    assert.ok(rules.includes(`match ${colPath}`), `Missing match block for ${colPath}`);
  }

  // 3. Verified email gate for writes (Dirty Dozen #2)
  assert.match(rules, /request\.auth\.token\.email_verified == true/);

  // 4. Path variable hardening & ID regex (Dirty Dozen #8)
  assert.match(rules, /function isValidId\(id\)/);
  assert.match(rules, /id\.matches\('\^\[a-zA-Z0-9_\\\\-\]\+\$'\)/);

  // 5. Strict key allowlisting & shadow field prevention (Dirty Dozen #4 & #5)
  assert.match(rules, /data\.keys\(\)\.hasAll\(/);
  assert.match(rules, /data\.keys\(\)\.hasOnly\(/);
  assert.match(rules, /incoming\(\)\.diff\(existing\(\)\)\.affectedKeys\(\)\.hasOnly\(/);

  // 6. Owner immutability & identity integrity (Dirty Dozen #1, #3, #6)
  assert.match(rules, /data\.ownerId == request\.auth\.uid/);
  assert.match(rules, /incoming\(\)\.ownerId == existing\(\)\.ownerId/);

  // 7. Temporal integrity using request.time (Dirty Dozen #7)
  assert.match(rules, /incoming\(\)\.createdAt == request\.time/);
  assert.match(rules, /incoming\(\)\.updatedAt == request\.time/);
  assert.match(rules, /incoming\(\)\.createdAt == existing\(\)\.createdAt/);

  // 8. Resource poisoning size checks synced verbatim with blueprint (Dirty Dozen #9)
  assert.match(rules, /data\.title\.size\(\) <= 160/);
  assert.match(rules, /data\.notes\.size\(\) <= 1000/);
  assert.match(rules, /data\.waitingOn\.size\(\) <= 200/);
  assert.match(rules, /data\.completedTitles\.size\(\) <= 100/);

  // 9. Enum guards & settings cap bounds (Dirty Dozen #10 & #11)
  assert.match(rules, /data\.lane in \['deep_work', 'life_admin'\]/);
  assert.match(rules, /data\.column in \['backlog', 'ready', 'doing', 'done', 'waiting'\]/);
  assert.match(rules, /settingId == 'board'/);
  assert.match(rules, /data\.deepWorkWipCap <= 2/);
  assert.match(rules, /data\.readyCap <= 5/);
  assert.match(rules, /data\.showLifeLane is bool/);
  assert.match(rules, /data\.showWaitingTray is bool/);

  // 10. Immutable WeeklyFlushes & secure list queries (Dirty Dozen #12 & Pillar 8)
  assert.match(rules, /allow update: if false;/);
  assert.match(rules, /resource\.data\.ownerId == request\.auth\.uid/);
});
