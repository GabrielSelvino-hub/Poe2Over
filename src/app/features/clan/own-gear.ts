import type { GearItemData, MemberStatsView } from './social-models';

/** State of the last clan-detail request (the source of the cloud snapshot that Members → View Gear shows). */
export type CloudLoadState = 'idle' | 'loading' | 'ok' | 'error';

export type OwnGearStatus =
  /** Local capture exists: it always wins and is never replaced by the cloud copy. */
  | 'local'
  /** Local is empty; the cloud snapshot is certainly the same user, character and league (or the player picked it). */
  | 'cloud'
  /** Local is empty; a cloud snapshot exists but the character/league is not certainly the current one. */
  | 'choose'
  /** Local is empty and the cloud request is still running. */
  | 'loading'
  /** Local is empty and the cloud request failed. */
  | 'error'
  /** Local is empty and there is nothing on the cloud (or no way to ask: not in a clan). */
  | 'empty';

export interface OwnGearInput {
  localSlots: Record<string, GearItemData>;
  cloudState: CloudLoadState;
  /** Logged-in user id (null when logged out). */
  userId: string | null;
  /** Clan members as returned by the API; the user's own row is found by id, never by name. */
  members: MemberStatsView[];
  /** Character name known from the log or typed by the player; '' when unknown (no placeholder). */
  knownCharacter: string;
  league: string;
  /** The player explicitly picked the cloud snapshot of a character that did not match automatically. */
  explicitCloud: boolean;
}

export interface OwnGearCloud {
  slots: Record<string, GearItemData>;
  slotCount: number;
  character: string;
  className: string;
  level: number;
  league: string;
  /** Newest per-item capture time inside the cloud snapshot (not the sync time). */
  newestCapturedAt: string;
  /** True only when user, character and league all match the current ones. */
  certain: boolean;
}

export interface OwnGearResolution {
  status: OwnGearStatus;
  cloud: OwnGearCloud | null;
}

const norm = (s: string | undefined | null): string => (s ?? '').trim().toLowerCase();

export function newestCapture(slots: Record<string, GearItemData>): string {
  let best = '';
  let bestMs = -1;
  for (const it of Object.values(slots)) {
    const ms = Date.parse(it.capturedAt || '');
    if (!Number.isNaN(ms) && ms > bestMs) {
      bestMs = ms;
      best = it.capturedAt as string;
    }
  }
  return best;
}

/** Reads the user's own cloud snapshot from the clan member row (same source as Members → View Gear). */
export function findOwnCloud(
  input: Pick<OwnGearInput, 'userId' | 'members' | 'knownCharacter' | 'league'>,
): OwnGearCloud | null {
  if (!input.userId) return null;
  const me = input.members.find((m) => m.userId === input.userId);
  if (!me) return null;
  // Same source as Members → View Gear: every character with shared gear when the server sends them,
  // otherwise just the most recent one (old servers). The wanted character wins; else the newest one, as before.
  const candidates =
    me.characters && me.characters.length > 0
      ? me.characters
      : me.character && me.gear
        ? [{ character: me.character, gear: me.gear }]
        : [];
  const wanted = norm(input.knownCharacter);
  const pick =
    (wanted
      ? candidates.find(
          (c) =>
            norm(c.character.name) === wanted && norm(c.character.league) === norm(input.league),
        )
      : undefined) ?? candidates[0];
  const slots = pick?.gear?.slots;
  if (!pick || !slots) return null;
  const slotCount = Object.keys(slots).length;
  if (slotCount === 0) return null;
  const certain =
    !!wanted &&
    norm(pick.character.name) === wanted &&
    norm(pick.character.league) === norm(input.league);
  return {
    slots,
    slotCount,
    character: pick.character.name,
    className: pick.character.className,
    level: pick.character.level,
    league: pick.character.league,
    newestCapturedAt: newestCapture(slots),
    certain,
  };
}

export function resolveOwnGear(input: OwnGearInput): OwnGearResolution {
  const cloud = findOwnCloud(input);
  if (Object.keys(input.localSlots).length > 0) return { status: 'local', cloud };
  if (cloud) return { status: cloud.certain || input.explicitCloud ? 'cloud' : 'choose', cloud };
  if (input.cloudState === 'loading') return { status: 'loading', cloud: null };
  if (input.cloudState === 'error') return { status: 'error', cloud: null };
  return { status: 'empty', cloud: null };
}

/** Slots the explicit import may add: only the ones that are empty locally (never overwrites a local capture). */
export function slotsToImport(
  local: Record<string, GearItemData>,
  cloud: Record<string, GearItemData>,
): Record<string, GearItemData> {
  const out: Record<string, GearItemData> = {};
  for (const [k, v] of Object.entries(cloud)) if (!local[k]) out[k] = v;
  return out;
}
