import { useMemo, useState } from 'react';
import { CheckCircle2, Search, Trash2, UserCheck, Volume2 } from 'lucide-react';
import { getCopy } from '../i18n';
import { AttendanceRecord, UiLanguage } from '../types/attendance';

interface AttendanceLogProps {
  records: AttendanceRecord[];
  language: UiLanguage;
  variant: 'sidebar' | 'full';
  onRemoveRecord: (id: string) => void;
  onClearAll: () => void;
  onReplayGreeting: (name: string) => void;
  onStartCheckIn?: () => void;
}

export function AttendanceLog({
  records,
  language,
  variant,
  onRemoveRecord,
  onClearAll,
  onReplayGreeting,
  onStartCheckIn,
}: AttendanceLogProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedPerson, setSelectedPerson] = useState<string>('all');
  const [confirmClear, setConfirmClear] = useState(false);

  const t = getCopy(language);
  const locale = language === 'ko' ? 'ko-KR' : 'en-US';

  const uniquePeople = useMemo(() => {
    const set = new Set<string>();
    records.forEach((r) => set.add(r.displayName));
    return Array.from(set);
  }, [records]);

  const filteredRecords = useMemo(() => {
    return records.filter((record) => {
      const matchesPerson =
        selectedPerson === 'all' || record.displayName === selectedPerson;
      const q = searchQuery.trim().toLowerCase();
      const matchesQuery =
        !q ||
        record.displayName.toLowerCase().includes(q) ||
        record.rawLabel.toLowerCase().includes(q);
      return matchesPerson && matchesQuery;
    });
  }, [records, searchQuery, selectedPerson]);

  const formatTime = (ts: number) =>
    new Date(ts).toLocaleTimeString(locale, {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });

  const formatDate = (ts: number) =>
    new Date(ts).toLocaleDateString(locale, {
      month: 'short',
      day: 'numeric',
    });

  return (
    <section className="flex h-full flex-col rounded-xl border border-slate-200 bg-white overflow-hidden">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-5 py-3.5">
        <div>
          <h2 className="font-display text-base font-semibold text-slate-900">
            {variant === 'sidebar' ? t.log.todaysTitle : t.log.ledgerTitle}
          </h2>
          <p className="text-xs text-slate-500 font-mono tabular-nums">
            {t.log.countLabel(records.length)}
          </p>
        </div>

        {records.length > 0 && (
          <div className="flex items-center gap-2 shrink-0">
            {confirmClear ? (
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    onClearAll();
                    setConfirmClear(false);
                    setSelectedPerson('all');
                  }}
                  className="rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-rose-700 cursor-pointer whitespace-nowrap"
                >
                  {t.log.confirmClear}
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmClear(false)}
                  className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50 cursor-pointer whitespace-nowrap"
                >
                  {t.log.cancel}
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmClear(true)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50 hover:text-rose-600 cursor-pointer whitespace-nowrap"
              >
                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{t.log.clearLog}</span>
              </button>
            )}
          </div>
        )}
      </div>

      {/* Search & Person Filter */}
      {records.length > 0 && (
        <div className="flex flex-col gap-3 border-b border-slate-100 px-5 py-3 bg-slate-50/60">
          <div className="relative">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400"
              aria-hidden="true"
            />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={t.log.searchPlaceholder}
              className="w-full rounded-lg border border-slate-200 bg-white py-2 pl-9 pr-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-emerald-600 focus:outline-none"
            />
          </div>

          {uniquePeople.length > 1 && (
            <div className="flex items-center gap-1 overflow-x-auto rounded-lg bg-slate-200/60 p-1">
              <button
                type="button"
                onClick={() => setSelectedPerson('all')}
                className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  selectedPerson === 'all'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {t.log.all} ({records.length})
              </button>
              {uniquePeople.map((person) => (
                <button
                  key={person}
                  type="button"
                  onClick={() => setSelectedPerson(person)}
                  className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    selectedPerson === person
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {person}
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Records Body */}
      {records.length === 0 ? (
        <div className="flex flex-1 flex-col items-center justify-center px-6 py-16 text-center">
          <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-xl border border-slate-200 bg-slate-50 text-slate-500">
            <UserCheck className="h-5 w-5" aria-hidden="true" />
          </div>
          <h3 className="font-display text-sm font-semibold text-slate-900">
            {t.log.emptyTitle}
          </h3>
          <p className="mt-1 max-w-xs text-xs leading-relaxed text-slate-500">
            {t.log.emptyDesc}
          </p>
          {variant === 'full' && onStartCheckIn && (
            <button
              type="button"
              onClick={onStartCheckIn}
              className="mt-4 rounded-lg bg-slate-900 px-4 py-2 text-xs font-medium text-white hover:bg-slate-800 cursor-pointer"
            >
              {t.log.goToTerminal}
            </button>
          )}
        </div>
      ) : filteredRecords.length === 0 ? (
        <div className="flex flex-1 flex-col items-center justify-center px-6 py-12 text-center">
          <p className="text-sm font-medium text-slate-700">
            {t.log.noMatchesTitle}
          </p>
          <p className="mt-1 text-xs text-slate-500">{t.log.noMatchesDesc}</p>
        </div>
      ) : variant === 'sidebar' ? (
        <div className="flex-1 divide-y divide-slate-100 overflow-y-auto max-h-[560px]">
          {filteredRecords.map((record) => (
            <div
              key={record.id}
              className="flex items-center justify-between gap-3 px-5 py-3.5 transition-colors hover:bg-slate-50/80"
            >
              <div className="flex items-center gap-3 min-w-0">
                {record.snapshotDataUrl ? (
                  <img
                    src={record.snapshotDataUrl}
                    alt={`${record.displayName} snapshot`}
                    referrerPolicy="no-referrer"
                    className="h-10 w-10 shrink-0 rounded-lg border border-slate-200 object-cover"
                  />
                ) : (
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-emerald-200 bg-emerald-50 font-display text-sm font-semibold text-emerald-700">
                    {record.displayName.slice(0, 2).toUpperCase()}
                  </div>
                )}
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <CheckCircle2
                      className="h-3.5 w-3.5 shrink-0 text-emerald-600"
                      aria-hidden="true"
                    />
                    <p className="truncate text-sm font-semibold text-slate-900">
                      {record.displayName}
                    </p>
                  </div>
                  <p className="mt-0.5 text-xs text-slate-500 font-mono tabular-nums truncate">
                    {formatTime(record.timestamp)} · {(record.confidence * 100).toFixed(1)}%
                    {record.displayName !== record.rawLabel
                      ? ` · ${record.rawLabel}`
                      : ''}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={() => onReplayGreeting(record.displayName)}
                  title={t.log.sayHelloTo(record.displayName)}
                  aria-label={t.log.sayHelloTo(record.displayName)}
                  className="rounded-md p-1.5 text-slate-400 hover:bg-slate-100 hover:text-emerald-700 cursor-pointer"
                >
                  <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={() => onRemoveRecord(record.id)}
                  title={t.log.deleteEntry}
                  aria-label={t.log.deleteEntry}
                  className="rounded-md p-1.5 text-slate-400 hover:bg-slate-100 hover:text-rose-600 cursor-pointer"
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                <th className="py-3 pl-5 pr-3">{t.log.colPerson}</th>
                <th className="px-3 py-3">{t.log.colClass}</th>
                <th className="px-3 py-3">{t.log.colSource}</th>
                <th className="px-3 py-3 text-right">{t.log.colConfidence}</th>
                <th className="px-3 py-3 text-right">{t.log.colDateTime}</th>
                <th className="py-3 pl-3 pr-5 text-right">{t.log.colActions}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredRecords.map((record) => (
                <tr key={record.id} className="hover:bg-slate-50/80">
                  <td className="py-3 pl-5 pr-3">
                    <div className="flex items-center gap-3">
                      {record.snapshotDataUrl ? (
                        <img
                          src={record.snapshotDataUrl}
                          alt={`${record.displayName} snapshot`}
                          referrerPolicy="no-referrer"
                          className="h-9 w-9 shrink-0 rounded-lg border border-slate-200 object-cover"
                        />
                      ) : (
                        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-emerald-200 bg-emerald-50 font-display text-xs font-semibold text-emerald-700">
                          {record.displayName.slice(0, 2).toUpperCase()}
                        </div>
                      )}
                      <div className="flex items-center gap-1.5">
                        <CheckCircle2
                          className="h-4 w-4 text-emerald-600 shrink-0"
                          aria-hidden="true"
                        />
                        <span className="font-medium text-slate-900">
                          {record.displayName}
                        </span>
                      </div>
                    </div>
                  </td>
                  <td className="px-3 py-3 text-xs text-slate-500">
                    {record.rawLabel}
                  </td>
                  <td className="px-3 py-3 text-xs text-slate-500">
                    {record.source === 'webcam'
                      ? t.log.sourceWebcam
                      : t.log.sourcePhoto}
                  </td>
                  <td className="px-3 py-3 text-right font-mono text-xs font-medium text-emerald-700 tabular-nums">
                    {(record.confidence * 100).toFixed(1)}%
                  </td>
                  <td className="px-3 py-3 text-right font-mono text-xs text-slate-600 tabular-nums">
                    {formatDate(record.timestamp)} · {formatTime(record.timestamp)}
                  </td>
                  <td className="py-3 pl-3 pr-5 text-right">
                    <div className="inline-flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => onReplayGreeting(record.displayName)}
                        title={t.log.sayHelloTo(record.displayName)}
                        className="rounded-md p-1.5 text-slate-400 hover:bg-slate-100 hover:text-emerald-700 cursor-pointer"
                      >
                        <Volume2 className="h-4 w-4" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onRemoveRecord(record.id)}
                        title={t.log.deleteEntry}
                        className="rounded-md p-1.5 text-slate-400 hover:bg-slate-100 hover:text-rose-600 cursor-pointer"
                      >
                        <Trash2 className="h-4 w-4" aria-hidden="true" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
