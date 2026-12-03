import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Clock,
  MoreHorizontal,
  Pencil,
  Scissors,
  Trash2,
  Zap,
} from 'lucide-react';
import {
  getDaysInDoing,
  getNextFlowColumn,
  getPreviousFlowColumn,
  isStaleInDoing,
} from '../lib/kanbanRules';
import { ColumnId, KanbanCard, LaneId } from '../types/kanban';

interface KanbanCardItemProps {
  card: KanbanCard;
  onMove: (cardId: string, lane: LaneId, column: ColumnId) => void;
  onToggleEnergy: (cardId: string) => void;
  onEdit: (card: KanbanCard) => void;
  onSplit: (card: KanbanCard) => void;
  onParkWaiting: (card: KanbanCard) => void;
  onDelete: (cardId: string) => void;
  onDragStart?: (e: React.DragEvent, card: KanbanCard) => void;
  onDragEnd?: () => void;
  compact?: boolean;
}

function getNextActionLabel(column: ColumnId): string {
  switch (column) {
    case 'backlog':
      return 'Stage in Ready';
    case 'ready':
      return 'Pull into Doing';
    case 'doing':
      return 'Mark done';
    case 'done':
      return 'Move back to Doing';
    case 'waiting':
      return 'Resume to Ready';
  }
}

export function KanbanCardItem({
  card,
  onMove,
  onToggleEnergy,
  onEdit,
  onSplit,
  onParkWaiting,
  onDelete,
  onDragStart,
  onDragEnd,
  compact = false,
}: KanbanCardItemProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [menuAlign, setMenuAlign] = useState<'left' | 'right'>('right');
  const menuRef = useRef<HTMLDivElement | null>(null);
  const menuButtonRef = useRef<HTMLButtonElement | null>(null);

  const toggleMenu = () => {
    setMenuOpen((prev) => {
      const next = !prev;
      if (next && menuButtonRef.current) {
        const rect = menuButtonRef.current.getBoundingClientRect();
        const menuWidth = 176;
        const padding = 12;
        const spaceLeft = rect.right - padding;
        const spaceRight = window.innerWidth - rect.left - padding;
        setMenuAlign(spaceLeft < menuWidth && spaceRight >= spaceLeft ? 'left' : 'right');
      }
      return next;
    });
  };

  const nextLabel = getNextActionLabel(card.column);
  const nextCol = getNextFlowColumn(card.column);
  const prevCol = getPreviousFlowColumn(card.column);
  const stale = isStaleInDoing(card);
  const daysInDoing = getDaysInDoing(card);
  const isDone = card.column === 'done';
  const isHighFocus = card.energy === 'high_focus';

  useEffect(() => {
    if (!menuOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMenuOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    window.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      window.removeEventListener('keydown', handleEsc);
    };
  }, [menuOpen]);

  return (
    <article
      draggable
      onDragStart={(e) => onDragStart?.(e, card)}
      onDragEnd={() => onDragEnd?.()}
      data-testid={`card-${card.id}`}
      className={`group relative ${
        menuOpen ? 'z-30' : ''
      } border-b border-[#EAE9E4] transition-colors duration-150 cursor-grab active:cursor-grabbing ${
        compact ? 'py-2' : 'py-2 sm:py-2.5'
      } hover:bg-[#F9F9F6]/80`}
    >
      <div className="flex flex-col sm:flex-row sm:items-start gap-1 sm:gap-2">
        {/* Clean text-only ruled line — no bullet point on the left */}
        <div className="min-w-0 flex-1">
          <p
            className={`text-[11.5px] sm:text-[13.5px] leading-snug break-words ${
              isDone
                ? 'line-through text-[#9A9892]'
                : card.column === 'doing'
                  ? 'font-medium text-[#141413]'
                  : 'text-[#1F1F1D]'
            }`}
          >
            {card.title}
          </p>

          {/* Subtle external blocker line for Waiting cards */}
          {card.column === 'waiting' && card.waitingOn && (
            <p className="mt-0.5 text-[10.5px] sm:text-[11px] text-[#B45309] leading-snug break-words">
              Waiting on: {card.waitingOn}
            </p>
          )}

          {/* Quiet 3-day stale Doing nudge — zero red guilt */}
          {stale && (
            <div className="mt-1 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[10.5px] sm:text-[11px] text-[#8A8882]">
              <span className="font-mono tabular-nums">{daysInDoing}d</span>
              <span aria-hidden="true">·</span>
              <button
                type="button"
                onClick={() => onSplit(card)}
                aria-label={`Split card '${card.title}'`}
                className="text-[#1E40AF] hover:underline underline-offset-2 whitespace-nowrap"
              >
                Split
              </button>
            </div>
          )}
        </div>

        {/* Quiet right-side controls: hover advance + overflow menu, with High-Focus Zap flush right */}
        <div className="flex items-center justify-end gap-0.5 shrink-0 sm:pt-0.5" ref={menuRef}>
          <div
            className={`flex items-center gap-0.5 sm:transition-opacity ${
              menuOpen
                ? 'sm:flex sm:opacity-100'
                : 'sm:opacity-0 sm:pointer-events-none sm:group-hover:opacity-100 sm:group-hover:pointer-events-auto sm:group-focus-within:opacity-100 sm:group-focus-within:pointer-events-auto'
            } sm:absolute sm:top-2 sm:bg-[#F9F9F6]/95 sm:pl-1.5 sm:rounded ${
              !isDone ? 'sm:right-6' : 'sm:right-0.5'
            }`}
          >
            {nextCol && (
              <button
                type="button"
                onClick={() => onMove(card.id, card.lane, nextCol)}
                aria-label={`${nextLabel}: ${card.title}`}
                title={nextLabel}
                className="w-5 h-5 flex items-center justify-center rounded text-[#8A8882] hover:text-[#1E40AF] hover:bg-[#ECEBE6] opacity-50 sm:opacity-100 transition-colors"
              >
                {card.column === 'doing' ? (
                  <Check className="w-3.5 h-3.5 text-[#15803D]" aria-hidden="true" />
                ) : (
                  <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                )}
              </button>
            )}

            <div className="relative">
              <button
                ref={menuButtonRef}
                type="button"
                onClick={toggleMenu}
                aria-expanded={menuOpen}
                aria-haspopup="menu"
                aria-label={`Actions for '${card.title}'`}
                className={`w-5 h-5 flex items-center justify-center rounded text-[#8A8882] hover:text-[#141413] hover:bg-[#ECEBE6] transition-colors ${
                  menuOpen
                    ? 'opacity-100 text-[#141413] bg-[#ECEBE6]'
                    : 'opacity-50 sm:opacity-100'
                }`}
              >
                <MoreHorizontal className="w-3.5 h-3.5" aria-hidden="true" />
              </button>

              {menuOpen && (
              <div
                role="menu"
                aria-label={`Card menu for ${card.title}`}
                className={`absolute ${
                  menuAlign === 'left' ? 'left-0' : 'right-0'
                } top-6 z-40 w-44 bg-white border border-[#E6E5E0] rounded-md shadow-lg py-1 text-xs`}
              >
                {nextCol && (
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setMenuOpen(false);
                      onMove(card.id, card.lane, nextCol);
                    }}
                    className="w-full px-3 py-1.5 text-left text-[#1E40AF] hover:bg-[#F7F7F4] flex items-center gap-2 font-medium"
                  >
                    <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>{nextLabel}</span>
                  </button>
                )}

                {prevCol && card.column !== 'waiting' && (
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setMenuOpen(false);
                      onMove(card.id, card.lane, prevCol);
                    }}
                    className="w-full px-3 py-1.5 text-left text-[#575652] hover:bg-[#F7F7F4] hover:text-[#141413] flex items-center gap-2"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Move back</span>
                  </button>
                )}

                {card.column === 'doing' && (
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setMenuOpen(false);
                      onParkWaiting(card);
                    }}
                    className="w-full px-3 py-1.5 text-left text-[#B45309] hover:bg-[#F7F7F4] flex items-center gap-2"
                  >
                    <Clock className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Park in Waiting</span>
                  </button>
                )}

                {!isDone && (
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setMenuOpen(false);
                      onSplit(card);
                    }}
                    className="w-full px-3 py-1.5 text-left text-[#575652] hover:bg-[#F7F7F4] hover:text-[#141413] flex items-center gap-2"
                  >
                    <Scissors className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Split in half</span>
                  </button>
                )}

                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setMenuOpen(false);
                    onEdit(card);
                  }}
                  className="w-full px-3 py-1.5 text-left text-[#575652] hover:bg-[#F7F7F4] hover:text-[#141413] flex items-center gap-2"
                >
                  <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Edit &amp; notes</span>
                </button>

                <div className="my-1 border-t border-[#ECEBE6]" />

                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setMenuOpen(false);
                    onDelete(card.id);
                  }}
                  className="w-full px-3 py-1.5 text-left text-[#B91C1C] hover:bg-[#FEF2F2] flex items-center gap-2"
                >
                  <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Delete</span>
                </button>
              </div>
            )}
            </div>
          </div>

          {!isDone && (
            <button
              type="button"
              onClick={() => onToggleEnergy(card.id)}
              aria-pressed={isHighFocus}
              aria-label={
                isHighFocus
                  ? `Turn off high focus for '${card.title}'`
                  : `Mark '${card.title}' as high focus`
              }
              title={isHighFocus ? 'High focus (click to toggle off)' : 'Mark as high focus'}
              className={`w-5 h-5 flex items-center justify-center rounded transition-opacity ${
                isHighFocus
                  ? 'opacity-100 text-[#1E40AF]'
                  : 'opacity-20 group-hover:opacity-75 focus-visible:opacity-100 hover:opacity-100 text-[#8A8882]'
              }`}
            >
              <Zap
                className="w-3 h-3"
                strokeWidth={2}
                fill={isHighFocus ? 'currentColor' : 'none'}
                aria-hidden="true"
              />
            </button>
          )}
        </div>
      </div>
    </article>
  );
}
