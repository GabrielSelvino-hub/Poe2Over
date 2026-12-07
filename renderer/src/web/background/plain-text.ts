/** Lowercase without accents, so searches ignore case and accents in both languages. */
export const plainText = (text: string): string => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
