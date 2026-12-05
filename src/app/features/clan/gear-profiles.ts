import type { GearItemData } from './social-models';

/**
 * One gear set per character profile. The profile id is stable (renaming never changes it), and profiles are scoped
 * by account and league so two characters, two leagues or two accounts on the same PC never mix their gear.
 * Pure functions only (no Angular), so they run in `scripts/test-gear-profiles.mjs`.
 */
export interface GearProfile {
  /** Stable id (uuid). Never reused, never derived from the name. */
  id: string;
  /** Account (social user id) that owns the profile; '' = created before an account was known, claimed on first use. */
  accountId: string;
  league: string;
  /** '' only for legacy gear that was captured before character names were tracked (never invented). */
  name: string;
  className: string;
  level: number;
  slots: Record<string, GearItemData>;
  updatedAt: string;
}

const norm = (s: string | undefined | null): string => (s ?? '').trim().toLowerCase();

export function inScope(p: GearProfile, accountId: string, league: string): boolean {
  return (p.accountId === accountId || p.accountId === '') && norm(p.league) === norm(league);
}

export function scopedProfiles(
  profiles: GearProfile[],
  accountId: string,
  league: string,
): GearProfile[] {
  return profiles.filter((p) => inScope(p, accountId, league));
}

/** The active profile if it is in scope, otherwise the first one in scope (or null when there is none). */
export function activeProfile(
  profiles: GearProfile[],
  activeId: string,
  accountId: string,
  league: string,
): GearProfile | null {
  const scoped = scopedProfiles(profiles, accountId, league);
  return scoped.find((p) => p.id === activeId) ?? scoped[0] ?? null;
}

/**
 * Legacy single gear set (`gearSlots`) becomes ONE profile, once. The original `gearSlots` field is left untouched
 * by the caller as a rollback copy; nothing is invented: the name is the known character or '' (shown as "legacy gear").
 */
export function migrateLegacyGear(
  profiles: GearProfile[],
  legacySlots: Record<string, GearItemData>,
  ctx: {
    knownCharacter: string;
    className: string;
    level: number;
    league: string;
    id: string;
    now: string;
  },
): GearProfile[] {
  if (profiles.length > 0) return profiles;
  if (Object.keys(legacySlots ?? {}).length === 0) return profiles;
  return [
    {
      id: ctx.id,
      accountId: '',
      league: ctx.league,
      name: ctx.knownCharacter.trim(),
      className: ctx.className,
      level: ctx.level,
      slots: { ...legacySlots },
      updatedAt: ctx.now,
    },
  ];
}

/** Profiles created before login are claimed by the first account that opens them. */
export function claimProfiles(profiles: GearProfile[], accountId: string): GearProfile[] {
  if (!accountId || !profiles.some((p) => p.accountId === '')) return profiles;
  return profiles.map((p) => (p.accountId === '' ? { ...p, accountId } : p));
}

export type AddResult = { profiles: GearProfile[]; id: string; created: boolean };

/** Adds a profile; the same name in the same account+league returns the existing one (no duplicate, no new id). */
export function addProfile(
  profiles: GearProfile[],
  input: {
    id: string;
    accountId: string;
    league: string;
    name: string;
    className?: string;
    level?: number;
    now: string;
  },
): AddResult {
  const name = input.name.trim();
  const dup = name
    ? scopedProfiles(profiles, input.accountId, input.league).find(
        (p) => norm(p.name) === norm(name),
      )
    : undefined;
  if (dup) return { profiles, id: dup.id, created: false };
  const created: GearProfile = {
    id: input.id,
    accountId: input.accountId,
    league: input.league,
    name,
    className: input.className ?? '',
    level: input.level ?? 1,
    slots: {},
    updatedAt: input.now,
  };
  return { profiles: [...profiles, created], id: created.id, created: true };
}

/** Renames keeping id and gear. Fails (returns null) on an empty name or a name already used in the same scope. */
export function renameProfile(
  profiles: GearProfile[],
  id: string,
  name: string,
  now: string,
): GearProfile[] | null {
  const target = profiles.find((p) => p.id === id);
  const clean = name.trim();
  if (!target || !clean) return null;
  const clash = scopedProfiles(profiles, target.accountId, target.league).some(
    (p) => p.id !== id && norm(p.name) === norm(clean),
  );
  if (clash) return null;
  return profiles.map((p) => (p.id === id ? { ...p, name: clean, updatedAt: now } : p));
}

export function removeProfile(profiles: GearProfile[], id: string): GearProfile[] {
  return profiles.filter((p) => p.id !== id);
}

export function updateSlots(
  profiles: GearProfile[],
  id: string,
  fn: (slots: Record<string, GearItemData>) => Record<string, GearItemData>,
  now: string,
): GearProfile[] {
  return profiles.map((p) => (p.id === id ? { ...p, slots: fn(p.slots), updatedAt: now } : p));
}

/**
 * Profile whose gear goes in the live-character slot of the sync: same name as the character in the log, otherwise the
 * unnamed legacy profile (keeps the old behaviour for people who never named their profile). Otherwise none.
 */
export function pickMainProfile(scoped: GearProfile[], liveCharacter: string): GearProfile | null {
  const live = norm(liveCharacter);
  if (live) {
    const byName = scoped.find((p) => norm(p.name) === live);
    if (byName) return byName;
  }
  return scoped.find((p) => !p.name.trim() && Object.keys(p.slots).length > 0) ?? null;
}

/** Named profiles with gear, other than the main one: these travel in `gearProfiles` (never an invented character). */
export function pickExtraProfiles(scoped: GearProfile[], main: GearProfile | null): GearProfile[] {
  return scoped.filter(
    (p) => p.id !== main?.id && p.name.trim() !== '' && Object.keys(p.slots).length > 0,
  );
}
