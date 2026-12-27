/** Serialize the fixed activity metadata schema without spreadsheet formula execution. */
export type ActivityRecord = {
  sequence?: string;
  accountId?: string;
  owner_id?: string;
  category: string;
  operation: string;
  recordedAt?: string;
  recorded_at?: string;
};

function cell(value: unknown) {
  let text = String(value ?? '');
  if (/^[\s\uFEFF]*[=+\-@]/u.test(text) || /^[\t\r\n]/u.test(text)) text = "'" + text;
  return '"' + text.replaceAll('"', '""') + '"';
}

export function activityCsv(rows: ActivityRecord[]) {
  return [
    ['sequence', 'accountId', 'category', 'operation', 'recordedAt'].map(cell).join(','),
    ...rows.map(row => [
      row.sequence, row.accountId ?? row.owner_id, row.category, row.operation,
      row.recordedAt ?? row.recorded_at,
    ].map(cell).join(',')),
  ].join('\r\n') + '\r\n';
}
