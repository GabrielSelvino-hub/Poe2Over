import { z } from 'zod';

const gearItemSchema = z.object({
  slot: z.string().min(1).max(32),
  name: z.string().min(1).max(120),
  base: z.string().max(120).default(''),
  itemClass: z.string().max(80).default(''),
  rarity: z.string().max(32).default('Rare'),
  itemLevel: z.number().int().min(0).max(200).optional(),
  levelReq: z.number().int().min(0).max(200).optional(),
  quality: z.number().int().min(0).max(200).optional(),
  sockets: z.string().max(64).optional(),
  corrupted: z.boolean().optional(),
  properties: z
    .array(z.object({ label: z.string().max(80), value: z.string().max(80) }))
    .max(30)
    .optional(),
  mods: z
    .array(
      z.object({
        kind: z.string().max(32),
        tier: z.number().int().optional(),
        name: z.string().max(80).optional(),
        text: z.string().max(240),
      }),
    )
    .max(40)
    .default([]),
  dps: z
    .object({
      total: z.number().min(0),
      physical: z.number().min(0),
      elemental: z.number().min(0),
      chaos: z.number().min(0),
      aps: z.number().min(0),
      crit: z.number().min(0),
    })
    .optional(),
  capturedAt: z.string().max(40).optional(),
});

export const registerSchema = z.object({
  displayName: z.string().trim().min(2).max(32),
  poeAccount: z.string().trim().max(64).optional().default(''),
});

export const recoverSchema = z.object({
  recoveryCode: z.string().trim().min(8).max(64),
});

export const updateProfileSchema = z.object({
  displayName: z.string().trim().min(2).max(32).optional(),
  poeAccount: z.string().trim().max(64).optional(),
  shareEnabled: z.boolean().optional(),
  regenerateShareCode: z.boolean().optional(),
});

const gearSnapshotSchema = z.object({
  slots: z.record(z.string().max(32), gearItemSchema),
  summary: z.object({
    weaponDps: z.number().min(0),
    avgItemLevel: z.number().min(0),
    uniqueCount: z.number().int().min(0),
    rareCount: z.number().int().min(0),
    totalSlotsFilled: z.number().int().min(0),
  }),
  capturedAt: z.string().max(40),
});

export const syncSchema = z.object({
  // Additive: gear of the other character profiles, keyed by a stable client id (rename-safe).
  gearProfiles: z
    .array(
      z.object({
        profileId: z.string().uuid(),
        name: z.string().trim().min(1).max(64),
        className: z.string().trim().max(64).default(''),
        level: z.number().int().min(1).max(100).default(1),
        league: z.string().trim().min(1).max(64).default('Standard'),
        gear: gearSnapshotSchema,
      }),
    )
    .max(12)
    .optional(),
  character: z
    .object({
      profileId: z.string().uuid().optional(),
      name: z.string().trim().min(1).max(64),
      className: z.string().trim().max(64).default(''),
      level: z.number().int().min(1).max(100),
      league: z.string().trim().min(1).max(64).default('Standard'),
      playedSecsTotal: z.number().int().min(0).max(100_000_000),
      playedSecsCmd: z.number().int().min(0).max(100_000_000).nullable().optional(),
      deathsTotal: z.number().int().min(0).max(1_000_000),
      deathsCmd: z.number().int().min(0).max(1_000_000).nullable().optional(),
      currentGold: z.number().int().min(0).max(9_000_000_000_000),
      maxGold: z.number().int().min(0).max(9_000_000_000_000),
      weaponDps: z.number().min(0).max(10_000_000).optional(),
      currency: z
        .object({
          divine: z.number().int().min(0).max(1_000_000_000),
          exalted: z.number().int().min(0).max(1_000_000_000),
          chaos: z.number().int().min(0).max(1_000_000_000),
        })
        .partial()
        .optional(),
    })
    .optional(),
  gear: z
    .object({
      slots: z.record(z.string().max(32), gearItemSchema),
      summary: z.object({
        weaponDps: z.number().min(0),
        avgItemLevel: z.number().min(0),
        uniqueCount: z.number().int().min(0),
        rareCount: z.number().int().min(0),
        totalSlotsFilled: z.number().int().min(0),
      }),
      capturedAt: z.string().max(40),
    })
    .optional(),
  sessions: z
    .array(
      z.object({
        id: z.string().uuid(),
        league: z.string().trim().min(1).max(64),
        startedAt: z.string().datetime(),
        endedAt: z.string().datetime(),
        activeSecs: z
          .number()
          .int()
          .min(0)
          .max(86400 * 7),
        mapsCount: z.number().int().min(0).max(10000),
        deathsCount: z.number().int().min(0).max(10000),
        goldPeak: z.number().int().min(0).max(9_000_000_000_000),
      }),
    )
    .max(200)
    .optional(),
  mapRuns: z
    .array(
      z.object({
        id: z.string().uuid(),
        league: z.string().trim().min(1).max(64),
        mapId: z.string().trim().min(1).max(64),
        areaLevel: z.number().int().min(0).max(200),
        durationSecs: z.number().int().min(0).max(86400),
        deaths: z.number().int().min(0).max(1000),
        startedAt: z.string().datetime(),
      }),
    )
    .max(500)
    .optional(),
});

export const createClanSchema = z.object({
  name: z.string().trim().min(2).max(48),
  tag: z.string().trim().min(1).max(8),
  description: z.string().trim().max(240).optional().default(''),
  gggGuildName: z.string().trim().max(64).optional().default(''),
  gggGuildTag: z.string().trim().max(16).optional().default(''),
  gggGuildUrl: z.string().trim().max(240).optional().default(''),
});

export const updateClanSchema = createClanSchema.partial();

export const joinClanSchema = z.object({
  code: z.string().trim().min(4).max(8),
});

export const createInviteSchema = z.object({
  maxUses: z.number().int().min(1).max(1000).nullable().optional(),
  expiresInHours: z
    .number()
    .int()
    .min(1)
    .max(24 * 365)
    .nullable()
    .optional(),
});

export const inviteVisibilitySchema = z.object({
  visibleToMembers: z.boolean(),
});

/** Owner designates/demotes an officer. 'owner' is deliberately not accepted: ownership is never transferred here. */
export const memberRoleSchema = z.object({
  role: z.enum(['officer', 'member']),
});

export const addStashItemSchema = z.object({
  league: z.string().trim().min(1).max(64).default('Standard'),
  tabName: z.string().trim().min(1).max(48).default('Geral'),
  rule: z.enum(['free', 'leveling', 'loan', 'project']).default('free'),
  note: z.string().trim().max(240).optional().default(''),
  estValueDiv: z.number().min(0).max(1_000_000).nullable().optional(),
  item: gearItemSchema,
});

export const updateStashItemSchema = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('edit'),
    tabName: z.string().trim().min(1).max(48).optional(),
    rule: z.enum(['free', 'leveling', 'loan', 'project']).optional(),
    note: z.string().trim().max(240).optional(),
  }),
  z.object({
    type: z.literal('reserve'),
    hours: z.number().int().min(1).max(72).optional().default(2),
  }),
  z.object({ type: z.literal('unreserve') }),
  z.object({ type: z.literal('take'), createLoan: z.boolean().optional().default(false) }),
  z.object({ type: z.literal('return') }),
]);

export const addWishlistSchema = z.object({
  league: z.string().trim().min(1).max(64).default('Standard'),
  title: z.string().trim().min(2).max(100),
  category: z.string().trim().max(32).optional().default('gear'),
  details: z.string().trim().max(300).optional().default(''),
});

export const toggleWishlistSchema = z.object({
  fulfilled: z.boolean(),
});

export const adjustCurrencySchema = z.object({
  league: z.string().trim().min(1).max(64).default('Standard'),
  currencyId: z.string().trim().min(1).max(48),
  delta: z.number().min(-1_000_000).max(1_000_000).optional(),
  setQuantity: z.number().min(0).max(10_000_000).optional(),
  note: z.string().trim().max(160).optional().default(''),
});

export const createLoanSchema = z.object({
  league: z.string().trim().min(1).max(64).default('Standard'),
  lenderId: z.string().uuid(),
  borrowerId: z.string().uuid(),
  kind: z.enum(['currency', 'item']),
  currencyId: z.string().trim().max(48).nullable().optional(),
  amountTotal: z.number().positive().max(10_000_000).nullable().optional(),
  refRateDiv: z.number().positive().max(1_000_000).nullable().optional(),
  itemLabel: z.string().trim().max(140).nullable().optional(),
  itemJson: gearItemSchema.nullable().optional(),
  stashItemId: z.string().uuid().nullable().optional(),
  note: z.string().trim().max(240).optional().default(''),
  dueDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .nullable()
    .optional(),
});

export const updateLoanSchema = z.object({
  action: z.enum(['confirm', 'cancel', 'mark_returned']),
  returnToStash: z.boolean().optional().default(false),
});

export const addLoanPaymentSchema = z.object({
  amount: z.number().positive().max(10_000_000),
  note: z.string().trim().max(160).optional().default(''),
});

// --- Loot filters (the file text itself is validated by loot-filter-policy.ts) ---
const noControlChars = (s: string) => !/[\u0000-\u001F\u007F]/.test(s);
const CONTROL_MSG = 'Caracteres de controle não são permitidos';

export const createLootFilterSchema = z.object({
  title: z.string().trim().min(2).max(80).refine(noControlChars, CONTROL_MSG),
  description: z.string().trim().max(300).refine(noControlChars, CONTROL_MSG).optional().default(''),
  filterVersion: z.string().trim().min(1).max(32).refine(noControlChars, CONTROL_MSG),
  /** Empty string = all leagues. */
  league: z.string().trim().max(64).refine(noControlChars, CONTROL_MSG).optional().default(''),
  patch: z.string().trim().max(32).refine(noControlChars, CONTROL_MSG).optional().default(''),
  credits: z.string().trim().max(200).refine(noControlChars, CONTROL_MSG).optional().default(''),
  thirdParty: z.boolean().optional().default(false),
  // Character guard only; the real UTF-8 byte limit is enforced by assertFilterContent.
  content: z.string().max(1_600_000),
});

export const addLootFilterRevisionSchema = createLootFilterSchema.omit({
  title: true,
  description: true,
});

export const publishLootFilterSchema = z.object({
  revisionId: z.string().uuid().nullable().optional(),
  redistributionConfirmed: z.boolean().optional().default(false),
});
