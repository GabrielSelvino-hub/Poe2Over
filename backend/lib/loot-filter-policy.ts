import crypto from 'node:crypto';

/**
 * Loot filter sharing: limits and content rules shared by the router and both stores.
 * The filter text is only ever stored and returned as data: it is never executed, parsed into HTML or turned into a path.
 */

/** Maximum UTF-8 size of one filter file (adjustable). Stays under the 2 MiB JSON body limit of the API. */
export const MAX_FILTER_BYTES = 1024 * 1024;
/** Maximum number of filters in one user's library (adjustable). */
export const MAX_FILTERS_PER_USER = 20;
/** Maximum number of revisions kept per filter (adjustable). */
export const MAX_REVISIONS_PER_FILTER = 25;

export type FilterContentCode =
  | 'empty'
  | 'too-large'
  | 'invalid-encoding'
  | 'binary'
  | 'not-filter'
  | 'external-dependency';

export type FilterContentCheck =
  | { ok: true; sizeBytes: number; sha256: string }
  | { ok: false; code: FilterContentCode; message: string; line?: number };

/** Business-rule failure with the HTTP status the router must answer. */
export class LootFilterError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

const CONTROL_CHARS = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/;
const LONE_SURROGATE = /[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/;
const BLOCK_KEYWORDS = new Set(['show', 'hide', 'minimal']);
/** Directives that point at other files (imports and custom sound files): a filter using them would install broken. */
const EXTERNAL_KEYWORDS = new Set(['import', 'customalertsound', 'customalertsoundoptional']);

export function sha256Hex(content: string): string {
  return crypto.createHash('sha256').update(content, 'utf8').digest('hex');
}

/** Validates the text of a .filter file. Pure: no I/O and nothing is executed. */
export function checkFilterContent(content: unknown): FilterContentCheck {
  if (typeof content !== 'string' || !content.trim()) {
    return { ok: false, code: 'empty', message: 'O arquivo do filtro está vazio.' };
  }
  const sizeBytes = Buffer.byteLength(content, 'utf8');
  if (sizeBytes > MAX_FILTER_BYTES) {
    return {
      ok: false,
      code: 'too-large',
      message: `O filtro excede o limite de ${Math.round(MAX_FILTER_BYTES / 1024)} KiB.`,
    };
  }
  if (content.includes('�') || LONE_SURROGATE.test(content)) {
    return {
      ok: false,
      code: 'invalid-encoding',
      message: 'O arquivo precisa ser texto UTF-8 válido.',
    };
  }
  if (CONTROL_CHARS.test(content)) {
    return {
      ok: false,
      code: 'binary',
      message: 'O arquivo contém dados binários; só texto de filtro é aceito.',
    };
  }
  let hasBlock = false;
  const lines = content.split(/\r\n|\r|\n/);
  for (let i = 0; i < lines.length; i++) {
    const trimmed = lines[i].trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const kw = /^[A-Za-z]+/.exec(trimmed)?.[0].toLowerCase();
    if (!kw) continue;
    if (EXTERNAL_KEYWORDS.has(kw)) {
      return {
        ok: false,
        code: 'external-dependency',
        message: `Linha ${i + 1}: filtros que dependem de outros arquivos (Import ou som personalizado) não são aceitos.`,
        line: i + 1,
      };
    }
    if (BLOCK_KEYWORDS.has(kw)) hasBlock = true;
  }
  if (!hasBlock) {
    return {
      ok: false,
      code: 'not-filter',
      message: 'O arquivo não parece um filtro de loot (nenhum bloco Show/Hide).',
    };
  }
  return { ok: true, sizeBytes, sha256: sha256Hex(content) };
}

/** Throws a LootFilterError (400, or 413 when too large) if the content is not acceptable; returns size and hash otherwise. */
export function assertFilterContent(content: unknown): { sizeBytes: number; sha256: string } {
  const r = checkFilterContent(content);
  if (!r.ok) throw new LootFilterError(r.code === 'too-large' ? 413 : 400, r.message);
  return { sizeBytes: r.sizeBytes, sha256: r.sha256 };
}

/** A third-party filter can only be published after the owner confirms redistribution rights; credits are then required. */
export function assertCanPublish(
  rev: { thirdParty: boolean; credits: string },
  confirmed: boolean,
): void {
  if (!rev.thirdParty) return;
  if (!rev.credits.trim()) {
    throw new LootFilterError(
      400,
      'Informe os créditos/origem do filtro de terceiros antes de compartilhar.',
    );
  }
  if (!confirmed) {
    throw new LootFilterError(400, 'Confirme que você pode redistribuir este filtro de terceiros.');
  }
}
