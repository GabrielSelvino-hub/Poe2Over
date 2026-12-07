// Downloads from PoE2DB the inventory art of every equipment base and unique (weapons, armour, jewellery, flasks,
// charms) for the Equipment screen of the Clan profile: renderer/public/icons/gear/*.webp, and adds the names in English and
// Portuguese (lowercase) to renderer/public/data/base-icons.json. Usage: node scripts/import-poe2db-gear-icons.mjs
// Reads one class page per language and downloads each image once; what was already downloaded is not requested again.
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '..');
const outDir = path.join(root, 'renderer', 'public', 'icons', 'gear');
const mapFile = path.join(root, 'renderer', 'public', 'data', 'base-icons.json');
const UA =
  'Mozilla/5.0 (compatible; guia-do-exilado-import; +https://github.com/zahduk/guia-do-exilado)';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
fs.mkdirSync(outDir, { recursive: true });

const CLASSES = [
  'Helmets',
  'Body_Armours',
  'Gloves',
  'Boots',
  'Shields',
  'Bucklers',
  'Foci',
  'Quivers',
  'Amulets',
  'Rings',
  'Belts',
  'Life_Flasks',
  'Mana_Flasks',
  'Charms',
  'Claws',
  'Daggers',
  'Wands',
  'One_Hand_Swords',
  'One_Hand_Axes',
  'One_Hand_Maces',
  'Sceptres',
  'Spears',
  'Flails',
  'Bows',
  'Staves',
  'Two_Hand_Swords',
  'Two_Hand_Axes',
  'Two_Hand_Maces',
  'Quarterstaves',
  'Crossbows',
  'Traps',
  'Talismans',
];

const get = async (url) => {
  const res = await fetch(url, { headers: { 'User-Agent': UA } });
  if (!res.ok) throw new Error(`HTTP ${res.status} ${url}`);
  return res;
};
const decode = (s) =>
  s
    .replace(/&#0*39;|&apos;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .trim();

/** slug -> image URL (first image linked to the slug) and slug -> visible name (text link). */
function parse(html) {
  const img = new Map();
  const name = new Map();
  for (const m of html.matchAll(
    /href="([^"#?/]+)"><img[^>]*?src="(https:\/\/cdn\.poe2db\.tw\/image\/Art\/2DItems\/[^"]+\.webp)"/g,
  )) {
    if (!img.has(m[1])) img.set(m[1], m[2]);
  }
  for (const m of html.matchAll(/<a class="[^"]*"[^>]*href="([^"#?/]+)">([^<]{2,80})</g)) {
    if (!name.has(m[1])) name.set(m[1], decode(m[2]));
  }
  return { img, name };
}

const data = JSON.parse(fs.readFileSync(mapFile, 'utf8'));
const names = data.names ?? {};
let added = 0;
let downloaded = 0;
const failed = [];

for (const cls of CLASSES) {
  let en, pt;
  try {
    en = parse(await (await get(`https://poe2db.tw/us/${cls}`)).text());
    await sleep(800);
    pt = parse(await (await get(`https://poe2db.tw/pt/${cls}`)).text());
    await sleep(800);
  } catch (e) {
    console.log('FALHOU classe', cls, e.message);
    failed.push(cls);
    continue;
  }
  let n = 0;
  for (const [slug, url] of en.img) {
    const file = url.split('/Art/2DItems/')[1].replace(/\//g, '_');
    const dest = path.join(outDir, file);
    if (!fs.existsSync(dest)) {
      try {
        fs.writeFileSync(dest, Buffer.from(await (await get(url)).arrayBuffer()));
        downloaded++;
        await sleep(150);
      } catch (e) {
        failed.push(slug);
        continue;
      }
    }
    for (const nm of [en.name.get(slug) ?? slug.replace(/_/g, ' '), pt.name.get(slug)]) {
      const key = nm?.toLowerCase();
      if (key && !names[key]) {
        names[key] = 'icons/gear/' + file;
        added++;
      }
    }
    n++;
  }
  console.log(`${cls}: ${n} itens`);
}

data.names = names;
data.source = (data.source ? data.source + ' + ' : '') + 'poe2db.tw (gear)';
fs.writeFileSync(mapFile, JSON.stringify(data));
console.log(
  `${downloaded} imagens baixadas, ${added} nomes novos; falhas: ${failed.length ? failed.join(', ') : 'nenhuma'}`,
);
