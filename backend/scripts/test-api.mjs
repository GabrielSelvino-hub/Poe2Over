import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import http from 'node:http';
import { LocalSocialStore } from '../lib/local-store.ts';
import { handleApiRequest } from '../lib/router.ts';

const store = new LocalSocialStore(null); // in-memory for clean tests
const server = http.createServer((req, res) => void handleApiRequest(req, res, store));

await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const { port } = server.address();
const base = `http://127.0.0.1:${port}`;

async function api(method, pathname, { token, body } = {}) {
  const res = await fetch(base + pathname, {
    method,
    headers: {
      ...(body ? { 'Content-Type': 'application/json' } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let data = null;
  try {
    data = JSON.parse(text);
  } catch {
    data = text;
  }
  return { status: res.status, data };
}

try {
  // 1. Health
  const h = await api('GET', '/api/health');
  assert.equal(h.status, 200);
  assert.equal(h.data.ok, true);

  // 2. Register 2 friends & check 4-char share codes
  const u1 = await api('POST', '/api/auth/register', { body: { displayName: 'Gabriel', poeAccount: 'Gabriel#1234' } });
  const u2 = await api('POST', '/api/auth/register', { body: { displayName: 'Lucas', poeAccount: 'Lucas#5678' } });
  assert.equal(u1.status, 201);
  assert.equal(u2.status, 201);
  assert.match(u1.data.user.shareCode, /^[A-Z0-9]{4}$/);
  assert.match(u2.data.user.shareCode, /^[A-Z0-9]{4}$/);
  assert.notEqual(u1.data.user.shareCode, u2.data.user.shareCode);

  const t1 = u1.data.token;
  assert.equal(u1.data.user.dev, false);
  await api('PATCH', '/api/profile', { token: t1, body: { dev: true } });
  const regularProfile = await api('GET', '/api/profile', { token: t1 });
  assert.equal(regularProfile.status, 200);
  assert.equal(regularProfile.data.user.dev, false);
  const t2 = u2.data.token;

  // 3. Create clan with 4-char invite code & optional GGG guild tag
  const cl = await api('POST', '/api/clans', {
    token: t1,
    body: { name: 'Exilados BR', tag: 'EXBR', gggGuildName: 'Exilados BR', gggGuildTag: 'EXBR' },
  });
  assert.equal(cl.status, 201);
  assert.match(cl.data.invite.code, /^[A-Z0-9]{4}$/);
  const clanId = cl.data.clan.id;
  const inviteCode = cl.data.invite.code;

  // 4. Deep-link redirect page /open/:code
  const openPage = await api('GET', `/open/${inviteCode}`);
  assert.equal(openPage.status, 200);
  assert.ok(String(openPage.data).includes(`olhoopoeaee://open/${inviteCode}`));

  // 5. Friend joins via 4-char code
  const joined = await api('POST', '/api/clans/join', { token: t2, body: { code: inviteCode.toLowerCase() } });
  assert.equal(joined.status, 200);
  assert.equal(joined.data.clan.id, clanId);

  // 6. Sync stats, gear, sessions, map runs & gold for both friends
  const now = new Date().toISOString();
  const s1 = await api('POST', '/api/sync', {
    token: t1,
    body: {
      character: {
        name: 'GabiDeadeye',
        className: 'Deadeye',
        level: 92,
        league: 'Dawn of the Hunt',
        playedSecsTotal: 72000,
        deathsTotal: 8,
        currentGold: 450000,
        maxGold: 820000,
        weaponDps: 615.5,
      },
      gear: {
        slots: {
          mainHand: {
            slot: 'mainHand',
            name: 'Storm Wing',
            base: 'Dualstring Bow',
            itemClass: 'Bows',
            rarity: 'Rare',
            itemLevel: 82,
            mods: [{ kind: 'prefix', tier: 1, text: '175% increased Physical Damage' }],
            dps: { total: 615.5, physical: 490, elemental: 125.5, chaos: 0, aps: 1.55, crit: 7.5 },
          },
        },
        summary: { weaponDps: 615.5, avgItemLevel: 82, uniqueCount: 0, rareCount: 1, totalSlotsFilled: 1 },
        capturedAt: now,
      },
      sessions: [{ id: crypto.randomUUID(), league: 'Dawn of the Hunt', startedAt: now, endedAt: now, activeSecs: 5400, mapsCount: 12, deathsCount: 1, goldPeak: 820000 }],
      mapRuns: [
        { id: crypto.randomUUID(), league: 'Dawn of the Hunt', mapId: 'augury', areaLevel: 79, durationSecs: 210, deaths: 0, startedAt: now },
        { id: crypto.randomUUID(), league: 'Dawn of the Hunt', mapId: 'crypt', areaLevel: 80, durationSecs: 185, deaths: 1, startedAt: now },
      ],
    },
  });
  assert.equal(s1.status, 200);

  const s2 = await api('POST', '/api/sync', {
    token: t2,
    body: {
      character: {
        name: 'LucasBonk',
        className: 'Titan',
        level: 89,
        league: 'Dawn of the Hunt',
        playedSecsTotal: 54000,
        deathsTotal: 25,
        currentGold: 950000,
        maxGold: 1200000,
        weaponDps: 520,
      },
      sessions: [{ id: crypto.randomUUID(), league: 'Dawn of the Hunt', startedAt: now, endedAt: now, activeSecs: 7200, mapsCount: 8, deathsCount: 4, goldPeak: 1200000 }],
      mapRuns: [{ id: crypto.randomUUID(), league: 'Dawn of the Hunt', mapId: 'augury', areaLevel: 78, durationSecs: 260, deaths: 2, startedAt: now }],
    },
  });
  assert.equal(s2.status, 200);

  // 7. Guild Stash: deposit, reserve, take with auto-loan, wishlist & currencies
  const dep = await api('POST', `/api/clans/${clanId}/stash`, {
    token: t1,
    body: {
      league: 'Dawn of the Hunt',
      tabName: 'Aba 2 - Leveling',
      rule: 'loan',
      note: 'Devolver quando pegar Lv 70',
      item: {
        slot: 'mainHand',
        name: 'Widowhail',
        base: 'Crude Bow',
        itemClass: 'Bows',
        rarity: 'Unique',
        levelReq: 1,
        mods: [{ kind: 'unique', text: '245% increased bonuses gained from Equipped Quiver' }],
      },
    },
  });
  assert.equal(dep.status, 201);
  const stashItemId = dep.data.item.id;

  const resv = await api('PATCH', `/api/clans/${clanId}/stash/${stashItemId}`, { token: t2, body: { type: 'reserve', hours: 2 } });
  assert.equal(resv.status, 200);
  assert.equal(resv.data.item.status, 'reserved');

  const take = await api('PATCH', `/api/clans/${clanId}/stash/${stashItemId}`, { token: t2, body: { type: 'take', createLoan: true } });
  assert.equal(take.status, 200);
  assert.equal(take.data.item.status, 'taken');
  assert.ok(take.data.createdLoanId);

  const wish = await api('POST', `/api/clans/${clanId}/wishlist`, {
    token: t2,
    body: { league: 'Dawn of the Hunt', title: 'Botas 30% MS + Res Fogo', category: 'boots' },
  });
  assert.equal(wish.status, 201);

  const cur = await api('POST', `/api/clans/${clanId}/currencies`, {
    token: t1,
    body: { league: 'Dawn of the Hunt', currencyId: 'divine', delta: 5, note: 'Drop em grupo' },
  });
  assert.equal(cur.status, 200);
  assert.equal(cur.data.entry.quantity, 5);

  // 8. Loans: create currency loan, confirm by borrower, partial payment, full payoff
  const loanRes = await api('POST', `/api/clans/${clanId}/loans`, {
    token: t1,
    body: {
      league: 'Dawn of the Hunt',
      lenderId: u1.data.user.id,
      borrowerId: u2.data.user.id,
      kind: 'currency',
      currencyId: 'divine',
      amountTotal: 5,
      refRateDiv: 1,
      note: 'Pra fechar o arco',
    },
  });
  assert.equal(loanRes.status, 201);
  const loanId = loanRes.data.loan.id;
  assert.equal(loanRes.data.loan.status, 'pending_confirm');

  const confirm = await api('PATCH', `/api/clans/${clanId}/loans/${loanId}`, { token: t2, body: { action: 'confirm' } });
  assert.equal(confirm.status, 200);
  assert.equal(confirm.data.loan.status, 'active');

  const pay1 = await api('POST', `/api/clans/${clanId}/loans/${loanId}/payments`, { token: t2, body: { amount: 2, note: '1a parcela' } });
  assert.equal(pay1.status, 200);
  assert.equal(pay1.data.loan.amountPaid, 2);
  assert.equal(pay1.data.loan.status, 'active');

  const pay2 = await api('POST', `/api/clans/${clanId}/loans/${loanId}/payments`, { token: t2, body: { amount: 3, note: 'Quitado' } });
  assert.equal(pay2.status, 200);
  assert.equal(pay2.data.loan.status, 'paid');

  // 9. Compare & Ranking
  const cmp = await api('GET', `/api/clans/${clanId}/compare?league=${encodeURIComponent('Dawn of the Hunt')}`, { token: t1 });
  assert.equal(cmp.status, 200);
  assert.equal(cmp.data.members.length, 2);

  const rkGold = await api('GET', `/api/clans/${clanId}/ranking?metric=max_gold&league=${encodeURIComponent('Dawn of the Hunt')}`, { token: t1 });
  assert.equal(rkGold.status, 200);
  assert.equal(rkGold.data.entries[0].displayName, 'Lucas');

  const rkMaps = await api('GET', `/api/clans/${clanId}/ranking?metric=maps_done&league=${encodeURIComponent('Dawn of the Hunt')}`, { token: t1 });
  assert.equal(rkMaps.data.entries[0].displayName, 'Gabriel');

  const rkComp = await api('GET', `/api/clans/${clanId}/ranking?metric=composite&w_maps_done=50&w_max_gold=50`, { token: t1 });
  assert.equal(rkComp.status, 200);
  assert.equal(rkComp.data.entries.length, 2);

  // 10. Share code inspection (4 chars)
  const sh = await api('GET', `/api/share/${u1.data.user.shareCode}`);
  assert.equal(sh.status, 200);
  assert.equal(sh.data.kind, 'profile');
  assert.equal(sh.data.profile.gear.slots.mainHand.name, 'Storm Wing');

  // 11. Recovery code
  const rec = await api('POST', '/api/auth/recover', { body: { recoveryCode: u1.data.recoveryCode } });
  assert.equal(rec.status, 200);
  assert.ok(rec.data.token && rec.data.token !== t1);

  console.log('ALL 11 BACKEND INTEGRATION TESTS PASSED!');
} finally {
  server.close();
}
