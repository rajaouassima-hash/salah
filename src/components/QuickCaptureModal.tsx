import React, { useEffect, useState } from 'react';
import { Paperclip, Plus, X } from 'lucide-react';
import { api } from '../services/api';
import type { InboxItemKind, PriorityLevel, Project } from '../types/adhd';

interface QuickCaptureModalProps {
  open: boolean;
  onClose: () => void;
  projects: Project[];
  defaultResponsible: string;
  onCaptured: () => Promise<void>;
}

const KINDS: InboxItemKind[] = [
  'Idea',
  'Task',
  'Project',
  'Request',
  'Commitment',
  'Reminder',
  'Problem',
  'Follow-up',
  'Note',
];

export const QuickCaptureModal: React.FC<QuickCaptureModalProps> = ({
  open,
  onClose,
  projects,
  defaultResponsible,
  onCaptured,
}) => {
  const [title, setTitle] = useState('');
  const [kind, setKind] = useState<InboxItemKind>('Idea');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState('General');
  const [priority, setPriority] = useState<PriorityLevel>('Medium');
  const [deadline, setDeadline] = useState('');
  const [source, setSource] = useState('Quick Capture');
  const [projectId, setProjectId] = useState('');
  const [responsiblePerson, setResponsiblePerson] = useState(defaultResponsible);
  const [notes, setNotes] = useState('');
  const [attachmentInput, setAttachmentInput] = useState('');
  const [attachments, setAttachments] = useState<string[]>([]);
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    setResponsiblePerson(defaultResponsible);
  }, [defaultResponsible]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const handleAddAttachment = () => {
    const trimmed = attachmentInput.trim();
    if (!trimmed) return;
    setAttachments((prev) => [...prev, trimmed]);
    setAttachmentInput('');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      setError('Enter a short title or thought to capture.');
      return;
    }
    setSaving(true);
    setError('');
    try {
      await api.createTask({
        title: title.trim(),
        kind,
        description: description.trim(),
        category: category.trim() || 'General',
        priority,
        deadline,
        source: source.trim() || 'Quick Capture',
        projectId: projectId || null,
        responsiblePerson: responsiblePerson.trim() || defaultResponsible,
        notes: notes.trim(),
        attachments,
        status: 'INBOX',
      });
      setTitle('');
      setDescription('');
      setDeadline('');
      setNotes('');
      setAttachments([]);
      setProjectId('');
      setShowAdvanced(false);
      await onCaptured();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to capture item.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/50 backdrop-blur-[1px] flex items-start justify-center p-4 sm:pt-16 overflow-y-auto"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="quick-capture-title"
        className="w-full max-w-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-xl overflow-hidden"
      >
        <div className="px-6 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
          <div>
            <h2
              id="quick-capture-title"
              className="font-display text-base font-semibold text-slate-900 dark:text-white"
            >
              Quick Capture to Inbox
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Empty your head immediately. Clarify and organize later.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Quick Capture"
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          {error && (
            <div className="p-3 rounded-lg bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 text-xs text-rose-700 dark:text-rose-300">
              {error}
            </div>
          )}

          <div>
            <label
              htmlFor="qc-title"
              className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
            >
              What is on your mind? *
            </label>
            <input
              id="qc-title"
              type="text"
              autoFocus
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g., Redesign client proposal deck or call supplier about samples"
              className="w-full px-3.5 py-2.5 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label
                htmlFor="qc-kind"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
              >
                Item Type
              </label>
              <select
                id="qc-kind"
                value={kind}
                onChange={(e) => setKind(e.target.value as InboxItemKind)}
                className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-sm"
              >
                {KINDS.map((k) => (
                  <option key={k} value={k}>
                    {k}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="qc-priority"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
              >
                Priority
              </label>
              <select
                id="qc-priority"
                value={priority}
                onChange={(e) => setPriority(e.target.value as PriorityLevel)}
                className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-sm"
              >
                <option value="High">High</option>
                <option value="Medium">Medium</option>
                <option value="Low">Low</option>
              </select>
            </div>

            <div>
              <label
                htmlFor="qc-deadline"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
              >
                Deadline (Optional)
              </label>
              <input
                id="qc-deadline"
                type="date"
                value={deadline}
                onChange={(e) => setDeadline(e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-sm font-mono"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="qc-description"
              className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
            >
              Context / Description (Optional)
            </label>
            <textarea
              id="qc-description"
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Optional context, link, or expectation..."
              className="w-full px-3.5 py-2 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>

          <div className="flex items-center justify-between">
            <button
              type="button"
              onClick={() => setShowAdvanced((v) => !v)}
              className="text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline"
            >
              {showAdvanced ? 'Hide optional fields' : '+ Add project, category, source, owner & attachments'}
            </button>
          </div>

          {showAdvanced && (
            <div className="space-y-3 pt-2 border-t border-slate-100 dark:border-slate-800">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor="qc-project"
                    className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
                  >
                    Associated Project
                  </label>
                  <select
                    id="qc-project"
                    value={projectId}
                    onChange={(e) => setProjectId(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-sm"
                  >
                    <option value="">Unassigned (Inbox)</option>
                    {projects.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="qc-responsible"
                    className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
                  >
                    Responsible Person
                  </label>
                  <input
                    id="qc-responsible"
                    type="text"
                    value={responsiblePerson}
                    onChange={(e) => setResponsiblePerson(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-sm"
                  />
                </div>

                <div>
                  <label
                    htmlFor="qc-category"
                    className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
                  >
                    Category
                  </label>
                  <input
                    id="qc-category"
                    type="text"
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    placeholder="Strategy, Client, Admin..."
                    className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-sm"
                  />
                </div>

                <div>
                  <label
                    htmlFor="qc-source"
                    className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
                  >
                    Source
                  </label>
                  <input
                    id="qc-source"
                    type="text"
                    value={source}
                    onChange={(e) => setSource(e.target.value)}
                    placeholder="Email, Meeting, Slack..."
                    className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-sm"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="qc-notes"
                  className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
                >
                  Notes
                </label>
                <textarea
                  id="qc-notes"
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-sm"
                />
              </div>

              <div>
                <label
                  htmlFor="qc-attachment"
                  className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
                >
                  Attachments / Reference URLs
                </label>
                <div className="flex gap-2">
                  <input
                    id="qc-attachment"
                    type="text"
                    value={attachmentInput}
                    onChange={(e) => setAttachmentInput(e.target.value)}
                    placeholder="Paste doc URL or file reference"
                    className="flex-1 px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-sm"
                  />
                  <button
                    type="button"
                    onClick={handleAddAttachment}
                    className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium hover:bg-slate-100 dark:hover:bg-slate-800"
                  >
                    Add
                  </button>
                </div>
                {attachments.length > 0 && (
                  <ul className="mt-2 space-y-1">
                    {attachments.map((att, idx) => (
                      <li
                        key={`${att}-${idx}`}
                        className="flex items-center justify-between text-xs text-slate-600 dark:text-slate-400 bg-slate-50 dark:bg-slate-950 px-2.5 py-1.5 rounded border border-slate-200 dark:border-slate-800"
                      >
                        <span className="flex items-center gap-1.5 truncate">
                          <Paperclip className="w-3 h-3 shrink-0" />
                          <span className="truncate">{att}</span>
                        </span>
                        <button
                          type="button"
                          onClick={() => setAttachments((prev) => prev.filter((_, i) => i !== idx))}
                          className="text-slate-400 hover:text-rose-500 ml-2"
                          aria-label={`Remove attachment ${att}`}
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          )}

          <div className="pt-2 flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-lg text-sm text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2 rounded-lg bg-slate-900 dark:bg-blue-600 hover:bg-slate-800 dark:hover:bg-blue-500 text-white text-sm font-medium flex items-center gap-1.5 disabled:opacity-60"
            >
              <Plus className="w-4 h-4" />
              <span>{saving ? 'Saving...' : 'Capture to Inbox'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
