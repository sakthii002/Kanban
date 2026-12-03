export type LaneId = 'deep_work' | 'life_admin';

export type ColumnId = 'backlog' | 'ready' | 'doing' | 'done' | 'waiting';

export type BoardColumnId = 'backlog' | 'ready' | 'doing' | 'done';

export type EnergyLevel = 'high_focus' | 'low_energy';

export type AppView = 'board' | 'archive' | 'guide';

export interface KanbanCard {
  id: string;
  ownerId: string;
  title: string;
  notes: string;
  lane: LaneId;
  column: ColumnId;
  estimateMinutes: number;
  energy: EnergyLevel;
  waitingOn: string;
  order: number;
  enteredDoingAt: number;
  completedAt: number;
  createdAtMs: number;
  updatedAtMs: number;
}

export interface BoardSettings {
  deepWorkWipCap: number;
  lifeAdminWipCap: number;
  readyCap: number;
  showLifeLane: boolean;
  showWaitingTray: boolean;
}

export interface WeeklyFlushRecord {
  id: string;
  ownerId: string;
  weekLabel: string;
  deepWorkCount: number;
  lifeAdminCount: number;
  totalCount: number;
  completedTitles: string[];
  createdAtMs: number;
}

export interface CardDraftInput {
  title: string;
  notes: string;
  lane: LaneId;
  column: ColumnId;
  estimateMinutes: number;
  energy: EnergyLevel;
  waitingOn?: string;
}

export const BLUEPRINT_LIMITS = {
  ID_PATTERN: /^[a-zA-Z0-9_-]+$/,
  ID_MAX: 128,
  TITLE_MIN: 1,
  TITLE_MAX: 160,
  NOTES_MAX: 1000,
  WAITING_ON_MAX: 200,
  WEEK_LABEL_MAX: 64,
  ESTIMATE_MIN: 5,
  ESTIMATE_MAX: 240,
  COMPLETED_TITLES_MAX: 100,
  DEEP_WORK_WIP_MIN: 1,
  DEEP_WORK_WIP_MAX: 2,
  LIFE_ADMIN_WIP_MIN: 1,
  LIFE_ADMIN_WIP_MAX: 2,
  READY_CAP_MIN: 3,
  READY_CAP_MAX: 5,
} as const;

export const DEFAULT_BOARD_SETTINGS: BoardSettings = {
  deepWorkWipCap: 1,
  lifeAdminWipCap: 1,
  readyCap: 5,
  showLifeLane: true,
  showWaitingTray: true,
};

export const LANES: { id: LaneId; title: string; subtitle: string }[] = [
  {
    id: 'deep_work',
    title: 'Deep Work & Study',
    subtitle: 'Queued topics, modules, and focused blocks',
  },
  {
    id: 'life_admin',
    title: 'Life Admin & Errands',
    subtitle: 'Chores, supplies, appointments, and fixes',
  },
];

export const BOARD_COLUMNS: { id: BoardColumnId; label: string; hint: string }[] = [
  { id: 'backlog', label: 'Backlog', hint: 'Queued, no fake dates' },
  { id: 'ready', label: 'Ready', hint: 'Pre-vetted buffer' },
  { id: 'doing', label: 'Doing', hint: 'Hard WIP cap' },
  { id: 'done', label: 'Done', hint: 'Finished this week' },
];
