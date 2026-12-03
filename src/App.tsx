import { useState } from 'react';
import { ArchiveView } from './components/ArchiveView';
import { BoardView } from './components/BoardView';
import { ErrorBoundary } from './components/ErrorBoundary';
import { GuideView } from './components/GuideView';
import { Header } from './components/Header';
import {
  CardEditorModal,
  ParkWaitingModal,
  SplitCardModal,
  SyncAccountModal,
  WeeklyFlushModal,
} from './components/Modals';
import { useKanbanStore } from './hooks/useKanbanStore';
import { getReadyCount } from './lib/kanbanRules';
import { AppView, ColumnId, KanbanCard, LaneId } from './types/kanban';

function PullAndFlowApp() {
  const store = useKanbanStore();
  const [activeView, setActiveView] = useState<AppView>('board');

  const [editorState, setEditorState] = useState<{
    open: boolean;
    mode: 'create' | 'edit';
    lane: LaneId;
    column: ColumnId;
    card: KanbanCard | null;
  }>({
    open: false,
    mode: 'create',
    lane: 'deep_work',
    column: 'backlog',
    card: null,
  });

  const [splitTarget, setSplitTarget] = useState<KanbanCard | null>(null);
  const [parkTarget, setParkTarget] = useState<KanbanCard | null>(null);
  const [flushOpen, setFlushOpen] = useState(false);
  const [syncOpen, setSyncOpen] = useState(false);

  const doneCards = store.cards.filter((c) => c.column === 'done');
  const readyCount = getReadyCount(store.cards);

  const openEditModal = (card: KanbanCard) => {
    setEditorState({
      open: true,
      mode: 'edit',
      lane: card.lane,
      column: card.column,
      card,
    });
  };

  return (
    <div className="min-h-screen bg-white text-[#141413] flex flex-col">
      <Header
        activeView={activeView}
        onSelectView={setActiveView}
        user={store.user}
        onOpenSyncModal={() => setSyncOpen(true)}
      />

      <div className="flex-1">
        {activeView === 'board' && (
          <BoardView
            cards={store.cards}
            settings={store.settings}
            cloudLoading={store.cloudLoading}
            isSyncedUser={Boolean(store.user)}
            wipGuard={store.wipGuard}
            onDismissWipGuard={store.dismissWipGuard}
            onCreateCard={store.createCard}
            onMoveCard={store.moveCard}
            onSwapIntoDoing={store.swapIntoDoing}
            onToggleEnergy={(id) => void store.toggleCardEnergy(id)}
            onEditCard={openEditModal}
            onSplitCard={(card) => setSplitTarget(card)}
            onParkWaiting={(card) => setParkTarget(card)}
            onDeleteCard={(id) => void store.deleteCard(id)}
            onOpenWeeklyFlush={() => setFlushOpen(true)}
            onImportStarterCards={() => void store.importLocalOrStarterToCloud()}
            onUpdateSettings={store.updateSettings}
          />
        )}

        {activeView === 'archive' && (
          <ArchiveView
            flushes={store.flushes}
            currentDoneCount={doneCards.length}
            onOpenWeeklyFlush={() => setFlushOpen(true)}
          />
        )}

        {activeView === 'guide' && (
          <GuideView settings={store.settings} onUpdateSettings={store.updateSettings} />
        )}
      </div>

      {/* Modals */}
      {editorState.open && (
        <CardEditorModal
          mode={editorState.mode}
          initialLane={editorState.lane}
          initialColumn={editorState.column}
          card={editorState.card}
          onClose={() => setEditorState((prev) => ({ ...prev, open: false }))}
          onSubmit={(draft) =>
            editorState.mode === 'edit' && editorState.card
              ? store.updateCardDetails(editorState.card.id, draft)
              : store.createCard(draft)
          }
        />
      )}

      {splitTarget && (
        <SplitCardModal
          card={splitTarget}
          onClose={() => setSplitTarget(null)}
          onConfirm={(first, second) => store.splitCard(splitTarget.id, first, second)}
        />
      )}

      {parkTarget && (
        <ParkWaitingModal
          card={parkTarget}
          onClose={() => setParkTarget(null)}
          onConfirm={async (waitingOn) => {
            await store.moveCard(parkTarget.id, parkTarget.lane, 'waiting', {
              waitingOn,
              bypassPrompt: true,
            });
          }}
        />
      )}

      {flushOpen && (
        <WeeklyFlushModal
          doneCards={doneCards}
          readyCount={readyCount}
          readyCap={store.settings.readyCap}
          onClose={() => setFlushOpen(false)}
          onConfirmFlush={store.flushDoneCards}
        />
      )}

      {syncOpen && (
        <SyncAccountModal
          user={store.user}
          authBusy={store.authBusy}
          authError={store.authError}
          cloudError={store.cloudError}
          cardCount={store.cards.length}
          onSignIn={store.signInWithGoogle}
          onSignOut={store.signOutUser}
          onImportStarterCards={store.importLocalOrStarterToCloud}
          onClose={() => setSyncOpen(false)}
        />
      )}
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <PullAndFlowApp />
    </ErrorBoundary>
  );
}
