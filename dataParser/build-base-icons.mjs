// Builds renderer/public/data/base-icons.json (item base name, lowercase → image) from the Craft data that is already in the
// app (renderer/public/data/craft/*.json, made by import-poe2db-craft.mjs). Used by the Loot Filter tab to show the base
// icons; nothing is downloaded here. Run again after `npm run craft:data`.
// Usage: npm run icons:bases
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '..');
const craftDir = path.join(root, 'renderer', 'public', 'data', 'craft');
const out = path.join(root, 'renderer', 'public', 'data', 'base-icons.json');

const names = {};
const walk = (node) => {
  if (Array.isArray(node)) return node.forEach(walk);
  if (!node || typeof node !== 'object') return;
  if (typeof node.name === 'string' && typeof node.img === 'string' && node.img.startsWith('icons/bases/')) {
    names[node.name.toLowerCase()] = node.img;
    return;
  }
  Object.values(node).forEach(walk);
};

for (const file of fs.readdirSync(craftDir).filter((f) => f.endsWith('.json'))) {
  walk(JSON.parse(fs.readFileSync(path.join(craftDir, file), 'utf8')));
}

// Only images that are really in the app.
const sorted = Object.fromEntries(
  Object.entries(names)
    .filter(([, img]) => fs.existsSync(path.join(root, 'renderer', 'public', img)))
    .sort(([a], [b]) => a.localeCompare(b)),
);
fs.writeFileSync(out, JSON.stringify({ generated: new Date().toISOString().slice(0, 10), names: sorted }) + '\n');
console.log(`base-icons.json: ${Object.keys(sorted).length} bases with a picture`);
