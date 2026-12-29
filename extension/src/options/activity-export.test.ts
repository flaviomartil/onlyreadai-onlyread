import { describe, expect, it } from 'vitest';
import type { ActivityItem } from '../shared/types';
import { activityExportFilename, activityExportRow, serializeActivity } from './activity-export';

const item = (over: Partial<ActivityItem> = {}): ActivityItem => ({
  key: '1700000000000|req|POST https://linear.app/api/graphql',
  ts: 1700000000000,
  host: 'linear.app',
  siteName: 'Linear',
  siteId: 'linear',
  iconUrl: 'https://linear.app/icon.png',
  builtin: true,
  what: 'Issue update',
  by: 'Stopped by rule',
  judge: false,
  code: 'POST · gql:mutation:IssueUpdate · mutating-method',
  count: 1,
  ...over,
});

describe('activityExportRow', () => {
  it('keeps only the fields a row shows, with the time as an ISO string', () => {
    expect(activityExportRow(item())).toEqual({
      ts: '2023-11-14T22:13:20.000Z',
      host: 'linear.app',
      siteName: 'Linear',
      what: 'Issue update',
      by: 'Stopped by rule',
      code: 'POST · gql:mutation:IssueUpdate · mutating-method',
    });
  });

  it('includes count only when above 1', () => {
    expect(activityExportRow(item({ count: 3 }))).toEqual({
      ts: '2023-11-14T22:13:20.000Z',
      host: 'linear.app',
      siteName: 'Linear',
      what: 'Issue update',
      by: 'Stopped by rule',
      code: 'POST · gql:mutation:IssueUpdate · mutating-method',
      count: 3,
    });
    expect('count' in activityExportRow(item({ count: 1 }))).toBe(false);
    expect('count' in activityExportRow(item({ count: undefined }))).toBe(false);
  });

  it('marks a socket row and leaves socket off every other row', () => {
    expect(activityExportRow(item({ what: "Linear's live connections kept closed", by: 'Live connection', socket: true }))).toEqual({
      ts: '2023-11-14T22:13:20.000Z',
      host: 'linear.app',
      siteName: 'Linear',
      what: "Linear's live connections kept closed",
      by: 'Live connection',
      code: 'POST · gql:mutation:IssueUpdate · mutating-method',
      socket: true,
    });
    expect('socket' in activityExportRow(item())).toBe(false);
  });
});

describe('activityExportFilename', () => {
  it('names the file for the local day it was saved, zero-padded', () => {
    expect(activityExportFilename(new Date(2026, 11, 27, 12, 0, 0))).toBe('onlyread-activity-2026-12-27.json');
    expect(activityExportFilename(new Date(2026, 0, 5, 23, 59, 0))).toBe('onlyread-activity-2026-01-05.json');
  });
});

describe('serializeActivity', () => {
  it('puts the export time and extension version in the file with the serialized rows', () => {
    const now = new Date(2026, 11, 27, 9, 30, 0);
    const parsed = JSON.parse(serializeActivity([item({ count: 3 }), item({ ts: 1700000060000, socket: true, siteName: 'App', host: 'app.example.com', what: 'Live connections', by: 'Live connection' })], now, '1.1.0'));
    expect(parsed.exportedAt).toBe(now.toISOString());
    expect(parsed.extensionVersion).toBe('1.1.0');
    expect(parsed.activity).toHaveLength(2);
    expect(parsed.activity[0]).toEqual({
      ts: '2023-11-14T22:13:20.000Z',
      host: 'linear.app',
      siteName: 'Linear',
      what: 'Issue update',
      by: 'Stopped by rule',
      code: 'POST · gql:mutation:IssueUpdate · mutating-method',
      count: 3,
    });
    expect(parsed.activity[1].socket).toBe(true);
    expect(Object.keys(parsed.activity[0]).sort()).toEqual(['by', 'code', 'count', 'host', 'siteName', 'ts', 'what']);
  });

  it('carries no request bodies, headers or page content', () => {
    const text = serializeActivity([item()], new Date(2026, 11, 27, 9, 30, 0), '1.1.0');
    for (const absent of ['bodyPreview', 'headers', 'contentType', 'key', 'siteId', 'iconUrl', 'builtin', 'judge']) {
      expect(text).not.toContain(`"${absent}"`);
    }
  });
});
