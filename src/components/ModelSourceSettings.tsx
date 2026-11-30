import React, { useEffect, useState } from 'react';
import { RefreshCw, RotateCcw } from 'lucide-react';
import { getCopy } from '../i18n';
import { AppSettings, ModelStatus } from '../types/attendance';

interface ModelSourceSettingsProps {
  settings: AppSettings;
  defaultModelUrl: string;
  modelStatus: ModelStatus;
  modelError: string | null;
  isSyncing: boolean;
  lastSyncedAt: number | null;
  modelTimestamp: string | null;
  classLabels: string[];
  onUpdateSettings: (partial: Partial<AppSettings>) => void;
  onLoadModelUrl: (url: string) => void;
  onSyncNow: () => void;
}

function isValidHttpUrl(value: string): boolean {
  try {
    const parsed = new URL(value.trim());
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

function normalizeUrl(value: string): string {
  const trimmed = value.trim();
  return trimmed.endsWith('/') ? trimmed : `${trimmed}/`;
}

export function ModelSourceSettings({
  settings,
  defaultModelUrl,
  modelStatus,
  modelError,
  isSyncing,
  lastSyncedAt,
  modelTimestamp,
  classLabels,
  onUpdateSettings,
  onLoadModelUrl,
  onSyncNow,
}: ModelSourceSettingsProps) {
  const [urlInput, setUrlInput] = useState(settings.modelUrl);
  const t = getCopy(settings.language);
  const locale = settings.language === 'ko' ? 'ko-KR' : 'en-US';

  useEffect(() => {
    setUrlInput(settings.modelUrl);
  }, [settings.modelUrl]);

  useEffect(() => {
    const trimmed = urlInput.trim();
    if (!trimmed || !isValidHttpUrl(trimmed)) {
      return;
    }

    const normalizedInput = normalizeUrl(trimmed);
    const normalizedCurrent = normalizeUrl(settings.modelUrl);
    if (normalizedInput === normalizedCurrent) {
      return;
    }

    const timer = window.setTimeout(() => {
      onLoadModelUrl(normalizedInput);
    }, 600);

    return () => window.clearTimeout(timer);
  }, [urlInput, settings.modelUrl, onLoadModelUrl]);

  const handleSubmitUrl = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = urlInput.trim();
    if (trimmed && isValidHttpUrl(trimmed)) {
      onLoadModelUrl(normalizeUrl(trimmed));
    }
  };

  const handleResetDefault = () => {
    setUrlInput(defaultModelUrl);
    onLoadModelUrl(defaultModelUrl);
  };

  const lastCheckedStr = lastSyncedAt
    ? new Date(lastSyncedAt).toLocaleTimeString(locale, {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      })
    : t.modelSource.notCheckedYet;

  const remoteExportedStr = modelTimestamp
    ? new Date(modelTimestamp).toLocaleString(locale, {
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      })
    : t.modelSource.unknown;

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
      {/* Left: Teachable Machine URL & Auto-Sync */}
      <section className="rounded-xl border border-slate-200 bg-white p-6 lg:col-span-7">
        <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="font-display text-base font-semibold text-slate-900">
              {t.modelSource.title}
            </h2>
            <p className="mt-1 text-xs text-slate-500">{t.modelSource.desc}</p>
          </div>
          <button
            type="button"
            onClick={onSyncNow}
            disabled={modelStatus === 'loading' || isSyncing}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${
                isSyncing || modelStatus === 'loading'
                  ? 'animate-spin text-emerald-600'
                  : 'text-slate-500'
              }`}
              aria-hidden="true"
            />
            <span>
              {isSyncing ? t.modelSource.syncing : t.modelSource.syncNow}
            </span>
          </button>
        </div>

        <form onSubmit={handleSubmitUrl} className="flex flex-col gap-3 sm:flex-row">
          <input
            type="url"
            value={urlInput}
            onChange={(e) => setUrlInput(e.target.value)}
            placeholder="https://teachablemachine.withgoogle.com/models/..."
            required
            className="flex-1 rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 font-mono text-xs text-slate-900 focus:border-emerald-600 focus:outline-none"
          />
          {normalizeUrl(urlInput || '') !== normalizeUrl(defaultModelUrl) && (
            <button
              type="button"
              onClick={handleResetDefault}
              className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-200 px-3.5 py-2.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{t.modelSource.defaultBtn}</span>
            </button>
          )}
        </form>

        <div className="mt-5 flex flex-wrap items-center justify-between gap-4 border-t border-slate-100 pt-4">
          <div className="space-y-0.5 text-xs text-slate-500">
            <p className="font-mono tabular-nums">
              {t.modelSource.lastChecked}{' '}
              <span className="text-slate-800">{lastCheckedStr}</span>
            </p>
            <p>
              {settings.autoSyncEnabled
                ? t.modelSource.pollingActive
                : t.modelSource.pollingPaused}
            </p>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <span className="text-xs font-medium text-slate-700">
              {t.modelSource.autoSync}
            </span>
            <button
              type="button"
              role="switch"
              aria-label={t.modelSource.autoSync}
              aria-checked={settings.autoSyncEnabled}
              onClick={() =>
                onUpdateSettings({
                  autoSyncEnabled: !settings.autoSyncEnabled,
                })
              }
              className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors ${
                settings.autoSyncEnabled ? 'bg-emerald-600' : 'bg-slate-200'
              }`}
            >
              <span
                className={`inline-block h-5 w-5 transform rounded-full bg-white shadow-xs transition-transform ${
                  settings.autoSyncEnabled ? 'translate-x-5' : 'translate-x-0'
                }`}
              />
            </button>
          </div>
        </div>

        {modelError && <p className="mt-3 text-xs text-rose-600">{modelError}</p>}
      </section>

      {/* Right: Synced Remote Metadata Summary */}
      <section className="rounded-xl border border-slate-200 bg-white p-6 space-y-4 lg:col-span-5">
        <div>
          <h2 className="font-display text-base font-semibold text-slate-900">
            {t.modelSource.detailsTitle}
          </h2>
          <p className="mt-1 text-xs text-slate-500">
            {t.modelSource.detailsDesc}
          </p>
        </div>

        <dl className="divide-y divide-slate-100 border-t border-slate-100 text-xs">
          <div className="flex items-center justify-between gap-4 py-3">
            <dt className="text-slate-500">{t.modelSource.status}</dt>
            <dd className="font-medium text-slate-900">
              {modelStatus === 'ready'
                ? t.modelSource.statusReady
                : modelStatus === 'loading'
                  ? t.modelSource.statusLoading
                  : modelStatus === 'error'
                    ? t.modelSource.statusError
                    : t.modelSource.statusIdle}
            </dd>
          </div>
          <div className="flex items-center justify-between gap-4 py-3">
            <dt className="text-slate-500">{t.modelSource.exportTimestamp}</dt>
            <dd className="font-mono tabular-nums text-slate-900">
              {remoteExportedStr}
            </dd>
          </div>
          <div className="flex items-center justify-between gap-4 py-3">
            <dt className="text-slate-500">{t.modelSource.classCount}</dt>
            <dd className="font-mono tabular-nums text-slate-900">
              {classLabels.length}
            </dd>
          </div>
          <div className="py-3 space-y-1.5">
            <dt className="text-slate-500">{t.modelSource.detectedClasses}</dt>
            <dd className="font-mono text-slate-900">
              {classLabels.length > 0
                ? classLabels.join(' · ')
                : t.modelSource.none}
            </dd>
          </div>
        </dl>
      </section>
    </div>
  );
}
