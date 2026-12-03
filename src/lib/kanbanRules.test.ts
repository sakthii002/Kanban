import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyCardTransition,
  buildAtomicSwap,
  buildSplitCards,
  canPlaceCardInColumn,
  computeWeeklyFlush,
  createStarterCards,
  filterCardsByEnergy,
  formatDuration,
  isOversizedCard,
  isStaleInDoing,
  sanitizeBoardSettings,
  sanitizeCardInput,
} from './kanbanRules';
import { DEFAULT_BOARD_SETTINGS } from '../types/kanban';

const NOW = 1_800_000_000_000;

test('enforces Deep Work Doing WIP cap of 1 and Life Admin WIP cap of 1', () => {
  const cards = createStarterCards('local', NOW);

  // Deep Work already has 1 active card in Doing
  const deepCheck = canPlaceCardInColumn(cards, 'deep_work', 'doing', DEFAULT_BOARD_SETTINGS);
  assert.equal(deepCheck.allowed, false);
  assert.equal(deepCheck.reason, 'doing_wip_cap');
  assert.equal(deepCheck.currentCount, 1);
  assert.equal(deepCheck.cap, 1);

  // Moving the currently active card itself (e.g. reorder in doing) is allowed
  const sameCardCheck = canPlaceCardInColumn(
    cards,
    'deep_work',
    'doing',
    DEFAULT_BOARD_SETTINGS,
    'seed_dw_doing_1',
  );
  assert.equal(sameCardCheck.allowed, true);

  // Increasing Life Admin WIP cap to 2 allows pulling a second Life Admin card
  const relaxedSettings = { ...DEFAULT_BOARD_SETTINGS, lifeAdminWipCap: 2 };
  const adminCheck = canPlaceCardInColumn(cards, 'life_admin', 'doing', relaxedSettings);
  assert.equal(adminCheck.allowed, true);
});

test('enforces combined Ready buffer cap (max 5 across both lanes)', () => {
  const cards = createStarterCards('local', NOW);
  // Starter set has 4 cards in Ready -> 5th is allowed
  const fourthToFifth = canPlaceCardInColumn(cards, 'deep_work', 'ready', DEFAULT_BOARD_SETTINGS);
  assert.equal(fourthToFifth.allowed, true);
  assert.equal(fourthToFifth.currentCount, 4);

  // Add a 5th card to Ready -> 6th should be blocked
  const withFifth = [
    ...cards,
    applyCardTransition(cards.find((c) => c.id === 'seed_dw_backlog_1')!, 'ready', 'deep_work', {
      nowMs: NOW,
    }),
  ].filter((c, i, arr) => arr.findIndex((x) => x.id === c.id) === i || c.column === 'ready');

  const readyCards = cards.map((c) =>
    c.id === 'seed_dw_backlog_1' ? applyCardTransition(c, 'ready', 'deep_work', { nowMs: NOW }) : c,
  );
  assert.ok(withFifth.length > 0);
  const sixthCheck = canPlaceCardInColumn(readyCards, 'life_admin', 'ready', DEFAULT_BOARD_SETTINGS);
  assert.equal(sixthCheck.allowed, false);
  assert.equal(sixthCheck.reason, 'ready_cap');
  assert.equal(sixthCheck.currentCount, 5);
});

test('parking an active Doing card in Waiting immediately frees the Doing WIP slot', () => {
  const cards = createStarterCards('local', NOW);
  const parked = cards.map((c) =>
    c.id === 'seed_dw_doing_1'
      ? applyCardTransition(c, 'waiting', 'deep_work', {
          waitingOn: 'Lab result reply',
          nowMs: NOW,
        })
      : c,
  );

  const parkedCard = parked.find((c) => c.id === 'seed_dw_doing_1')!;
  assert.equal(parkedCard.column, 'waiting');
  assert.equal(parkedCard.waitingOn, 'Lab result reply');
  assert.equal(parkedCard.enteredDoingAt, 0);

  const nextPull = canPlaceCardInColumn(parked, 'deep_work', 'doing', DEFAULT_BOARD_SETTINGS);
  assert.equal(nextPull.allowed, true);
  assert.equal(nextPull.currentCount, 0);
});

test('detects stale cards sitting in Doing for 3+ days', () => {
  const cards = createStarterCards('local', NOW);
  const staleCard = cards.find((c) => c.id === 'seed_dw_doing_1')!; // 4 days ago
  const freshCard = cards.find((c) => c.id === 'seed_la_doing_1')!; // 2 hours ago

  assert.equal(isStaleInDoing(staleCard, NOW), true);
  assert.equal(isStaleInDoing(freshCard, NOW), false);
});

test('splits a Doing card without violating the Doing WIP cap', () => {
  const cards = createStarterCards('local', NOW);
  const staleCard = cards.find((c) => c.id === 'seed_dw_doing_1')!;

  const result = buildSplitCards(
    staleCard,
    'Cardio: Ischemia ECG patterns only',
    'Cardio: 30 timed ischemia Qs',
    cards,
    DEFAULT_BOARD_SETTINGS,
    'card_split_2',
    NOW,
  );

  assert.ok(!('error' in result));
  assert.equal(result.updatedFirst.column, 'doing');
  assert.equal(result.updatedFirst.enteredDoingAt, NOW);
  // Second card moves into Ready because Ready currently has 4/5
  assert.equal(result.createdSecond.column, 'ready');
  assert.equal(result.createdSecond.estimateMinutes, 30);
});

test('computes weekly flush accurately and clears only Done cards', () => {
  const cards = createStarterCards('local', NOW);
  const { flushRecord, doneCardIds, remainingCards } = computeWeeklyFlush(
    cards,
    'user-123',
    'flush_1',
    NOW,
  );

  assert.ok(flushRecord);
  assert.equal(flushRecord.deepWorkCount, 1);
  assert.equal(flushRecord.lifeAdminCount, 1);
  assert.equal(flushRecord.totalCount, 2);
  assert.equal(doneCardIds.length, 2);
  assert.equal(remainingCards.filter((c) => c.column === 'done').length, 0);
  assert.equal(remainingCards.length, cards.length - 2);
});

test('sanitizes card input strictly against blueprint constraints', () => {
  const emptyResult = sanitizeCardInput({
    title: '   ',
    notes: '',
    lane: 'deep_work',
    column: 'backlog',
    estimateMinutes: 45,
    energy: 'high_focus',
  });
  assert.equal(emptyResult.valid, false);

  const longTitle = 'A'.repeat(250);
  const validResult = sanitizeCardInput({
    title: longTitle,
    notes: 'B'.repeat(1200),
    lane: 'life_admin',
    column: 'waiting',
    estimateMinutes: 500,
    energy: 'low_energy',
    waitingOn: 'C'.repeat(300),
  });
  assert.equal(validResult.valid, true);
  assert.equal(validResult.sanitized?.title.length, 160);
  assert.equal(validResult.sanitized?.notes.length, 1000);
  assert.equal(validResult.sanitized?.waitingOn.length, 200);
  assert.equal(validResult.sanitized?.estimateMinutes, 240);
});

test('filters by energy and clamps board settings cleanly', () => {
  const cards = createStarterCards('local', NOW);
  const lowEnergy = filterCardsByEnergy(cards, 'low_energy');
  assert.ok(lowEnergy.length > 0);
  assert.ok(lowEnergy.every((c) => c.energy === 'low_energy'));

  const clamped = sanitizeBoardSettings({
    deepWorkWipCap: 9,
    lifeAdminWipCap: 0,
    readyCap: 20,
  });
  assert.deepEqual(clamped, {
    deepWorkWipCap: 2,
    lifeAdminWipCap: 1,
    readyCap: 5,
    showLifeLane: true,
    showWaitingTray: true,
  });

  const hiddenPrefs = sanitizeBoardSettings({
    deepWorkWipCap: 1,
    lifeAdminWipCap: 1,
    readyCap: 5,
    showLifeLane: false,
    showWaitingTray: false,
  });
  assert.equal(hiddenPrefs.showLifeLane, false);
  assert.equal(hiddenPrefs.showWaitingTray, false);

  assert.equal(formatDuration(45), '45m');
  assert.equal(formatDuration(90), '1h 30m');
  assert.equal(isOversizedCard(120), true);
  assert.equal(isOversizedCard(90), false);
});

test('buildAtomicSwap completes or returns blocker and pulls incoming card in one step', () => {
  const cards = createStarterCards('local', NOW);
  const swapped = buildAtomicSwap(cards, 'seed_dw_doing_1', 'done', 'seed_dw_ready_1', 'deep_work', NOW);
  assert.ok(swapped);
  assert.equal(swapped.updatedBlocker.column, 'done');
  assert.equal(swapped.updatedIncoming.column, 'doing');
  assert.equal(swapped.nextCards.filter((c) => c.lane === 'deep_work' && c.column === 'doing').length, 1);
  assert.equal(swapped.nextCards.find((c) => c.id === 'seed_dw_ready_1')?.column, 'doing');
  assert.equal(swapped.nextCards.find((c) => c.id === 'seed_dw_doing_1')?.column, 'done');
});
