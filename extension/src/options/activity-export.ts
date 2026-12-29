// The Activity export: the rows the Activity list shows, as the JSON file the Save button downloads. Pure, so the
// shape of the file can be tested without a browser; options.ts turns it into a Blob and clicks a download link.
import type { ActivityItem } from '../shared/types';

/** More than the audit log keeps (background/audit.ts MAX_ENTRIES): one ask covers every row the list can hold. */
export const ACTIVITY_EXPORT_LIMIT = 10_000;

/** One row in the saved file: what the row shows, and nothing else (no keys, icons or request data). */
export interface ActivityExportRow {
  ts: string;
  host: string;
  siteName: string;
  what: string;
  by: string;
  code: string;
  count?: number;
  socket?: true;
}

/** The whole file: when it was saved, the extension version, and the rows newest first. */
export interface ActivityExport {
  exportedAt: string;
  extensionVersion: string;
  activity: ActivityExportRow[];
}

/** One Activity row as the file holds it: its time as an ISO string, its words and codes, `count` only when above 1, and `socket` only for a
 *  live-connection row. */
export function activityExportRow(a: ActivityItem): ActivityExportRow {
  const row: ActivityExportRow = {
    ts: new Date(a.ts).toISOString(),
    host: a.host,
    siteName: a.siteName,
    what: a.what,
    by: a.by,
    code: a.code,
  };
  if (a.count && a.count > 1) row.count = a.count;
  if (a.socket) row.socket = true;
  return row;
}

/** The download's name, for the local day it was saved: onlyread-activity-2026-12-27.json. */
export function activityExportFilename(now: Date): string {
  const pad = (n: number): string => String(n).padStart(2, '0');
  return `onlyread-activity-${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}.json`;
}

/** The JSON file's text: the export time, the extension version and one object per row. */
export function serializeActivity(rows: ActivityItem[], now: Date, extensionVersion: string): string {
  const file: ActivityExport = {
    exportedAt: now.toISOString(),
    extensionVersion,
    activity: rows.map(activityExportRow),
  };
  return JSON.stringify(file, null, 2) + '\n';
}
