/**
 * Loot filters shared with the clan: types and pure rules used by the profile panel, the member dialog and the API
 * service. No Angular imports on purpose, so scripts/test-loot-filters.mjs can run it with plain Node.
 */
import type { FilterErrorCode } from '../background/bridge';

/** Same limits as the server (backend/lib/loot-filter-policy.ts and validators.ts). */
export const FILTER_MAX_BYTES = 1024 * 1024;
export const FILTER_TITLE_MAX = 80;
export const FILTER_VERSION_MAX = 32;
export const FILTER_LEAGUE_MAX = 64;
export const FILTER_PATCH_MAX = 32;
export const FILTER_DESCRIPTION_MAX = 300;
export const FILTER_CREDITS_MAX = 200;

export interface LootFilterRevision {
  id: string;
  /** 1, 2, 3... per filter. */
  revision: number;
  /** Version declared by the author (not the game patch). */
  filterVersion: string;
  /** Empty string = all leagues. */
  league: string;
  patch: string;
  credits: string;
  thirdParty: boolean;
  sizeBytes: number;
  sha256: string;
  createdAt: string;
}

export interface LootFilterPublication {
  clanId: string;
  revisionId: string;
  publishedAt: string;
}

/** A filter in the user's private library. */
export interface OwnLootFilter {
  id: string;
  title: string;
  description: string;
  createdAt: string;
  updatedAt: string;
  /** Newest first. */
  revisions: LootFilterRevision[];
  publications: LootFilterPublication[];
}

/** What another clan member sees: only what was published in that clan. */
export interface ClanLootFilter {
  filterId: string;
  ownerId: string;
  ownerName: string;
  title: string;
  description: string;
  publishedAt: string;
  revision: LootFilterRevision;
}

export interface FilterDraft {
  title: string;
  description: string;
  filterVersion: string;
  league: string;
  allLeagues: boolean;
  patch: string;
  credits: string;
  thirdParty: boolean;
  redistributionConfirmed: boolean;
  /** Text of the chosen file (kept in memory only until it is saved). */
  content: string;
  sourceName: string;
}

export type DraftIssue = 'title' | 'version' | 'league' | 'content' | 'credits' | 'confirm';

export function emptyDraft(league = ''): FilterDraft {
  return {
    title: '',
    description: '',
    filterVersion: '',
    league,
    allLeagues: false,
    patch: '',
    credits: '',
    thirdParty: false,
    redistributionConfirmed: false,
    content: '',
    sourceName: '',
  };
}

const CONTROL = /[\u0000-\u001F\u007F]/;

/** "my_strict-filter.filter" -> "my strict-filter" (only a suggestion: the user can change it). */
export function suggestTitle(fileName: string): string {
  const base = String(fileName ?? '')
    .replace(/\.filter$/i, '')
    .replace(/[_]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return base.slice(0, FILTER_TITLE_MAX);
}

/**
 * Problems that block saving. `share` adds the rules that only matter when the filter becomes visible to the clan:
 * third-party filters need credits and the explicit redistribution confirmation.
 */
export function validateDraft(d: FilterDraft, intent: 'private' | 'share'): DraftIssue[] {
  const issues: DraftIssue[] = [];
  const title = d.title.trim();
  if (title.length < 2 || title.length > FILTER_TITLE_MAX || CONTROL.test(title)) issues.push('title');
  const version = d.filterVersion.trim();
  if (!version || version.length > FILTER_VERSION_MAX || CONTROL.test(version)) issues.push('version');
  const league = d.allLeagues ? '' : d.league.trim();
  if (!d.allLeagues && (!league || league.length > FILTER_LEAGUE_MAX || CONTROL.test(league))) issues.push('league');
  if (!d.content.trim()) issues.push('content');
  else if (new TextEncoder().encode(d.content).length > FILTER_MAX_BYTES) issues.push('content');
  if (d.patch.trim().length > FILTER_PATCH_MAX || CONTROL.test(d.patch)) issues.push('version');
  if (d.credits.trim().length > FILTER_CREDITS_MAX || CONTROL.test(d.credits)) issues.push('credits');
  if (intent === 'share' && d.thirdParty) {
    if (!d.credits.trim()) issues.push('credits');
    if (!d.redistributionConfirmed) issues.push('confirm');
  }
  return [...new Set(issues)];
}

/** Body of POST /api/loot-filters (new filter) or of the revisions route (title/description are ignored there). */
export function toUploadBody(d: FilterDraft): {
  title: string;
  description: string;
  filterVersion: string;
  league: string;
  patch: string;
  credits: string;
  thirdParty: boolean;
  content: string;
} {
  return {
    title: d.title.trim(),
    description: d.description.trim(),
    filterVersion: d.filterVersion.trim(),
    league: d.allLeagues ? '' : d.league.trim(),
    patch: d.patch.trim(),
    credits: d.credits.trim(),
    thirdParty: d.thirdParty,
    content: d.content,
  };
}

export function latestRevision(f: OwnLootFilter): LootFilterRevision | null {
  return f.revisions[0] ?? null;
}

export type ShareState = 'none' | 'latest' | 'older';

/** State of a filter in one clan: not shared, sharing the newest revision, or sharing an older one. */
export function shareState(f: OwnLootFilter, clanId: string): ShareState {
  const pub = f.publications.find((p) => p.clanId === clanId);
  if (!pub) return 'none';
  const latest = latestRevision(f);
  return latest && latest.id === pub.revisionId ? 'latest' : 'older';
}

/** Revision number a clan currently sees, or null when it is not shared there. */
export function sharedRevisionNumber(f: OwnLootFilter, clanId: string): number | null {
  const pub = f.publications.find((p) => p.clanId === clanId);
  if (!pub) return null;
  return f.revisions.find((r) => r.id === pub.revisionId)?.revision ?? null;
}

/** i18n key of the message for a local operation that failed. */
export function filterErrorKey(code: FilterErrorCode | string): string {
  const known = [
    'unsupported',
    'denied',
    'canceled',
    'folder-missing',
    'not-found',
    'no-permission',
    'not-recognized',
    'invalid-name',
    'invalid-content',
    'invalid-encoding',
    'too-large',
    'integrity',
    'io',
  ];
  return `clan.filters.err.${known.includes(code) ? code : 'io'}`;
}

/** Failures that the user can work around by choosing the folder or saving elsewhere. */
export function canOfferFallback(code: FilterErrorCode | string): boolean {
  return code === 'folder-missing' || code === 'no-permission' || code === 'io';
}

export function formatBytes(n: number): string {
  if (!Number.isFinite(n) || n < 0) return '—';
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(n < 10 * 1024 ? 1 : 0)} KiB`;
  return `${(n / 1024 / 1024).toFixed(1)} MiB`;
}

/** File name shown to the user in the game's filter list: the installed file name without ".filter". */
export function gameListName(fileName: string): string {
  return String(fileName ?? '').replace(/\.filter$/i, '');
}
