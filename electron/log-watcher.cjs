'use strict';
/**
 * LogWatcher — "tail" of the Path of Exile 2 Client.txt.
 *
 * Only reads the log file the game itself writes to disk (a practice
 * accepted by GGG). No interaction with the game process.
 *
 * Emitted events (through the callback):
 *   { type: 'area',  areaId, areaLevel, seed, time, initial }
 *   { type: 'level', character, className, level, time, initial }
 *   { type: 'login', time, initial }
 *   { type: 'status', file, ok, error }
 */
const fs = require('node:fs');

const BACKSCAN_BYTES = 3 * 1024 * 1024;
const POLL_MS = 500;

const RE_AREA = /Generating level (\d+) area "([^"]+)"(?: with seed (\d+))?/;
const RE_LEVEL = /\] : (.+?) \(([^)]+)\) is now level (\d+)/;
// "Connected to xxx.login.pathofexile2.com" (login/character selection) or log opening (game started).
// "] : Name has been slain." / "has committed suicide." (character death)
const RE_DEATH = /] : (.+?) (?:has been slain|has committed suicide).?$/;
const RE_LOGIN = /connected to [^ ]*\.login\.|\*{5} LOG FILE OPENING/i;
const RE_TIME = /^(\d{4}\/\d{2}\/\d{2} \d{2}:\d{2}:\d{2})/;
// Official server responses to /played and /deaths in Client.txt (EN and PT-BR).
const RE_PLAYED_EN = /\] : You have played for (?:(\d+)\s+days?,?\s*)?(?:(\d+)\s+hours?,?\s*)?(?:(\d+)\s+minutes?,?\s*)?(?:and\s+)?(\d+)\s+seconds?\.?/i;
const RE_PLAYED_PT = /\] : Voc[êe] jogou por (?:(\d+)\s+dias?,?\s*)?(?:(\d+)\s+horas?,?\s*)?(?:(\d+)\s+minutos?,?\s*)?(?:e\s+)?(\d+)\s+segundos?\.?/i;
const RE_DEATHS_TOTAL = /\] : (?:You have died (\d+) times?|Voc[êe] morreu (\d+) vez(?:es)?)\.?/i;
// Passive guild tag detection from guild chat lines: "&<TAG> CharacterName: ..." (never reads or stores chat text).
const RE_GUILD_TAG = /\] &<([^>\r\n]{1,12})>\s+([^:\r\n]{1,40}):/;

// Bugged area IDs in PoE2 (same fix used by Exile-UI).
const BUGGED_IDS = { c_g2_9_2_: 'c_g2_9_2', c_g3_16_: 'c_g3_16' };

function parsePlayedMatch(m) {
  const days = Number(m[1] || 0);
  const hours = Number(m[2] || 0);
  const mins = Number(m[3] || 0);
  const secs = Number(m[4] || 0);
  return days * 86400 + hours * 3600 + mins * 60 + secs;
}

function parseLine(line) {
  const time = (RE_TIME.exec(line) || [])[1] || null;
  let m = RE_AREA.exec(line);
  if (m) {
    let areaId = m[2].toLowerCase();
    if (BUGGED_IDS[areaId]) areaId = BUGGED_IDS[areaId];
    // Some areas show up with a "c_" prefix in the log; the data uses the ID without it.
    areaId = areaId.replace(/^c_(?=(g|p)\d)/, '');
    return { type: 'area', areaId, areaLevel: Number(m[1]), seed: m[3] || null, time };
  }
  m = RE_LEVEL.exec(line);
  if (m) return { type: 'level', character: m[1].trim(), className: m[2].trim(), level: Number(m[3]), time };
  m = RE_DEATH.exec(line);
  if (m) return { type: 'death', character: m[1].trim(), time };
  m = RE_PLAYED_EN.exec(line) || RE_PLAYED_PT.exec(line);
  if (m) return { type: 'played', seconds: parsePlayedMatch(m), time };
  m = RE_DEATHS_TOTAL.exec(line);
  if (m) return { type: 'deathsTotal', total: Number(m[1] || m[2] || 0), time };
  m = RE_GUILD_TAG.exec(line);
  if (m) return { type: 'guild', tag: m[1].trim(), character: m[2].trim(), time };
  if (RE_LOGIN.test(line)) return { type: 'login', time };
  return null;
}

class LogWatcher {
  /** @param {(ev: object) => void} emit */
  constructor(emit) {
    this.emit = emit;
    this.file = null;
    this.offset = 0;
    this.partial = '';
    this.timer = null;
    this.reading = false;
    this.character = '';
  }

  setCharacter(name) {
    this.character = (name || '').trim().toLowerCase();
  }

  start(file) {
    this.stop();
    this.file = file;
    this.partial = '';
    if (!file) {
      this.emit({ type: 'status', file: null, ok: false, error: 'not-found' });
      return;
    }
    try {
      this.recover();
    } catch (err) {
      // Not readable yet (drive not ready, log not created): the history is recovered on the first successful poll.
      this.offset = null;
      this.emit({ type: 'status', file, ok: false, error: err.code || err.message });
    }
    this.timer = setInterval(() => this.poll(), POLL_MS);
  }

  /** Recovers the current state from the history and starts following the file from its end. */
  recover() {
    const { size } = fs.statSync(this.file);
    this.backscan(size);
    this.offset = size;
    this.emit({ type: 'status', file: this.file, ok: true });
  }

  stop() {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
  }

  /** Reads the end of the file to recover the current area and level. */
  backscan(size) {
    const start = Math.max(0, size - BACKSCAN_BYTES);
    const len = size - start;
    if (len <= 0) return;
    const fd = fs.openSync(this.file, 'r');
    try {
      const buf = Buffer.alloc(len);
      fs.readSync(fd, buf, 0, len, start);
      const lines = buf.toString('utf8').split(/\r?\n/);
      let lastArea = null;
      let lastLevel = null;
      let lastPlayed = null;
      let lastDeathsTotal = null;
      let lastGuild = null;
      let loginAfterArea = false;
      for (const line of lines) {
        const ev = parseLine(line);
        if (!ev) continue;
        if (ev.type === 'area') {
          lastArea = ev;
          loginAfterArea = false;
        } else if (ev.type === 'login') loginAfterArea = true;
        else if (ev.type === 'level' && (!this.character || ev.character.toLowerCase() === this.character)) lastLevel = ev;
        else if (ev.type === 'played') lastPlayed = ev;
        else if (ev.type === 'deathsTotal') lastDeathsTotal = ev;
        else if (ev.type === 'guild') lastGuild = ev;
      }
      if (lastLevel) this.emit({ ...lastLevel, initial: true });
      if (lastPlayed) this.emit({ ...lastPlayed, initial: true });
      if (lastDeathsTotal) this.emit({ ...lastDeathsTotal, initial: true });
      if (lastGuild) this.emit({ ...lastGuild, initial: true });
      if (lastArea) this.emit({ ...lastArea, initial: true });
      // Last event was a login with no area after it: the player is on the login/character selection screen.
      if (loginAfterArea) this.emit({ type: 'login', time: null, initial: true });
    } finally {
      fs.closeSync(fd);
    }
  }

  poll() {
    if (this.reading || !this.file) return;
    this.reading = true;
    try {
      let st;
      try {
        st = fs.statSync(this.file);
      } catch {
        return; // file disappeared for a moment (the game is recreating the log)
      }
      if (this.offset === null) return this.recover(); // old lines are history, never live events
      if (st.size < this.offset) {
        // File was recreated/truncated (e.g. LatestClient.txt in a new session).
        this.offset = 0;
        this.partial = '';
      }
      if (st.size === this.offset) return;
      const len = st.size - this.offset;
      const fd = fs.openSync(this.file, 'r');
      const buf = Buffer.alloc(len);
      try {
        fs.readSync(fd, buf, 0, len, this.offset);
      } finally {
        fs.closeSync(fd);
      }
      this.offset = st.size;
      const text = this.partial + buf.toString('utf8');
      const lines = text.split(/\r?\n/);
      this.partial = lines.pop() || '';
      for (const line of lines) {
        const ev = parseLine(line);
        if (!ev) continue;
        if ((ev.type === 'level' || ev.type === 'death') && this.character && ev.character.toLowerCase() !== this.character) continue;
        this.emit({ ...ev, initial: false });
      }
    } catch (err) {
      this.emit({ type: 'status', file: this.file, ok: false, error: err.code || err.message });
    } finally {
      this.reading = false;
    }
  }
}

module.exports = { LogWatcher, parseLine };
