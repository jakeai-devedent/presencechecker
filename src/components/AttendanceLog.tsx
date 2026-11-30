import { useMemo, useState } from 'react';
import { CheckCircle2, Search, Trash2, UserCheck, Volume2 } from 'lucide-react';
import { AttendanceRecord } from '../types/attendance';

interface AttendanceLogProps {
  records: AttendanceRecord[];
  variant: 'sidebar' | 'full';
  onRemoveRecord: (id: string) => void;
  onClearAll: () => void;
  onReplayGreeting: (name: string) => void;
  onStartCheckIn?: () => void;
}

export function AttendanceLog({
  records,
  variant,
  onRemoveRecord,
  onClearAll,
  onReplayGreeting,
  onStartCheckIn,
}: AttendanceLogProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedPerson, setSelectedPerson] = useState<string>('all');
  const [confirmClear, setConfirmClear] = useState(false);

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
    new Date(ts).toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });

  const formatDate = (ts: number) =>
    new Date(ts).toLocaleDateString([], {
      month: 'short',
      day: 'numeric',
    });

  return (
    <section className="flex h-full flex-col rounded-xl border border-slate-200 bg-white overflow-hidden">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-5 py-3.5">
        <div>
          <h2 className="font-display text-base font-semibold text-slate-900">
            {variant === 'sidebar' ? "Today's Attendance" : 'Attendance Ledger'}
          </h2>
          <p className="text-xs text-slate-500 font-mono tabular-nums">
            {records.length} {records.length === 1 ? 'check-in' : 'check-ins'} recorded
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
                  Confirm Clear
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmClear(false)}
                  className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50 cursor-pointer whitespace-nowrap"
                >
                  Cancel
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmClear(true)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50 hover:text-rose-600 cursor-pointer whitespace-nowrap"
              >
                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Clear Log</span>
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
              placeholder="Search recognized name or class..."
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
                All ({records.length})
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
            No attendance check-ins yet
          </h3>
          <p className="mt-1 max-w-xs text-xs leading-relaxed text-slate-500">
            Start the camera or upload a photo. When a face matches your Teachable Machine model, attendance is logged automatically.
          </p>
          {variant === 'full' && onStartCheckIn && (
            <button
              type="button"
              onClick={onStartCheckIn}
              className="mt-4 rounded-lg bg-slate-900 px-4 py-2 text-xs font-medium text-white hover:bg-slate-800 cursor-pointer"
            >
              Go to Check-In Terminal
            </button>
          )}
        </div>
      ) : filteredRecords.length === 0 ? (
        <div className="flex flex-1 flex-col items-center justify-center px-6 py-12 text-center">
          <p className="text-sm font-medium text-slate-700">
            No matching check-ins
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Try clearing your search or selecting All people.
          </p>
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
                  title={`Say hello to ${record.displayName}`}
                  aria-label={`Say hello to ${record.displayName}`}
                  className="rounded-md p-1.5 text-slate-400 hover:bg-slate-100 hover:text-emerald-700 cursor-pointer"
                >
                  <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={() => onRemoveRecord(record.id)}
                  title="Delete entry"
                  aria-label="Delete entry"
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
                <th className="py-3 pl-5 pr-3">Person</th>
                <th className="px-3 py-3">Model Class</th>
                <th className="px-3 py-3">Source</th>
                <th className="px-3 py-3 text-right">Confidence</th>
                <th className="px-3 py-3 text-right">Date &amp; Time</th>
                <th className="py-3 pl-3 pr-5 text-right">Actions</th>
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
                    {record.source === 'webcam' ? 'Webcam' : 'Photo Upload'}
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
                        title={`Say hello to ${record.displayName}`}
                        className="rounded-md p-1.5 text-slate-400 hover:bg-slate-100 hover:text-emerald-700 cursor-pointer"
                      >
                        <Volume2 className="h-4 w-4" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onRemoveRecord(record.id)}
                        title="Delete entry"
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
