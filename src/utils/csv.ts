import { AttendanceRecord } from '../types/attendance';

function escapeCsvCell(value: string): string {
  if (/[",\n\r]/.test(value)) {
    return `"${value.replace(/"/g, '""')}"`;
  }
  return value;
}

export function exportAttendanceCsv(records: AttendanceRecord[]): void {
  const headers = [
    'ID',
    'Name',
    'Model Class',
    'Date',
    'Time',
    'Confidence (%)',
    'Source',
  ];

  const rows = records.map((record) => {
    const dt = new Date(record.timestamp);
    return [
      record.id,
      record.displayName,
      record.rawLabel,
      dt.toLocaleDateString('en-CA'),
      dt.toLocaleTimeString('en-US', { hour12: false }),
      (record.confidence * 100).toFixed(1),
      record.source === 'webcam' ? 'Webcam' : 'Photo Upload',
    ]
      .map((cell) => escapeCsvCell(String(cell)))
      .join(',');
  });

  const csvContent = [headers.join(','), ...rows].join('\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);

  const link = document.createElement('a');
  const today = new Date().toISOString().slice(0, 10);
  link.href = url;
  link.download = `attendance-${today}.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
