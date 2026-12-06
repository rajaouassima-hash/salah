import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Pause,
  Play,
  RotateCcw,
  Square,
} from 'lucide-react';
import { api } from '../services/api';
import type {
  AppPage,
  FocusSessionType,
  Task,
  WorkspaceData,
} from '../types/adhd';
import {
  formatMinutes,
  getNextPhysicalActionForTask,
  timestampToLocalDateIso,
} from '../utils/adhdLogic';

interface FocusModeViewProps {
  workspace: WorkspaceData;
  initialTaskId?: string | null;
  onRefresh: () => Promise<void>;
  onNavigate: (page: AppPage) => void;
}

export const FocusModeView: React.FC<FocusModeViewProps> = ({
  workspace,
  initialTaskId,
  onRefresh,
  onNavigate,
}) => {
  const [selectedFocusTaskId, setSelectedFocusTaskId] = useState<string>(initialTaskId || '');

  useEffect(() => {
    if (initialTaskId) setSelectedFocusTaskId(initialTaskId);
  }, [initialTaskId]);

  const activeTask: Task | null = useMemo(() => {
    if (selectedFocusTaskId) {
      const found = workspace.tasks.find((t) => t.id === selectedFocusTaskId);
      if (found) return found;
    }
    return (
      workspace.tasks.find((t) => t.isMainExecution && t.status !== 'DONE') ??
      workspace.tasks.find((t) => t.dailyPriorityRank === 1 && t.status !== 'DONE') ??
      workspace.tasks.find((t) => t.status === 'IN PROGRESS') ??
      workspace.tasks.find((t) => t.status === 'TO DO') ??
      null
    );
  }, [selectedFocusTaskId, workspace.tasks]);

  const project = activeTask?.projectId
    ? workspace.projects.find((p) => p.id === activeTask.projectId) ?? null
    : null;
  const milestone = activeTask?.milestoneId
    ? workspace.milestones.find((m) => m.id === activeTask.milestoneId) ?? null
    : null;

  const taskActions = useMemo(
    () =>
      activeTask
        ? workspace.physicalActions
            .filter((a) => a.taskId === activeTask.id)
            .sort((a, b) => a.sortOrder - b.sortOrder)
        : [],
    [activeTask, workspace.physicalActions]
  );

  const currentAction = activeTask
    ? getNextPhysicalActionForTask(activeTask, workspace.physicalActions)
    : null;

  const [sessionType, setSessionType] = useState<FocusSessionType>('work');
  const [plannedMinutes, setPlannedMinutes] = useState<number>(
    workspace.user.defaultFocusMinutes || 25
  );
  const [customMinutes, setCustomMinutes] = useState<number>(20);
  const [secondsLeft, setSecondsLeft] = useState<number>(
    (workspace.user.defaultFocusMinutes || 25) * 60
  );
  const [segmentSecondsElapsed, setSegmentSecondsElapsed] = useState<number>(0);
  const [running, setRunning] = useState(false);
  const [startedAt, setStartedAt] = useState<string | null>(null);
  const [timerExpiredPrompt, setTimerExpiredPrompt] = useState(false);

  const [notes, setNotes] = useState('');
  const [confirmCompleteModal, setConfirmCompleteModal] = useState(false);
  const [markWholeTaskDone, setMarkWholeTaskDone] = useState(false);
  const [blockedModal, setBlockedModal] = useState(false);
  const [waitingReason, setWaitingReason] = useState('');
  const [waitingForPerson, setWaitingForPerson] = useState('');
  const [followUpDate, setFollowUpDate] = useState('');
  const [feedbackMsg, setFeedbackMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  const intervalRef = useRef<number | null>(null);

  useEffect(() => {
    if (!running && !startedAt && sessionType === 'work') {
      const nextDefault = workspace.user.defaultFocusMinutes || 25;
      setPlannedMinutes(nextDefault);
      setSecondsLeft(nextDefault * 60);
    }
  }, [workspace.user.defaultFocusMinutes, running, startedAt, sessionType]);

  const selectDuration = (mins: number, type: FocusSessionType = sessionType) => {
    const safeMins = Math.min(180, Math.max(1, Math.round(mins) || 25));
    setRunning(false);
    setTimerExpiredPrompt(false);
    setSessionType(type);
    setPlannedMinutes(safeMins);
    setSecondsLeft(safeMins * 60);
    setSegmentSecondsElapsed(0);
    setStartedAt(null);
  };

  useEffect(() => {
    if (!running) {
      if (intervalRef.current) window.clearInterval(intervalRef.current);
      return;
    }
    if (!startedAt) setStartedAt(new Date().toISOString());

    intervalRef.current = window.setInterval(() => {
      setSegmentSecondsElapsed((s) => s + 1);
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          setRunning(false);
          setTimerExpiredPrompt(true);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => {
      if (intervalRef.current) window.clearInterval(intervalRef.current);
    };
  }, [running, startedAt]);

  const elapsedMinutes = Math.max(1, Math.round(segmentSecondsElapsed / 60));

  const formatTimer = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  const handleLogAndPause = async () => {
    setRunning(false);
    setTimerExpiredPrompt(false);
    setErrorMsg('');
    if (activeTask && startedAt) {
      try {
        await api.logFocusSession({
          taskId: activeTask.id,
          actionId: currentAction?.id ?? null,
          sessionType,
          plannedMinutes,
          actualMinutes: elapsedMinutes,
          status: 'paused',
          notes,
          startedAt,
        });
        setStartedAt(null);
        setSegmentSecondsElapsed(0);
        setFeedbackMsg('Session paused and focus minutes saved.');
        await onRefresh();
      } catch (err) {
        setErrorMsg(err instanceof Error ? err.message : 'Unable to save paused session.');
      }
    }
  };

  const handleConfirmComplete = async () => {
    if (!activeTask) return;
    setRunning(false);
    setTimerExpiredPrompt(false);
    setErrorMsg('');
    try {
      if (currentAction) {
        await api.updatePhysicalAction(currentAction.id, { isCompleted: true });
      }
      await api.logFocusSession({
        taskId: activeTask.id,
        actionId: currentAction?.id ?? null,
        sessionType,
        plannedMinutes,
        actualMinutes: startedAt ? elapsedMinutes : currentAction?.estimatedMinutes || 5,
        status: 'completed',
        notes,
        startedAt: startedAt ?? new Date().toISOString(),
      });

      if (markWholeTaskDone && activeTask.completionCriteria.trim()) {
        await api.updateTask(activeTask.id, {
          status: 'DONE',
          completionVerified: true,
          transitionReason: 'Completed in Focus Mode',
        });
      }

      setConfirmCompleteModal(false);
      setMarkWholeTaskDone(false);
      setNotes('');
      setStartedAt(null);
      setSegmentSecondsElapsed(0);
      setSecondsLeft(plannedMinutes * 60);
      setFeedbackMsg(
        currentAction
          ? `Completed "${currentAction.title}". Advancing to your next physical step.`
          : 'Action completed and focus session logged.'
      );
      await onRefresh();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to complete action.');
    }
  };

  const handleConfirmBlocked = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeTask) return;
    setRunning(false);
    setErrorMsg('');
    try {
      await api.updateTask(activeTask.id, {
        status: 'WAITING',
        waitingReason,
        waitingForPerson,
        followUpDate,
        transitionReason: `Blocked during Focus Mode: ${waitingReason}`,
      });
      await api.logFocusSession({
        taskId: activeTask.id,
        actionId: currentAction?.id ?? null,
        sessionType,
        plannedMinutes,
        actualMinutes: startedAt ? elapsedMinutes : 1,
        status: 'blocked',
        notes: `${waitingForPerson}: ${waitingReason}. ${notes}`,
        startedAt: startedAt ?? new Date().toISOString(),
      });
      setBlockedModal(false);
      setWaitingReason('');
      setWaitingForPerson('');
      setFollowUpDate('');
      setStartedAt(null);
      setSegmentSecondsElapsed(0);
      setFeedbackMsg('Task moved to WAITING with follow-up date and logged.');
      await onRefresh();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to move task to WAITING.');
    }
  };

  const remainingActions = taskActions.filter((a) => !a.isCompleted);
  const completedActionsCount = taskActions.filter((a) => a.isCompleted).length;
  const switchableTasks = workspace.tasks.filter((t) => t.status !== 'DONE');

  return (
    <div className="max-w-3xl mx-auto space-y-6 py-2">
      {/* Minimal Distraction-Free Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-widest text-blue-600 dark:text-blue-400">
            Stage 5 · Single-Task Focus Mode
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 font-mono mt-0.5">
            {project ? project.name : 'Standalone Execution'}
            {milestone ? ` · ${milestone.name}` : ''}
          </p>
        </div>
        <div className="flex items-center gap-2">
          {!running && !startedAt && switchableTasks.length > 0 && (
            <select
              aria-label="Switch active focus task"
              value={activeTask?.id || ''}
              onChange={(e) => setSelectedFocusTaskId(e.target.value)}
              className="px-2.5 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs max-w-[210px]"
            >
              {switchableTasks.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.title} ({t.status})
                </option>
              ))}
            </select>
          )}
          <button
            type="button"
            onClick={() => onNavigate('dashboard')}
            className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            Exit Focus Mode
          </button>
        </div>
      </div>

      {errorMsg && (
        <div
          role="alert"
          className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 text-xs text-rose-700 dark:text-rose-300"
        >
          {errorMsg}
        </div>
      )}

      {feedbackMsg && (
        <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-xs text-emerald-800 dark:text-emerald-300">
          {feedbackMsg}
        </div>
      )}

      {!activeTask ? (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-10 text-center space-y-3">
          <p className="text-base font-medium text-slate-900 dark:text-white">
            No active task ready for Focus Mode.
          </p>
          <button
            type="button"
            onClick={() => onNavigate('my-tasks')}
            className="px-4 py-2 rounded-lg bg-slate-900 dark:bg-blue-600 text-white text-xs font-medium"
          >
            Select a Task in My Tasks
          </button>
        </div>
      ) : (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 sm:p-8 space-y-6">
          {/* Task & Single Next Physical Action */}
          <div className="space-y-3">
            <div className="flex items-center justify-between text-xs font-mono text-slate-500 dark:text-slate-400">
              <span>Current Task: {activeTask.title}</span>
              <span>
                Steps: {completedActionsCount}/{taskActions.length}
              </span>
            </div>

            <div className="p-5 rounded-2xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-2">
              <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                <span className="font-semibold uppercase tracking-wider text-blue-600 dark:text-blue-400">
                  Only Do This Physical Action Right Now
                </span>
                <span className="font-mono tabular-nums">
                  Est. {currentAction ? currentAction.estimatedMinutes : activeTask.estimatedMinutes} min
                </span>
              </div>
              <h1 className="font-display text-xl sm:text-2xl font-semibold text-slate-900 dark:text-white leading-snug">
                {currentAction
                  ? currentAction.title
                  : activeTask.nextPhysicalAction || activeTask.title}
              </h1>
              {currentAction?.completionCondition && (
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Done condition: {currentAction.completionCondition}
                </p>
              )}
            </div>
          </div>

          {/* Timer Expired Explicit Prompt (NEVER auto-completes) */}
          {timerExpiredPrompt && (
            <div
              role="alert"
              className="p-4 rounded-xl bg-blue-50 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
            >
              <div>
                <p className="text-sm font-semibold text-slate-900 dark:text-white">
                  Timer finished — did you complete this physical action?
                </p>
                <p className="text-xs text-slate-600 dark:text-slate-300">
                  Nothing is marked done automatically. Confirm completion or keep going.
                </p>
              </div>
              <div className="flex gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => selectDuration(5, sessionType)}
                  className="px-3 py-1.5 rounded-lg border border-blue-300 dark:border-blue-700 text-xs font-medium"
                >
                  +5m More
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmCompleteModal(true)}
                  className="px-3 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-medium"
                >
                  Confirm Complete
                </button>
              </div>
            </div>
          )}

          {/* Focus Timer Controls */}
          <div className="flex flex-col items-center space-y-5 py-2">
            {/* Mode Switch */}
            <div className="flex gap-2">
              {[
                { type: 'work' as const, label: 'Work', mins: workspace.user.defaultFocusMinutes || 25 },
                { type: 'short_break' as const, label: 'Short Break', mins: 5 },
                { type: 'long_break' as const, label: 'Long Break', mins: 15 },
              ].map((m) => (
                <button
                  key={m.type}
                  type="button"
                  onClick={() => selectDuration(m.mins, m.type)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium border ${
                    sessionType === m.type
                      ? 'bg-slate-900 dark:bg-blue-600 text-white border-slate-900 dark:border-blue-600'
                      : 'bg-slate-50 dark:bg-slate-950 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-800'
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>

            {/* Big Clock */}
            <div
              aria-label="Focus timer countdown"
              className="font-mono text-6xl sm:text-7xl font-semibold tracking-tight tabular-nums text-slate-900 dark:text-white"
            >
              {formatTimer(secondsLeft)}
            </div>

            {/* Presets: 10, 15, 25, 45, Custom */}
            <div className="flex flex-wrap items-center justify-center gap-2">
              {[10, 15, 25, 45].map((mins) => (
                <button
                  key={mins}
                  type="button"
                  onClick={() => selectDuration(mins, 'work')}
                  className={`px-3 py-1 rounded-lg text-xs font-mono border ${
                    plannedMinutes === mins && sessionType === 'work'
                      ? 'border-blue-600 text-blue-600 dark:text-blue-400 font-semibold'
                      : 'border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400'
                  }`}
                >
                  {mins}m
                </button>
              ))}
              <div className="flex items-center gap-1">
                <input
                  type="number"
                  aria-label="Custom focus minutes"
                  min={1}
                  max={120}
                  value={customMinutes}
                  onChange={(e) => setCustomMinutes(Number(e.target.value) || 1)}
                  className="w-14 px-2 py-1 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs font-mono text-center"
                />
                <button
                  type="button"
                  onClick={() => selectDuration(customMinutes, 'work')}
                  className="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-800 text-xs text-slate-600 dark:text-slate-300"
                >
                  Set Custom
                </button>
              </div>
            </div>

            {/* Start / Pause / Reset */}
            <div className="flex items-center gap-3">
              {!running ? (
                <button
                  type="button"
                  onClick={() => {
                    setTimerExpiredPrompt(false);
                    setRunning(true);
                  }}
                  className="px-6 py-2.5 rounded-xl bg-slate-900 dark:bg-blue-600 hover:bg-slate-800 dark:hover:bg-blue-500 text-white text-sm font-medium flex items-center gap-2"
                >
                  <Play className="w-4 h-4" />
                  <span>{startedAt ? 'Resume Timer' : 'Start Focus'}</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handleLogAndPause}
                  className="px-6 py-2.5 rounded-xl bg-amber-600 hover:bg-amber-500 text-white text-sm font-medium flex items-center gap-2"
                >
                  <Pause className="w-4 h-4" />
                  <span>Pause</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => selectDuration(plannedMinutes, sessionType)}
                aria-label="Reset focus timer"
                className="p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <RotateCcw className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Notes */}
          <div>
            <label
              htmlFor="focus-notes"
              className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1"
            >
              Quick Execution Notes / Scratchpad
            </label>
            <textarea
              id="focus-notes"
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Jot fleeting thoughts here so you don't switch tabs..."
              className="w-full px-3.5 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-sm"
            />
          </div>

          {/* Action Outcomes: Complete / Pause / Blocked */}
          <div className="pt-4 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => setConfirmCompleteModal(true)}
                className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-medium flex items-center gap-1.5"
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>Complete Action</span>
              </button>
              <button
                type="button"
                onClick={handleLogAndPause}
                className="px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 flex items-center gap-1.5"
              >
                <Square className="w-3.5 h-3.5" />
                <span>Pause & Save Time</span>
              </button>
              <button
                type="button"
                onClick={() => setBlockedModal(true)}
                className="px-3.5 py-2 rounded-lg border border-amber-300 dark:border-amber-800 text-xs font-medium text-amber-700 dark:text-amber-400 flex items-center gap-1.5"
              >
                <AlertCircle className="w-3.5 h-3.5" />
                <span>Blocked (Move to Waiting)</span>
              </button>
            </div>
            <span className="text-xs font-mono text-slate-500">
              {remainingActions.length} step(s) left on task
            </span>
          </div>
        </div>
      )}

      {/* Session History */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-3">
        <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
          Recent Focus Sessions ({workspace.focusSessions.length})
        </h2>
        {workspace.focusSessions.length === 0 ? (
          <p className="text-xs text-slate-500">No focus sessions recorded yet.</p>
        ) : (
          <ul className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
            {workspace.focusSessions.slice(0, 6).map((s) => {
              const t = workspace.tasks.find((task) => task.id === s.taskId);
              return (
                <li key={s.id} className="py-2 flex items-center justify-between gap-3">
                  <span className="text-slate-800 dark:text-slate-200 truncate">
                    {t ? t.title : 'Focus Session'} · {s.status}
                    {s.notes ? ` — ${s.notes}` : ''}
                  </span>
                  <span className="font-mono tabular-nums text-slate-500 shrink-0">
                    {formatMinutes(s.actualMinutes)} · {timestampToLocalDateIso(s.startedAt)}
                  </span>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {/* Explicit Completion Confirmation Modal */}
      {confirmCompleteModal && activeTask && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/50 flex items-center justify-center p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) setConfirmCompleteModal(false);
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            className="w-full max-w-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-4 shadow-xl"
          >
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
              Confirm Action Completion
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-300">
              {currentAction
                ? `Confirm "${currentAction.title}" is finished?`
                : `Confirm this focus step on "${activeTask.title}" is finished?`}
            </p>
            {activeTask.completionCriteria && (
              <label className="flex items-start gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer bg-slate-50 dark:bg-slate-950 p-3 rounded-lg border border-slate-200 dark:border-slate-800">
                <input
                  type="checkbox"
                  checked={markWholeTaskDone}
                  onChange={(e) => setMarkWholeTaskDone(e.target.checked)}
                  className="mt-0.5"
                />
                <span>
                  Also mark entire task DONE (verified against: &ldquo;
                  {activeTask.completionCriteria}&rdquo;)
                </span>
              </label>
            )}
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmCompleteModal(false)}
                className="px-3.5 py-2 rounded-lg text-xs text-slate-600 dark:text-slate-300"
              >
                Not Yet
              </button>
              <button
                type="button"
                onClick={handleConfirmComplete}
                className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-medium"
              >
                Yes, Mark Complete
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Blocked -> Move to WAITING Modal */}
      {blockedModal && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/50 flex items-center justify-center p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) setBlockedModal(false);
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            className="w-full max-w-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-4 shadow-xl"
          >
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
              Task Blocked — Move to Waiting
            </h2>
            <form onSubmit={handleConfirmBlocked} className="space-y-3">
              <div>
                <label className="block text-xs font-medium mb-1">Waiting For Person / Item *</label>
                <input
                  type="text"
                  required
                  value={waitingForPerson}
                  onChange={(e) => setWaitingForPerson(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Waiting Reason *</label>
                <input
                  type="text"
                  required
                  value={waitingReason}
                  onChange={(e) => setWaitingReason(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Follow-Up Date *</label>
                <input
                  type="date"
                  required
                  value={followUpDate}
                  onChange={(e) => setFollowUpDate(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-sm font-mono"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setBlockedModal(false)}
                  className="px-3.5 py-2 rounded-lg text-xs text-slate-600 dark:text-slate-300"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-lg bg-amber-600 text-white text-xs font-medium"
                >
                  Save Waiting & Log Session
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
