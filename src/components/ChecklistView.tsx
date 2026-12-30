import { useState } from 'react';
import { Check, Plus, RefreshCw, Trash2 } from 'lucide-react';
import type { ChecklistTask, PartyPlan } from '../types';

interface ChecklistViewProps {
  plan: PartyPlan;
  tasks: ChecklistTask[];
  onToggleTask: (taskId: string) => void;
  onAddTask: (label: string, stage: ChecklistTask['stage']) => void;
  onDeleteTask: (taskId: string) => void;
  onRegenerate: () => void;
}

const STAGES: ChecklistTask['stage'][] = [
  '1 Week Before',
  '2 Days Before',
  'Morning Of',
  '1 Hour Before',
];

export function ChecklistView({
  plan,
  tasks,
  onToggleTask,
  onAddTask,
  onDeleteTask,
  onRegenerate,
}: ChecklistViewProps) {
  const [newLabel, setNewLabel] = useState('');
  const [newStage, setNewStage] = useState<ChecklistTask['stage']>('Morning Of');

  const completedCount = tasks.filter((t) => t.completed).length;
  const pct = tasks.length > 0 ? Math.round((completedCount / tasks.length) * 100) : 0;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newLabel.trim()) return;
    onAddTask(newLabel.trim(), newStage);
    setNewLabel('');
  };

  return (
    <div className="mx-auto max-w-[960px] px-6 py-10 pb-20">
      <div className="flex flex-col justify-between gap-4 border-b border-[#E3E4E1] pb-6 sm:flex-row sm:items-end">
        <div>
          <p className="text-xs tracking-wider text-[#565B63] uppercase">
            Prep Timeline · {plan.title}
          </p>
          <h1 className="mt-1.5 font-display text-3xl font-medium tracking-tight text-[#141619] md:text-4xl">
            Host Checklist
          </h1>
        </div>

        <button
          onClick={onRegenerate}
          className="inline-flex h-10 items-center gap-2 border border-[#E3E4E1] bg-white px-4 text-xs font-medium text-[#141619] transition-colors hover:border-[#141619] whitespace-nowrap shrink-0"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          <span>Sync from active plan</span>
        </button>
      </div>

      {/* Progress summary */}
      <div className="mt-6 flex flex-col gap-3 border-b border-[#E3E4E1] pb-6">
        <div className="flex items-baseline justify-between text-sm">
          <span className="text-[#565B63]">
            Completed <strong className="font-semibold text-[#141619] tabular-nums">{completedCount}</strong> of{' '}
            <strong className="font-semibold text-[#141619] tabular-nums">{tasks.length}</strong> tasks
          </span>
          <span className="font-medium text-[#1B4332] tabular-nums">{pct}%</span>
        </div>
        <div className="h-1.5 w-full overflow-hidden bg-[#EFEFED]">
          <div
            className="h-full bg-[#1B4332] transition-all duration-300"
            style={{ width: `${pct}%` }}
          />
        </div>
      </div>

      {/* Add custom task */}
      <form onSubmit={handleSubmit} className="mt-6 flex flex-col gap-2.5 sm:flex-row">
        <input
          type="text"
          value={newLabel}
          onChange={(e) => setNewLabel(e.target.value)}
          placeholder="Add a custom prep step (e.g. Pick up two bags of ice)..."
          className="h-10 flex-1 border border-[#D5D7D3] bg-white px-3 text-sm text-[#141619] placeholder:text-[#8B9098] focus:border-[#1B4332] focus:outline-none"
        />
        <select
          aria-label="Checklist stage"
          value={newStage}
          onChange={(e) => setNewStage(e.target.value as ChecklistTask['stage'])}
          className="h-10 border border-[#D5D7D3] bg-white px-3 text-xs text-[#141619] focus:border-[#1B4332] focus:outline-none"
        >
          {STAGES.map((stage) => (
            <option key={stage} value={stage}>
              {stage}
            </option>
          ))}
        </select>
        <button
          type="submit"
          className="inline-flex h-10 items-center justify-center gap-1.5 bg-[#1B4332] px-5 text-xs font-medium text-white transition-colors hover:bg-[#143225] whitespace-nowrap"
        >
          <Plus className="h-3.5 w-3.5" />
          <span>Add task</span>
        </button>
      </form>

      {/* Grouped stages */}
      <div className="mt-10 space-y-10">
        {STAGES.map((stage) => {
          const stageTasks = tasks.filter((t) => t.stage === stage);
          if (stageTasks.length === 0) return null;
          const doneInStage = stageTasks.filter((t) => t.completed).length;

          return (
            <section key={stage}>
              <div className="flex items-baseline justify-between border-b border-[#E3E4E1] pb-2">
                <h2 className="font-display text-xl font-medium text-[#141619]">{stage}</h2>
                <span className="text-xs text-[#565B63] tabular-nums">
                  {doneInStage}/{stageTasks.length} done
                </span>
              </div>

              <ul className="divide-y divide-[#ECECE9]">
                {stageTasks.map((task) => (
                  <li
                    key={task.id}
                    className="flex items-start justify-between gap-4 py-3.5"
                  >
                    <button
                      onClick={() => onToggleTask(task.id)}
                      className="flex flex-1 items-start gap-3 text-left group"
                    >
                      <span
                        className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center border transition-colors ${
                          task.completed
                            ? 'border-[#1B4332] bg-[#1B4332] text-white'
                            : 'border-[#C5C7C2] bg-white group-hover:border-[#1B4332]'
                        }`}
                      >
                        {task.completed && <Check className="h-3.5 w-3.5" strokeWidth={2.5} />}
                      </span>
                      <div className="min-w-0">
                        <p
                          className={`text-sm leading-relaxed ${
                            task.completed
                              ? 'text-[#8B9098] line-through'
                              : 'text-[#141619]'
                          }`}
                        >
                          {task.label}
                        </p>
                        <p className="text-[11px] text-[#8B9098]">{task.category}</p>
                      </div>
                    </button>

                    <button
                      onClick={() => onDeleteTask(task.id)}
                      aria-label={`Delete task ${task.label}`}
                      className="p-1 text-[#8B9098] hover:text-[#9B2C2C] transition-colors"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          );
        })}
      </div>
    </div>
  );
}
