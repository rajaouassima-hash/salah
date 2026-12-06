import React, { useMemo, useState } from 'react';
import { Calendar as CalendarIcon, Play } from 'lucide-react';
import type { AppPage, WorkspaceData } from '../types/adhd';
import { getLocalTodayIso } from '../utils/adhdLogic';

interface CalendarViewProps {
  workspace: WorkspaceData;
  onNavigate: (page: AppPage, options?: { taskId?: string; projectId?: string }) => void;
}

interface CalendarEventItem {
  id: string;
  date: string;
  kind: 'Task Deadline' | 'Follow-Up' | 'Milestone' | 'Commitment';
  title: string;
  meta: string;
  taskId?: string;
  projectId?: string;
}

export const CalendarView: React.FC<CalendarViewProps> = ({ workspace, onNavigate }) => {
  const [filterKind, setFilterKind] = useState<string>('All');
  const todayIso = getLocalTodayIso();

  const events = useMemo<CalendarEventItem[]>(() => {
    const list: CalendarEventItem[] = [];

    for (const t of workspace.tasks) {
      if (t.status === 'DONE') continue;
      if (t.deadline) {
        list.push({
          id: `td-${t.id}`,
          date: t.deadline,
          kind: 'Task Deadline',
          title: t.title,
          meta: `${t.status} · ${t.priority} · ${t.responsiblePerson}`,
          taskId: t.id,
        });
      }
      if (t.status === 'WAITING' && t.followUpDate) {
        list.push({
          id: `fu-${t.id}`,
          date: t.followUpDate,
          kind: 'Follow-Up',
          title: `Follow up: ${t.waitingForPerson} (${t.title})`,
          meta: t.waitingReason,
          taskId: t.id,
        });
      }
    }

    for (const m of workspace.milestones) {
      if (m.status === 'Completed' || !m.deadline) continue;
      const proj = workspace.projects.find((p) => p.id === m.projectId);
      list.push({
        id: `ms-${m.id}`,
        date: m.deadline,
        kind: 'Milestone',
        title: m.name,
        meta: `${proj?.name || 'Project'} · ${m.status}`,
        projectId: m.projectId,
      });
    }

    for (const c of workspace.commitments) {
      if (c.status === 'Fulfilled' || c.status === 'Missed') continue;
      const date = c.deadline || c.followUpDate;
      if (!date) continue;
      list.push({
        id: `com-${c.id}`,
        date,
        kind: 'Commitment',
        title: c.description,
        meta: `${c.commitmentType} · ${c.personInvolved}`,
      });
    }

    return list
      .filter((e) => filterKind === 'All' || e.kind === filterKind)
      .sort((a, b) => a.date.localeCompare(b.date));
  }, [workspace, filterKind]);

  // Group chronologically by date
  const grouped = useMemo(() => {
    const map = new Map<string, CalendarEventItem[]>();
    for (const ev of events) {
      const existing = map.get(ev.date) ?? [];
      existing.push(ev);
      map.set(ev.date, existing);
    }
    return Array.from(map.entries());
  }, [events]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            Schedule &amp; Deadlines
          </p>
          <h1 className="font-display text-2xl font-semibold text-slate-900 dark:text-white mt-0.5">
            Calendar &amp; Chronological Agenda
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            All upcoming task deadlines, milestones, waiting follow-ups, and commitments in one timeline.
          </p>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {['All', 'Task Deadline', 'Milestone', 'Follow-Up', 'Commitment'].map((k) => (
            <button
              key={k}
              type="button"
              onClick={() => setFilterKind(k)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium border ${
                filterKind === k
                  ? 'bg-slate-900 dark:bg-blue-600 text-white border-slate-900 dark:border-blue-600'
                  : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-800'
              }`}
            >
              {k}
            </button>
          ))}
        </div>
      </div>

      {grouped.length === 0 ? (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-10 text-center space-y-2">
          <CalendarIcon className="w-8 h-8 text-slate-300 dark:text-slate-700 mx-auto" />
          <p className="text-xs text-slate-500">No dated deadlines, milestones, or follow-ups found.</p>
        </div>
      ) : (
        <div className="space-y-4">
          {grouped.map(([date, items]) => {
            const isOverdue = date < todayIso;
            const isToday = date === todayIso;
            return (
              <section
                key={date}
                className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden"
              >
                <div className="px-5 py-3 bg-slate-50 dark:bg-slate-950 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
                  <span className="font-mono text-xs font-semibold text-slate-800 dark:text-slate-200">
                    {date}
                    {isToday ? ' · TODAY' : isOverdue ? ' · OVERDUE' : ''}
                  </span>
                  <span className="font-mono text-xs text-slate-500">{items.length} item(s)</span>
                </div>
                <ul className="divide-y divide-slate-100 dark:divide-slate-800">
                  {items.map((ev) => (
                    <li key={ev.id} className="p-4 flex items-center justify-between gap-4">
                      <div className="space-y-0.5 min-w-0">
                        <p className="text-xs font-mono text-slate-500 dark:text-slate-400">
                          {ev.kind} · {ev.meta}
                        </p>
                        <p className="text-sm font-medium text-slate-900 dark:text-white truncate">
                          {ev.title}
                        </p>
                      </div>
                      {ev.taskId && (
                        <button
                          type="button"
                          onClick={() => onNavigate('focus', { taskId: ev.taskId })}
                          className="px-3 py-1.5 rounded-lg bg-slate-900 dark:bg-blue-600 text-white text-xs font-medium flex items-center gap-1 shrink-0"
                        >
                          <Play className="w-3 h-3" />
                          <span>Focus</span>
                        </button>
                      )}
                      {ev.projectId && (
                        <button
                          type="button"
                          onClick={() => onNavigate('project-details', { projectId: ev.projectId })}
                          className="text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline shrink-0"
                        >
                          View Milestone
                        </button>
                      )}
                    </li>
                  ))}
                </ul>
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
};
