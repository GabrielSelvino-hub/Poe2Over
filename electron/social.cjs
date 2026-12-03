'use strict';
/**
 * Social API client (Olho O Poe Aee! — Vercel + Neon backend).
 *
 * Security model:
 *  - Runs strictly in the Electron main process (renderer CSP keeps connect-src 'self').
 *  - Only connects to the configured HTTPS API URL (or 127.0.0.1 / localhost in local dev).
 *  - Never touches Neon DATABASE_URL directly; authenticates with a per-user Bearer token
 *    encrypted at rest with Electron safeStorage (Windows DPAPI) when available.
 */
const { app, net, safeStorage } = require('electron');
const fs = require('node:fs');
const path = require('node:path');

const TIMEOUT_MS = 12_000;
/** This version always uses the project API on Vercel (Neon database): the address cannot be changed. */
const API_URL = 'https://poe2over-backend.vercel.app';

function isAllowedApiUrl(raw) {
  try {
    const u = new URL(String(raw || '').trim());
    if (u.protocol === 'https:') return true;
    if (u.protocol === 'http:' && (u.hostname === '127.0.0.1' || u.hostname === 'localhost')) return true;
    return false;
  } catch {
    return false;
  }
}

class SocialClient {
  constructor(log = () => {}) {
    this.log = log;
    this.sessionFile = path.join(app.getPath('userData'), 'social-session.json');
    this.session = this.loadSession();
  }

  loadSession() {
    try {
      if (!fs.existsSync(this.sessionFile)) return null;
      const raw = JSON.parse(fs.readFileSync(this.sessionFile, 'utf8'));
      let token = '';
      if (raw.encToken && safeStorage.isEncryptionAvailable()) {
        token = safeStorage.decryptString(Buffer.from(raw.encToken, 'base64'));
      } else if (typeof raw.token === 'string') {
        token = raw.token;
      }
      if (!token) return null;
      return { token, user: raw.user || null };
    } catch {
      return null;
    }
  }

  saveSession(token, user) {
    this.session = token ? { token, user: user || null } : null;
    try {
      if (!this.session) {
        if (fs.existsSync(this.sessionFile)) fs.rmSync(this.sessionFile, { force: true });
        return true;
      }
      fs.mkdirSync(path.dirname(this.sessionFile), { recursive: true });
      const payload = { user: this.session.user };
      if (safeStorage.isEncryptionAvailable()) {
        payload.encToken = safeStorage.encryptString(this.session.token).toString('base64');
      } else {
        payload.token = this.session.token;
      }
      const tmp = this.sessionFile + '.tmp';
      fs.writeFileSync(tmp, JSON.stringify(payload, null, 2), 'utf8');
      fs.renameSync(tmp, this.sessionFile);
      return true;
    } catch (err) {
      this.log('social: erro ao salvar sessão', String(err?.message || err));
      return false;
    }
  }

  getPublicSession() {
    if (!this.session) return { authenticated: false, user: null };
    return { authenticated: true, user: this.session.user };
  }

  async request({ method = 'GET', pathname = '/api/health', body, skipAuth = false }) {
    const cleanBase = API_URL.replace(/\/+$/, '');
    if (!isAllowedApiUrl(cleanBase)) {
      return { ok: false, status: 0, error: 'URL da API inválida. Use https:// (ou http://127.0.0.1 em dev).' };
    }
    const cleanPath = String(pathname || '/').startsWith('/') ? pathname : '/' + pathname;
    const target = cleanBase + cleanPath;
    const headers = {
      Accept: 'application/json',
      'User-Agent': `OlhoOPoeAee/${app.getVersion()}`,
    };
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    if (!skipAuth && this.session?.token) headers.Authorization = `Bearer ${this.session.token}`;

    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), TIMEOUT_MS);
    try {
      const res = await net.fetch(target, {
        method: String(method || 'GET').toUpperCase(),
        headers,
        body: body !== undefined ? JSON.stringify(body) : undefined,
        signal: ctl.signal,
      });
      const text = await res.text();
      let json = null;
      try {
        json = text ? JSON.parse(text) : null;
      } catch {
        /* non-json error response */
      }
      if (!res.ok) {
        const msg = json?.error || `Erro do servidor (HTTP ${res.status})`;
        return { ok: false, status: res.status, error: msg };
      }
      return { ok: true, status: res.status, data: json };
    } catch (err) {
      const msg = err?.name === 'AbortError' ? 'Tempo limite excedido ao conectar na API.' : 'Não foi possível conectar na API do Clã.';
      return { ok: false, status: 0, error: msg };
    } finally {
      clearTimeout(timer);
    }
  }
}

module.exports = { SocialClient, isAllowedApiUrl };
