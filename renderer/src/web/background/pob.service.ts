import { Injectable, OnDestroy, computed, inject, signal } from '@angular/core';
import {
  bridge,
  type AnointRecipe,
  type Pob2GemInfo,
  type Pob2Tree,
  type PobBuildData,
  type PobDiscoveryData,
  type PobEvaluateData,
  type PobLoadBuildData,
  type PobPresetsData,
  type PobReply,
  type PobValidationData,
  type PobWorkerStatus,
} from './bridge';
import { ConfigService } from './config.service';
import { I18n } from '../i18n/i18n';
import type { PobBuildProfile, PobContext } from './models';

/**
 * Manages integration with Path of Building 2 (local engine process):
 * PoB2 directory discovery, build profiles separate from Map profiles,
 * XML/Base64/pobb.in import, and preset switching (Item Set, Tree Set, Map/Boss).
 */
@Injectable({ providedIn: 'root' })
export class PobService implements OnDestroy {
  private cfg = inject(ConfigService);
  private i18n = inject(I18n);
  private unsubStatus: (() => void) | null = null;

  readonly workerStatus = signal<PobWorkerStatus>({
    state: 'idle',
    running: false,
    pid: null,
    pobPath: '',
    buildPath: '',
    lastError: '',
  });
  readonly discovery = signal<PobDiscoveryData | null>(null);
  readonly validation = signal<PobValidationData | null>(null);
  readonly loadedBuild = signal<PobLoadBuildData | null>(null);
  readonly presets = signal<PobPresetsData | null>(null);
  readonly busy = signal(false);
  readonly error = signal('');
  readonly errorCode = signal('');
  /** Technical text of the last error (for the tooltip and bug reports); the screen shows a plain message. */
  readonly errorDetail = signal('');

  readonly pobConfig = computed(() => this.cfg.config().pob);
  readonly profiles = computed(() => this.pobConfig().profiles ?? []);
  readonly activeProfile = computed<PobBuildProfile | null>(() => {
    const list = this.profiles();
    if (!list.length) return null;
    const id = this.pobConfig().activeProfileId;
    return list.find((p) => p.id === id && p.xmlPath) ?? list.find((p) => p.xmlPath) ?? list[0] ?? null;
  });
  readonly ready = computed(
    () => !!this.pobConfig().pobPath && !!this.activeProfile()?.xmlPath && this.validation()?.valid !== false,
  );

  constructor() {
    if (bridge.isElectron) {
      this.unsubStatus = bridge.pob.onStatus((st) => this.workerStatus.set(st));
      void bridge.pob.status().then((st) => this.workerStatus.set(st));
    }
  }

  ngOnDestroy(): void {
    this.unsubStatus?.();
  }

  clearError(): void {
    this.error.set('');
    this.errorCode.set('');
    this.errorDetail.set('');
  }

  /** Item sent by "Find upgrade" on the item card; the upgrade search picks it up and clears it. */
  readonly pendingTradeItem = signal<{ raw: string; at: number } | null>(null);

  requestTradeUpgradeFromItem(raw: string, at = Date.now()): void {
    this.pendingTradeItem.set({ raw: String(raw || ''), at });
  }

  clearPendingTradeItem(): void {
    this.pendingTradeItem.set(null);
  }

  /** Shows a plain message for the error (never the engine's technical text); `kind` picks the fallback. */
  private setErr(res: { error?: string; code?: string }, kind: 'import' | 'item' | 'build' = 'build'): void {
    const code = String(res.code || '');
    const key = ERROR_KEYS[code] ?? (kind === 'import' ? 'pob.err.import' : kind === 'item' ? 'pob.err.item' : 'pob.err.generic');
    // Messages the main process already writes for the player (e.g. an invalid search link) are kept as they are.
    this.error.set(code === 'INVALID_URL' && res.error ? res.error : this.i18n.t(key));
    this.errorCode.set(code);
    this.errorDetail.set(String(res.error || ''));
  }

  async discover(autoSelect = true): Promise<PobDiscoveryData | null> {
    if (!bridge.isElectron) return null;
    this.busy.set(true);
    this.clearError();
    try {
      const res = await bridge.pob.discover(this.pobConfig().pobPath);
      if (!res.ok) {
        this.setErr(res);
        return null;
      }
      this.discovery.set(res.data);
      if (autoSelect && !this.pobConfig().pobPath && res.data.selected) {
        this.cfg.patch('pob', { pobPath: res.data.selected.path });
        this.validation.set({
          valid: true,
          path: res.data.selected.path,
          version: res.data.selected.version,
          layout: res.data.selected.layout,
          status: res.data.selected.identity_status,
        });
      }
      return res.data;
    } finally {
      this.busy.set(false);
    }
  }

  async validatePath(pobPath?: string): Promise<PobValidationData | null> {
    if (!bridge.isElectron) return null;
    const target = (pobPath ?? this.pobConfig().pobPath ?? '').trim();
    if (!target) {
      this.validation.set(null);
      return null;
    }
    this.busy.set(true);
    this.clearError();
    try {
      const res = await bridge.pob.validate(target);
      if (!res.ok) {
        this.setErr(res);
        return null;
      }
      this.validation.set(res.data);
      if (!res.data.valid) {
        // Plain message on screen; the engine's technical text (missing files) stays in the tooltip.
        this.error.set(this.i18n.t('pob.err.path'));
        this.errorCode.set(res.data.code || 'POB_PATH_INVALID');
        this.errorDetail.set(res.data.message || '');
      }
      return res.data;
    } finally {
      this.busy.set(false);
    }
  }

  async pickPobFolder(): Promise<boolean> {
    if (!bridge.isElectron) return false;
    const picked = await bridge.pob.pickFolder();
    if (!picked) return false;
    return this.setPobPath(picked);
  }

  async setPobPath(pobPath: string): Promise<boolean> {
    const clean = pobPath.trim();
    if (!clean) return false;
    const val = await this.validatePath(clean);
    if (!val?.valid) return false;
    this.cfg.patch('pob', { pobPath: val.path || clean });
    if (this.activeProfile()) {
      await this.loadActiveProfile();
    }
    return true;
  }

  async addProfileFromXml(): Promise<PobBuildProfile | null> {
    if (!bridge.isElectron) return null;
    this.clearError();
    const xmlPath = await bridge.pob.pickXml();
    if (!xmlPath) return null;
    const base = xmlPath.split(/[\\/]/).pop() || 'Build PoB2';
    const name = base.replace(/\.xml$/i, '').slice(0, 50) || 'Build PoB2';
    const profile: PobBuildProfile = {
      id: `pob-${Date.now()}`,
      name,
      sourceKind: 'xml',
      xmlPath,
      context: 'MAP',
      updatedAt: Date.now(),
    };
    this.cfg.update((c) => ({
      ...c,
      pob: {
        ...c.pob,
        // The first build turns the comparison on; the player can still turn it off in Settings.
        enabled: c.pob.profiles?.length ? c.pob.enabled : true,
        activeProfileId: profile.id,
        profiles: [...(c.pob.profiles ?? []), profile],
      },
    }));
    await this.loadActiveProfile();
    return profile;
  }

  /** "Pathfinder · Nv. 98": ascendancy (or class) and level, with the level word in the app language. */
  private defaultName(meta?: { className?: string; ascendClassName?: string; level?: string }): string {
    const asc = meta?.ascendClassName && meta.ascendClassName.toLowerCase() !== 'none' ? meta.ascendClassName : meta?.className;
    return [asc, meta?.level ? `${this.i18n.t('level.char')} ${meta.level}` : ''].filter(Boolean).join(' · ');
  }

  async addProfileFromCode(input: string, customName = ''): Promise<PobBuildProfile | null> {
    if (!bridge.isElectron) return null;
    const clean = input.trim();
    if (!clean) return null;
    this.busy.set(true);
    this.clearError();
    const id = `pob-${Date.now()}`;
    try {
      const res = await bridge.pob.importCode(clean, id);
      if (!res.ok) {
        this.setErr(res, 'import');
        return null;
      }
      const name = (customName.trim() || this.defaultName(res.data.meta) || 'Build PoB2').slice(0, 50);
      const profile: PobBuildProfile = {
        id,
        name,
        sourceKind: res.data.source_kind,
        xmlPath: res.data.xml_path,
        sourceRef: res.data.source_kind === 'pobbin' ? clean : undefined,
        context: 'MAP',
        meta: res.data.meta,
        updatedAt: Date.now(),
      };
      this.cfg.update((c) => ({
        ...c,
        pob: {
          ...c.pob,
          enabled: c.pob.profiles?.length ? c.pob.enabled : true,
          activeProfileId: profile.id,
          profiles: [...(c.pob.profiles ?? []), profile],
        },
      }));
    } finally {
      this.busy.set(false);
    }
    await this.loadActiveProfile();
    return this.activeProfile();
  }

  async selectProfile(id: string): Promise<void> {
    if (this.pobConfig().activeProfileId === id) return;
    this.cfg.patch('pob', { activeProfileId: id });
    await this.loadActiveProfile();
  }

  renameProfile(id: string, name: string): void {
    const clean = name.trim().slice(0, 50);
    if (!clean) return;
    this.cfg.update((c) => ({
      ...c,
      pob: {
        ...c.pob,
        profiles: (c.pob.profiles ?? []).map((p) => (p.id === id ? { ...p, name: clean, updatedAt: Date.now() } : p)),
      },
    }));
  }

  async deleteProfile(id: string): Promise<void> {
    const current = this.profiles();
    const target = current.find((p) => p.id === id);
    if (!target) return;
    if (target.sourceKind !== 'xml' && target.xmlPath && bridge.isElectron) {
      await bridge.pob.deleteXml(target.xmlPath);
    }
    const remaining = current.filter((p) => p.id !== id);
    const nextActive = this.pobConfig().activeProfileId === id ? remaining[0]?.id ?? '' : this.pobConfig().activeProfileId;
    this.cfg.patch('pob', { activeProfileId: nextActive, profiles: remaining });
    if (nextActive) {
      await this.loadActiveProfile();
    } else {
      this.loadedBuild.set(null);
      this.presets.set(null);
    }
  }

  async loadActiveProfile(): Promise<boolean> {
    if (!bridge.isElectron) return false;
    const prof = this.activeProfile();
    if (!prof || !prof.xmlPath) {
      this.loadedBuild.set(null);
      this.presets.set(null);
      return false;
    }
    this.busy.set(true);
    this.clearError();
    try {
      const res = await bridge.pob.loadBuild({
        pobPath: this.pobConfig().pobPath || undefined,
        buildPath: prof.xmlPath,
        context: prof.context || 'MAP',
        itemSet: prof.itemSetId || '',
        treeSet: prof.treeSetId || '',
        loadout: prof.loadoutId || '',
      });
      if (!res.ok) {
        this.setErr(res);
        return false;
      }
      this.loadedBuild.set(res.data);
      this.presets.set(res.data.presets);
      return true;
    } finally {
      this.busy.set(false);
    }
  }

  async updatePreset(patch: {
    context?: PobContext;
    itemSetId?: string;
    treeSetId?: string;
    loadoutId?: string;
  }): Promise<boolean> {
    const prof = this.activeProfile();
    if (!prof) return false;
    this.cfg.update((c) => ({
      ...c,
      pob: {
        ...c.pob,
        profiles: (c.pob.profiles ?? []).map((p) =>
          p.id === prof.id ? { ...p, ...patch, updatedAt: Date.now() } : p,
        ),
      },
    }));
    if (!bridge.isElectron) return true;
    this.busy.set(true);
    this.clearError();
    try {
      if (!this.loadedBuild()) {
        return await this.loadActiveProfile();
      }
      const res = await bridge.pob.setPreset({
        context: patch.context,
        itemSet: patch.itemSetId,
        treeSet: patch.treeSetId,
        loadout: patch.loadoutId,
      });
      if (!res.ok) {
        if (res.code === 'NO_BUILD_LOADED') {
          return await this.loadActiveProfile();
        }
        this.setErr(res);
        return false;
      }
      this.loadedBuild.set(res.data);
      this.presets.set(res.data.presets);
      return true;
    } finally {
      this.busy.set(false);
    }
  }

  async evaluateText(itemRaw: string): Promise<PobReply<PobEvaluateData>> {
    const prof = this.activeProfile();
    if (!prof || !prof.xmlPath) {
      return { ok: false, error: 'No PoB2 build profile selected.', code: 'NO_BUILD_LOADED' };
    }
    this.busy.set(true);
    this.clearError();
    try {
      const res = await bridge.pob.evaluate({
        itemRaw,
        buildPath: prof.xmlPath,
        pobPath: this.pobConfig().pobPath || undefined,
        context: prof.context || 'MAP',
        itemSet: prof.itemSetId || '',
        treeSet: prof.treeSetId || '',
        loadout: prof.loadoutId || '',
      });
      if (!res.ok) this.setErr(res, 'item');
      return res;
    } finally {
      this.busy.set(false);
    }
  }

  /*
   * Shared data for the gems, passive tree and anoints features. These calls do not touch the Upgrader's busy/error
   * signals: each feature shows its own message (pob2MissingText() when PoB2 is not installed).
   */

  /** Gem setups and passive trees of a saved build (missing id = active build). */
  buildData(profileId?: string): Promise<PobReply<PobBuildData>> {
    return bridge.pob.buildData(profileId);
  }

  /** Passive tree of the player's PoB2 (missing version = newest). */
  pob2Tree(version?: string): Promise<PobReply<Pob2Tree>> {
    return bridge.pob2.tree(version);
  }

  /** Anoint recipes from the player's PoB2 (newest tree). */
  anointRecipes(): Promise<PobReply<{ version: string; recipes: AnointRecipe[] }>> {
    return bridge.pob2.anoints();
  }

  /** Gems from the player's PoB2, by English name. */
  gemsInfo(): Promise<PobReply<Record<string, Pob2GemInfo>>> {
    return bridge.pob2.gems();
  }

  /** Friendly message for a failed shared-data call (PoB2 missing, no build, unreadable file). */
  pob2ErrorText(res: { code?: string }): string {
    const key = { POB2_MISSING: 'pob2.missing', NO_BUILD: 'pob2.noBuild', APP_ONLY: 'pob2.appOnly' }[String(res.code || '')] ?? 'pob2.readFailed';
    return this.i18n.t(key);
  }
}

/** Error code of the PoB2 engine → plain message shown on screen. */
const ERROR_KEYS: Record<string, string> = {
  UNSUPPORTED_GAME_LANGUAGE: 'pob.err.lang',
  ITEM_PARSE_FAILED: 'pob.err.item',
  ITEM_UNSUPPORTED: 'pob.err.item',
  ITEM_INCOMPATIBLE: 'pob.err.slot',
  SLOT_INVALID: 'pob.err.slot',
  WORKER_UNHEALTHY: 'pob.err.worker',
  POB_PATH_INVALID: 'pob.err.path',
  BUILD_NOT_FOUND: 'pob.err.build',
  BUILD_PARSE_FAILED: 'pob.err.build',
  NO_BUILD_LOADED: 'pob.err.noBuild',
};
