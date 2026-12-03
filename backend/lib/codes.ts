import crypto from 'node:crypto';

/**
 * Unambiguous 32-character alphanumeric alphabet (no 0/O, 1/I/L).
 * 32^4 = 1,048,576 distinct 4-character codes.
 */
export const CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
export const CODE_LENGTH = 4;

export function generateShortCode(len = CODE_LENGTH): string {
  const bytes = crypto.randomBytes(len);
  let out = '';
  for (let i = 0; i < len; i++) {
    out += CODE_ALPHABET[bytes[i] % CODE_ALPHABET.length];
  }
  return out;
}

export function normalizeShortCode(raw: string): string {
  return String(raw || '')
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, CODE_LENGTH);
}

export function isValidShortCode(code: string): boolean {
  return /^[A-Z0-9]{4}$/.test(code);
}

export function generateToken(): string {
  return 'poe2_' + crypto.randomBytes(32).toString('hex');
}

export function generateRecoveryCode(): string {
  const parts = Array.from({ length: 4 }, () => generateShortCode(4));
  return parts.join('-');
}

export function hashSecret(secret: string): string {
  return crypto.createHash('sha256').update(secret.trim()).digest('hex');
}
