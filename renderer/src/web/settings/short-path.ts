/** Shows only the end of a file path (without the user folder), e.g. "…\logs\LatestClient.txt". */
export function shortPath(file: string | null | undefined): string {
  if (!file) return '';
  const parts = file.split(/[\\/]/);
  return parts.length > 3 ? '…\\' + parts.slice(-3).join('\\') : file;
}
