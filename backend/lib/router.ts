import type { IncomingMessage, ServerResponse } from 'node:http';
import { isValidShortCode, normalizeShortCode } from './codes.js';
import {
  canManageInvites,
  canRevokeInvites,
  canViewInvites,
  invitesVisibleTo,
} from './invite-policy.js';
import { LootFilterError, assertFilterContent } from './loot-filter-policy.js';
import { checkRateLimit } from './rate-limit.js';
import { computeRanking } from './ranking.js';
import type { CompositeWeights, RankingMetric, SocialStore, UserProfile } from './types.js';
import {
  addLootFilterRevisionSchema,
  addLoanPaymentSchema,
  addStashItemSchema,
  addWishlistSchema,
  adjustCurrencySchema,
  createClanSchema,
  createInviteSchema,
  createLoanSchema,
  createLootFilterSchema,
  inviteVisibilitySchema,
  joinClanSchema,
  memberRoleSchema,
  publishLootFilterSchema,
  recoverSchema,
  registerSchema,
  syncSchema,
  toggleWishlistSchema,
  updateClanSchema,
  updateLoanSchema,
  updateProfileSchema,
  updateStashItemSchema,
} from './validators.js';

type Req = IncomingMessage & { body?: unknown };

class HttpError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

function getClientIp(req: Req): string {
  const fwd = req.headers['x-forwarded-for'];
  if (typeof fwd === 'string' && fwd.trim()) return fwd.split(',')[0].trim();
  return req.socket?.remoteAddress || 'unknown';
}

function sendJson(res: ServerResponse, status: number, body: unknown): void {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.end(JSON.stringify(body));
}

function sendHtml(res: ServerResponse, status: number, html: string): void {
  res.statusCode = status;
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.end(html);
}

function setCors(res: ServerResponse): void {
  const allowed = process.env.ALLOWED_ORIGINS || '*';
  res.setHeader('Access-Control-Allow-Origin', allowed);
  res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PUT,PATCH,DELETE,OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type,Authorization');
}

async function readJsonBody(req: Req): Promise<unknown> {
  if (req.body !== undefined) {
    if (typeof req.body === 'string') {
      return req.body.trim() ? JSON.parse(req.body) : {};
    }
    return req.body;
  }
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of req) {
    const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    size += buf.length;
    if (size > 2 * 1024 * 1024) throw new HttpError(413, 'Payload muito grande (máx 2MB)');
    chunks.push(buf);
  }
  const raw = Buffer.concat(chunks).toString('utf8').trim();
  if (!raw) return {};
  try {
    return JSON.parse(raw);
  } catch {
    throw new HttpError(400, 'JSON inválido');
  }
}

function parseOrThrow<T>(
  schema: {
    safeParse(
      v: unknown,
    ):
      | { success: true; data: T }
      | {
          success: false;
          error: { issues: Array<{ path: (string | number)[]; message: string }> };
        };
  },
  raw: unknown,
): T {
  const res = schema.safeParse(raw);
  if (!res.success) {
    const first = res.error.issues[0];
    const where = first?.path?.length ? `${first.path.join('.')}: ` : '';
    throw new HttpError(400, `${where}${first?.message || 'Dados inválidos'}`);
  }
  return res.data;
}

async function requireUser(req: Req, store: SocialStore): Promise<UserProfile> {
  const auth = String(req.headers.authorization || '');
  const token = auth.startsWith('Bearer ') ? auth.slice(7).trim() : '';
  if (!token) throw new HttpError(401, 'Autenticação necessária');
  const user = await store.findUserByToken(token);
  if (!user) throw new HttpError(401, 'Sessão inválida ou expirada');
  return user;
}

async function requireClanMember(
  store: SocialStore,
  clanId: string,
  userId: string,
): Promise<'owner' | 'officer' | 'member'> {
  const role = await store.getClanRole(clanId, userId);
  if (!role) throw new HttpError(403, 'Você não faz parte deste clã');
  return role;
}

function enforceRate(req: Req, bucket: string, max: number, windowMs: number): void {
  const r = checkRateLimit(`${bucket}:${getClientIp(req)}`, max, windowMs);
  if (!r.allowed) throw new HttpError(429, `Muitas tentativas. Aguarde ${r.retryAfterSec}s.`);
}

function escapeHtml(s: string): string {
  return s.replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] || c,
  );
}

function deepLinkHtml(code: string, subtitle: string): string {
  const deepUrl = `olhoopoeaee://open/${encodeURIComponent(code)}`;
  return `<!doctype html>
<html lang="pt-BR">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Olho O Poe Aee! — Código ${escapeHtml(code)}</title>
<style>
  body { margin:0; min-height:100vh; display:grid; place-items:center; background:#181613; color:#e4ded3; font-family:'Segoe UI',system-ui,sans-serif; padding:24px; }
  .card { max-width:440px; width:100%; background:#24201c; border:1px solid #40372d; border-radius:14px; padding:28px; text-align:center; box-shadow:0 20px 50px rgba(0,0,0,.55); }
  h1 { margin:0 0 8px; color:#f1ebe0; font-size:22px; letter-spacing:.08em; text-transform:uppercase; }
  p { color:#a89f90; margin:8px 0 18px; line-height:1.5; font-size:15px; }
  .code { display:inline-block; font-size:34px; font-weight:700; letter-spacing:.28em; padding:12px 22px 12px 28px; border-radius:10px; background:#0f0d0b; border:1px solid #c98a52; color:#ff9b4a; margin:8px 0 20px; }
  .actions { display:flex; gap:10px; justify-content:center; flex-wrap:wrap; }
  a.btn, button.btn { cursor:pointer; text-decoration:none; border-radius:8px; padding:11px 18px; font-size:15px; font-weight:600; border:1px solid #c98a52; background:#c98a52; color:#181613; }
  button.btn.sec { background:transparent; color:#e4ded3; border-color:#40372d; }
</style>
</head>
<body>
  <div class="card">
    <h1>Olho O Poe Aee!</h1>
    <p>${escapeHtml(subtitle)}</p>
    <div class="code" id="code">${escapeHtml(code)}</div>
    <div class="actions">
      <a class="btn" href="${deepUrl}">Abrir no App</a>
      <button class="btn sec" onclick="navigator.clipboard?.writeText('${escapeHtml(code)}').then(()=>{this.textContent='Copiado!'})">Copiar Código</button>
    </div>
    <p style="font-size:13px;margin-top:18px">Se o aplicativo não abrir automaticamente, abra o <strong>Olho O Poe Aee!</strong> e digite o código acima na aba <strong>Clã</strong>.</p>
  </div>
  <script>setTimeout(function(){ location.href = ${JSON.stringify(deepUrl)}; }, 150);</script>
</body>
</html>`;
}

export async function handleApiRequest(
  req: Req,
  res: ServerResponse,
  store: SocialStore,
): Promise<void> {
  setCors(res);
  if (req.method === 'OPTIONS') {
    res.statusCode = 204;
    res.end();
    return;
  }

  try {
    const url = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
    const pathname = url.pathname.replace(/\/+$/, '') || '/';
    const method = (req.method || 'GET').toUpperCase();

    // Deep-link redirect page: /open/ABCD or /api/open/ABCD
    let m = /^\/(?:api\/)?open\/([A-Za-z0-9]{4})$/i.exec(pathname);
    if (m && method === 'GET') {
      enforceRate(req, 'open', 30, 60_000);
      const code = normalizeShortCode(m[1]);
      const found = await store.lookupCode(code);
      const subtitle =
        found?.kind === 'clan'
          ? `Convite para o clã [${found.clan.tag}] ${found.clan.name} (${found.clan.memberCount} membros)`
          : found?.kind === 'profile'
            ? `Perfil e Gear compartilhado de ${found.profile.displayName}`
            : 'Use este código dentro do aplicativo Olho O Poe Aee!';
      sendHtml(res, 200, deepLinkHtml(code, subtitle));
      return;
    }

    // Root & Health check
    if ((pathname === '/' || pathname === '/api/health') && method === 'GET') {
      const h = await store.health();
      sendJson(res, 200, { app: 'Olho O Poe Aee! API', ...h });
      return;
    }

    // Auth: register & recover
    if (pathname === '/api/auth/register' && method === 'POST') {
      enforceRate(req, 'register', 10, 60_000);
      const body = parseOrThrow(registerSchema, await readJsonBody(req));
      const result = await store.registerUser(body.displayName, body.poeAccount);
      sendJson(res, 201, result);
      return;
    }

    if (pathname === '/api/auth/recover' && method === 'POST') {
      enforceRate(req, 'recover', 10, 60_000);
      const body = parseOrThrow(recoverSchema, await readJsonBody(req));
      const result = await store.recoverUser(body.recoveryCode);
      if (!result) throw new HttpError(404, 'Código de recuperação inválido');
      sendJson(res, 200, result);
      return;
    }

    // Auth: new recovery code. The account comes from the session only; the previous code stops working.
    if (pathname === '/api/auth/recovery-code' && method === 'POST') {
      const user = await requireUser(req, store);
      enforceRate(req, 'recovery-regen', 10, 60_000);
      const perUser = checkRateLimit(`recovery-regen-user:${user.id}`, 5, 3_600_000);
      if (!perUser.allowed)
        throw new HttpError(429, `Muitas tentativas. Aguarde ${perUser.retryAfterSec}s.`);
      let result: { recoveryCode: string } | null;
      try {
        result = await store.regenerateRecoveryCode(user.id);
      } catch {
        throw new HttpError(
          500,
          'Não foi possível gerar um novo código agora. O código anterior continua válido.',
        );
      }
      if (!result) throw new HttpError(401, 'Sessão inválida ou expirada');
      sendJson(res, 200, result);
      return;
    }

    // Public code lookup / shared profile (4-char)
    m = /^\/api\/share\/([A-Za-z0-9]{4})$/i.exec(pathname);
    if (m && method === 'GET') {
      enforceRate(req, 'share', 25, 60_000);
      const code = normalizeShortCode(m[1]);
      if (!isValidShortCode(code)) throw new HttpError(400, 'Código deve ter 4 caracteres');
      const league = url.searchParams.get('league') || undefined;
      const found = await store.lookupCode(code);
      if (!found) throw new HttpError(404, 'Código não encontrado ou expirado');
      if (found.kind === 'profile' && league) {
        const filtered = await store.getSharedProfile(code, league);
        sendJson(res, 200, { kind: 'profile', code, profile: filtered ?? found.profile });
        return;
      }
      sendJson(res, 200, found);
      return;
    }

    // Authenticated routes below
    const user = await requireUser(req, store);

    if (pathname === '/api/profile') {
      if (method === 'GET') {
        const clans = await store.listUserClans(user.id);
        sendJson(res, 200, { user, clans });
        return;
      }
      if (method === 'PATCH') {
        const body = parseOrThrow(updateProfileSchema, await readJsonBody(req));
        const updated = await store.updateProfile(user.id, body);
        sendJson(res, 200, { user: updated });
        return;
      }
    }

    if (pathname === '/api/sync' && method === 'POST') {
      const body = parseOrThrow(syncSchema, await readJsonBody(req));
      const resSync = await store.syncUserData(user.id, body);
      sendJson(res, 200, resSync);
      return;
    }

    // Clans collection
    if (pathname === '/api/clans') {
      if (method === 'GET') {
        sendJson(res, 200, { clans: await store.listUserClans(user.id) });
        return;
      }
      if (method === 'POST') {
        const body = parseOrThrow(createClanSchema, await readJsonBody(req));
        const created = await store.createClan(user.id, body);
        sendJson(res, 201, created);
        return;
      }
    }

    if (pathname === '/api/clans/join' && method === 'POST') {
      enforceRate(req, 'join', 15, 60_000);
      const body = parseOrThrow(joinClanSchema, await readJsonBody(req));
      const code = normalizeShortCode(body.code);
      if (!isValidShortCode(code))
        throw new HttpError(400, 'Código de convite deve ter 4 letras/números');
      const joined = await store.joinClanByCode(user.id, code);
      sendJson(res, 200, joined);
      return;
    }

    // Clan item: /api/clans/:id
    m = /^\/api\/clans\/([0-9a-f-]{36})$/i.exec(pathname);
    if (m) {
      const clanId = m[1];
      const role = await requireClanMember(store, clanId, user.id);
      if (method === 'GET') {
        const league = url.searchParams.get('league') || undefined;
        const range = (url.searchParams.get('range') as '7d' | '30d' | 'all') || 'all';
        const detail = await store.getClanDetail(clanId, league, range);
        // Invite codes are filtered by role and by the owner's visibility option; hidden ones are never serialized.
        const invites = invitesVisibleTo(
          role,
          detail.clan.inviteVisibleToMembers,
          await store.listInvites(clanId),
        );
        sendJson(res, 200, { ...detail, clan: { ...detail.clan, role }, invites });
        return;
      }
      if (method === 'PATCH') {
        const body = parseOrThrow(updateClanSchema, await readJsonBody(req));
        const clan = await store.updateClan(clanId, user.id, body);
        sendJson(res, 200, { clan });
        return;
      }
      if (method === 'DELETE') {
        const out = await store.leaveClan(clanId, user.id);
        sendJson(res, 200, out);
        return;
      }
    }

    // Clan invites: /api/clans/:id/invites
    m = /^\/api\/clans\/([0-9a-f-]{36})\/invites$/i.exec(pathname);
    if (m) {
      const clanId = m[1];
      const role = await requireClanMember(store, clanId, user.id);
      if (method === 'GET') {
        const visible = await store.getInviteVisibility(clanId);
        if (!canViewInvites(role, visible))
          throw new HttpError(403, 'O código de convite deste clã não está visível para membros');
        sendJson(res, 200, {
          invites: invitesVisibleTo(role, visible, await store.listInvites(clanId)),
        });
        return;
      }
      if (method === 'POST') {
        // Owner and designated officers may create. Creating never revokes or replaces an existing invite.
        if (!canManageInvites(role))
          throw new HttpError(403, 'Apenas líder/oficiais podem criar convites');
        const body = parseOrThrow(createInviteSchema, await readJsonBody(req));
        const invite = await store.createInvite(clanId, user.id, body);
        sendJson(res, 201, { invite });
        return;
      }
    }

    // Owner-only: replace an invite (revoke the old code and create a new one).
    m = /^\/api\/clans\/([0-9a-f-]{36})\/invites\/([A-Za-z0-9]{4})\/rotate$/i.exec(pathname);
    if (m && method === 'POST') {
      const clanId = m[1];
      const role = await requireClanMember(store, clanId, user.id);
      if (!canRevokeInvites(role))
        throw new HttpError(403, 'Apenas o líder pode trocar um convite ativo');
      const old = (await store.listInvites(clanId)).find(
        (i) => i.code === normalizeShortCode(m![2]),
      );
      if (!old) throw new HttpError(404, 'Convite não encontrado neste clã');
      await store.revokeInvite(clanId, old.code);
      const invite = await store.createInvite(clanId, user.id, {
        maxUses: old.maxUses,
        expiresInHours: null,
      });
      sendJson(res, 201, { invite });
      return;
    }

    m = /^\/api\/clans\/([0-9a-f-]{36})\/invites\/([A-Za-z0-9]{4})$/i.exec(pathname);
    if (m && method === 'DELETE') {
      const clanId = m[1];
      const role = await requireClanMember(store, clanId, user.id);
      if (!canRevokeInvites(role))
        throw new HttpError(403, 'Apenas o líder pode revogar um convite ativo');
      const ok = await store.revokeInvite(clanId, m[2]);
      if (!ok) throw new HttpError(404, 'Convite não encontrado neste clã');
      sendJson(res, 200, { revoked: true });
      return;
    }

    // Owner-only option: show an active invite code to authenticated members of this clan (default off).
    m = /^\/api\/clans\/([0-9a-f-]{36})\/invite-visibility$/i.exec(pathname);
    if (m && method === 'PUT') {
      const clanId = m[1];
      const role = await requireClanMember(store, clanId, user.id);
      if (role !== 'owner')
        throw new HttpError(403, 'Apenas o líder pode alterar a visibilidade do convite');
      const body = parseOrThrow(inviteVisibilitySchema, await readJsonBody(req));
      await store.setInviteVisibility(clanId, body.visibleToMembers);
      sendJson(res, 200, { inviteVisibleToMembers: body.visibleToMembers });
      return;
    }

    // Owner designates or demotes an officer. Ownership is never transferred here.
    m = /^\/api\/clans\/([0-9a-f-]{36})\/members\/([0-9a-f-]{36})$/i.exec(pathname);
    if (m && method === 'PATCH') {
      const clanId = m[1];
      const role = await requireClanMember(store, clanId, user.id);
      if (role !== 'owner') throw new HttpError(403, 'Apenas o líder pode designar oficiais');
      const body = parseOrThrow(memberRoleSchema, await readJsonBody(req));
      const ok = await store.setMemberRole(clanId, m[2], body.role);
      if (!ok) throw new HttpError(404, 'Membro não encontrado (ou é o líder)');
      sendJson(res, 200, { userId: m[2], role: body.role });
      return;
    }

    // Clan compare: /api/clans/:id/compare
    m = /^\/api\/clans\/([0-9a-f-]{36})\/compare$/i.exec(pathname);
    if (m && method === 'GET') {
      const clanId = m[1];
      await requireClanMember(store, clanId, user.id);
      const league = url.searchParams.get('league') || undefined;
      const range = (url.searchParams.get('range') as '7d' | '30d' | 'all') || 'all';
      const wanted = (url.searchParams.get('members') || '')
        .split(',')
        .map((x) => x.trim())
        .filter(Boolean);
      const detail = await store.getClanDetail(clanId, league, range);
      const selected = wanted.length
        ? detail.members.filter((mb) => wanted.includes(mb.userId))
        : detail.members.slice(0, 4);
      sendJson(res, 200, { clan: detail.clan, members: selected, leagues: detail.leagues });
      return;
    }

    // Clan ranking: /api/clans/:id/ranking
    m = /^\/api\/clans\/([0-9a-f-]{36})\/ranking$/i.exec(pathname);
    if (m && method === 'GET') {
      const clanId = m[1];
      await requireClanMember(store, clanId, user.id);
      const league = url.searchParams.get('league') || undefined;
      const range = (url.searchParams.get('range') as '7d' | '30d' | 'all') || 'all';
      const metric = (url.searchParams.get('metric') as RankingMetric) || 'maps_done';
      const weights: Partial<CompositeWeights> = {};
      for (const k of [
        'max_gold',
        'maps_done',
        'played_total',
        'survival_rate',
        'weapon_dps',
        'loans_lent',
      ] as const) {
        const v = url.searchParams.get(`w_${k}`);
        if (v !== null && Number.isFinite(Number(v)))
          weights[k] = Math.max(0, Math.min(100, Number(v)));
      }
      const detail = await store.getClanDetail(clanId, league, range);
      const entries = computeRanking(detail.members, metric, weights);
      sendJson(res, 200, {
        clan: detail.clan,
        metric,
        range,
        league: league || 'all',
        leagues: detail.leagues,
        entries,
      });
      return;
    }

    // Guild Stash: /api/clans/:id/stash
    m = /^\/api\/clans\/([0-9a-f-]{36})\/stash$/i.exec(pathname);
    if (m) {
      const clanId = m[1];
      await requireClanMember(store, clanId, user.id);
      if (method === 'GET') {
        const league = url.searchParams.get('league') || undefined;
        sendJson(res, 200, await store.listStash(clanId, league));
        return;
      }
      if (method === 'POST') {
        const body = parseOrThrow(addStashItemSchema, await readJsonBody(req));
        const item = await store.addStashItem(clanId, user.id, body);
        sendJson(res, 201, { item });
        return;
      }
    }

    m = /^\/api\/clans\/([0-9a-f-]{36})\/stash\/([0-9a-f-]{36})$/i.exec(pathname);
    if (m) {
      const clanId = m[1];
      const itemId = m[2];
      await requireClanMember(store, clanId, user.id);
      if (method === 'PATCH') {
        const body = parseOrThrow(updateStashItemSchema, await readJsonBody(req));
        const out = await store.updateStashItem(clanId, itemId, user.id, body);
        sendJson(res, 200, out);
        return;
      }
      if (method === 'DELETE') {
        const deleted = await store.deleteStashItem(clanId, itemId, user.id);
        sendJson(res, 200, { deleted });
        return;
      }
    }

    // Guild Wishlist: /api/clans/:id/wishlist
    m = /^\/api\/clans\/([0-9a-f-]{36})\/wishlist$/i.exec(pathname);
    if (m) {
      const clanId = m[1];
      await requireClanMember(store, clanId, user.id);
      if (method === 'GET') {
        const league = url.searchParams.get('league') || undefined;
        sendJson(res, 200, { wishlist: await store.listWishlist(clanId, league) });
        return;
      }
      if (method === 'POST') {
        const body = parseOrThrow(addWishlistSchema, await readJsonBody(req));
        const wish = await store.addWishlistItem(clanId, user.id, body);
        sendJson(res, 201, { wish });
        return;
      }
    }

    m = /^\/api\/clans\/([0-9a-f-]{36})\/wishlist\/([0-9a-f-]{36})$/i.exec(pathname);
    if (m) {
      const clanId = m[1];
      const wishId = m[2];
      await requireClanMember(store, clanId, user.id);
      if (method === 'PATCH') {
        const body = parseOrThrow(toggleWishlistSchema, await readJsonBody(req));
        const wish = await store.toggleWishlistItem(clanId, wishId, user.id, body.fulfilled);
        sendJson(res, 200, { wish });
        return;
      }
      if (method === 'DELETE') {
        sendJson(res, 200, { deleted: await store.deleteWishlistItem(clanId, wishId, user.id) });
        return;
      }
    }

    // Guild Currencies: /api/clans/:id/currencies
    m = /^\/api\/clans\/([0-9a-f-]{36})\/currencies$/i.exec(pathname);
    if (m) {
      const clanId = m[1];
      await requireClanMember(store, clanId, user.id);
      if (method === 'GET') {
        const league = url.searchParams.get('league') || 'Standard';
        sendJson(res, 200, { currencies: await store.listCurrencies(clanId, league) });
        return;
      }
      if (method === 'POST') {
        const body = parseOrThrow(adjustCurrencySchema, await readJsonBody(req));
        const entry = await store.adjustCurrency(clanId, user.id, body);
        sendJson(res, 200, { entry });
        return;
      }
    }

    // Clan Loans: /api/clans/:id/loans
    m = /^\/api\/clans\/([0-9a-f-]{36})\/loans$/i.exec(pathname);
    if (m) {
      const clanId = m[1];
      await requireClanMember(store, clanId, user.id);
      if (method === 'GET') {
        const league = url.searchParams.get('league') || undefined;
        sendJson(res, 200, { loans: await store.listLoans(clanId, league) });
        return;
      }
      if (method === 'POST') {
        const body = parseOrThrow(createLoanSchema, await readJsonBody(req));
        if (body.lenderId !== user.id && body.borrowerId !== user.id) {
          throw new HttpError(403, 'Você precisa ser o credor ou o devedor do empréstimo');
        }
        const loan = await store.createLoan(clanId, user.id, body);
        sendJson(res, 201, { loan });
        return;
      }
    }

    m = /^\/api\/clans\/([0-9a-f-]{36})\/loans\/([0-9a-f-]{36})$/i.exec(pathname);
    if (m && method === 'PATCH') {
      const clanId = m[1];
      const loanId = m[2];
      await requireClanMember(store, clanId, user.id);
      const body = parseOrThrow(updateLoanSchema, await readJsonBody(req));
      const loan = await store.updateLoanStatus(
        clanId,
        loanId,
        user.id,
        body.action,
        body.returnToStash,
      );
      sendJson(res, 200, { loan });
      return;
    }

    m = /^\/api\/clans\/([0-9a-f-]{36})\/loans\/([0-9a-f-]{36})\/payments$/i.exec(pathname);
    if (m && method === 'POST') {
      const clanId = m[1];
      const loanId = m[2];
      await requireClanMember(store, clanId, user.id);
      const body = parseOrThrow(addLoanPaymentSchema, await readJsonBody(req));
      const loan = await store.addLoanPayment(clanId, loanId, user.id, body.amount, body.note);
      sendJson(res, 200, { loan });
      return;
    }

    // --- Loot filters ---------------------------------------------------------------------------
    // Private library of the caller. The text is validated here and again by the stores.
    if (pathname === '/api/loot-filters') {
      if (method === 'GET') {
        sendJson(res, 200, { filters: await store.listOwnLootFilters(user.id) });
        return;
      }
      if (method === 'POST') {
        enforceRate(req, 'filter-write', 30, 60_000);
        const body = parseOrThrow(createLootFilterSchema, await readJsonBody(req));
        assertFilterContent(body.content);
        sendJson(res, 201, { filter: await store.createLootFilter(user.id, body) });
        return;
      }
    }

    m = /^\/api\/loot-filters\/([0-9a-f-]{36})$/i.exec(pathname);
    if (m && method === 'DELETE') {
      const deleted = await store.deleteLootFilter(user.id, m[1]);
      if (!deleted) throw new HttpError(404, 'Filtro não encontrado');
      sendJson(res, 200, { deleted: true });
      return;
    }

    m = /^\/api\/loot-filters\/([0-9a-f-]{36})\/revisions$/i.exec(pathname);
    if (m && method === 'POST') {
      enforceRate(req, 'filter-write', 30, 60_000);
      const body = parseOrThrow(addLootFilterRevisionSchema, await readJsonBody(req));
      assertFilterContent(body.content);
      const filter = await store.addLootFilterRevision(user.id, m[1], body);
      if (!filter) throw new HttpError(404, 'Filtro não encontrado');
      sendJson(res, 201, { filter });
      return;
    }

    // Explicit publication to one clan (PUT) and removal (DELETE). Only the owner, only to a clan they belong to.
    m = /^\/api\/loot-filters\/([0-9a-f-]{36})\/publications\/([0-9a-f-]{36})$/i.exec(pathname);
    if (m && (method === 'PUT' || method === 'DELETE')) {
      const filterId = m[1];
      const clanId = m[2];
      if (method === 'PUT') {
        await requireClanMember(store, clanId, user.id);
        const body = parseOrThrow(publishLootFilterSchema, await readJsonBody(req));
        const filter = await store.publishLootFilter(
          user.id,
          filterId,
          clanId,
          body.revisionId ?? null,
          body.redistributionConfirmed,
        );
        if (!filter) throw new HttpError(404, 'Filtro ou revisão não encontrado');
        sendJson(res, 200, { filter });
        return;
      }
      // Unsharing is allowed even after leaving the clan (it is already gone then), so no membership check.
      const ok = await store.unpublishLootFilter(user.id, filterId, clanId);
      if (!ok) throw new HttpError(404, 'Publicação não encontrada');
      sendJson(res, 200, { unpublished: true });
      return;
    }

    // What a clan member sees in another member's profile: only what that member published in THIS clan.
    m = /^\/api\/clans\/([0-9a-f-]{36})\/members\/([0-9a-f-]{36})\/loot-filters$/i.exec(pathname);
    if (m && method === 'GET') {
      await requireClanMember(store, m[1], user.id);
      sendJson(res, 200, { filters: await store.listClanMemberLootFilters(m[1], m[2]) });
      return;
    }

    // Authenticated download: current membership of the reader AND an active publication by a current member.
    m = /^\/api\/clans\/([0-9a-f-]{36})\/loot-filters\/([0-9a-f-]{36})\/download$/i.exec(pathname);
    if (m && method === 'GET') {
      enforceRate(req, 'filter-download', 60, 60_000);
      await requireClanMember(store, m[1], user.id);
      const found = await store.getClanLootFilterDownload(m[1], m[2]);
      if (!found) throw new HttpError(404, 'Filtro não está mais compartilhado neste clã');
      sendJson(res, 200, found);
      return;
    }

    throw new HttpError(404, 'Rota não encontrada');
  } catch (err) {
    if (err instanceof HttpError || err instanceof LootFilterError) {
      sendJson(res, err.status, { error: err.message });
      return;
    }
    const msg = err instanceof Error ? err.message : 'Erro interno do servidor';
    const isClientErr =
      /não encontrado|inválido|revogado|expirado|limite|permissão|mesma pessoa|aguardando|quitado|ativo/i.test(
        msg,
      );
    sendJson(res, isClientErr ? 400 : 500, { error: msg });
  }
}
