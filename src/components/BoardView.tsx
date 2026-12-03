import React, { useEffect, useState } from 'react';
import { Archive, Clock, Eye, EyeOff, Plus, X, Zap } from 'lucide-react';
import {
  filterCardsByEnergy,
  getDoingCount,
  getReadyCount,
  getWipCapForLane,
} from '../lib/kanbanRules';
import {
  BLUEPRINT_LIMITS,
  BOARD_COLUMNS,
  BoardColumnId,
  BoardSettings,
  CardDraftInput,
  ColumnId,
  EnergyLevel,
  KanbanCard,
  LaneId,
  LANES,
} from '../types/kanban';
import { WipGuardPrompt } from '../hooks/useKanbanStore';
import { KanbanCardItem } from './KanbanCardItem';

interface BoardViewProps {
  cards: KanbanCard[];
  settings: BoardSettings;
  cloudLoading: boolean;
  isSyncedUser: boolean;
  wipGuard: WipGuardPrompt | null;
  onDismissWipGuard: () => void;
  onCreateCard: (draft: CardDraftInput) => Promise<{ ok: boolean; error?: string }>;
  onMoveCard: (
    cardId: string,
    lane: LaneId,
    column: ColumnId,
    options?: { waitingOn?: string; bypassPrompt?: boolean },
  ) => Promise<boolean>;
  onSwapIntoDoing: (
    blockingCardId: string,
    blockingDestination: 'done' | 'ready',
    incomingCardId: string,
    targetLane: LaneId,
  ) => Promise<boolean>;
  onToggleEnergy: (cardId: string) => void;
  onEditCard: (card: KanbanCard) => void;
  onSplitCard: (card: KanbanCard) => void;
  onParkWaiting: (card: KanbanCard) => void;
  onDeleteCard: (cardId: string) => void;
  onOpenWeeklyFlush: () => void;
  onImportStarterCards: () => void;
  onUpdateSettings: (next: BoardSettings) => Promise<void>;
}

interface InlineQuickAddProps {
  lane: LaneId;
  column: ColumnId;
  placeholder: string;
  ariaLabel: string;
  onCreateCard: (draft: CardDraftInput) => Promise<{ ok: boolean; error?: string }>;
}

function InlineQuickAdd({
  lane,
  column,
  placeholder,
  ariaLabel,
  onCreateCard,
}: InlineQuickAddProps) {
  const [title, setTitle] = useState('');
  const [highFocus, setHighFocus] = useState(lane === 'deep_work');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = title.trim();
    if (!trimmed) return;
    setError(null);
    setSubmitting(true);
    const res = await onCreateCard({
      title: trimmed,
      notes: '',
      lane,
      column,
      estimateMinutes: 45,
      energy: highFocus ? 'high_focus' : 'low_energy',
      waitingOn: '',
    });
    setSubmitting(false);
    if (!res.ok) {
      setError(res.error ?? 'Could not add card.');
      return;
    }
    setTitle('');
  };

  return (
    <div className="pt-1">
      <form
        onSubmit={(e) => void handleSubmit(e)}
        className="flex items-center gap-1.5 border-b border-transparent focus-within:border-[#1E40AF]/40 py-1.5 transition-colors"
      >
        <Plus className="w-3.5 h-3.5 text-[#B5B3AC] shrink-0" aria-hidden="true" />
        <input
          type="text"
          value={title}
          onChange={(e) => {
            setTitle(e.target.value);
            if (error) setError(null);
          }}
          maxLength={BLUEPRINT_LIMITS.TITLE_MAX}
          placeholder={placeholder}
          aria-label={ariaLabel}
          disabled={submitting}
          className="min-w-0 flex-1 bg-transparent text-[12px] sm:text-[13px] text-[#141413] placeholder:text-[#A3A19B] focus:outline-none"
        />
        {title.trim().length > 0 && (
          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() => setHighFocus((prev) => !prev)}
              aria-pressed={highFocus}
              aria-label={`Set new card high focus ${highFocus ? 'off' : 'on'}`}
              title={highFocus ? 'High focus on' : 'High focus off'}
              className={`w-5 h-5 flex items-center justify-center rounded hover:bg-[#ECEBE6] ${
                highFocus ? 'text-[#1E40AF]' : 'text-[#8A8882]'
              }`}
            >
              <Zap
                className="w-3 h-3"
                strokeWidth={2}
                fill={highFocus ? 'currentColor' : 'none'}
                aria-hidden="true"
              />
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="text-[11px] font-medium text-[#1E40AF] hover:text-[#1E3A8A] px-1"
            >
              Add
            </button>
          </div>
        )}
      </form>
      {error && (
        <p role="alert" className="mt-1 text-[11px] text-[#B91C1C]">
          {error}
        </p>
      )}
    </div>
  );
}

export function BoardView({
  cards,
  settings,
  cloudLoading,
  isSyncedUser,
  wipGuard,
  onDismissWipGuard,
  onCreateCard,
  onMoveCard,
  onSwapIntoDoing,
  onToggleEnergy,
  onEditCard,
  onSplitCard,
  onParkWaiting,
  onDeleteCard,
  onOpenWeeklyFlush,
  onImportStarterCards,
  onUpdateSettings,
}: BoardViewProps) {
  const [energyFilter, setEnergyFilter] = useState<'all' | EnergyLevel>('all');
  const [isDesktop, setIsDesktop] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 1024 : true,
  );
  // Default to hiding Backlog on compact screens (< 1024px) so mobile & landscape immediately
  // show Ready, Doing, and Done cleanly side-by-side.
  const [showBacklog, setShowBacklog] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 1024 : true,
  );
  const showLifeLane = settings.showLifeLane;
  const showWaitingTray = settings.showWaitingTray;
  const [draggedCardId, setDraggedCardId] = useState<string | null>(null);
  const [dragTarget, setDragTarget] = useState<string | null>(null);

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mql = window.matchMedia('(min-width: 1024px)');
    const syncDesktop = () => setIsDesktop(mql.matches);
    syncDesktop();
    mql.addEventListener('change', syncDesktop);
    return () => mql.removeEventListener('change', syncDesktop);
  }, []);

  const visibleCards = filterCardsByEnergy(cards, energyFilter);
  const waitingCards = visibleCards.filter((c) => c.column === 'waiting');
  const totalWaitingCount = cards.filter((c) => c.column === 'waiting').length;
  const readyCount = getReadyCount(cards);
  const doneCount = cards.filter((c) => c.column === 'done').length;
  const backlogCount = cards.filter((c) => c.column === 'backlog').length;
  const lifeCardCount = cards.filter(
    (c) => c.lane === 'life_admin' && c.column !== 'waiting',
  ).length;

  // On desktop (>= 1024px), Backlog sits inline as column 1 alongside Ready / Doing / Done.
  // On mobile (< 1024px), Ready / Doing / Done ALWAYS stay side-by-side in 3 columns,
  // and Backlog renders as a separate full-width row above them when toggled on.
  const includeBacklogInGrid = isDesktop && showBacklog;
  const activeColumns: { id: BoardColumnId; label: string; hint: string }[] = includeBacklogInGrid
    ? BOARD_COLUMNS
    : BOARD_COLUMNS.filter((c) => c.id !== 'backlog');

  const visibleLanes = showLifeLane ? LANES : LANES.filter((l) => l.id === 'deep_work');
  const columnGridClass = includeBacklogInGrid ? 'grid-cols-4' : 'grid-cols-3';

  const handleDragStart = (e: React.DragEvent, card: KanbanCard) => {
    setDraggedCardId(card.id);
    e.dataTransfer.setData('text/plain', card.id);
    e.dataTransfer.effectAllowed = 'move';
  };

  const handleDragEnd = () => {
    setDraggedCardId(null);
    setDragTarget(null);
  };

  const handleDropOnCell = (e: React.DragEvent, lane: LaneId, column: ColumnId) => {
    e.preventDefault();
    const id = e.dataTransfer.getData('text/plain') || draggedCardId;
    setDraggedCardId(null);
    setDragTarget(null);
    if (id) {
      void onMoveCard(id, lane, column);
    }
  };

  const handleSwapFromGuard = async (blockingCard: KanbanCard, destination: 'done' | 'ready') => {
    if (!wipGuard) return;
    await onSwapIntoDoing(blockingCard.id, destination, wipGuard.card.id, wipGuard.targetLane);
  };

  const toggleHighFocusFilter = () => {
    setEnergyFilter((prev) => (prev === 'high_focus' ? 'all' : 'high_focus'));
  };

  const getColumnCountLabel = (laneId: LaneId, colId: BoardColumnId): string => {
    if (colId === 'doing') {
      return `${getDoingCount(cards, laneId)}/${getWipCapForLane(laneId, settings)}`;
    }
    return String(cards.filter((c) => c.lane === laneId && c.column === colId).length);
  };

  const renderMobileBacklogRow = (lane: { id: LaneId; title: string; subtitle: string }) => {
    const backlogCards = visibleCards.filter(
      (c) => c.lane === lane.id && c.column === 'backlog',
    );
    const cellKey = `${lane.id}:backlog`;
    const isOver = dragTarget === cellKey;
    const laneBacklogCount = cards.filter(
      (c) => c.lane === lane.id && c.column === 'backlog',
    ).length;

    return (
      <div
        data-testid={`cell-${lane.id}-backlog`}
        onDragOver={(e) => {
          e.preventDefault();
          if (dragTarget !== cellKey) setDragTarget(cellKey);
        }}
        onDragLeave={() => {
          if (dragTarget === cellKey) setDragTarget(null);
        }}
        onDrop={(e) => handleDropOnCell(e, lane.id, 'backlog')}
        className={`mb-4 pb-3 border-b border-[#E6E5E0] transition-colors ${
          isOver ? 'bg-[#1E40AF]/5 rounded px-1.5' : ''
        }`}
      >
        <div className="flex items-baseline justify-between gap-2 pb-1.5 border-b border-[#141413]/70">
          <h3 className="font-editorial text-sm font-medium text-[#141413]">Backlog</h3>
          <span className="font-mono text-[11px] tabular-nums text-[#8A8882]">
            {laneBacklogCount}
          </span>
        </div>

        <div className="mt-1 grid grid-cols-1 sm:grid-cols-2 gap-x-4">
          {backlogCards.map((card) => (
            <KanbanCardItem
              key={card.id}
              card={card}
              compact
              onMove={(id, targetLane, targetCol) => void onMoveCard(id, targetLane, targetCol)}
              onToggleEnergy={onToggleEnergy}
              onEdit={onEditCard}
              onSplit={onSplitCard}
              onParkWaiting={onParkWaiting}
              onDelete={onDeleteCard}
              onDragStart={handleDragStart}
              onDragEnd={handleDragEnd}
            />
          ))}
        </div>

        {backlogCards.length === 0 && (
          <p className="py-2 text-[11px] text-[#A3A19B]">Backlog empty</p>
        )}

        <InlineQuickAdd
          lane={lane.id}
          column="backlog"
          placeholder="Add task to backlog…"
          ariaLabel={`Add card to ${lane.title} Backlog`}
          onCreateCard={onCreateCard}
        />
      </div>
    );
  };

  const renderLaneSection = (
    lane: { id: LaneId; title: string; subtitle: string },
    isSecondary: boolean,
  ) => (
    <section
      key={lane.id}
      aria-label={lane.title}
      data-testid={`lane-${lane.id}`}
      className={isSecondary ? 'pt-5 pb-5 border-t border-[#E6E5E0]' : 'pb-5'}
    >
      {/* Lane Heading */}
      <div className="mb-2.5 flex items-baseline justify-between gap-2">
        <h2 className="font-editorial text-lg sm:text-xl font-medium text-[#141413]">
          {lane.title}
        </h2>
        <span className="font-mono text-[11px] tabular-nums text-[#8A8882]">
          Doing {getDoingCount(cards, lane.id)}/{getWipCapForLane(lane.id, settings)}
        </span>
      </div>

      {/* On mobile (< 1024px), show Backlog as a clean separate row above Ready | Doing | Done */}
      {!isDesktop && showBacklog && renderMobileBacklogRow(lane)}

      {/* Column Header Strip directly above this lane's columns */}
      <div
        className={`grid ${columnGridClass} gap-x-2.5 sm:gap-x-5 pb-2 border-b-2 border-[#141413]`}
      >
        {activeColumns.map((col) => (
          <div key={col.id} className="flex items-baseline justify-between gap-1 px-0.5">
            <h3 className="font-editorial text-sm sm:text-base font-medium text-[#141413] truncate">
              {col.label}
            </h3>
            <span className="font-mono text-[11px] sm:text-xs tabular-nums text-[#8A8882] shrink-0">
              {getColumnCountLabel(lane.id, col.id)}
            </span>
          </div>
        ))}
      </div>

      {/* Cards directly beneath Column Headers */}
      <div className="pt-2">
        <div className={`grid ${columnGridClass} gap-y-4 divide-x divide-[#ECEBE6]`}>
          {activeColumns.map((col) => {
            const cellCards = visibleCards.filter((c) => c.lane === lane.id && c.column === col.id);
            const cellKey = `${lane.id}:${col.id}`;
            const isOver = dragTarget === cellKey;
            const isDoingCol = col.id === 'doing';

            return (
              <div
                key={col.id}
                data-testid={`cell-${lane.id}-${col.id}`}
                onDragOver={(e) => {
                  e.preventDefault();
                  if (dragTarget !== cellKey) setDragTarget(cellKey);
                }}
                onDragLeave={() => {
                  if (dragTarget === cellKey) setDragTarget(null);
                }}
                onDrop={(e) => handleDropOnCell(e, lane.id, col.id)}
                className={`min-h-[92px] px-1.5 sm:px-3.5 first:pl-0 last:pr-0 transition-colors ${
                  isOver ? 'bg-[#1E40AF]/5' : ''
                }`}
              >
                <div
                  className={`h-full rounded transition-colors ${
                    isDoingCol ? 'bg-[#F8F8F5] px-1.5 sm:px-3 py-1' : ''
                  }`}
                >
                  <div>
                    {cellCards.map((card) => (
                      <KanbanCardItem
                        key={card.id}
                        card={card}
                        onMove={(id, targetLane, targetCol) =>
                          void onMoveCard(id, targetLane, targetCol)
                        }
                        onToggleEnergy={onToggleEnergy}
                        onEdit={onEditCard}
                        onSplit={onSplitCard}
                        onParkWaiting={onParkWaiting}
                        onDelete={onDeleteCard}
                        onDragStart={handleDragStart}
                        onDragEnd={handleDragEnd}
                      />
                    ))}

                    {cellCards.length === 0 && (
                      <p className="py-3 text-[11px] sm:text-xs text-[#A3A19B]">
                        {col.id === 'doing'
                          ? 'Slot open — pull from Ready'
                          : col.id === 'done'
                            ? 'Completed this week'
                            : col.id === 'ready'
                              ? 'Stage next priorities'
                              : 'Empty'}
                      </p>
                    )}
                  </div>

                  {/* Direct inline ruled-line input (zero modal popup!) */}
                  {(col.id === 'backlog' || col.id === 'ready') && (
                    <InlineQuickAdd
                      lane={lane.id}
                      column={col.id}
                      placeholder={col.id === 'ready' ? 'Stage task…' : 'Add task…'}
                      ariaLabel={`Add card to ${lane.title} ${col.label}`}
                      onCreateCard={onCreateCard}
                    />
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );

  return (
    <main className="max-w-[1440px] mx-auto px-3 sm:px-6 lg:px-8 py-4 sm:py-6 pb-16">
      {/* Ultra-minimal Tweek-like single-line workspace bar */}
      <section
        aria-label="Board controls"
        className="pb-3.5 border-b border-[#E6E5E0] flex flex-wrap items-center justify-between gap-2.5"
      >
        <div className="flex flex-wrap items-center gap-2.5 sm:gap-4">
          {/* High-Focus Zap Filter */}
          <button
            type="button"
            onClick={toggleHighFocusFilter}
            aria-pressed={energyFilter === 'high_focus'}
            className={`inline-flex items-center gap-1.5 text-xs whitespace-nowrap shrink-0 transition-colors ${
              energyFilter === 'high_focus'
                ? 'text-[#1E40AF] font-semibold'
                : 'text-[#575652] hover:text-[#141413]'
            }`}
          >
            <Zap
              className="w-3.5 h-3.5 text-[#1E40AF]"
              strokeWidth={2}
              fill={energyFilter === 'high_focus' ? 'currentColor' : 'none'}
              aria-hidden="true"
            />
            <span>High focus</span>
          </button>

          <span aria-hidden="true" className="text-[#D4D3CC]">
            ·
          </span>

          {/* Backlog Toggle */}
          <button
            type="button"
            onClick={() => setShowBacklog((prev) => !prev)}
            aria-pressed={!showBacklog}
            className={`inline-flex items-center gap-1.5 text-xs whitespace-nowrap shrink-0 transition-colors ${
              showBacklog
                ? 'text-[#575652] hover:text-[#141413]'
                : 'text-[#141413] font-medium'
            }`}
          >
            {showBacklog ? (
              <EyeOff className="w-3.5 h-3.5 text-[#8A8882]" aria-hidden="true" />
            ) : (
              <Eye className="w-3.5 h-3.5 text-[#1E40AF]" aria-hidden="true" />
            )}
            <span>{showBacklog ? 'Hide backlog' : `Backlog (${backlogCount})`}</span>
          </button>

          <span aria-hidden="true" className="text-[#D4D3CC]">
            ·
          </span>

          {/* Life Admin Row Toggle (persisted & synced across devices) */}
          <button
            type="button"
            onClick={() => void onUpdateSettings({ ...settings, showLifeLane: !showLifeLane })}
            aria-pressed={!showLifeLane}
            className={`inline-flex items-center gap-1.5 text-xs whitespace-nowrap shrink-0 transition-colors ${
              showLifeLane
                ? 'text-[#575652] hover:text-[#141413]'
                : 'text-[#141413] font-medium'
            }`}
          >
            {showLifeLane ? (
              <EyeOff className="w-3.5 h-3.5 text-[#8A8882]" aria-hidden="true" />
            ) : (
              <Eye className="w-3.5 h-3.5 text-[#1E40AF]" aria-hidden="true" />
            )}
            <span>{showLifeLane ? 'Hide life' : `Life (${lifeCardCount})`}</span>
          </button>

          <span aria-hidden="true" className="text-[#D4D3CC]">
            ·
          </span>

          {/* Waiting Parking Spot Toggle (persisted & synced across devices) */}
          <button
            type="button"
            onClick={() =>
              void onUpdateSettings({ ...settings, showWaitingTray: !showWaitingTray })
            }
            aria-pressed={!showWaitingTray}
            className={`inline-flex items-center gap-1.5 text-xs whitespace-nowrap shrink-0 transition-colors ${
              showWaitingTray
                ? 'text-[#575652] hover:text-[#141413]'
                : 'text-[#141413] font-medium'
            }`}
          >
            {showWaitingTray ? (
              <EyeOff className="w-3.5 h-3.5 text-[#8A8882]" aria-hidden="true" />
            ) : (
              <Eye className="w-3.5 h-3.5 text-[#B45309]" aria-hidden="true" />
            )}
            <span>{showWaitingTray ? 'Hide waiting' : `Waiting (${totalWaitingCount})`}</span>
          </button>
        </div>

        {/* Right: Quiet tabular Ready count + Weekly flush */}
        <div className="flex items-center gap-3 sm:gap-4 text-xs">
          <span className="text-[#575652] whitespace-nowrap">
            Ready{' '}
            <span className="font-mono tabular-nums font-medium text-[#141413]">
              {readyCount}/{settings.readyCap}
            </span>
          </span>

          <button
            type="button"
            onClick={onOpenWeeklyFlush}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-[#141413] hover:text-[#1E40AF] whitespace-nowrap shrink-0 transition-colors"
          >
            <Archive className="w-3.5 h-3.5 text-[#8A8882]" aria-hidden="true" />
            <span>
              Flush{' '}
              <span className="font-mono tabular-nums text-[#15803D]">{doneCount}</span>
            </span>
          </button>
        </div>
      </section>

      {/* Inline WIP Cap Guardrail Notice */}
      {wipGuard && (
        <section
          role="alert"
          className="mt-4 border border-[#1E40AF]/30 bg-[#F9F9F7] rounded-md p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
        >
          <div className="min-w-0">
            <p className="text-xs sm:text-sm font-semibold text-[#141413]">
              {wipGuard.check.reason === 'doing_wip_cap'
                ? 'Doing WIP cap reached'
                : 'Ready buffer is full'}
            </p>
            <p className="mt-0.5 text-xs text-[#575652] leading-relaxed">
              {wipGuard.check.message}
            </p>
            {wipGuard.check.reason === 'doing_wip_cap' &&
              wipGuard.check.blockingCards &&
              wipGuard.check.blockingCards.length > 0 && (
                <div className="mt-2.5 flex flex-wrap items-center gap-2">
                  {wipGuard.check.blockingCards.map((blocker) => (
                    <React.Fragment key={blocker.id}>
                      <button
                        type="button"
                        onClick={() => void handleSwapFromGuard(blocker, 'done')}
                        className="px-3 py-1.5 text-xs font-medium bg-[#141413] text-white rounded hover:bg-[#2B2B28] whitespace-nowrap transition-colors"
                      >
                        Finish &ldquo;{blocker.title.slice(0, 26)}
                        {blocker.title.length > 26 ? '…' : ''}&rdquo; &amp; pull
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          onDismissWipGuard();
                          onParkWaiting(blocker);
                        }}
                        className="px-3 py-1.5 text-xs font-medium bg-white border border-[#E6E5E0] text-[#B45309] rounded hover:border-[#C8C7BF] whitespace-nowrap transition-colors"
                      >
                        Park in Waiting
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleSwapFromGuard(blocker, 'ready')}
                        className="px-3 py-1.5 text-xs font-medium bg-white border border-[#E6E5E0] text-[#575652] rounded hover:text-[#141413] whitespace-nowrap transition-colors"
                      >
                        Swap to Ready
                      </button>
                    </React.Fragment>
                  ))}
                </div>
              )}
          </div>
          <button
            type="button"
            onClick={onDismissWipGuard}
            aria-label="Dismiss WIP limit message"
            className="self-start sm:self-center p-1 text-[#575652] hover:text-[#141413] rounded hover:bg-[#E6E5E0]/50 transition-colors"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </section>
      )}

      {/* Loading skeleton when fetching signed-in cloud board */}
      {cloudLoading ? (
        <div className="mt-6 grid grid-cols-3 gap-4" aria-busy="true">
          {[0, 1, 2].map((col) => (
            <div key={col} className="space-y-3">
              <div className="h-5 w-20 bg-[#F4F4F1] rounded animate-pulse" />
              <div className="h-9 bg-[#F9F9F7] border-b border-[#E6E5E0] animate-pulse" />
              <div className="h-9 bg-[#F9F9F7] border-b border-[#E6E5E0] animate-pulse" />
            </div>
          ))}
        </div>
      ) : cards.length === 0 ? (
        <section className="mt-8 border border-[#E6E5E0] bg-[#F9F9F7] rounded-md p-6 sm:p-8 max-w-xl">
          <h2 className="font-editorial text-2xl font-medium text-[#141413]">
            Fresh paper, ready to pull
          </h2>
          <p className="mt-2 text-sm text-[#575652] leading-relaxed">
            Write your first task directly below or import your local starter board.
          </p>
          <div className="mt-4">
            <InlineQuickAdd
              lane="deep_work"
              column="ready"
              placeholder="Write your first card and press Enter…"
              ariaLabel="Add your first card"
              onCreateCard={onCreateCard}
            />
          </div>
          {isSyncedUser && (
            <button
              type="button"
              onClick={onImportStarterCards}
              className="mt-4 px-3.5 py-1.5 text-xs font-medium bg-white border border-[#E6E5E0] text-[#141413] rounded-md hover:border-[#C8C7BF] transition-colors"
            >
              Import local / starter board
            </button>
          )}
        </section>
      ) : (
        /* Tweek-Style Ruled Paper Board — both Deep Work and Life Admin show column headers directly above their cards */
        <div className="mt-5">
          {visibleLanes.map((lane, idx) => renderLaneSection(lane, idx > 0))}

          {/* Quiet Waiting Parking Spot Strip (toggleable) */}
          {showWaitingTray && (
            <section
              aria-label="Waiting parking spot"
              data-testid="waiting-tray"
              onDragOver={(e) => {
                e.preventDefault();
                if (dragTarget !== 'waiting') setDragTarget('waiting');
              }}
              onDragLeave={() => {
                if (dragTarget === 'waiting') setDragTarget(null);
              }}
              onDrop={(e) => {
                e.preventDefault();
                const id = e.dataTransfer.getData('text/plain') || draggedCardId;
                setDraggedCardId(null);
                setDragTarget(null);
                const found = cards.find((c) => c.id === id);
                if (found) onParkWaiting(found);
              }}
              className={`mt-2 pt-4 border-t border-[#141413] transition-colors ${
                dragTarget === 'waiting' ? 'bg-[#B45309]/5 rounded-md px-2 pb-3' : ''
              }`}
            >
              <div className="flex items-baseline justify-between gap-2 mb-2">
                <div className="flex items-baseline gap-2.5">
                  <h3 className="font-editorial text-base font-medium text-[#141413] inline-flex items-center gap-1.5">
                    <Clock className="w-3.5 h-3.5 text-[#B45309]" aria-hidden="true" />
                    <span>Waiting</span>
                  </h3>
                  <span className="hidden sm:inline text-xs text-[#8A8882]">
                    External blockers parked outside Doing
                  </span>
                </div>
                <span className="font-mono text-[11px] tabular-nums text-[#8A8882]">
                  {waitingCards.length}
                </span>
              </div>

              {waitingCards.length > 0 && (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-6">
                  {waitingCards.map((card) => (
                    <KanbanCardItem
                      key={card.id}
                      card={card}
                      compact
                      onMove={(id, targetLane, targetCol) =>
                        void onMoveCard(id, targetLane, targetCol)
                      }
                      onToggleEnergy={onToggleEnergy}
                      onEdit={onEditCard}
                      onSplit={onSplitCard}
                      onParkWaiting={onParkWaiting}
                      onDelete={onDeleteCard}
                      onDragStart={handleDragStart}
                      onDragEnd={handleDragEnd}
                    />
                  ))}
                </div>
              )}

              <div className="max-w-md">
                <InlineQuickAdd
                  lane="life_admin"
                  column="waiting"
                  placeholder="Park an external blocker…"
                  ariaLabel="Park an external blocker in Waiting"
                  onCreateCard={onCreateCard}
                />
              </div>
            </section>
          )}
        </div>
      )}
    </main>
  );
}
