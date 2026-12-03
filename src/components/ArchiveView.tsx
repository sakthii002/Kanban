import { Archive } from 'lucide-react';
import { WeeklyFlushRecord } from '../types/kanban';

interface ArchiveViewProps {
  flushes: WeeklyFlushRecord[];
  currentDoneCount: number;
  onOpenWeeklyFlush: () => void;
}

export function ArchiveView({
  flushes,
  currentDoneCount,
  onOpenWeeklyFlush,
}: ArchiveViewProps) {
  const totalArchived = flushes.reduce((sum, f) => sum + f.totalCount, 0);
  const totalDeepWork = flushes.reduce((sum, f) => sum + f.deepWorkCount, 0);
  const totalLifeAdmin = flushes.reduce((sum, f) => sum + f.lifeAdminCount, 0);

  return (
    <main className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-8 pb-16">
      <div className="pb-6 border-b border-[#E6E5E0] flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-editorial text-3xl font-medium text-[#141413]">
            Weekly flush archive
          </h1>
          <p className="mt-2 text-sm text-[#575652] max-w-xl leading-relaxed">
            Once a week, flush your Done column and refill Ready. Watching completed cards
            accumulate here gives calm proof of traction without demanding daily streaks.
          </p>
        </div>

        <button
          type="button"
          onClick={onOpenWeeklyFlush}
          disabled={currentDoneCount === 0}
          className={`inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium rounded-md whitespace-nowrap shrink-0 transition-colors ${
            currentDoneCount > 0
              ? 'bg-[#1E40AF] text-white hover:bg-[#1E3A8A]'
              : 'bg-[#F4F4F1] text-[#8A8882] cursor-not-allowed'
          }`}
        >
          <Archive className="w-4 h-4" aria-hidden="true" />
          <span>
            {currentDoneCount > 0
              ? `Flush ${currentDoneCount} done card${currentDoneCount === 1 ? '' : 's'}`
              : 'Nothing in Done yet'}
          </span>
        </button>
      </div>

      {/* Quiet aggregate proof row */}
      <div className="py-5 border-b border-[#E6E5E0] grid grid-cols-3 gap-6">
        <div>
          <p className="text-xs text-[#575652]">Total flushed</p>
          <p className="mt-1 font-mono text-2xl font-medium tabular-nums text-[#141413]">
            {totalArchived}
          </p>
        </div>
        <div>
          <p className="text-xs text-[#575652]">Deep Work &amp; Study</p>
          <p className="mt-1 font-mono text-2xl font-medium tabular-nums text-[#141413]">
            {totalDeepWork}
          </p>
        </div>
        <div>
          <p className="text-xs text-[#575652]">Life Admin &amp; Errands</p>
          <p className="mt-1 font-mono text-2xl font-medium tabular-nums text-[#141413]">
            {totalLifeAdmin}
          </p>
        </div>
      </div>

      {flushes.length === 0 ? (
        <div className="mt-8 py-12 px-6 border border-[#E6E5E0] bg-[#F9F9F7] rounded-md text-center">
          <h2 className="font-editorial text-xl font-medium text-[#141413]">
            No weekly flushes recorded yet
          </h2>
          <p className="mt-1.5 text-sm text-[#575652] max-w-md mx-auto">
            Let finished cards collect in Done through the week. When you are ready for your 5-minute
            weekly reset, click Weekly flush to archive them here.
          </p>
        </div>
      ) : (
        <div className="mt-6 divide-y divide-[#E6E5E0]">
          {flushes.map((flush) => (
            <article key={flush.id} className="py-5">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h2 className="font-editorial text-xl font-medium text-[#141413]">
                  {flush.weekLabel}
                </h2>
                <div className="text-xs font-mono tabular-nums text-[#575652]">
                  {flush.totalCount} finished · {flush.deepWorkCount} deep work ·{' '}
                  {flush.lifeAdminCount} life admin
                </div>
              </div>
              {flush.completedTitles.length > 0 && (
                <ul className="mt-3 space-y-1.5">
                  {flush.completedTitles.map((title, idx) => (
                    <li key={`${flush.id}-${idx}`} className="text-sm text-[#575652] flex gap-2.5">
                      <span className="font-mono text-[#15803D]" aria-hidden="true">
                        ×
                      </span>
                      <span>{title}</span>
                    </li>
                  ))}
                </ul>
              )}
            </article>
          ))}
        </div>
      )}
    </main>
  );
}
