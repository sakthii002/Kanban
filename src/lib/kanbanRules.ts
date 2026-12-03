import {
  BLUEPRINT_LIMITS,
  BoardSettings,
  CardDraftInput,
  ColumnId,
  DEFAULT_BOARD_SETTINGS,
  EnergyLevel,
  KanbanCard,
  LaneId,
  WeeklyFlushRecord,
} from '../types/kanban';

export const STALE_DOING_DAYS = 3;
const MS_PER_DAY = 24 * 60 * 60 * 1000;

export interface MoveCheckResult {
  allowed: boolean;
  reason?: 'doing_wip_cap' | 'ready_cap';
  message?: string;
  currentCount: number;
  cap: number;
  blockingCards?: KanbanCard[];
}

export function getWipCapForLane(lane: LaneId, settings: BoardSettings): number {
  return lane === 'deep_work' ? settings.deepWorkWipCap : settings.lifeAdminWipCap;
}

export function getDoingCount(cards: KanbanCard[], lane: LaneId, excludeCardId?: string): number {
  return cards.filter(
    (card) => card.lane === lane && card.column === 'doing' && card.id !== excludeCardId,
  ).length;
}

export function getReadyCount(cards: KanbanCard[], excludeCardId?: string): number {
  return cards.filter((card) => card.column === 'ready' && card.id !== excludeCardId).length;
}

/**
 * Evaluates whether moving (or creating) a card in targetLane / targetColumn
 * respects Pull & Flow's hard Doing WIP caps and Ready buffer cap.
 */
export function canPlaceCardInColumn(
  cards: KanbanCard[],
  targetLane: LaneId,
  targetColumn: ColumnId,
  settings: BoardSettings = DEFAULT_BOARD_SETTINGS,
  movingCardId?: string,
): MoveCheckResult {
  if (targetColumn === 'doing') {
    const cap = getWipCapForLane(targetLane, settings);
    const blockingCards = cards.filter(
      (c) => c.lane === targetLane && c.column === 'doing' && c.id !== movingCardId,
    );
    if (blockingCards.length >= cap) {
      const laneName = targetLane === 'deep_work' ? 'Deep Work & Study' : 'Life Admin & Errands';
      return {
        allowed: false,
        reason: 'doing_wip_cap',
        message: `${laneName} is at its WIP cap (${blockingCards.length}/${cap}). Finish, park in Waiting, or return an active card before pulling another.`,
        currentCount: blockingCards.length,
        cap,
        blockingCards,
      };
    }
    return { allowed: true, currentCount: blockingCards.length, cap };
  }

  if (targetColumn === 'ready') {
    const cap = settings.readyCap;
    const readyCards = cards.filter((c) => c.column === 'ready' && c.id !== movingCardId);
    if (readyCards.length >= cap) {
      return {
        allowed: false,
        reason: 'ready_cap',
        message: `Ready buffer is full (${readyCards.length}/${cap}). Keep Ready lean so tired evenings stay frictionless—pull one into Doing or move one back to Backlog.`,
        currentCount: readyCards.length,
        cap,
        blockingCards: readyCards,
      };
    }
    return { allowed: true, currentCount: readyCards.length, cap };
  }

  return { allowed: true, currentCount: 0, cap: Number.POSITIVE_INFINITY };
}

export function getNextFlowColumn(column: ColumnId): ColumnId | null {
  switch (column) {
    case 'backlog':
      return 'ready';
    case 'ready':
      return 'doing';
    case 'doing':
      return 'done';
    case 'waiting':
      return 'ready';
    case 'done':
      return null;
  }
}

export function getPreviousFlowColumn(column: ColumnId): ColumnId | null {
  switch (column) {
    case 'done':
      return 'doing';
    case 'doing':
      return 'ready';
    case 'ready':
      return 'backlog';
    case 'waiting':
      return 'backlog';
    case 'backlog':
      return null;
  }
}

export function getDaysInDoing(card: KanbanCard, nowMs: number = Date.now()): number {
  if (card.column !== 'doing' || !card.enteredDoingAt) {
    return 0;
  }
  const diff = Math.max(0, nowMs - card.enteredDoingAt);
  return Math.floor(diff / MS_PER_DAY);
}

export function isStaleInDoing(card: KanbanCard, nowMs: number = Date.now()): boolean {
  return card.column === 'doing' && getDaysInDoing(card, nowMs) >= STALE_DOING_DAYS;
}

export function isOversizedCard(estimateMinutes: number): boolean {
  return estimateMinutes > 90;
}

export function formatDuration(minutes: number): string {
  if (minutes < 60) {
    return `${minutes}m`;
  }
  const hours = Math.floor(minutes / 60);
  const rem = minutes % 60;
  return rem === 0 ? `${hours}h` : `${hours}h ${rem}m`;
}

export function formatAgeLabel(card: KanbanCard, nowMs: number = Date.now()): string | null {
  if (card.column !== 'doing' || !card.enteredDoingAt) {
    return null;
  }
  const days = getDaysInDoing(card, nowMs);
  if (days === 0) return 'Started today';
  if (days === 1) return '1 day active';
  return `${days} days active`;
}

export function sanitizeCardInput(input: CardDraftInput): {
  valid: boolean;
  error?: string;
  sanitized?: {
    title: string;
    notes: string;
    lane: LaneId;
    column: ColumnId;
    estimateMinutes: number;
    energy: EnergyLevel;
    waitingOn: string;
  };
} {
  const title = input.title.trim().slice(0, BLUEPRINT_LIMITS.TITLE_MAX);
  if (title.length < BLUEPRINT_LIMITS.TITLE_MIN) {
    return { valid: false, error: 'Give this card a clear, finishable title.' };
  }

  const notes = (input.notes ?? '').trim().slice(0, BLUEPRINT_LIMITS.NOTES_MAX);
  const waitingOn = (input.waitingOn ?? '').trim().slice(0, BLUEPRINT_LIMITS.WAITING_ON_MAX);
  const rawEstimate = Number.isFinite(input.estimateMinutes) ? Math.round(input.estimateMinutes) : 45;
  const estimateMinutes = Math.min(
    BLUEPRINT_LIMITS.ESTIMATE_MAX,
    Math.max(BLUEPRINT_LIMITS.ESTIMATE_MIN, rawEstimate),
  );

  const lane: LaneId = input.lane === 'life_admin' ? 'life_admin' : 'deep_work';
  const validColumns: ColumnId[] = ['backlog', 'ready', 'doing', 'done', 'waiting'];
  const column: ColumnId = validColumns.includes(input.column) ? input.column : 'backlog';
  const energy: EnergyLevel = input.energy === 'low_energy' ? 'low_energy' : 'high_focus';

  return {
    valid: true,
    sanitized: {
      title,
      notes,
      lane,
      column,
      estimateMinutes,
      energy,
      waitingOn: column === 'waiting' ? waitingOn : '',
    },
  };
}

export function sanitizeBoardSettings(input: Partial<BoardSettings> | null | undefined): BoardSettings {
  const safe = input ?? {};
  const rawDeep = Number.isFinite(safe.deepWorkWipCap)
    ? Math.round(safe.deepWorkWipCap as number)
    : DEFAULT_BOARD_SETTINGS.deepWorkWipCap;
  const rawLife = Number.isFinite(safe.lifeAdminWipCap)
    ? Math.round(safe.lifeAdminWipCap as number)
    : DEFAULT_BOARD_SETTINGS.lifeAdminWipCap;
  const rawReady = Number.isFinite(safe.readyCap)
    ? Math.round(safe.readyCap as number)
    : DEFAULT_BOARD_SETTINGS.readyCap;

  const deepWorkWipCap = Math.min(
    BLUEPRINT_LIMITS.DEEP_WORK_WIP_MAX,
    Math.max(BLUEPRINT_LIMITS.DEEP_WORK_WIP_MIN, rawDeep),
  );
  const lifeAdminWipCap = Math.min(
    BLUEPRINT_LIMITS.LIFE_ADMIN_WIP_MAX,
    Math.max(BLUEPRINT_LIMITS.LIFE_ADMIN_WIP_MIN, rawLife),
  );
  const readyCap = Math.min(
    BLUEPRINT_LIMITS.READY_CAP_MAX,
    Math.max(BLUEPRINT_LIMITS.READY_CAP_MIN, rawReady),
  );
  const showLifeLane =
    typeof safe.showLifeLane === 'boolean'
      ? safe.showLifeLane
      : DEFAULT_BOARD_SETTINGS.showLifeLane;
  const showWaitingTray =
    typeof safe.showWaitingTray === 'boolean'
      ? safe.showWaitingTray
      : DEFAULT_BOARD_SETTINGS.showWaitingTray;

  return { deepWorkWipCap, lifeAdminWipCap, readyCap, showLifeLane, showWaitingTray };
}

export function applyCardTransition(
  card: KanbanCard,
  targetColumn: ColumnId,
  targetLane: LaneId,
  options?: { waitingOn?: string; nowMs?: number; order?: number },
): KanbanCard {
  const nowMs = options?.nowMs ?? Date.now();
  const enteringDoing = targetColumn === 'doing' && card.column !== 'doing';
  const enteringDone = targetColumn === 'done' && card.column !== 'done';

  return {
    ...card,
    lane: targetLane,
    column: targetColumn,
    order: options?.order ?? card.order,
    waitingOn:
      targetColumn === 'waiting'
        ? (options?.waitingOn ?? card.waitingOn ?? '').trim().slice(0, BLUEPRINT_LIMITS.WAITING_ON_MAX)
        : '',
    enteredDoingAt:
      targetColumn === 'doing' ? (enteringDoing ? nowMs : card.enteredDoingAt || nowMs) : 0,
    completedAt: targetColumn === 'done' ? (enteringDone ? nowMs : card.completedAt || nowMs) : 0,
    updatedAtMs: nowMs,
  };
}

/**
 * Atomically transitions an active Doing blocker card out (to Done or Ready)
 * and pulls the incoming card into Doing in a single state update without stale-closure races.
 */
export function buildAtomicSwap(
  cards: KanbanCard[],
  blockingCardId: string,
  blockingDestination: 'done' | 'ready',
  incomingCardId: string,
  targetLane: LaneId,
  nowMs: number = Date.now(),
): { updatedBlocker: KanbanCard; updatedIncoming: KanbanCard; nextCards: KanbanCard[] } | null {
  const blocker = cards.find((c) => c.id === blockingCardId);
  const incoming = cards.find((c) => c.id === incomingCardId);
  if (!blocker || !incoming || blocker.id === incoming.id) return null;

  const blockerOrder =
    cards
      .filter((c) => c.lane === blocker.lane && c.column === blockingDestination && c.id !== blocker.id)
      .reduce((max, c) => Math.max(max, c.order), 0) + 100;

  const incomingOrder =
    cards
      .filter((c) => c.lane === targetLane && c.column === 'doing' && c.id !== blocker.id && c.id !== incoming.id)
      .reduce((max, c) => Math.max(max, c.order), 0) + 100;

  const updatedBlocker = applyCardTransition(blocker, blockingDestination, blocker.lane, {
    nowMs,
    order: blockerOrder,
  });
  const updatedIncoming = applyCardTransition(incoming, 'doing', targetLane, {
    nowMs,
    order: incomingOrder,
  });

  const nextCards = cards.map((c) => {
    if (c.id === updatedBlocker.id) return updatedBlocker;
    if (c.id === updatedIncoming.id) return updatedIncoming;
    return c;
  });

  return { updatedBlocker, updatedIncoming, nextCards };
}

/**
 * Splits a card into two finishable atomic units.
 * If the card was in Doing, the first slice stays in Doing and the second goes to Ready (or Backlog if Ready is full)
 * so WIP caps are never violated.
 */
export function buildSplitCards(
  original: KanbanCard,
  firstTitle: string,
  secondTitle: string,
  allCards: KanbanCard[],
  settings: BoardSettings,
  newCardId: string,
  nowMs: number = Date.now(),
): { updatedFirst: KanbanCard; createdSecond: KanbanCard } | { error: string } {
  const cleanFirst = firstTitle.trim().slice(0, BLUEPRINT_LIMITS.TITLE_MAX);
  const cleanSecond = secondTitle.trim().slice(0, BLUEPRINT_LIMITS.TITLE_MAX);

  if (!cleanFirst || !cleanSecond) {
    return { error: 'Both split cards need a short, concrete title.' };
  }

  const halfEstimate = Math.max(
    BLUEPRINT_LIMITS.ESTIMATE_MIN,
    Math.min(90, Math.round(original.estimateMinutes / 2 / 5) * 5 || 30),
  );

  const updatedFirst: KanbanCard = {
    ...original,
    title: cleanFirst,
    estimateMinutes: halfEstimate,
    enteredDoingAt: original.column === 'doing' ? nowMs : original.enteredDoingAt,
    updatedAtMs: nowMs,
  };

  let secondColumn: ColumnId = original.column;
  if (original.column === 'doing') {
    const readyCheck = canPlaceCardInColumn(allCards, original.lane, 'ready', settings);
    secondColumn = readyCheck.allowed ? 'ready' : 'backlog';
  } else if (original.column === 'ready') {
    const readyCheck = canPlaceCardInColumn(allCards, original.lane, 'ready', settings);
    secondColumn = readyCheck.allowed ? 'ready' : 'backlog';
  }

  const createdSecond: KanbanCard = {
    id: newCardId,
    ownerId: original.ownerId,
    title: cleanSecond,
    notes: original.notes,
    lane: original.lane,
    column: secondColumn,
    estimateMinutes: halfEstimate,
    energy: original.energy,
    waitingOn: secondColumn === 'waiting' ? original.waitingOn : '',
    order: original.order + 1,
    enteredDoingAt: 0,
    completedAt: 0,
    createdAtMs: nowMs,
    updatedAtMs: nowMs,
  };

  return { updatedFirst, createdSecond };
}

export function computeWeeklyFlush(
  cards: KanbanCard[],
  ownerId: string,
  flushId: string,
  nowMs: number = Date.now(),
): {
  flushRecord: WeeklyFlushRecord | null;
  doneCardIds: string[];
  remainingCards: KanbanCard[];
} {
  const doneCards = cards.filter((c) => c.column === 'done');
  if (doneCards.length === 0) {
    return { flushRecord: null, doneCardIds: [], remainingCards: cards };
  }

  const deepWorkCount = doneCards.filter((c) => c.lane === 'deep_work').length;
  const lifeAdminCount = doneCards.filter((c) => c.lane === 'life_admin').length;
  const completedTitles = doneCards
    .slice(0, BLUEPRINT_LIMITS.COMPLETED_TITLES_MAX)
    .map((c) => c.title.slice(0, BLUEPRINT_LIMITS.TITLE_MAX));

  const date = new Date(nowMs);
  const weekLabel = `Week of ${date.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  })}`.slice(0, BLUEPRINT_LIMITS.WEEK_LABEL_MAX);

  const flushRecord: WeeklyFlushRecord = {
    id: flushId,
    ownerId,
    weekLabel,
    deepWorkCount,
    lifeAdminCount,
    totalCount: doneCards.length,
    completedTitles,
    createdAtMs: nowMs,
  };

  return {
    flushRecord,
    doneCardIds: doneCards.map((c) => c.id),
    remainingCards: cards.filter((c) => c.column !== 'done'),
  };
}

export function filterCardsByEnergy(
  cards: KanbanCard[],
  energyFilter: 'all' | EnergyLevel,
): KanbanCard[] {
  if (energyFilter === 'all') return cards;
  return cards.filter((c) => c.energy === energyFilter);
}

export function generateSafeId(prefix: string = 'card'): string {
  const cleanPrefix = prefix.replace(/[^a-zA-Z0-9_-]/g, '');
  const randomPart = Math.random().toString(36).slice(2, 9);
  const timePart = Date.now().toString(36);
  return `${cleanPrefix}_${timePart}_${randomPart}`;
}

export function createStarterCards(ownerId: string, nowMs: number = Date.now()): KanbanCard[] {
  const fourDaysAgo = nowMs - 4 * MS_PER_DAY;
  const oneDayAgo = nowMs - 1 * MS_PER_DAY;
  const twoHoursAgo = nowMs - 2 * 60 * 60 * 1000;

  return [
    // Deep Work / Study
    {
      id: 'seed_dw_doing_1',
      ownerId,
      title: 'Cardio: Ischemia ECGs + 30 practice Qs',
      notes: 'Focus on ST-elevation territories, reciprocal changes, and timed block review.',
      lane: 'deep_work',
      column: 'doing',
      estimateMinutes: 60,
      energy: 'high_focus',
      waitingOn: '',
      order: 100,
      enteredDoingAt: fourDaysAgo,
      completedAt: 0,
      createdAtMs: fourDaysAgo,
      updatedAtMs: fourDaysAgo,
    },
    {
      id: 'seed_dw_ready_1',
      ownerId,
      title: 'Renal: Acid-base anion gap cases (15 Qs)',
      notes: 'Work through Winters formula and mixed disorders.',
      lane: 'deep_work',
      column: 'ready',
      estimateMinutes: 45,
      energy: 'high_focus',
      waitingOn: '',
      order: 100,
      enteredDoingAt: 0,
      completedAt: 0,
      createdAtMs: oneDayAgo,
      updatedAtMs: oneDayAgo,
    },
    {
      id: 'seed_dw_ready_2',
      ownerId,
      title: 'Sketch summary sheet: Antibiotic spectrum map',
      notes: 'One clean page covering gram-positives, anaerobes, and pseudomonas.',
      lane: 'deep_work',
      column: 'ready',
      estimateMinutes: 30,
      energy: 'low_energy',
      waitingOn: '',
      order: 200,
      enteredDoingAt: 0,
      completedAt: 0,
      createdAtMs: oneDayAgo,
      updatedAtMs: oneDayAgo,
    },
    {
      id: 'seed_dw_backlog_1',
      ownerId,
      title: 'Pulm: Obstructive vs restrictive PFT patterns',
      notes: 'Review flow-volume loops and DLCO differentials.',
      lane: 'deep_work',
      column: 'backlog',
      estimateMinutes: 50,
      energy: 'high_focus',
      waitingOn: '',
      order: 100,
      enteredDoingAt: 0,
      completedAt: 0,
      createdAtMs: fourDaysAgo,
      updatedAtMs: fourDaysAgo,
    },
    {
      id: 'seed_dw_backlog_2',
      ownerId,
      title: 'Endocrine: Thyroid nodule workup algorithm',
      notes: '',
      lane: 'deep_work',
      column: 'backlog',
      estimateMinutes: 35,
      energy: 'low_energy',
      waitingOn: '',
      order: 200,
      enteredDoingAt: 0,
      completedAt: 0,
      createdAtMs: fourDaysAgo,
      updatedAtMs: fourDaysAgo,
    },
    {
      id: 'seed_dw_done_1',
      ownerId,
      title: 'Cardio: Heart failure pharmacology + 25 Qs',
      notes: 'GDMT pillars reviewed and annotated.',
      lane: 'deep_work',
      column: 'done',
      estimateMinutes: 60,
      energy: 'high_focus',
      waitingOn: '',
      order: 100,
      enteredDoingAt: 0,
      completedAt: oneDayAgo,
      createdAtMs: fourDaysAgo,
      updatedAtMs: oneDayAgo,
    },

    // Life Admin / Errands
    {
      id: 'seed_la_doing_1',
      ownerId,
      title: 'Laundry + restock toiletries',
      notes: 'Detergent, toothpaste, and razor blades.',
      lane: 'life_admin',
      column: 'doing',
      estimateMinutes: 25,
      energy: 'low_energy',
      waitingOn: '',
      order: 100,
      enteredDoingAt: twoHoursAgo,
      completedAt: 0,
      createdAtMs: oneDayAgo,
      updatedAtMs: twoHoursAgo,
    },
    {
      id: 'seed_la_ready_1',
      ownerId,
      title: 'Book dental cleaning for next off-day',
      notes: 'Call clinic before 4 PM.',
      lane: 'life_admin',
      column: 'ready',
      estimateMinutes: 15,
      energy: 'low_energy',
      waitingOn: '',
      order: 100,
      enteredDoingAt: 0,
      completedAt: 0,
      createdAtMs: oneDayAgo,
      updatedAtMs: oneDayAgo,
    },
    {
      id: 'seed_la_ready_2',
      ownerId,
      title: 'Pay quarterly utility bill & file receipt',
      notes: '',
      lane: 'life_admin',
      column: 'ready',
      estimateMinutes: 15,
      energy: 'low_energy',
      waitingOn: '',
      order: 200,
      enteredDoingAt: 0,
      completedAt: 0,
      createdAtMs: oneDayAgo,
      updatedAtMs: oneDayAgo,
    },
    {
      id: 'seed_la_backlog_1',
      ownerId,
      title: 'Tighten desk chair armrest & oil hinge',
      notes: 'Needs 4mm hex key.',
      lane: 'life_admin',
      column: 'backlog',
      estimateMinutes: 20,
      energy: 'low_energy',
      waitingOn: '',
      order: 100,
      enteredDoingAt: 0,
      completedAt: 0,
      createdAtMs: fourDaysAgo,
      updatedAtMs: fourDaysAgo,
    },
    {
      id: 'seed_la_done_1',
      ownerId,
      title: 'Pick up prescription & coffee beans',
      notes: '',
      lane: 'life_admin',
      column: 'done',
      estimateMinutes: 20,
      energy: 'low_energy',
      waitingOn: '',
      order: 100,
      enteredDoingAt: 0,
      completedAt: oneDayAgo,
      createdAtMs: fourDaysAgo,
      updatedAtMs: oneDayAgo,
    },

    // Waiting Parking Spot (External blocker — outside Doing WIP cap)
    {
      id: 'seed_wait_1',
      ownerId,
      title: 'Submit rotation expense reimbursement',
      notes: 'Receipts scanned; missing supervisor signature.',
      lane: 'life_admin',
      column: 'waiting',
      estimateMinutes: 15,
      energy: 'low_energy',
      waitingOn: 'Coordinator signature email',
      order: 100,
      enteredDoingAt: 0,
      completedAt: 0,
      createdAtMs: oneDayAgo,
      updatedAtMs: oneDayAgo,
    },
  ];
}
