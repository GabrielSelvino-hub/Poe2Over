import { ChangeDetectionStrategy, Component, DestroyRef, OnInit, computed, effect, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import type { PobEvaluateData } from '../background/bridge';
import type { PobContext } from '../background/models';
import { PobService } from '../background/pob.service';
import { CompareResultComponent } from '../compare/compare-result.component';
import { isResLow } from '../compare/compare-view';
import { I18n, TPipe } from '../i18n/i18n';
import { pobInstallState, pobInstallText } from '../background/pob-install';
import { IconComponent } from '../ui/icon.component';
import { SelectComponent, type SelectOption } from '../ui/select.component';
import { PobUpgradeComponent } from './pob-upgrade.component';

interface StatTile {
  key: string;
  label: string;
  value: string;
}

interface ResTile {
  key: string;
  label: string;
  value: string;
  low: boolean;
}

const RES_KEYS = ['fire', 'cold', 'lightning', 'chaos'] as const;

@Component({
  selector: 'app-pob-builds',
  imports: [TPipe, IconComponent, FormsModule, SelectComponent, CompareResultComponent, PobUpgradeComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './pob-builds.component.html',
  styleUrl: './pob-builds.component.scss',
})
export class PobBuildsComponent implements OnInit {
  protected pob = inject(PobService);
  private router = inject(Router);
  private i18n = inject(I18n);
  protected readonly importOpen = signal(false);
  protected readonly importName = signal('');
  protected readonly importCode = signal('');
  protected readonly editingId = signal('');
  protected readonly editingName = signal('');
  protected readonly testRaw = signal('');
  protected readonly testResult = signal<PobEvaluateData | null>(null);
  protected readonly testSlot = signal('');
  /** Sub-tab: saved builds or the trade upgrade search. */
  protected readonly view = signal<'builds' | 'upgrade'>('builds');

  constructor() {
    inject(ActivatedRoute)
      .queryParamMap.pipe(takeUntilDestroyed(inject(DestroyRef)))
      .subscribe((p) => {
        const sub = p.get('sub');
        if (sub === 'upgrade' || sub === 'builds') this.view.set(sub);
      });
    // "Find upgrade" on the item card always opens the search.
    effect(() => {
      if (this.pob.pendingTradeItem()) this.view.set('upgrade');
    });
  }

  protected readonly itemSetOptions = computed<SelectOption[]>(() => {
    const sets = this.pob.presets()?.item_sets?.item_sets ?? [];
    return sets.map((s) => ({ value: String(s.id), label: String(s.title || s.name || s.id) }));
  });

  protected readonly treeSetOptions = computed<SelectOption[]>(() => {
    const sets = this.pob.presets()?.tree_sets?.tree_sets ?? [];
    return sets.map((s) => ({ value: String(s.id), label: String(s.title || s.name || s.id) }));
  });

  protected readonly loadoutOptions = computed<SelectOption[]>(() => {
    const raw = this.pob.presets()?.loadouts?.loadouts ?? [];
    const out: SelectOption[] = [];
    for (const entry of raw) {
      if (typeof entry === 'string' && entry) {
        out.push({ value: entry, label: entry });
      } else if (entry && typeof entry === 'object') {
        const obj = entry as Record<string, unknown>;
        const val = String(obj['id'] ?? obj['name'] ?? obj['title'] ?? '');
        const label = String(obj['name'] ?? obj['title'] ?? val);
        if (val) out.push({ value: val, label });
      }
    }
    return out;
  });

  // PoB sends ids as numbers while the select works with strings, so every value goes through String().
  protected readonly itemSetValue = computed(() =>
    String(this.pob.activeProfile()?.itemSetId || this.pob.presets()?.item_sets?.active_id || this.itemSetOptions()[0]?.value || ''),
  );

  protected readonly treeSetValue = computed(() =>
    String(this.pob.activeProfile()?.treeSetId || this.pob.presets()?.tree_sets?.active_id || this.treeSetOptions()[0]?.value || ''),
  );

  protected readonly loadoutValue = computed(() =>
    String(this.pob.activeProfile()?.loadoutId || this.pob.presets()?.loadouts?.active || this.loadoutOptions()[0]?.value || ''),
  );

  protected readonly installState = computed(() => pobInstallState(this.pob));
  protected readonly installText = computed(() => pobInstallText(this.pob, this.i18n));

  private readonly normalized = computed(
    () => (this.pob.loadedBuild()?.build?.normalized ?? {}) as Record<string, Record<string, unknown>>,
  );

  protected readonly statTiles = computed<StatTile[]>(() => {
    const off = this.normalized()['offense'] ?? {};
    const def = this.normalized()['defense'] ?? {};
    const locale = this.i18n.locale();
    return [
      { key: 'dps', label: this.i18n.t('compare.row.primary_offense'), value: fmtNum(off['primary_dps'] ?? off['full_dps'] ?? off['total_dps'], locale) },
      { key: 'ehp', label: this.i18n.t('compare.row.ehp'), value: fmtNum(def['ehp'], locale) },
      { key: 'life', label: this.i18n.t('compare.row.life'), value: fmtNum(def['life'], locale) },
      { key: 'es', label: this.i18n.t('compare.row.energy_shield'), value: fmtNum(def['energy_shield'], locale) },
      { key: 'evasion', label: this.i18n.t('compare.row.evasion'), value: fmtNum(def['evasion'], locale) },
      { key: 'maxhit', label: this.i18n.t('compare.row.worst_max_hit'), value: fmtNum(worstMaxHit(def), locale) },
    ];
  });

  protected readonly resTiles = computed<ResTile[]>(() => {
    const res = ((this.normalized()['defense'] ?? {})['resists'] ?? {}) as Record<string, unknown>;
    return RES_KEYS.map((k) => {
      const n = Number(res[k]);
      const ok = res[k] !== undefined && res[k] !== null && Number.isFinite(n);
      return {
        key: k,
        label: this.i18n.t('compare.resShort.' + k),
        value: ok ? `${Math.round(n)}%` : '—',
        low: ok && isResLow(k, n),
      };
    });
  });

  protected readonly buildClass = computed(() => {
    const meta = this.pob.activeProfile()?.meta;
    if (!meta) return '';
    const cls = meta.ascendClassName && meta.ascendClassName !== 'None' ? meta.ascendClassName : meta.className;
    const level = meta.level ? `${this.i18n.t('level.char')} ${meta.level}` : '';
    return [cls, level].filter(Boolean).join(' · ');
  });

  ngOnInit(): void {
    if (!this.pob.pobConfig().pobPath) {
      void this.pob.discover(true).then(() => {
        if (this.pob.activeProfile() && !this.pob.loadedBuild()) void this.pob.loadActiveProfile();
      });
      return;
    }
    if (!this.pob.validation()) void this.pob.validatePath();
    if (this.pob.activeProfile() && !this.pob.loadedBuild()) void this.pob.loadActiveProfile();
  }

  /** PoB2 folder, hotkey and card position live in Settings › PoB2 comparer. */
  protected openSettings(): void {
    void this.router.navigateByUrl('/configuracoes?s=game');
  }

  protected async submitCode(): Promise<void> {
    const code = this.importCode().trim();
    if (!code) return;
    const prof = await this.pob.addProfileFromCode(code, this.importName().trim());
    if (prof) {
      this.importName.set('');
      this.importCode.set('');
      this.importOpen.set(false);
    }
  }

  protected startRename(id: string, currentName: string): void {
    this.editingId.set(id);
    this.editingName.set(currentName);
  }

  protected saveRename(id: string): void {
    this.pob.renameProfile(id, this.editingName());
    this.editingId.set('');
  }

  protected setContext(context: PobContext): void {
    void this.changePreset({ context });
  }

  /** Map/Boss, item set, tree set or loadout changed: a comparison on screen is worked out again with the new choice. */
  protected async changePreset(patch: Parameters<PobService['updatePreset']>[0]): Promise<void> {
    const ok = await this.pob.updatePreset(patch);
    if (ok && this.testResult()) await this.runTest();
  }

  /** Another build: the comparison on screen belonged to the old one, so it is worked out again. */
  protected async selectBuild(id: string): Promise<void> {
    await this.pob.selectProfile(id);
    if (this.testResult()) await this.runTest();
  }

  /** "Test" on a trade listing: the listing goes to "Test copied item" on the Builds sub-tab. */
  protected testFromTrade(raw: string): void {
    this.testRaw.set(raw);
    this.view.set('builds');
    void this.runTest();
  }

  /** "Paste item": the copied item text goes straight into the box. */
  protected async pasteItem(): Promise<void> {
    try {
      const text = await navigator.clipboard.readText();
      if (text.trim()) this.testRaw.set(text);
    } catch {
      // Clipboard not available: the player can still paste with Ctrl+V.
    }
  }

  protected async runTest(): Promise<void> {
    const raw = this.testRaw().trim();
    if (!raw) return;
    const res = await this.pob.evaluateText(raw);
    if (res.ok) {
      this.testResult.set(res.data);
      this.testSlot.set(res.data.recommended_slot || res.data.slots[0]?.pob_slot || '');
    } else {
      this.testResult.set(null);
    }
  }
}

const MAX_HIT_KEYS = ['physical_max_hit', 'fire_max_hit', 'cold_max_hit', 'lightning_max_hit', 'chaos_max_hit'];

/** The smallest of the max hits PoB reports, like the comparison's "largest hit taken". */
function worstMaxHit(def: Record<string, unknown>): number | null {
  const vals = MAX_HIT_KEYS.map((k) => Number(def[k])).filter((n) => Number.isFinite(n) && n > 0);
  return vals.length ? Math.min(...vals) : null;
}

function fmtNum(v: unknown, locale: string): string {
  const n = Number(v);
  if (v === undefined || v === null || !Number.isFinite(n)) return '—';
  if (Math.abs(n) < 10_000) return Math.round(n).toLocaleString(locale);
  return new Intl.NumberFormat(locale, { notation: 'compact', maximumSignificantDigits: 3 }).format(n);
}
