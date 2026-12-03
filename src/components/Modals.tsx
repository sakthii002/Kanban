import React, { useEffect, useState } from 'react';
import type { User } from 'firebase/auth';
import { X, Zap } from 'lucide-react';
import {
  BLUEPRINT_LIMITS,
  CardDraftInput,
  ColumnId,
  EnergyLevel,
  KanbanCard,
  LaneId,
} from '../types/kanban';

interface ModalShellProps {
  title: string;
  subtitle?: string;
  onClose: () => void;
  children: React.ReactNode;
}

function ModalShell({ title, subtitle, onClose, children }: ModalShellProps) {
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={title}
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#141413]/35 backdrop-blur-[1px]"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-lg bg-white border border-[#E6E5E0] rounded-lg shadow-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-[#E6E5E0] flex items-start justify-between gap-4">
          <div>
            <h2 className="font-editorial text-xl font-medium text-[#141413]">{title}</h2>
            {subtitle && <p className="mt-0.5 text-xs text-[#575652]">{subtitle}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="p-1.5 text-[#575652] hover:text-[#141413] rounded hover:bg-[#F4F4F1] transition-colors"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>
        <div className="px-6 py-5">{children}</div>
      </div>
    </div>
  );
}

/* 1. Edit Card & Notes Modal (Cards are created inline without a popup) */
interface CardEditorModalProps {
  mode: 'create' | 'edit';
  initialLane: LaneId;
  initialColumn: ColumnId;
  card?: KanbanCard | null;
  onClose: () => void;
  onSubmit: (draft: CardDraftInput) => Promise<{ ok: boolean; error?: string }>;
}

export function CardEditorModal({
  mode,
  initialLane,
  initialColumn,
  card,
  onClose,
  onSubmit,
}: CardEditorModalProps) {
  const [title, setTitle] = useState(card?.title ?? '');
  const [notes, setNotes] = useState(card?.notes ?? '');
  const [lane, setLane] = useState<LaneId>(card?.lane ?? initialLane);
  const [column, setColumn] = useState<ColumnId>(card?.column ?? initialColumn);
  const [energy, setEnergy] = useState<EnergyLevel>(
    card?.energy ?? (initialLane === 'life_admin' ? 'low_energy' : 'high_focus'),
  );
  const [waitingOn, setWaitingOn] = useState(card?.waitingOn ?? '');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSaving(true);
    const result = await onSubmit({
      title,
      notes,
      lane,
      column,
      estimateMinutes: card?.estimateMinutes ?? 45,
      energy,
      waitingOn,
    });
    setSaving(false);
    if (!result.ok) {
      setError(result.error ?? 'Could not save card.');
      return;
    }
    onClose();
  };

  return (
    <ModalShell
      title={mode === 'create' ? 'New card' : 'Edit card'}
      subtitle="Keep cards concrete and finishable. Real calendar dates stay off the board."
      onClose={onClose}
    >
      <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
        <div>
          <label htmlFor="card-title" className="block text-xs font-medium text-[#141413] mb-1">
            Task title
          </label>
          <input
            id="card-title"
            type="text"
            autoFocus
            maxLength={BLUEPRINT_LIMITS.TITLE_MAX}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="e.g., Cardio: Ischemia ECGs + 30 Qs"
            className="w-full px-3 py-2 text-sm border border-[#D4D3CC] rounded-md bg-white text-[#141413] placeholder:text-[#8A8882] focus:border-[#1E40AF] focus:outline-none"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <div>
            <label htmlFor="card-lane" className="block text-xs font-medium text-[#141413] mb-1">
              Swimlane
            </label>
            <select
              id="card-lane"
              value={lane}
              onChange={(e) => setLane(e.target.value as LaneId)}
              className="w-full px-3 py-2 text-sm border border-[#D4D3CC] rounded-md bg-white text-[#141413]"
            >
              <option value="deep_work">Deep Work &amp; Study</option>
              <option value="life_admin">Life Admin &amp; Errands</option>
            </select>
          </div>

          <div>
            <label htmlFor="card-column" className="block text-xs font-medium text-[#141413] mb-1">
              Column
            </label>
            <select
              id="card-column"
              value={column}
              onChange={(e) => setColumn(e.target.value as ColumnId)}
              className="w-full px-3 py-2 text-sm border border-[#D4D3CC] rounded-md bg-white text-[#141413]"
            >
              <option value="backlog">Backlog</option>
              <option value="ready">Ready (Buffer)</option>
              <option value="doing">Doing (WIP Cap)</option>
              <option value="waiting">Waiting (External blocker)</option>
              <option value="done">Done</option>
            </select>
          </div>
        </div>

        {/* High-Focus toggle */}
        <div className="flex items-center justify-between py-2 border-y border-[#ECEBE6]">
          <div>
            <span className="text-xs font-medium text-[#141413]">High focus</span>
            <p className="text-[11px] text-[#575652]">Marks this card as high-focus deep work</p>
          </div>
          <button
            type="button"
            onClick={() => setEnergy((prev) => (prev === 'high_focus' ? 'low_energy' : 'high_focus'))}
            aria-pressed={energy === 'high_focus'}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs rounded-md border transition-colors ${
              energy === 'high_focus'
                ? 'border-[#1E40AF] bg-[#1E40AF]/5 text-[#1E40AF] font-medium'
                : 'border-[#E6E5E0] text-[#575652]'
            }`}
          >
            <Zap
              className="w-3.5 h-3.5"
              strokeWidth={2}
              fill={energy === 'high_focus' ? 'currentColor' : 'none'}
              aria-hidden="true"
            />
            <span>{energy === 'high_focus' ? 'On' : 'Off'}</span>
          </button>
        </div>

        {column === 'waiting' && (
          <div>
            <label htmlFor="card-waiting-on" className="block text-xs font-medium text-[#141413] mb-1">
              Waiting on (external blocker)
            </label>
            <input
              id="card-waiting-on"
              type="text"
              maxLength={BLUEPRINT_LIMITS.WAITING_ON_MAX}
              value={waitingOn}
              onChange={(e) => setWaitingOn(e.target.value)}
              placeholder="e.g., Delivery confirmation or supervisor reply"
              className="w-full px-3 py-2 text-sm border border-[#D4D3CC] rounded-md bg-white text-[#141413]"
            />
          </div>
        )}

        <div>
          <label htmlFor="card-notes" className="block text-xs font-medium text-[#141413] mb-1">
            Notes (optional)
          </label>
          <textarea
            id="card-notes"
            rows={3}
            maxLength={BLUEPRINT_LIMITS.NOTES_MAX}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Short checklist or stopping point..."
            className="w-full px-3 py-2 text-sm border border-[#D4D3CC] rounded-md bg-white text-[#141413] placeholder:text-[#8A8882]"
          />
        </div>

        {error && (
          <p role="alert" className="text-xs font-medium text-[#B91C1C]">
            {error}
          </p>
        )}

        <div className="pt-2 flex items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-xs font-medium text-[#575652] hover:text-[#141413] rounded-md"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={saving}
            className="px-4 py-2 text-xs font-medium bg-[#1E40AF] text-white rounded-md hover:bg-[#1E3A8A] disabled:opacity-60 transition-colors"
          >
            {saving ? 'Saving…' : mode === 'create' ? 'Add card' : 'Save changes'}
          </button>
        </div>
      </form>
    </ModalShell>
  );
}

/* 2. Split Card Modal */
interface SplitCardModalProps {
  card: KanbanCard;
  onClose: () => void;
  onConfirm: (firstTitle: string, secondTitle: string) => Promise<{ ok: boolean; error?: string }>;
}

export function SplitCardModal({ card, onClose, onConfirm }: SplitCardModalProps) {
  const [firstTitle, setFirstTitle] = useState(`${card.title} (Part 1)`);
  const [secondTitle, setSecondTitle] = useState(`${card.title} (Part 2)`);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSaving(true);
    const res = await onConfirm(firstTitle, secondTitle);
    setSaving(false);
    if (!res.ok) {
      setError(res.error ?? 'Could not split card.');
      return;
    }
    onClose();
  };

  return (
    <ModalShell
      title="Split card in half"
      subtitle="Turn an oversized or stalled card into two smaller sittings. If in Doing, Part 2 moves to Ready or Backlog so your WIP cap stays intact."
      onClose={onClose}
    >
      <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
        <div>
          <label htmlFor="split-part-1" className="block text-xs font-medium text-[#141413] mb-1">
            First atomic card (stays in {card.column})
          </label>
          <input
            id="split-part-1"
            type="text"
            autoFocus
            maxLength={BLUEPRINT_LIMITS.TITLE_MAX}
            value={firstTitle}
            onChange={(e) => setFirstTitle(e.target.value)}
            className="w-full px-3 py-2 text-sm border border-[#D4D3CC] rounded-md bg-white text-[#141413]"
          />
        </div>
        <div>
          <label htmlFor="split-part-2" className="block text-xs font-medium text-[#141413] mb-1">
            Second atomic card
          </label>
          <input
            id="split-part-2"
            type="text"
            maxLength={BLUEPRINT_LIMITS.TITLE_MAX}
            value={secondTitle}
            onChange={(e) => setSecondTitle(e.target.value)}
            className="w-full px-3 py-2 text-sm border border-[#D4D3CC] rounded-md bg-white text-[#141413]"
          />
        </div>

        {error && (
          <p role="alert" className="text-xs font-medium text-[#B91C1C]">
            {error}
          </p>
        )}

        <div className="pt-2 flex items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-xs font-medium text-[#575652] hover:text-[#141413] rounded-md"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={saving}
            className="px-4 py-2 text-xs font-medium bg-[#141413] text-white rounded-md hover:bg-[#2B2B28] disabled:opacity-60 transition-colors"
          >
            {saving ? 'Splitting…' : 'Split into two cards'}
          </button>
        </div>
      </form>
    </ModalShell>
  );
}

/* 3. Park in Waiting Modal */
interface ParkWaitingModalProps {
  card: KanbanCard;
  onClose: () => void;
  onConfirm: (waitingOn: string) => Promise<void>;
}

export function ParkWaitingModal({ card, onClose, onConfirm }: ParkWaitingModalProps) {
  const [waitingOn, setWaitingOn] = useState(card.waitingOn || '');
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    await onConfirm(waitingOn.trim());
    setSaving(false);
    onClose();
  };

  return (
    <ModalShell
      title="Park in Waiting"
      subtitle="Move externally blocked work out of Doing so your WIP cap stays open."
      onClose={onClose}
    >
      <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
        <p className="text-sm font-medium text-[#141413] bg-[#F9F9F7] border border-[#E6E5E0] px-3 py-2 rounded">
          {card.title}
        </p>
        <div>
          <label htmlFor="park-waiting-on" className="block text-xs font-medium text-[#141413] mb-1">
            Who or what are you waiting on? (optional)
          </label>
          <input
            id="park-waiting-on"
            type="text"
            autoFocus
            maxLength={BLUEPRINT_LIMITS.WAITING_ON_MAX}
            value={waitingOn}
            onChange={(e) => setWaitingOn(e.target.value)}
            placeholder="e.g., Clinic callback, package delivery, email reply"
            className="w-full px-3 py-2 text-sm border border-[#D4D3CC] rounded-md bg-white text-[#141413]"
          />
        </div>
        <div className="pt-2 flex items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-xs font-medium text-[#575652] hover:text-[#141413] rounded-md"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={saving}
            className="px-4 py-2 text-xs font-medium bg-[#B45309] text-white rounded-md hover:bg-[#92400E] disabled:opacity-60 transition-colors"
          >
            {saving ? 'Parking…' : 'Park in Waiting'}
          </button>
        </div>
      </form>
    </ModalShell>
  );
}

/* 4. Weekly Flush Modal */
interface WeeklyFlushModalProps {
  doneCards: KanbanCard[];
  readyCount: number;
  readyCap: number;
  onClose: () => void;
  onConfirmFlush: () => Promise<{ ok: boolean; flushedCount: number }>;
}

export function WeeklyFlushModal({
  doneCards,
  readyCount,
  readyCap,
  onClose,
  onConfirmFlush,
}: WeeklyFlushModalProps) {
  const [flushing, setFlushing] = useState(false);
  const deepCount = doneCards.filter((c) => c.lane === 'deep_work').length;
  const adminCount = doneCards.filter((c) => c.lane === 'life_admin').length;
  const readySlotsOpen = Math.max(0, readyCap - readyCount);

  const handleFlush = async () => {
    setFlushing(true);
    await onConfirmFlush();
    setFlushing(false);
    onClose();
  };

  return (
    <ModalShell
      title="Weekly flush & refill"
      subtitle="Archive finished cards from Done, celebrate your traction, and top Ready back up."
      onClose={onClose}
    >
      {doneCards.length === 0 ? (
        <div className="space-y-4">
          <p className="text-sm text-[#575652] leading-relaxed">
            Your Done column is currently clear. Finish cards throughout the week and return here
            for your 5-minute weekly reset.
          </p>
          <div className="flex justify-end">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-medium bg-[#141413] text-white rounded-md"
            >
              Close
            </button>
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          <div className="grid grid-cols-3 gap-4 py-3 border-y border-[#E6E5E0]">
            <div>
              <p className="text-xs text-[#575652]">Finished</p>
              <p className="font-mono text-xl font-medium tabular-nums text-[#15803D]">
                {doneCards.length}
              </p>
            </div>
            <div>
              <p className="text-xs text-[#575652]">Deep Work</p>
              <p className="font-mono text-xl font-medium tabular-nums text-[#141413]">
                {deepCount}
              </p>
            </div>
            <div>
              <p className="text-xs text-[#575652]">Life Admin</p>
              <p className="font-mono text-xl font-medium tabular-nums text-[#141413]">
                {adminCount}
              </p>
            </div>
          </div>

          <ul className="max-h-48 overflow-y-auto space-y-1.5 pr-1">
            {doneCards.map((c) => (
              <li key={c.id} className="text-sm text-[#575652] flex gap-2">
                <span className="font-mono text-[#15803D]" aria-hidden="true">
                  ×
                </span>
                <span className="truncate">{c.title}</span>
              </li>
            ))}
          </ul>

          <p className="text-xs text-[#575652]">
            {readySlotsOpen > 0
              ? `Next step after flushing: stage ${readySlotsOpen} more card${readySlotsOpen === 1 ? '' : 's'} from Backlog into Ready.`
              : `Your Ready buffer is full (${readyCount}/${readyCap}) and ready for the week ahead.`}
          </p>

          <div className="pt-2 flex items-center justify-end gap-2.5">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-medium text-[#575652] hover:text-[#141413] rounded-md"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={flushing}
              onClick={() => void handleFlush()}
              className="px-4 py-2 text-xs font-medium bg-[#1E40AF] text-white rounded-md hover:bg-[#1E3A8A] disabled:opacity-60 transition-colors"
            >
              {flushing ? 'Archiving…' : `Flush ${doneCards.length} done card${doneCards.length === 1 ? '' : 's'}`}
            </button>
          </div>
        </div>
      )}
    </ModalShell>
  );
}

/* 5. Multi-Device Real-Time Sync Modal */
interface SyncAccountModalProps {
  user: User | null;
  authBusy: boolean;
  authError: string | null;
  cloudError: string | null;
  cardCount: number;
  onSignIn: () => Promise<void>;
  onSignOut: () => Promise<void>;
  onImportStarterCards: () => Promise<void>;
  onClose: () => void;
}

export function SyncAccountModal({
  user,
  authBusy,
  authError,
  cloudError,
  cardCount,
  onSignIn,
  onSignOut,
  onImportStarterCards,
  onClose,
}: SyncAccountModalProps) {
  return (
    <ModalShell
      title="Multi-device real-time sync"
      subtitle="Keep your Pull & Flow board synced instantaneously across phone, tablet, and desktop."
      onClose={onClose}
    >
      {!user ? (
        <div className="space-y-4">
          <p className="text-sm text-[#575652] leading-relaxed">
            You are currently working in local browser storage. Sign in with Google to activate
            real-time cloud sync—every card move, split, and weekly flush updates live across all
            signed-in devices.
          </p>

          {authError && (
            <p role="alert" className="text-xs font-medium text-[#B91C1C]">
              {authError}
            </p>
          )}

          <div className="pt-2 flex items-center justify-end gap-2.5">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-medium text-[#575652] hover:text-[#141413] rounded-md"
            >
              Stay local
            </button>
            <button
              type="button"
              disabled={authBusy}
              onClick={() => void onSignIn()}
              className="px-4 py-2 text-xs font-medium bg-[#141413] text-white rounded-md hover:bg-[#2B2B28] disabled:opacity-60 transition-colors"
            >
              {authBusy ? 'Connecting…' : 'Continue with Google'}
            </button>
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          <div className="p-4 border border-[#E6E5E0] bg-[#F9F9F7] rounded-md">
            <p className="text-xs text-[#575652]">Signed in &amp; syncing live</p>
            <p className="mt-1 text-sm font-semibold text-[#141413]">
              {user.displayName || 'Personal Account'}
            </p>
            <p className="text-xs text-[#575652]">{user.email}</p>
            <p className="mt-2 text-xs font-mono tabular-nums text-[#15803D]">
              Real-time Firestore sync active · {cardCount} card{cardCount === 1 ? '' : 's'}
            </p>
          </div>

          {cloudError && (
            <p role="alert" className="text-xs font-medium text-[#B91C1C]">
              {cloudError}
            </p>
          )}

          {cardCount === 0 && (
            <button
              type="button"
              onClick={() => {
                void onImportStarterCards();
                onClose();
              }}
              className="w-full px-4 py-2 text-xs font-medium bg-white border border-[#E6E5E0] text-[#141413] rounded-md hover:border-[#C8C7BF] transition-colors"
            >
              Import your local board cards into cloud sync
            </button>
          )}

          <div className="pt-2 flex items-center justify-between gap-2.5">
            <button
              type="button"
              disabled={authBusy}
              onClick={() => void onSignOut()}
              className="px-3 py-2 text-xs font-medium text-[#B91C1C] hover:bg-[#FEF2F2] rounded-md transition-colors"
            >
              Sign out
            </button>
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-medium bg-[#141413] text-white rounded-md hover:bg-[#2B2B28] transition-colors"
            >
              Done
            </button>
          </div>
        </div>
      )}
    </ModalShell>
  );
}
