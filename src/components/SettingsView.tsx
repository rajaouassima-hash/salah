import React, { useEffect, useState } from 'react';
import { CheckCircle2, LogOut, Moon, Sun } from 'lucide-react';
import { api } from '../services/api';
import type { UserProfile } from '../types/adhd';

interface SettingsViewProps {
  user: UserProfile;
  theme: 'light' | 'dark';
  onThemeChange: (nextTheme: 'light' | 'dark') => Promise<void>;
  onProfileUpdated: () => Promise<void>;
  onLogout: () => Promise<void>;
}

export const SettingsView: React.FC<SettingsViewProps> = ({
  user,
  theme,
  onThemeChange,
  onProfileUpdated,
  onLogout,
}) => {
  const [name, setName] = useState(user.name);
  const [role, setRole] = useState(user.role);
  const [defaultFocusMinutes, setDefaultFocusMinutes] = useState(user.defaultFocusMinutes || 25);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [saveError, setSaveError] = useState('');

  useEffect(() => {
    setName(user.name);
    setRole(user.role);
    setDefaultFocusMinutes(user.defaultFocusMinutes || 25);
  }, [user.id, user.name, user.role, user.defaultFocusMinutes]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setSaved(false);
    setSaveError('');
    try {
      await api.updateProfile({
        name: name.trim(),
        role: role.trim(),
        defaultFocusMinutes: Number(defaultFocusMinutes) || 25,
      });
      await onProfileUpdated();
      setSaved(true);
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : 'Unable to save settings.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="max-w-2xl space-y-6">
      <div>
        <p className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
          Preferences &amp; Workspace Account
        </p>
        <h1 className="font-display text-2xl font-semibold text-slate-900 dark:text-white mt-0.5">
          Settings
        </h1>
      </div>

      {/* Appearance */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-4">
        <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
          Theme Mode
        </h2>
        <div className="grid grid-cols-2 gap-3">
          <button
            type="button"
            onClick={() => onThemeChange('light')}
            className={`p-3.5 rounded-xl border text-left flex items-center gap-2.5 text-sm font-medium ${
              theme === 'light'
                ? 'border-blue-600 bg-blue-50/50 dark:bg-blue-950/30 text-slate-900 dark:text-white'
                : 'border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300'
            }`}
          >
            <Sun className="w-4 h-4 text-amber-500" />
            <span>Light Mode</span>
          </button>
          <button
            type="button"
            onClick={() => onThemeChange('dark')}
            className={`p-3.5 rounded-xl border text-left flex items-center gap-2.5 text-sm font-medium ${
              theme === 'dark'
                ? 'border-blue-600 bg-blue-50/50 dark:bg-blue-950/30 text-slate-900 dark:text-white'
                : 'border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300'
            }`}
          >
            <Moon className="w-4 h-4 text-blue-500" />
            <span>Dark Mode</span>
          </button>
        </div>
      </section>

      {/* Profile & Focus Defaults */}
      <form
        onSubmit={handleSave}
        className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-4"
      >
        <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
          Profile &amp; Focus Timer Defaults
        </h2>

        {saveError && (
          <div
            role="alert"
            className="p-2.5 rounded-lg bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 text-xs text-rose-700 dark:text-rose-300"
          >
            {saveError}
          </div>
        )}

        {saved && (
          <div className="p-2.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-xs text-emerald-700 dark:text-emerald-300 flex items-center gap-1.5">
            <CheckCircle2 className="w-4 h-4" />
            <span>Settings saved.</span>
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-medium mb-1">Full Name</label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Role / Title</label>
            <input
              type="text"
              value={role}
              onChange={(e) => setRole(e.target.value)}
              className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Email (Account ID)</label>
            <input
              type="email"
              disabled
              value={user.email}
              className="w-full px-3 py-2 rounded-lg bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-sm text-slate-500"
            />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">
              Default Focus Duration (Minutes)
            </label>
            <input
              type="number"
              min={5}
              max={90}
              value={defaultFocusMinutes}
              onChange={(e) => setDefaultFocusMinutes(Number(e.target.value))}
              className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-sm font-mono"
            />
          </div>
        </div>

        <button
          type="submit"
          disabled={saving}
          className="px-4 py-2 rounded-lg bg-slate-900 dark:bg-blue-600 text-white text-xs font-medium"
        >
          {saving ? 'Saving...' : 'Save Preferences'}
        </button>
      </form>

      {/* Keyboard Shortcuts & Sign Out */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1 text-xs text-slate-600 dark:text-slate-400">
          <p className="font-semibold text-slate-900 dark:text-white">Keyboard Shortcuts</p>
          <p>
            Press <kbd className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 font-mono">c</kbd> anywhere (outside text fields) for Quick Capture, or{' '}
            <kbd className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 font-mono">f</kbd> for Focus Mode.
          </p>
        </div>
        <button
          type="button"
          onClick={onLogout}
          className="px-4 py-2 rounded-lg border border-rose-200 dark:border-rose-900 text-rose-600 dark:text-rose-400 text-xs font-medium flex items-center gap-1.5 hover:bg-rose-50 dark:hover:bg-rose-950/40 shrink-0"
        >
          <LogOut className="w-3.5 h-3.5" />
          <span>Sign Out</span>
        </button>
      </section>
    </div>
  );
};
