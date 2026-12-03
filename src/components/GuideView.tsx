import { BoardSettings } from '../types/kanban';

interface GuideViewProps {
  settings: BoardSettings;
  onUpdateSettings: (next: BoardSettings) => Promise<void>;
}

const WORKFLOW_STEPS = [
  {
    num: '01.',
    title: 'Dump everything and strip fake due dates',
    body: 'Move every lingering task, half-read chapter, and overdue list item into Backlog. Delete every artificial deadline. Real external deadlines (exams, bill cutoffs, fixed appointments) belong on your calendar—this board tracks flow, not dates.',
  },
  {
    num: '02.',
    title: 'Slice cards into finishable 20–90 minute units',
    body: 'Rewrite vague cards like "Finish Cardiology" into atomic sittings such as "Cardio: Ischemia ECGs + 30 Qs". If a card sits in Doing for more than 3 days without moving, split it in half.',
  },
  {
    num: '03.',
    title: 'Stage a short Ready buffer (3–5 items total)',
    body: 'Pick only the next 2–3 study items and 2–3 admin items from Backlog into Ready. On a drained post-duty evening, toggle Hide backlog and choose strictly from your pre-vetted Ready cards.',
  },
  {
    num: '04.',
    title: 'Pull only when a Doing slot opens',
    body: 'Work strictly on what is already in Doing. Do not start a new card until an active one crosses into Done. When a slot opens, pull whichever Ready card matches your energy right now.',
  },
  {
    num: '05.',
    title: 'Flush Done and refill Ready once a week',
    body: 'Spend 5 minutes once a week archiving Done, refilling Ready up to 5 items, and pruning stale Backlog cards you no longer care about.',
  },
];

const RESILIENCE_RULES = [
  {
    title: 'Zero "overdue" guilt',
    body: 'If a brutal 36-hour stretch wipes out two days, nothing turns red or piles into an unrecoverable wall. The single card in Doing simply waits until you return.',
  },
  {
    title: 'Keep recurring daily habits off the board',
    body: 'Routine daily floors like flashcard reviews, workouts, or basic hygiene create card-shuffling friction. Reserve the board strictly for finite tasks that reach Done.',
  },
  {
    title: 'Park external blockers in Waiting',
    body: 'If a task stalls waiting on a delivery, signature, or email reply, park it in Waiting so it never freezes your Doing WIP cap.',
  },
];

export function GuideView({ settings, onUpdateSettings }: GuideViewProps) {
  return (
    <main className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-8 pb-16">
      <div className="pb-6 border-b border-[#E6E5E0]">
        <h1 className="font-editorial text-3xl font-medium text-[#141413]">
          WIP limits &amp; Pull &amp; Flow rules
        </h1>
        <p className="mt-2 text-sm text-[#575652] max-w-2xl leading-relaxed">
          Pull &amp; Flow runs on two rules: make every commitment visible, and cap how many items
          can be active at once. Tune your lane caps below—changes sync across all your devices.
        </p>
      </div>

      {/* Interactive WIP Limit Controls */}
      <section aria-label="WIP limit settings" className="py-7 border-b border-[#E6E5E0]">
        <h2 className="font-editorial text-xl font-medium text-[#141413]">Board capacity</h2>
        <div className="mt-5 grid grid-cols-1 md:grid-cols-3 gap-5">
          {/* Deep Work WIP */}
          <div className="border border-[#E6E5E0] rounded-md p-4 bg-[#FCFCFB]">
            <p className="text-sm font-medium text-[#141413]">Deep Work Doing cap</p>
            <p className="mt-1 text-xs text-[#575652]">Recommended: 1 active study/work item</p>
            <div className="mt-3 flex items-center gap-2">
              {[1, 2].map((cap) => (
                <button
                  key={cap}
                  type="button"
                  onClick={() => void onUpdateSettings({ ...settings, deepWorkWipCap: cap })}
                  aria-pressed={settings.deepWorkWipCap === cap}
                  className={`px-3.5 py-1.5 text-xs font-mono tabular-nums rounded border transition-colors ${
                    settings.deepWorkWipCap === cap
                      ? 'bg-[#141413] text-white border-[#141413]'
                      : 'bg-white text-[#575652] border-[#E6E5E0] hover:border-[#C8C7BF]'
                  }`}
                >
                  Max {cap}
                </button>
              ))}
            </div>
          </div>

          {/* Life Admin WIP */}
          <div className="border border-[#E6E5E0] rounded-md p-4 bg-[#FCFCFB]">
            <p className="text-sm font-medium text-[#141413]">Life Admin Doing cap</p>
            <p className="mt-1 text-xs text-[#575652]">Recommended: 1–2 quick errands</p>
            <div className="mt-3 flex items-center gap-2">
              {[1, 2].map((cap) => (
                <button
                  key={cap}
                  type="button"
                  onClick={() => void onUpdateSettings({ ...settings, lifeAdminWipCap: cap })}
                  aria-pressed={settings.lifeAdminWipCap === cap}
                  className={`px-3.5 py-1.5 text-xs font-mono tabular-nums rounded border transition-colors ${
                    settings.lifeAdminWipCap === cap
                      ? 'bg-[#141413] text-white border-[#141413]'
                      : 'bg-white text-[#575652] border-[#E6E5E0] hover:border-[#C8C7BF]'
                  }`}
                >
                  Max {cap}
                </button>
              ))}
            </div>
          </div>

          {/* Ready Buffer Cap */}
          <div className="border border-[#E6E5E0] rounded-md p-4 bg-[#FCFCFB]">
            <p className="text-sm font-medium text-[#141413]">Combined Ready buffer</p>
            <p className="mt-1 text-xs text-[#575652]">Pre-vetted pool across both lanes</p>
            <div className="mt-3 flex items-center gap-2">
              {[3, 4, 5].map((cap) => (
                <button
                  key={cap}
                  type="button"
                  onClick={() => void onUpdateSettings({ ...settings, readyCap: cap })}
                  aria-pressed={settings.readyCap === cap}
                  className={`px-3 py-1.5 text-xs font-mono tabular-nums rounded border transition-colors ${
                    settings.readyCap === cap
                      ? 'bg-[#141413] text-white border-[#141413]'
                      : 'bg-white text-[#575652] border-[#E6E5E0] hover:border-[#C8C7BF]'
                  }`}
                >
                  {cap}
                </button>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* Daily Workflow */}
      <section className="py-7 border-b border-[#E6E5E0]">
        <h2 className="font-editorial text-xl font-medium text-[#141413]">
          Setup &amp; daily workflow
        </h2>
        <ol className="mt-5 divide-y divide-[#E6E5E0]">
          {WORKFLOW_STEPS.map((step) => (
            <li key={step.num} className="py-4 first:pt-0 grid grid-cols-1 sm:grid-cols-12 gap-2">
              <span className="font-mono text-xs tabular-nums text-[#8A8882] sm:col-span-1 pt-1">
                {step.num}
              </span>
              <div className="sm:col-span-11">
                <h3 className="text-sm font-semibold text-[#141413]">{step.title}</h3>
                <p className="mt-1 text-sm text-[#575652] leading-relaxed">{step.body}</p>
              </div>
            </li>
          ))}
        </ol>
      </section>

      {/* Three Rules */}
      <section className="pt-7">
        <h2 className="font-editorial text-xl font-medium text-[#141413]">
          Three rules for chaotic schedules
        </h2>
        <div className="mt-5 grid grid-cols-1 md:grid-cols-3 gap-6">
          {RESILIENCE_RULES.map((rule) => (
            <div key={rule.title} className="pt-3 border-t border-[#141413]">
              <h3 className="text-sm font-semibold text-[#141413]">{rule.title}</h3>
              <p className="mt-1.5 text-sm text-[#575652] leading-relaxed">{rule.body}</p>
            </div>
          ))}
        </div>
      </section>
    </main>
  );
}
